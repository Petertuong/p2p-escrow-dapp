// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title MockUSDC
/// @notice A test stablecoin for local and testnet demos. Anyone can mint.
contract MockUSDC is ERC20 {
    constructor() ERC20("Mock USDC", "mUSDC") {}

    /// @notice Real USDC uses 6 decimals, so we do the same.
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @notice Free faucet: mint test tokens to any address.
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
