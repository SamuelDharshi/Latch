// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";
import {LatchVault} from "../src/LatchVault.sol";
import {MockUSD} from "./mocks/MockUSD.sol";
import {IPyth, PythStructs} from "../src/IPyth.sol";

contract MockPyth is IPyth {
    uint256 public fee = 1;

    function getUpdateFee(bytes[] calldata) external view returns (uint256) {
        return fee;
    }

    function parsePriceFeedUpdates(bytes[] calldata data, bytes32[] calldata ids, uint64 minT, uint64 maxT)
        external
        payable
        returns (PythStructs.PriceFeed[] memory feeds)
    {
        require(msg.value >= fee, "fee");
        (bytes32 id, int64 price, uint64 conf, int32 expo, uint256 t) =
            abi.decode(data[0], (bytes32, int64, uint64, int32, uint256));
        require(id == ids[0], "id");
        require(t >= minT && t <= maxT, "PriceFeedNotFoundWithinRange");
        feeds = new PythStructs.PriceFeed[](1);
        feeds[0].id = id;
        feeds[0].price = PythStructs.Price(price, conf, expo, t);
    }
}

contract MockAggregator {
    mapping(uint80 => int256) public answers;
    mapping(uint80 => uint256) public times;

    function set(uint80 id, int256 a, uint256 t) external {
        answers[id] = a;
        times[id] = t;
    }

    function decimals() external pure returns (uint8) {
        return 8;
    }

    function getRoundData(uint80 id) external view returns (uint80, int256, uint256, uint256, uint80) {
        return (id, answers[id], times[id], times[id], id);
    }
}

abstract contract Base is Test {
    LatchVault vault;
    MockUSD usd;
    MockPyth pyth;
    uint256 agentPk = 0xA11CE;
    address agent;
    address admin = address(0xAD);
    address user = address(0xB0B);
    bytes32 constant FEED = keccak256("HBAR/USD");

    function setUpBase() internal {
        agent = vm.addr(agentPk);
        usd = new MockUSD();
        pyth = new MockPyth();
        vault = new LatchVault(usd, pyth, agent, admin);
        usd.mint(address(vault), 10_000e6); // treasury
        usd.mint(user, 10_000e6);
        vm.prank(user);
        usd.approve(address(vault), type(uint256).max);
        vm.deal(address(this), 100 ether);
    }

    function _strikes(uint8 dir, uint256 S, uint256 capBps, uint256 n) internal pure returns (uint256[] memory k) {
        k = new uint256[](n);
        for (uint256 i; i < n; ++i) {
            uint256 off = (S * capBps * (2 * i + 1)) / (2 * n * 10_000);
            k[i] = dir == 0 ? S + off : S - off;
        }
    }

    function _create(bytes32 id, uint8 dir, uint8 src, uint256 S, uint16 capBps, uint256 n) internal {
        vm.prank(agent);
        vault.createProduct(id, "asset", dir, src, FEED, uint64(block.timestamp + 600), _strikes(dir, S, capBps, n), capBps, false);
    }

    function _sig(bytes32 digest, uint256 pk) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _buy(address who, bytes32 id, uint256 notional, uint256 premium, uint256 nonce) internal returns (uint256) {
        uint256 vu = block.timestamp + 60;
        bytes memory sig = _sig(vault.quoteDigest(id, notional, premium, vu, nonce), agentPk);
        vm.prank(who);
        return vault.buyLock(id, notional, premium, vu, nonce, sig);
    }

    function _settleAttested(bytes32 id, uint256 px) internal {
        LatchVault.Product memory p = vault.getProduct(id);
        vm.warp(p.expiryTs);
        bytes32 ev = keccak256("raw");
        bytes memory sig = _sig(vault.observationDigest(id, px, p.expiryTs, ev), agentPk);
        vault.settleAttested(id, px, p.expiryTs, ev, sig);
    }
}

contract LatchVaultTest is Base {
    function setUp() public {
        setUpBase();
    }

    // USD/INR $500, cap 4%, 4 rungs (§5.6 down table). S = 88.00 → 1e8
    function test_downPayoutTable() public {
        int256[6] memory movesBp = [int256(0), -50, -150, -250, -350, -600];
        uint256[6] memory expected = [uint256(0), 0, 5e6, 10e6, 15e6, 20e6];
        for (uint256 r; r < 6; ++r) {
            bytes32 id = keccak256(abi.encode("inr", r));
            _create(id, 1, 1, 88e8, 400, 4);
            uint256 pid = _buy(user, id, 500e6, 2_378_600, 100 + r);
            uint256 px = uint256(int256(88e8) * (10_000 + movesBp[r]) / 10_000);
            _settleAttested(id, px);
            uint256 before = usd.balanceOf(user);
            vault.claim(pid);
            assertEq(usd.balanceOf(user) - before, expected[r], "down row");
        }
    }

    function test_upPayoutTable() public {
        int256[6] memory movesBp = [int256(0), 50, 150, 250, 350, 600];
        uint256[6] memory expected = [uint256(0), 0, 5e6, 10e6, 15e6, 20e6];
        for (uint256 r; r < 6; ++r) {
            bytes32 id = keccak256(abi.encode("up", r));
            _create(id, 0, 1, 88e8, 400, 4);
            uint256 pid = _buy(user, id, 500e6, 2e6, 200 + r);
            uint256 px = uint256(int256(88e8) * (10_000 + movesBp[r]) / 10_000);
            _settleAttested(id, px);
            uint256 before = usd.balanceOf(user);
            vault.claim(pid);
            assertEq(usd.balanceOf(user) - before, expected[r], "up row");
        }
    }

    function test_wrongWayPaysNothing() public {
        bytes32 a = keccak256("a");
        bytes32 b = keccak256("b");
        _create(a, 1, 1, 88e8, 400, 4);
        _create(b, 0, 1, 88e8, 400, 4);
        uint256 pa = _buy(user, a, 500e6, 1e6, 1);
        uint256 pb = _buy(user, b, 500e6, 1e6, 2);
        _settleAttested(a, 94e8); // rate up: down-lock pays 0
        _settleAttested(b, 82e8); // price down: up-lock pays 0
        assertEq(vault.claim(pa), 0);
        assertEq(vault.claim(pb), 0);
    }

    function test_sideSelectionIsolated() public view {
        assertTrue(vault.rungPays(0, 101, 100));
        assertFalse(vault.rungPays(0, 100, 100));
        assertFalse(vault.rungPays(0, 99, 100));
        assertTrue(vault.rungPays(1, 99, 100));
        assertFalse(vault.rungPays(1, 100, 100));
        assertFalse(vault.rungPays(1, 101, 100));
    }

    function test_reserveOnBuy() public {
        bytes32 id = keccak256("r");
        _create(id, 0, 0, 2e7, 200, 4);
        _buy(user, id, 100e6, 161_200, 1);
        assertEq(vault.reservedCollateral(), 2e6);
    }

    function test_quoteExpiredReverts() public {
        bytes32 id = keccak256("q");
        _create(id, 0, 0, 2e7, 200, 4);
        uint256 vu = block.timestamp + 10;
        bytes memory sig = _sig(vault.quoteDigest(id, 100e6, 1e6, vu, 7), agentPk);
        vm.warp(vu + 1);
        vm.prank(user);
        vm.expectRevert(LatchVault.BadQuote.selector);
        vault.buyLock(id, 100e6, 1e6, vu, 7, sig);
    }

    function test_quoteReplayReverts() public {
        bytes32 id = keccak256("q");
        _create(id, 0, 0, 2e7, 200, 4);
        uint256 vu = block.timestamp + 10;
        bytes memory sig = _sig(vault.quoteDigest(id, 100e6, 1e6, vu, 7), agentPk);
        vm.prank(user);
        vault.buyLock(id, 100e6, 1e6, vu, 7, sig);
        vm.prank(user);
        vm.expectRevert(LatchVault.BadQuote.selector);
        vault.buyLock(id, 100e6, 1e6, vu, 7, sig);
    }

    function test_quoteWrongKeyReverts() public {
        bytes32 id = keccak256("q");
        _create(id, 0, 0, 2e7, 200, 4);
        uint256 vu = block.timestamp + 10;
        bytes memory sig = _sig(vault.quoteDigest(id, 100e6, 1e6, vu, 7), 0xBAD);
        vm.prank(user);
        vm.expectRevert(LatchVault.BadQuote.selector);
        vault.buyLock(id, 100e6, 1e6, vu, 7, sig);
    }

    function test_quoteTamperedPremiumReverts() public {
        bytes32 id = keccak256("q");
        _create(id, 0, 0, 2e7, 200, 4);
        uint256 vu = block.timestamp + 10;
        bytes memory sig = _sig(vault.quoteDigest(id, 100e6, 1e6, vu, 7), agentPk);
        vm.prank(user);
        vm.expectRevert(LatchVault.BadQuote.selector);
        vault.buyLock(id, 100e6, 1, vu, 7, sig);
    }

    function test_insolventBuyReverts() public {
        bytes32 id = keccak256("big");
        _create(id, 0, 1, 88e8, 10_000, 4); // cap 100%
        usd.mint(user, 100_000e6);
        uint256 vu = block.timestamp + 10;
        bytes memory sig = _sig(vault.quoteDigest(id, 50_000e6, 1e6, vu, 9), agentPk);
        vm.prank(user);
        vm.expectRevert(LatchVault.Insolvent.selector);
        vault.buyLock(id, 50_000e6, 1e6, vu, 9, sig);
    }

    function test_withdrawLimitedToFree() public {
        bytes32 id = keccak256("w");
        _create(id, 0, 1, 88e8, 1000, 4);
        _buy(user, id, 50_000e6 / 10, 0, 1); // reserves 500e6
        uint256 free = vault.freeBalance();
        vm.prank(agent);
        vm.expectRevert(LatchVault.Insolvent.selector);
        vault.withdrawTreasury(free + 1);
        vm.prank(agent);
        vault.withdrawTreasury(free);
        assertEq(usd.balanceOf(address(vault)), vault.reservedCollateral());
    }

    function test_pause() public {
        vm.prank(user);
        vm.expectRevert(LatchVault.NotAdmin.selector);
        vault.setPaused(true);
        vm.prank(admin);
        vault.setPaused(true);
        vm.prank(agent);
        vm.expectRevert(LatchVault.IsPaused.selector);
        vault.createProduct(keccak256("p"), "a", 0, 0, FEED, uint64(block.timestamp + 60), _strikes(0, 1e8, 100, 2), 100, false);
    }

    function test_createProductValidation() public {
        vm.startPrank(agent);
        vm.expectRevert(LatchVault.BadProduct.selector);
        vault.createProduct(keccak256("p"), "a", 0, 0, FEED, uint64(block.timestamp), _strikes(0, 1e8, 100, 2), 100, false);
        vm.expectRevert(LatchVault.BadProduct.selector);
        vault.createProduct(keccak256("p"), "a", 0, 0, FEED, uint64(block.timestamp + 9), new uint256[](0), 100, false);
        vm.expectRevert(LatchVault.BadProduct.selector);
        vault.createProduct(keccak256("p"), "a", 0, 0, FEED, uint64(block.timestamp + 9), new uint256[](9), 100, false);
        vm.stopPrank();
        vm.expectRevert(LatchVault.NotAgent.selector);
        vault.createProduct(keccak256("p"), "a", 0, 0, FEED, uint64(block.timestamp + 9), _strikes(0, 1e8, 100, 2), 100, false);
    }

    function test_settlePyth() public {
        bytes32 id = keccak256("hbar");
        _create(id, 0, 0, 2e7, 200, 4); // S=0.20, cap 2%
        uint256 pid = _buy(user, id, 100e6, 161_200, 1);
        LatchVault.Product memory p = vault.getProduct(id);
        bytes[] memory upd = new bytes[](1);
        // too early
        upd[0] = abi.encode(FEED, int64(20_400_000), uint64(1000), int32(-8), uint256(p.expiryTs));
        vm.expectRevert(LatchVault.NotSettleable.selector);
        vault.settlePyth{value: 1}(id, upd);
        vm.warp(p.expiryTs + 5);
        // wide confidence → refused
        upd[0] = abi.encode(FEED, int64(20_400_000), uint64(200_000), int32(-8), uint256(p.expiryTs + 2));
        vm.expectRevert(LatchVault.BadObservation.selector);
        vault.settlePyth{value: 1}(id, upd);
        // stale print → pyth rejects (outside window)
        upd[0] = abi.encode(FEED, int64(20_400_000), uint64(1000), int32(-8), uint256(p.expiryTs + 500));
        vm.expectRevert();
        vault.settlePyth{value: 1}(id, upd);
        // good: 0.204 → +2% → strikes at +0.25,+0.75,+1.25,+1.75 % all pay
        upd[0] = abi.encode(FEED, int64(20_400_000), uint64(1000), int32(-8), uint256(p.expiryTs + 2));
        vault.settlePyth{value: 1}(id, upd);
        assertEq(vault.getProduct(id).settlementPrice, 20_400_000);
        assertEq(vault.claim(pid), 2e6);
        vm.expectRevert(LatchVault.NotClaimable.selector);
        vault.claim(pid);
    }

    function test_settleChainlinkOnlyFirstRoundAfterExpiry() public {
        MockAggregator feed = new MockAggregator();
        bytes32 id = keccak256("cl");
        uint64 expiry = uint64(block.timestamp + 600);
        vm.prank(agent);
        vault.createProduct(id, "hbar", 0, 2, bytes32(uint256(uint160(address(feed)))), expiry, _strikes(0, 2e7, 200, 4), 200, false);
        uint256 pid = _buy(user, id, 100e6, 161_200, 1);
        feed.set(10, 20_000_000, expiry - 100);
        vm.expectRevert(LatchVault.NotSettleable.selector);
        vault.settleChainlink(id, 10);
        vm.warp(expiry + 4000);
        feed.set(11, 20_400_000, expiry + 900);
        feed.set(12, 19_000_000, expiry + 3000);
        vm.expectRevert(LatchVault.BadObservation.selector); // before expiry
        vault.settleChainlink(id, 10);
        vm.expectRevert(LatchVault.BadObservation.selector); // later round: cherry-pick
        vault.settleChainlink(id, 12);
        vault.settleChainlink(id, 11);
        assertEq(vault.getProduct(id).settlementPrice, 20_400_000);
        assertEq(vault.claim(pid), 2e6);
    }

    function test_attestedBadSigReverts() public {
        bytes32 id = keccak256("fare");
        _create(id, 0, 1, 8000e8, 2500, 5);
        LatchVault.Product memory p = vault.getProduct(id);
        vm.warp(p.expiryTs);
        bytes32 ev = keccak256("raw");
        bytes memory sig = _sig(vault.observationDigest(id, 9000e8, p.expiryTs, ev), 0xBAD);
        vm.expectRevert(LatchVault.BadObservation.selector);
        vault.settleAttested(id, 9000e8, p.expiryTs, ev, sig);
        // lagged observation
        sig = _sig(vault.observationDigest(id, 9000e8, p.expiryTs + 500, ev), agentPk);
        vm.expectRevert(LatchVault.BadObservation.selector);
        vault.settleAttested(id, 9000e8, p.expiryTs + 500, ev, sig);
    }
}

contract Handler is Test {
    LatchVault vault;
    MockUSD usd;
    uint256 agentPk;
    address agent;
    bytes32[] public ids;
    uint256[] public pids;
    uint256 nonce = 1;

    constructor(LatchVault v, MockUSD u, uint256 pk) {
        vault = v;
        usd = u;
        agentPk = pk;
        agent = vm.addr(pk);
    }

    function create(uint8 dir, uint16 capBps, uint8 n) external {
        dir = dir % 2;
        capBps = uint16(bound(capBps, 1, 10_000));
        n = uint8(bound(n, 1, 8));
        uint256[] memory k = new uint256[](n);
        for (uint256 i; i < n; ++i) k[i] = 1e8 + i * 1e6;
        bytes32 id = keccak256(abi.encode(ids.length, block.timestamp));
        vm.prank(agent);
        vault.createProduct(id, "x", dir, 1, bytes32(0), uint64(block.timestamp + 100), k, capBps, false);
        ids.push(id);
    }

    function buy(uint256 which, uint256 notional, uint256 premium) external {
        if (ids.length == 0) return;
        bytes32 id = ids[which % ids.length];
        notional = bound(notional, 1, 50_000e6);
        premium = bound(premium, 0, 1_000e6);
        address b = address(uint160(0x1000 + (which % 5)));
        usd.mint(b, premium);
        vm.prank(b);
        usd.approve(address(vault), premium);
        uint256 vu = block.timestamp + 10;
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(agentPk, vault.quoteDigest(id, notional, premium, vu, nonce));
        vm.prank(b);
        try vault.buyLock(id, notional, premium, vu, nonce, abi.encodePacked(r, s, v)) returns (uint256 pid) {
            pids.push(pid);
        } catch {}
        nonce++;
    }

    function settle(uint256 which, uint256 px) external {
        if (ids.length == 0) return;
        bytes32 id = ids[which % ids.length];
        LatchVault.Product memory p = vault.getProduct(id);
        if (p.status != 0) return;
        px = bound(px, 1, 3e8);
        vm.warp(p.expiryTs > block.timestamp ? p.expiryTs : block.timestamp);
        if (block.timestamp > p.expiryTs + 100) return;
        bytes32 ev = keccak256("e");
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(agentPk, vault.observationDigest(id, px, p.expiryTs, ev));
        vault.settleAttested(id, px, p.expiryTs, ev, abi.encodePacked(r, s, v));
    }

    function claim(uint256 which) external {
        if (pids.length == 0) return;
        uint256 pid = pids[which % pids.length];
        (,,,,, bool claimed) = vault.positions(pid);
        (, bytes32 productId,,,,) = vault.positions(pid);
        if (claimed || vault.getProduct(productId).status != 1) return;
        vault.claim(pid); // must never revert when claimable
    }

    function withdraw(uint256 amt) external {
        uint256 free = vault.freeBalance();
        if (free == 0) return;
        vm.prank(agent);
        vault.withdrawTreasury(bound(amt, 1, free));
    }
}

contract LatchVaultInvariant is StdInvariant, Base {
    Handler h;

    function setUp() public {
        setUpBase();
        h = new Handler(vault, usd, agentPk);
        usd.setOwner(address(h));
        targetContract(address(h));
    }

    function invariant_solvent() public view {
        assertGe(usd.balanceOf(address(vault)), vault.reservedCollateral());
    }

    /// claim at the cap succeeds: settle every rung in-the-money and claim everything.
    function test_claimAtCapAlwaysSucceeds() public {
        bytes32 id = keccak256("cap");
        _create(id, 1, 1, 88e8, 400, 4);
        uint256 free = vault.freeBalance();
        uint256 notional = (free * 10_000) / 400; // fully utilise
        uint256 pid = _buy(user, id, notional, 0, 999);
        assertEq(vault.freeBalance(), 0);
        _settleAttested(id, 1);
        vault.claim(pid);
        assertEq(vault.reservedCollateral(), 0);
    }
}
