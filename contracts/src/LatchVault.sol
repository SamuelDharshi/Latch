// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IPyth, PythStructs} from "./IPyth.sol";

/// Hedera HTS tokens (e.g. Circle USDC 0.0.429274) expose HIP-719 association on the token address.
interface IHRC719 {
    function associate() external returns (uint256);
}

interface IAggregatorV3 {
    function getRoundData(uint80 roundId) external view returns (uint80, int256, uint256, uint256, uint80);
    function decimals() external view returns (uint8);
}

/// @title LatchVault: fully collateralised price-lock ladders, underwritten by an agent.
/// @notice Invariant: usd.balanceOf(this) >= reservedCollateral, always.
///         Every lock reserves its maximum payout (notional * cap) at purchase.
contract LatchVault is EIP712 {
    using SafeERC20 for IERC20;

    uint8 public constant UP = 0;
    uint8 public constant DOWN = 1;
    uint8 public constant SRC_PYTH = 0;
    uint8 public constant SRC_ATTESTED = 1;
    uint8 public constant SRC_CHAINLINK = 2; // pythFeedId holds the aggregator address
    uint8 public constant OPEN = 0;
    uint8 public constant SETTLED = 1;

    struct Product {
        bytes32 assetId;
        uint8 direction;
        uint8 sourceKind;
        bytes32 pythFeedId;
        uint64 expiryTs;
        uint8 rungCount;
        uint256[8] strikes; // 1e8
        uint16 capBps;
        uint8 status;
        uint256 settlementPrice; // 1e8
        bytes32 evidenceHash;
        bool demo;
        bool exists;
    }

    struct Position {
        address owner;
        bytes32 productId;
        uint256 notional;
        uint256 premium;
        uint256 reserved;
        bool claimed;
    }

    bytes32 public constant QUOTE_TYPEHASH =
        keccak256("Quote(bytes32 productId,uint256 notional,uint256 premium,uint256 validUntil,uint256 nonce)");
    bytes32 public constant OBSERVATION_TYPEHASH =
        keccak256("Observation(bytes32 productId,uint256 price,uint256 publishTime,bytes32 evidenceHash)");

    IERC20 public immutable usd;
    IPyth public immutable pyth;

    address public agent;
    address public admin;
    bool public paused;

    uint256 public reservedCollateral;
    uint256 public nextPositionId = 1;
    uint256 public maxLagSecs = 120;
    uint256 public maxConfBps = 50; // 0.5%
    /// Chainlink updates on deviation/heartbeat (24h on Hedera testnet), so its window is wider.
    uint256 public constant CHAINLINK_MAX_LAG = 26 hours;

    mapping(bytes32 => Product) internal _products;
    mapping(uint256 => Position) public positions;
    mapping(uint256 => bool) public nonceUsed;

    event ProductCreated(bytes32 indexed productId, bytes32 assetId, uint8 direction, uint64 expiryTs, uint16 capBps, bool demo);
    event LockBought(uint256 indexed positionId, bytes32 indexed productId, address indexed owner, uint256 notional, uint256 premium, uint256 reserved);
    event Settled(bytes32 indexed productId, uint256 price, uint256 publishTime, bytes32 evidenceHash);
    event Claimed(uint256 indexed positionId, address indexed owner, uint256 payout, uint256 rungsPaid);
    event TreasuryWithdrawn(address indexed to, uint256 amount);
    event Paused(bool paused);
    event AgentChanged(address agent);

    error NotAgent();
    error NotAdmin();
    error IsPaused();
    error BadProduct();
    error BadQuote();
    error Insolvent();
    error NotSettleable();
    error BadObservation();
    error NotClaimable();

    modifier onlyAgent() {
        if (msg.sender != agent) revert NotAgent();
        _;
    }

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    modifier notPaused() {
        if (paused) revert IsPaused();
        _;
    }

    constructor(IERC20 usd_, IPyth pyth_, address agent_, address admin_) EIP712("LatchVault", "1") {
        usd = usd_;
        pyth = pyth_;
        agent = agent_;
        admin = admin_;
    }

    // ───────────────────────── admin ─────────────────────────

    error AssociationFailed();

    /// @notice The vault must be associated with the HTS settlement token before it can hold it.
    function associateUsd() external onlyAdmin {
        uint256 code = IHRC719(address(usd)).associate();
        if (code != 22 && code != 194) revert AssociationFailed(); // SUCCESS | already associated
    }

    function setPaused(bool p) external onlyAdmin {
        paused = p;
        emit Paused(p);
    }

    function setAgent(address a) external onlyAdmin {
        agent = a;
        emit AgentChanged(a);
    }

    function setGuards(uint256 maxLag, uint256 maxConf) external onlyAdmin {
        maxLagSecs = maxLag;
        maxConfBps = maxConf;
    }

    // ───────────────────────── products ─────────────────────────

    function createProduct(
        bytes32 productId,
        bytes32 assetId,
        uint8 direction,
        uint8 sourceKind,
        bytes32 pythFeedId,
        uint64 expiryTs,
        uint256[] calldata strikes,
        uint16 capBps,
        bool demo
    ) external onlyAgent notPaused {
        if (_products[productId].exists) revert BadProduct();
        if (expiryTs <= block.timestamp) revert BadProduct();
        if (strikes.length == 0 || strikes.length > 8) revert BadProduct();
        if (direction > DOWN || sourceKind > SRC_CHAINLINK) revert BadProduct();
        if (sourceKind == SRC_CHAINLINK && pythFeedId == bytes32(0)) revert BadProduct();
        if (capBps == 0 || capBps > 10_000) revert BadProduct();
        Product storage p = _products[productId];
        p.assetId = assetId;
        p.direction = direction;
        p.sourceKind = sourceKind;
        p.pythFeedId = pythFeedId;
        p.expiryTs = expiryTs;
        p.rungCount = uint8(strikes.length);
        for (uint256 i; i < strikes.length; ++i) {
            if (strikes[i] == 0) revert BadProduct();
            p.strikes[i] = strikes[i];
        }
        p.capBps = capBps;
        p.demo = demo;
        p.exists = true;
        emit ProductCreated(productId, assetId, direction, expiryTs, capBps, demo);
    }

    function getProduct(bytes32 productId) external view returns (Product memory) {
        return _products[productId];
    }

    // ───────────────────────── buy ─────────────────────────

    function quoteDigest(bytes32 productId, uint256 notional, uint256 premium, uint256 validUntil, uint256 nonce)
        public
        view
        returns (bytes32)
    {
        return _hashTypedDataV4(keccak256(abi.encode(QUOTE_TYPEHASH, productId, notional, premium, validUntil, nonce)));
    }

    function maxPayout(bytes32 productId, uint256 notional) public view returns (uint256) {
        return (notional * _products[productId].capBps) / 10_000;
    }

    function buyLock(
        bytes32 productId,
        uint256 notional,
        uint256 premium,
        uint256 validUntil,
        uint256 nonce,
        bytes calldata agentSig
    ) external notPaused returns (uint256 positionId) {
        Product storage p = _products[productId];
        if (!p.exists || p.status != OPEN || block.timestamp >= p.expiryTs) revert BadProduct();
        if (block.timestamp > validUntil || nonceUsed[nonce] || notional == 0) revert BadQuote();
        address signer = ECDSA.recover(quoteDigest(productId, notional, premium, validUntil, nonce), agentSig);
        if (signer != agent) revert BadQuote();
        nonceUsed[nonce] = true;

        usd.safeTransferFrom(msg.sender, address(this), premium);

        uint256 reserve = maxPayout(productId, notional);
        if (usd.balanceOf(address(this)) - reservedCollateral < reserve) revert Insolvent();
        reservedCollateral += reserve;

        positionId = nextPositionId++;
        positions[positionId] = Position(msg.sender, productId, notional, premium, reserve, false);
        emit LockBought(positionId, productId, msg.sender, notional, premium, reserve);
    }

    // ───────────────────────── settle ─────────────────────────

    /// @notice Anyone may settle a Pyth product with an update published in [expiry, expiry + maxLag].
    function settlePyth(bytes32 productId, bytes[] calldata priceUpdate) external payable {
        Product storage p = _products[productId];
        if (!p.exists || p.status != OPEN || p.sourceKind != SRC_PYTH || block.timestamp < p.expiryTs) {
            revert NotSettleable();
        }
        uint256 fee = pyth.getUpdateFee(priceUpdate);
        bytes32[] memory ids = new bytes32[](1);
        ids[0] = p.pythFeedId;
        PythStructs.PriceFeed[] memory feeds =
            pyth.parsePriceFeedUpdates{value: fee}(priceUpdate, ids, p.expiryTs, uint64(p.expiryTs + maxLagSecs));
        PythStructs.Price memory pr = feeds[0].price;
        if (pr.price <= 0) revert BadObservation();
        if (uint256(pr.conf) * 10_000 > uint256(uint64(pr.price)) * maxConfBps) revert BadObservation();
        uint256 px = _to1e8(uint256(uint64(pr.price)), pr.expo);
        _settle(productId, p, px, pr.publishTime, bytes32(0));
        if (msg.value > fee) {
            (bool ok,) = msg.sender.call{value: msg.value - fee}("");
            ok;
        }
    }

    /// @notice Anyone may settle a Chainlink product. Only ONE round qualifies: the first one updated at or after
    ///         expiry, so the caller cannot choose a favourable price.
    function settleChainlink(bytes32 productId, uint80 roundId) external {
        Product storage p = _products[productId];
        if (!p.exists || p.status != OPEN || p.sourceKind != SRC_CHAINLINK || block.timestamp < p.expiryTs) {
            revert NotSettleable();
        }
        IAggregatorV3 feed = IAggregatorV3(address(uint160(uint256(p.pythFeedId))));
        (, int256 answer,, uint256 updatedAt,) = feed.getRoundData(roundId);
        (,,, uint256 prevUpdatedAt,) = feed.getRoundData(roundId - 1);
        if (answer <= 0 || updatedAt < p.expiryTs || updatedAt - p.expiryTs > CHAINLINK_MAX_LAG) revert BadObservation();
        if (prevUpdatedAt == 0 || prevUpdatedAt >= p.expiryTs) revert BadObservation();
        uint256 px = _to1e8(uint256(answer), -int32(uint32(feed.decimals())));
        _settle(productId, p, px, updatedAt, bytes32(uint256(roundId)));
    }

    function observationDigest(bytes32 productId, uint256 price, uint256 publishTime, bytes32 evidenceHash)
        public
        view
        returns (bytes32)
    {
        return _hashTypedDataV4(keccak256(abi.encode(OBSERVATION_TYPEHASH, productId, price, publishTime, evidenceHash)));
    }

    /// @notice Trusted-operator settlement for attested sources (fares). Signature covers the full observation.
    function settleAttested(bytes32 productId, uint256 price, uint256 publishTime, bytes32 evidenceHash, bytes calldata agentSig)
        external
    {
        Product storage p = _products[productId];
        if (!p.exists || p.status != OPEN || p.sourceKind != SRC_ATTESTED || block.timestamp < p.expiryTs) {
            revert NotSettleable();
        }
        if (price == 0 || evidenceHash == bytes32(0)) revert BadObservation();
        uint256 lag = publishTime > p.expiryTs ? publishTime - p.expiryTs : p.expiryTs - publishTime;
        if (lag > maxLagSecs) revert BadObservation();
        address signer = ECDSA.recover(observationDigest(productId, price, publishTime, evidenceHash), agentSig);
        if (signer != agent) revert BadObservation();
        _settle(productId, p, price, publishTime, evidenceHash);
    }

    function _settle(bytes32 productId, Product storage p, uint256 px, uint256 publishTime, bytes32 ev) internal {
        p.status = SETTLED;
        p.settlementPrice = px;
        p.evidenceHash = ev;
        emit Settled(productId, px, publishTime, ev);
    }

    function _to1e8(uint256 price, int32 expo) internal pure returns (uint256) {
        int256 shift = int256(expo) + 8;
        if (shift >= 0) return price * (10 ** uint256(shift));
        return price / (10 ** uint256(-shift));
    }

    // ───────────────────────── payout ─────────────────────────

    /// @notice §5.5: the single comparison that decides every payout.
    function rungPays(uint8 direction, uint256 settle, uint256 strike) public pure returns (bool) {
        return direction == UP ? settle > strike : settle < strike;
    }

    function rungsPaid(bytes32 productId) public view returns (uint256 n) {
        Product storage p = _products[productId];
        for (uint256 i; i < p.rungCount; ++i) {
            if (rungPays(p.direction, p.settlementPrice, p.strikes[i])) ++n;
        }
    }

    function payoutOf(uint256 positionId) public view returns (uint256) {
        Position storage pos = positions[positionId];
        Product storage p = _products[pos.productId];
        if (p.status != SETTLED) return 0;
        return (pos.reserved * rungsPaid(pos.productId)) / p.rungCount;
    }

    /// @notice Pays the owner. Callable by anyone (so the agent can release stale reserves), funds go to the owner.
    function claim(uint256 positionId) external returns (uint256 payout) {
        Position storage pos = positions[positionId];
        Product storage p = _products[pos.productId];
        if (pos.owner == address(0) || pos.claimed || p.status != SETTLED) revert NotClaimable();
        pos.claimed = true;
        uint256 n = rungsPaid(pos.productId);
        payout = (pos.reserved * n) / p.rungCount;
        reservedCollateral -= pos.reserved;
        if (payout > 0) usd.safeTransfer(pos.owner, payout);
        emit Claimed(positionId, pos.owner, payout, n);
    }

    // ───────────────────────── treasury ─────────────────────────

    function freeBalance() public view returns (uint256) {
        return usd.balanceOf(address(this)) - reservedCollateral;
    }

    function withdrawTreasury(uint256 amount) external onlyAgent {
        if (amount > freeBalance()) revert Insolvent();
        usd.safeTransfer(agent, amount);
        emit TreasuryWithdrawn(agent, amount);
    }

    receive() external payable {}
}
