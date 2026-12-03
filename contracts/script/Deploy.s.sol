// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {P2PEscrow} from "../src/P2PEscrow.sol";
import {MockUSDC} from "../src/MockUSDC.sol";

/// @notice Deploys MockUSDC and P2PEscrow, then allows MockUSDC as a payment token.
/// Local:  forge script script/Deploy.s.sol --rpc-url http://localhost:8545 --broadcast --private-key <anvil key>
contract Deploy is Script {
    function run() external {
        vm.startBroadcast();

        MockUSDC usdc = new MockUSDC();
        P2PEscrow escrow = new P2PEscrow();
        escrow.setTokenAllowed(address(usdc), true);

        vm.stopBroadcast();

        console.log("MockUSDC :", address(usdc));
        console.log("P2PEscrow:", address(escrow));
    }
}
