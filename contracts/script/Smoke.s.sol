// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {P2PEscrow} from "../src/P2PEscrow.sol";
import {MockUSDC} from "../src/MockUSDC.sol";

/// @notice Smoke test of a LIVE local deployment (not the unit tests):
///         one happy path in ETH and one dispute path in mUSDC, with real transactions.
/// Run (Anvil running, contracts deployed):
///   forge script script/Smoke.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
/// Optional: ESCROW=0x... USDC=0x... if your addresses differ from Anvil's first deployment.
contract Smoke is Script {
    // Anvil's public test keys (accounts 1, 2, 3). Never use them on a real network.
    uint256 constant BUYER_KEY = 0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d;
    uint256 constant SELLER_KEY = 0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a;
    uint256 constant ARBITER_KEY = 0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6;

    function run() external {
        require(block.chainid == 31337, "Smoke test is for Anvil only");
        P2PEscrow escrow = P2PEscrow(vm.envOr("ESCROW", address(0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512)));
        MockUSDC usdc = MockUSDC(vm.envOr("USDC", address(0x5FbDB2315678afecb367f032d93F642f64180aa3)));
        address buyer = vm.addr(BUYER_KEY);
        address seller = vm.addr(SELLER_KEY);
        address arbiter = vm.addr(ARBITER_KEY);
        require(escrow.allowedTokens(address(usdc)), "mUSDC is not allowed: wrong addresses?");

        // ── Happy path (ETH): create → accept → deliver → confirm → withdraw ──
        vm.broadcast(BUYER_KEY);
        uint256 id = escrow.createDeal{value: 0.1 ether}(seller, arbiter, address(0), 0.1 ether, 1 days, 1 days);
        vm.broadcast(SELLER_KEY);
        escrow.accept(id);
        vm.broadcast(SELLER_KEY);
        escrow.markDelivered(id);
        vm.broadcast(BUYER_KEY);
        escrow.confirm(id);
        require(escrow.getDeal(id).state == P2PEscrow.State.Released, "happy path: not released");
        vm.broadcast(SELLER_KEY);
        escrow.withdraw(address(0));
        console.log("Happy path OK, deal", id);

        // ── Dispute path (mUSDC): mint → approve → create → ... → 2 refund votes ──
        uint256 amount = 100e6;
        vm.startBroadcast(BUYER_KEY);
        usdc.mint(buyer, amount);
        usdc.approve(address(escrow), amount);
        id = escrow.createDeal(seller, arbiter, address(usdc), amount, 1 days, 1 days);
        vm.stopBroadcast();
        vm.startBroadcast(SELLER_KEY);
        escrow.accept(id);
        escrow.markDelivered(id);
        vm.stopBroadcast();
        vm.startBroadcast(BUYER_KEY);
        escrow.raiseDispute(id);
        escrow.voteResolution(id, P2PEscrow.Resolution.Refund);
        vm.stopBroadcast();
        vm.broadcast(ARBITER_KEY);
        escrow.voteResolution(id, P2PEscrow.Resolution.Refund);
        require(escrow.getDeal(id).state == P2PEscrow.State.Refunded, "dispute path: not refunded");
        uint256 before = usdc.balanceOf(buyer);
        vm.broadcast(BUYER_KEY);
        escrow.withdraw(address(usdc));
        require(usdc.balanceOf(buyer) >= before + amount, "dispute path: withdraw failed");
        console.log("Dispute path OK, deal", id);
    }
}
