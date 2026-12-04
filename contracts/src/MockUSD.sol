// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @notice Play-money USD for Latch on testnet. 6 decimals. Owner-gated mint (faucet) + small public drip.
contract MockUSD is ERC20 {
    address public owner;
    mapping(address => uint256) public lastDrip;
    uint256 public constant DRIP = 500e6;
    uint256 public constant DRIP_COOLDOWN = 1 days;

    constructor() ERC20("Latch Mock USD", "mUSD") {
        owner = msg.sender;
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        require(msg.sender == owner, "not owner");
        _mint(to, amount);
    }

    /// public faucet: 500 mUSD per address per day
    function drip() external {
        require(block.timestamp >= lastDrip[msg.sender] + DRIP_COOLDOWN, "cooldown");
        lastDrip[msg.sender] = block.timestamp;
        _mint(msg.sender, DRIP);
    }

    function setOwner(address o) external {
        require(msg.sender == owner, "not owner");
        owner = o;
    }
}
