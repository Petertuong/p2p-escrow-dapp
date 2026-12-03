// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title P2PEscrow
/// @notice Holds a buyer's payment until the deal is finished.
///         - The seller is paid when the buyer confirms, or after the review period.
///         - The buyer is refunded if the seller misses the delivery deadline.
///         - Disputes are settled by a 2-of-3 vote (buyer, seller, arbiter).
/// @dev Payouts use the "pull" pattern: settling a deal only credits a balance,
///      and the user calls withdraw() to receive the money.
contract P2PEscrow is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ───────────── Types ─────────────

    enum State {
        None, // deal does not exist
        Created, // funded by the buyer, waiting for the seller
        Accepted, // seller committed to deliver
        Delivered, // seller says it is delivered, buyer is reviewing
        Disputed, // buyer complained, waiting for votes
        Released, // final: seller was paid
        Refunded, // final: buyer was refunded
        Cancelled // final: buyer cancelled before acceptance
    }

    enum Resolution {
        None,
        Release, // pay the seller
        Refund // refund the buyer
    }

    /// @dev Fields are ordered so that small values share a storage slot with
    ///      an address (gas optimization): 5 slots instead of 11.
    struct Deal {
        address buyer; // slot 0
        uint40 deliveryDeadline; // slot 0
        State state; // slot 0
        address seller; // slot 1
        uint40 reviewDeadline; // slot 1
        address arbiter; // slot 2
        uint40 disputeDeadline; // slot 2
        address token; // slot 3 (address(0) means ETH)
        uint32 deliveryWindow; // slot 3 (seconds)
        uint32 reviewWindow; // slot 3 (seconds)
        uint256 amount; // slot 4
    }

    // ───────────── Storage ─────────────

    uint32 public constant MIN_WINDOW = 1 hours;
    uint32 public constant MAX_WINDOW = 90 days;
    uint32 public constant DISPUTE_WINDOW = 7 days;

    uint256 public nextDealId;
    mapping(uint256 id => Deal) private deals;
    mapping(uint256 id => mapping(address voter => Resolution)) public votes;
    mapping(address user => mapping(address token => uint256)) public balances;
    mapping(address token => bool) public allowedTokens;

    // ───────────── Events ─────────────

    event DealCreated(
        uint256 indexed id,
        address indexed buyer,
        address indexed seller,
        address arbiter,
        address token,
        uint256 amount
    );
    event DealAccepted(uint256 indexed id, uint40 deliveryDeadline);
    event DealCancelled(uint256 indexed id);
    event DeliveryMarked(uint256 indexed id, uint40 reviewDeadline);
    event DisputeRaised(uint256 indexed id, uint40 disputeDeadline);
    event ResolutionVoted(uint256 indexed id, address indexed voter, Resolution choice);
    event DealReleased(uint256 indexed id, address indexed seller, uint256 amount);
    event DealRefunded(uint256 indexed id, address indexed buyer, uint256 amount);
    event Withdrawn(address indexed user, address indexed token, uint256 amount);
    event TokenAllowed(address indexed token, bool allowed);

    // ───────────── Errors ─────────────

    error InvalidState(State actual);
    error NotAuthorized();
    error InvalidParties();
    error InvalidAmount();
    error InvalidWindow();
    error InvalidChoice();
    error TokenNotAllowed();
    error UnsupportedToken();
    error DeadlinePassed();
    error DeadlineNotReached();
    error AlreadyVoted();
    error NothingToWithdraw();
    error EthTransferFailed();

    // ───────────── Modifiers ─────────────

    modifier onlyBuyer(uint256 id) {
        if (msg.sender != deals[id].buyer) revert NotAuthorized();
        _;
    }

    modifier onlySeller(uint256 id) {
        if (msg.sender != deals[id].seller) revert NotAuthorized();
        _;
    }

    modifier inState(uint256 id, State expected) {
        if (deals[id].state != expected) revert InvalidState(deals[id].state);
        _;
    }

    constructor() Ownable(msg.sender) {}

    // ───────────── Buyer ─────────────

    /// @notice Create a deal and lock the payment in one transaction.
    /// @param token address(0) for ETH, otherwise an allowed ERC-20 token
    ///        (the buyer must approve this contract first).
    function createDeal(
        address seller,
        address arbiter,
        address token,
        uint256 amount,
        uint32 deliveryWindow,
        uint32 reviewWindow
    ) external payable nonReentrant returns (uint256 id) {
        // Buyer, seller and arbiter must be three different, real addresses.
        if (
            seller == address(0) || arbiter == address(0) || seller == msg.sender || arbiter == msg.sender
                || seller == arbiter
        ) revert InvalidParties();
        if (amount == 0) revert InvalidAmount();
        if (
            deliveryWindow < MIN_WINDOW || deliveryWindow > MAX_WINDOW || reviewWindow < MIN_WINDOW
                || reviewWindow > MAX_WINDOW
        ) revert InvalidWindow();

        id = nextDealId++;
        Deal storage d = deals[id];
        d.buyer = msg.sender;
        d.seller = seller;
        d.arbiter = arbiter;
        d.token = token;
        d.amount = amount;
        d.deliveryWindow = deliveryWindow;
        d.reviewWindow = reviewWindow;
        d.state = State.Created;

        if (token == address(0)) {
            if (msg.value != amount) revert InvalidAmount();
        } else {
            if (msg.value != 0) revert InvalidAmount();
            if (!allowedTokens[token]) revert TokenNotAllowed();
            // Reject tokens that take a fee on transfer: we must receive the full amount.
            uint256 balanceBefore = IERC20(token).balanceOf(address(this));
            IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
            if (IERC20(token).balanceOf(address(this)) - balanceBefore != amount) revert UnsupportedToken();
        }

        emit DealCreated(id, msg.sender, seller, arbiter, token, amount);
    }

    /// @notice Cancel a deal the seller has not accepted yet.
    function cancel(uint256 id) external onlyBuyer(id) inState(id, State.Created) {
        Deal storage d = deals[id];
        d.state = State.Cancelled;
        balances[d.buyer][d.token] += d.amount;
        emit DealCancelled(id);
    }

    /// @notice Confirm the delivery and pay the seller.
    function confirm(uint256 id) external onlyBuyer(id) inState(id, State.Delivered) {
        _release(id);
    }

    /// @notice Complain about the delivery during the review period.
    function raiseDispute(uint256 id) external onlyBuyer(id) inState(id, State.Delivered) {
        Deal storage d = deals[id];
        if (block.timestamp > d.reviewDeadline) revert DeadlinePassed();
        d.state = State.Disputed;
        d.disputeDeadline = uint40(block.timestamp) + DISPUTE_WINDOW;
        emit DisputeRaised(id, d.disputeDeadline);
    }

    /// @notice Take the money back if the seller missed the delivery deadline.
    function claimRefund(uint256 id) external onlyBuyer(id) inState(id, State.Accepted) {
        if (block.timestamp <= deals[id].deliveryDeadline) revert DeadlineNotReached();
        _refund(id);
    }

    // ───────────── Seller ─────────────

    /// @notice Accept a funded deal. The delivery countdown starts now.
    function accept(uint256 id) external onlySeller(id) inState(id, State.Created) {
        Deal storage d = deals[id];
        d.state = State.Accepted;
        d.deliveryDeadline = uint40(block.timestamp) + d.deliveryWindow;
        emit DealAccepted(id, d.deliveryDeadline);
    }

    /// @notice Mark the deal as delivered. The buyer's review countdown starts now.
    function markDelivered(uint256 id) external onlySeller(id) inState(id, State.Accepted) {
        Deal storage d = deals[id];
        if (block.timestamp > d.deliveryDeadline) revert DeadlinePassed();
        d.state = State.Delivered;
        d.reviewDeadline = uint40(block.timestamp) + d.reviewWindow;
        emit DeliveryMarked(id, d.reviewDeadline);
    }

    /// @notice Get paid if the buyer stayed silent for the whole review period.
    function claimPayment(uint256 id) external onlySeller(id) inState(id, State.Delivered) {
        if (block.timestamp <= deals[id].reviewDeadline) revert DeadlineNotReached();
        _release(id);
    }

    /// @notice The seller can give up and refund the buyer at any time before the deal ends.
    function refundBuyer(uint256 id) external onlySeller(id) {
        State s = deals[id].state;
        if (s != State.Accepted && s != State.Delivered && s != State.Disputed) revert InvalidState(s);
        _refund(id);
    }

    // ───────────── Dispute ─────────────

    /// @notice Buyer, seller and arbiter each get one vote.
    ///         The deal is settled as soon as two of them agree.
    function voteResolution(uint256 id, Resolution choice) external inState(id, State.Disputed) {
        Deal storage d = deals[id];
        if (msg.sender != d.buyer && msg.sender != d.seller && msg.sender != d.arbiter) revert NotAuthorized();
        if (block.timestamp > d.disputeDeadline) revert DeadlinePassed();
        if (choice == Resolution.None) revert InvalidChoice();
        if (votes[id][msg.sender] != Resolution.None) revert AlreadyVoted();

        votes[id][msg.sender] = choice;
        emit ResolutionVoted(id, msg.sender, choice);

        uint256 agree = 0;
        if (votes[id][d.buyer] == choice) agree++;
        if (votes[id][d.seller] == choice) agree++;
        if (votes[id][d.arbiter] == choice) agree++;

        if (agree >= 2) {
            if (choice == Resolution.Release) _release(id);
            else _refund(id);
        }
    }

    /// @notice If nobody reached 2 votes before the dispute deadline, anyone
    ///         can close the dispute. The buyer is refunded by default.
    function resolveTimeout(uint256 id) external inState(id, State.Disputed) {
        if (block.timestamp <= deals[id].disputeDeadline) revert DeadlineNotReached();
        _refund(id);
    }

    // ───────────── Funds ─────────────

    /// @notice Withdraw everything this contract owes you in one token.
    /// @dev Checks-Effects-Interactions: the balance is set to zero before the transfer.
    function withdraw(address token) external nonReentrant {
        uint256 amount = balances[msg.sender][token];
        if (amount == 0) revert NothingToWithdraw();
        balances[msg.sender][token] = 0;
        emit Withdrawn(msg.sender, token, amount);

        if (token == address(0)) {
            (bool ok,) = msg.sender.call{value: amount}("");
            if (!ok) revert EthTransferFailed();
        } else {
            IERC20(token).safeTransfer(msg.sender, amount);
        }
    }

    // ───────────── Admin ─────────────

    /// @notice The owner can only manage the token list. It has no access to funds.
    function setTokenAllowed(address token, bool allowed) external onlyOwner {
        allowedTokens[token] = allowed;
        emit TokenAllowed(token, allowed);
    }

    // ───────────── Views ─────────────

    function getDeal(uint256 id) external view returns (Deal memory) {
        return deals[id];
    }

    // ───────────── Internal ─────────────

    function _release(uint256 id) internal {
        Deal storage d = deals[id];
        d.state = State.Released;
        balances[d.seller][d.token] += d.amount;
        emit DealReleased(id, d.seller, d.amount);
    }

    function _refund(uint256 id) internal {
        Deal storage d = deals[id];
        d.state = State.Refunded;
        balances[d.buyer][d.token] += d.amount;
        emit DealRefunded(id, d.buyer, d.amount);
    }
}
