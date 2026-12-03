// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {P2PEscrow} from "../src/P2PEscrow.sol";
import {MockUSDC} from "../src/MockUSDC.sol";
import {FeeToken} from "./mocks/FeeToken.sol";
import {ReentrantBuyer} from "./mocks/ReentrantBuyer.sol";

contract P2PEscrowTest is Test {
    P2PEscrow escrow;
    MockUSDC usdc;

    address buyer = makeAddr("buyer");
    address seller = makeAddr("seller");
    address arbiter = makeAddr("arbiter");
    address stranger = makeAddr("stranger");

    address constant ETH = address(0);
    uint256 constant AMOUNT = 1 ether;
    uint256 constant USDC_AMOUNT = 100e6; // 100 mUSDC
    uint32 constant DELIVERY = 3 days;
    uint32 constant REVIEW = 2 days;

    function setUp() public {
        escrow = new P2PEscrow();
        usdc = new MockUSDC();
        escrow.setTokenAllowed(address(usdc), true);

        vm.deal(buyer, 10 ether);
        usdc.mint(buyer, 1000e6);
        vm.prank(buyer);
        usdc.approve(address(escrow), type(uint256).max);
    }

    // ───────────── Helpers: bring a deal to a given state ─────────────

    function _created() internal returns (uint256 id) {
        vm.prank(buyer);
        id = escrow.createDeal{value: AMOUNT}(seller, arbiter, ETH, AMOUNT, DELIVERY, REVIEW);
    }

    function _accepted() internal returns (uint256 id) {
        id = _created();
        vm.prank(seller);
        escrow.accept(id);
    }

    function _delivered() internal returns (uint256 id) {
        id = _accepted();
        vm.prank(seller);
        escrow.markDelivered(id);
    }

    function _disputed() internal returns (uint256 id) {
        id = _delivered();
        vm.prank(buyer);
        escrow.raiseDispute(id);
    }

    function _state(uint256 id) internal view returns (P2PEscrow.State) {
        return escrow.getDeal(id).state;
    }

    function _expectInvalidState(P2PEscrow.State actual) internal {
        vm.expectRevert(abi.encodeWithSelector(P2PEscrow.InvalidState.selector, actual));
    }

    // ───────────── createDeal ─────────────

    function test_CreateDeal_ETH() public {
        uint256 id = _created();

        P2PEscrow.Deal memory d = escrow.getDeal(id);
        assertEq(d.buyer, buyer);
        assertEq(d.seller, seller);
        assertEq(d.arbiter, arbiter);
        assertEq(d.token, ETH);
        assertEq(d.amount, AMOUNT);
        assertEq(uint8(d.state), uint8(P2PEscrow.State.Created));
        assertEq(address(escrow).balance, AMOUNT);
        assertEq(escrow.nextDealId(), 1);
    }

    function test_CreateDeal_ERC20() public {
        vm.prank(buyer);
        uint256 id = escrow.createDeal(seller, arbiter, address(usdc), USDC_AMOUNT, DELIVERY, REVIEW);

        assertEq(escrow.getDeal(id).amount, USDC_AMOUNT);
        assertEq(usdc.balanceOf(address(escrow)), USDC_AMOUNT);
    }

    function test_CreateDeal_EmitsEvent() public {
        vm.expectEmit();
        emit P2PEscrow.DealCreated(0, buyer, seller, arbiter, ETH, AMOUNT);
        _created();
    }

    function test_CreateDeal_RevertIf_PartiesNotDistinct() public {
        vm.startPrank(buyer);
        vm.expectRevert(P2PEscrow.InvalidParties.selector);
        escrow.createDeal{value: AMOUNT}(buyer, arbiter, ETH, AMOUNT, DELIVERY, REVIEW);

        vm.expectRevert(P2PEscrow.InvalidParties.selector);
        escrow.createDeal{value: AMOUNT}(seller, seller, ETH, AMOUNT, DELIVERY, REVIEW);

        vm.expectRevert(P2PEscrow.InvalidParties.selector);
        escrow.createDeal{value: AMOUNT}(seller, address(0), ETH, AMOUNT, DELIVERY, REVIEW);
    }

    function test_CreateDeal_RevertIf_WrongEthValue() public {
        vm.prank(buyer);
        vm.expectRevert(P2PEscrow.InvalidAmount.selector);
        escrow.createDeal{value: AMOUNT - 1}(seller, arbiter, ETH, AMOUNT, DELIVERY, REVIEW);
    }

    function test_CreateDeal_RevertIf_ZeroAmount() public {
        vm.prank(buyer);
        vm.expectRevert(P2PEscrow.InvalidAmount.selector);
        escrow.createDeal(seller, arbiter, ETH, 0, DELIVERY, REVIEW);
    }

    function test_CreateDeal_RevertIf_EthSentWithToken() public {
        vm.prank(buyer);
        vm.expectRevert(P2PEscrow.InvalidAmount.selector);
        escrow.createDeal{value: 1}(seller, arbiter, address(usdc), USDC_AMOUNT, DELIVERY, REVIEW);
    }

    function test_CreateDeal_RevertIf_WindowOutOfRange() public {
        vm.startPrank(buyer);
        vm.expectRevert(P2PEscrow.InvalidWindow.selector);
        escrow.createDeal{value: AMOUNT}(seller, arbiter, ETH, AMOUNT, 1 minutes, REVIEW);

        vm.expectRevert(P2PEscrow.InvalidWindow.selector);
        escrow.createDeal{value: AMOUNT}(seller, arbiter, ETH, AMOUNT, DELIVERY, 91 days);
    }

    function test_CreateDeal_RevertIf_TokenNotAllowed() public {
        MockUSDC other = new MockUSDC();
        vm.prank(buyer);
        vm.expectRevert(P2PEscrow.TokenNotAllowed.selector);
        escrow.createDeal(seller, arbiter, address(other), USDC_AMOUNT, DELIVERY, REVIEW);
    }

    function test_CreateDeal_RevertIf_FeeOnTransferToken() public {
        FeeToken fee = new FeeToken();
        escrow.setTokenAllowed(address(fee), true);
        fee.mint(buyer, 1000);

        vm.startPrank(buyer);
        fee.approve(address(escrow), 1000);
        vm.expectRevert(P2PEscrow.UnsupportedToken.selector);
        escrow.createDeal(seller, arbiter, address(fee), 1000, DELIVERY, REVIEW);
    }

    // ───────────── cancel ─────────────

    function test_Cancel_RefundsBuyer() public {
        uint256 id = _created();
        vm.prank(buyer);
        escrow.cancel(id);

        assertEq(uint8(_state(id)), uint8(P2PEscrow.State.Cancelled));
        assertEq(escrow.balances(buyer, ETH), AMOUNT);
    }

    function test_Cancel_RevertIf_NotBuyer() public {
        uint256 id = _created();
        vm.prank(seller);
        vm.expectRevert(P2PEscrow.NotAuthorized.selector);
        escrow.cancel(id);
    }

    function test_Cancel_RevertIf_AlreadyAccepted() public {
        uint256 id = _accepted();
        vm.prank(buyer);
        _expectInvalidState(P2PEscrow.State.Accepted);
        escrow.cancel(id);
    }

    // ───────────── accept / markDelivered ─────────────

    function test_Accept_SetsDeliveryDeadline() public {
        uint256 id = _accepted();
        assertEq(uint8(_state(id)), uint8(P2PEscrow.State.Accepted));
        assertEq(escrow.getDeal(id).deliveryDeadline, block.timestamp + DELIVERY);
    }

    function test_Accept_RevertIf_NotSeller() public {
        uint256 id = _created();
        vm.prank(stranger);
        vm.expectRevert(P2PEscrow.NotAuthorized.selector);
        escrow.accept(id);
    }

    function test_MarkDelivered_SetsReviewDeadline() public {
        uint256 id = _delivered();
        assertEq(uint8(_state(id)), uint8(P2PEscrow.State.Delivered));
        assertEq(escrow.getDeal(id).reviewDeadline, block.timestamp + REVIEW);
    }

    function test_MarkDelivered_RevertIf_AfterDeadline() public {
        uint256 id = _accepted();
        vm.warp(block.timestamp + DELIVERY + 1);
        vm.prank(seller);
        vm.expectRevert(P2PEscrow.DeadlinePassed.selector);
        escrow.markDelivered(id);
    }

    function test_MarkDelivered_WorksExactlyAtDeadline() public {
        uint256 id = _accepted();
        vm.warp(block.timestamp + DELIVERY);
        vm.prank(seller);
        escrow.markDelivered(id);
        assertEq(uint8(_state(id)), uint8(P2PEscrow.State.Delivered));
    }

    // ───────────── Happy path: confirm and withdraw ─────────────

    function test_Confirm_PaysSeller_ETH() public {
        uint256 id = _delivered();
        vm.prank(buyer);
        escrow.confirm(id);

        assertEq(uint8(_state(id)), uint8(P2PEscrow.State.Released));
        assertEq(escrow.balances(seller, ETH), AMOUNT);

        vm.prank(seller);
        escrow.withdraw(ETH);
        assertEq(seller.balance, AMOUNT);
        assertEq(address(escrow).balance, 0);
        assertEq(escrow.balances(seller, ETH), 0);
    }

    function test_Confirm_PaysSeller_ERC20() public {
        vm.prank(buyer);
        uint256 id = escrow.createDeal(seller, arbiter, address(usdc), USDC_AMOUNT, DELIVERY, REVIEW);
        vm.startPrank(seller);
        escrow.accept(id);
        escrow.markDelivered(id);
        vm.stopPrank();
        vm.prank(buyer);
        escrow.confirm(id);

        vm.prank(seller);
        escrow.withdraw(address(usdc));
        assertEq(usdc.balanceOf(seller), USDC_AMOUNT);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_Confirm_RevertIf_NotBuyer() public {
        uint256 id = _delivered();
        vm.prank(seller);
        vm.expectRevert(P2PEscrow.NotAuthorized.selector);
        escrow.confirm(id);
    }

    function test_Confirm_RevertIf_NotDelivered() public {
        uint256 id = _accepted();
        vm.prank(buyer);
        _expectInvalidState(P2PEscrow.State.Accepted);
        escrow.confirm(id);
    }

    // ───────────── Time locks ─────────────

    function test_ClaimPayment_AfterReviewPeriod() public {
        uint256 id = _delivered();
        vm.warp(block.timestamp + REVIEW + 1);
        vm.prank(seller);
        escrow.claimPayment(id);

        assertEq(uint8(_state(id)), uint8(P2PEscrow.State.Released));
        assertEq(escrow.balances(seller, ETH), AMOUNT);
    }

    function test_ClaimPayment_RevertIf_TooEarly() public {
        uint256 id = _delivered();
        vm.warp(block.timestamp + REVIEW); // exactly at the deadline is still too early
        vm.prank(seller);
        vm.expectRevert(P2PEscrow.DeadlineNotReached.selector);
        escrow.claimPayment(id);
    }

    function test_ClaimRefund_AfterDeliveryDeadline() public {
        uint256 id = _accepted();
        vm.warp(block.timestamp + DELIVERY + 1);
        vm.prank(buyer);
        escrow.claimRefund(id);

        assertEq(uint8(_state(id)), uint8(P2PEscrow.State.Refunded));
        assertEq(escrow.balances(buyer, ETH), AMOUNT);
    }

    function test_ClaimRefund_RevertIf_TooEarly() public {
        uint256 id = _accepted();
        vm.prank(buyer);
        vm.expectRevert(P2PEscrow.DeadlineNotReached.selector);
        escrow.claimRefund(id);
    }

    function test_RefundBuyer_BySeller() public {
        uint256 id = _delivered();
        vm.prank(seller);
        escrow.refundBuyer(id);

        assertEq(uint8(_state(id)), uint8(P2PEscrow.State.Refunded));
        assertEq(escrow.balances(buyer, ETH), AMOUNT);
    }

    function test_RefundBuyer_RevertIf_NotAcceptedYet() public {
        uint256 id = _created();
        vm.prank(seller);
        _expectInvalidState(P2PEscrow.State.Created);
        escrow.refundBuyer(id);
    }

    // ───────────── Disputes ─────────────

    function test_RaiseDispute_SetsDisputeDeadline() public {
        uint256 id = _disputed();
        assertEq(uint8(_state(id)), uint8(P2PEscrow.State.Disputed));
        assertEq(escrow.getDeal(id).disputeDeadline, block.timestamp + escrow.DISPUTE_WINDOW());
    }

    function test_RaiseDispute_RevertIf_AfterReviewPeriod() public {
        uint256 id = _delivered();
        vm.warp(block.timestamp + REVIEW + 1);
        vm.prank(buyer);
        vm.expectRevert(P2PEscrow.DeadlinePassed.selector);
        escrow.raiseDispute(id);
    }

    function test_Vote_TwoForRefund_RefundsBuyer() public {
        uint256 id = _disputed();
        vm.prank(seller);
        escrow.voteResolution(id, P2PEscrow.Resolution.Release);
        vm.prank(buyer);
        escrow.voteResolution(id, P2PEscrow.Resolution.Refund);
        assertEq(uint8(_state(id)), uint8(P2PEscrow.State.Disputed)); // 1 vs 1, still open

        vm.prank(arbiter);
        escrow.voteResolution(id, P2PEscrow.Resolution.Refund);

        assertEq(uint8(_state(id)), uint8(P2PEscrow.State.Refunded));
        assertEq(escrow.balances(buyer, ETH), AMOUNT);
        assertEq(escrow.balances(seller, ETH), 0);
    }

    function test_Vote_TwoForRelease_PaysSeller() public {
        uint256 id = _disputed();
        vm.prank(seller);
        escrow.voteResolution(id, P2PEscrow.Resolution.Release);
        vm.prank(arbiter);
        escrow.voteResolution(id, P2PEscrow.Resolution.Release);

        assertEq(uint8(_state(id)), uint8(P2PEscrow.State.Released));
        assertEq(escrow.balances(seller, ETH), AMOUNT);
    }

    function test_Vote_RevertIf_Stranger() public {
        uint256 id = _disputed();
        vm.prank(stranger);
        vm.expectRevert(P2PEscrow.NotAuthorized.selector);
        escrow.voteResolution(id, P2PEscrow.Resolution.Release);
    }

    function test_Vote_RevertIf_VotingTwice() public {
        uint256 id = _disputed();
        vm.startPrank(arbiter);
        escrow.voteResolution(id, P2PEscrow.Resolution.Release);
        vm.expectRevert(P2PEscrow.AlreadyVoted.selector);
        escrow.voteResolution(id, P2PEscrow.Resolution.Refund);
    }

    function test_Vote_RevertIf_ChoiceIsNone() public {
        uint256 id = _disputed();
        vm.prank(arbiter);
        vm.expectRevert(P2PEscrow.InvalidChoice.selector);
        escrow.voteResolution(id, P2PEscrow.Resolution.None);
    }

    function test_Vote_RevertIf_NotDisputed() public {
        uint256 id = _delivered();
        vm.prank(arbiter);
        _expectInvalidState(P2PEscrow.State.Delivered);
        escrow.voteResolution(id, P2PEscrow.Resolution.Release);
    }

    function test_Vote_RevertIf_AfterDisputeDeadline() public {
        uint256 id = _disputed();
        vm.warp(block.timestamp + escrow.DISPUTE_WINDOW() + 1);
        vm.prank(arbiter);
        vm.expectRevert(P2PEscrow.DeadlinePassed.selector);
        escrow.voteResolution(id, P2PEscrow.Resolution.Release);
    }

    function test_ResolveTimeout_RefundsBuyer() public {
        uint256 id = _disputed();
        vm.warp(block.timestamp + escrow.DISPUTE_WINDOW() + 1);
        vm.prank(stranger); // anyone can close a timed-out dispute
        escrow.resolveTimeout(id);

        assertEq(uint8(_state(id)), uint8(P2PEscrow.State.Refunded));
        assertEq(escrow.balances(buyer, ETH), AMOUNT);
    }

    function test_ResolveTimeout_RevertIf_TooEarly() public {
        uint256 id = _disputed();
        vm.expectRevert(P2PEscrow.DeadlineNotReached.selector);
        escrow.resolveTimeout(id);
    }

    // ───────────── withdraw and security ─────────────

    function test_Withdraw_RevertIf_NothingToWithdraw() public {
        vm.prank(stranger);
        vm.expectRevert(P2PEscrow.NothingToWithdraw.selector);
        escrow.withdraw(ETH);
    }

    function test_FinishedDeal_CannotBeChanged() public {
        uint256 id = _delivered();
        vm.prank(buyer);
        escrow.confirm(id);

        vm.prank(buyer);
        _expectInvalidState(P2PEscrow.State.Released);
        escrow.raiseDispute(id);

        vm.prank(seller);
        _expectInvalidState(P2PEscrow.State.Released);
        escrow.refundBuyer(id);
    }

    function test_Reentrancy_AttackFails() public {
        // An honest deal puts 1 ETH in the contract for the attacker to try to steal.
        _created();

        ReentrantBuyer attacker = new ReentrantBuyer(escrow);
        attacker.createAndCancel{value: 1 ether}(seller, arbiter);
        assertEq(address(escrow).balance, 2 ether);

        // The re-entrant call is blocked, so the whole withdrawal reverts.
        vm.expectRevert(P2PEscrow.EthTransferFailed.selector);
        attacker.attack();
        assertEq(address(escrow).balance, 2 ether);
    }

    function test_SetTokenAllowed_RevertIf_NotOwner() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        escrow.setTokenAllowed(address(usdc), false);
    }

    // ───────────── Fuzz tests (random inputs) ─────────────

    /// Whatever the amount, the seller receives exactly what the buyer locked.
    function testFuzz_HappyPath_AnyAmount(uint256 amount) public {
        amount = bound(amount, 1, 1_000_000 ether);
        vm.deal(buyer, amount);

        vm.prank(buyer);
        uint256 id = escrow.createDeal{value: amount}(seller, arbiter, ETH, amount, DELIVERY, REVIEW);
        vm.startPrank(seller);
        escrow.accept(id);
        escrow.markDelivered(id);
        vm.stopPrank();
        vm.prank(buyer);
        escrow.confirm(id);
        vm.prank(seller);
        escrow.withdraw(ETH);

        assertEq(seller.balance, amount);
        assertEq(address(escrow).balance, 0);
    }

    /// Whatever the delivery window, the buyer can refund only after it has passed.
    function testFuzz_ClaimRefund_OnlyAfterDeadline(uint32 window, uint32 waited) public {
        window = uint32(bound(window, escrow.MIN_WINDOW(), escrow.MAX_WINDOW()));
        waited = uint32(bound(waited, 0, 200 days));

        vm.prank(buyer);
        uint256 id = escrow.createDeal{value: AMOUNT}(seller, arbiter, ETH, AMOUNT, window, REVIEW);
        vm.prank(seller);
        escrow.accept(id);

        vm.warp(block.timestamp + waited);
        vm.prank(buyer);
        if (waited <= window) {
            vm.expectRevert(P2PEscrow.DeadlineNotReached.selector);
            escrow.claimRefund(id);
        } else {
            escrow.claimRefund(id);
            assertEq(escrow.balances(buyer, ETH), AMOUNT);
        }
    }
}
