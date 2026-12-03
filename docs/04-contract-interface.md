# Draft Smart Contract Interface — `P2PEscrow.sol`

This is the Week 1–2 design. It is the contract for Weeks 3–4 development and may change slightly during implementation.

## 1. Design Principles

1. **One contract, many deals.** Deals live in a `mapping(uint256 => Deal)`. This is cheaper than deploying a new contract per deal (a factory) and easier to index.
2. **Pull over push.** When a deal settles, the recipient's internal balance is credited. Tokens move only in `withdraw()`. This isolates external calls and blocks reentrancy- and DoS-by-revert attacks.
3. **Checks-Effects-Interactions (CEI)** in every function, plus OpenZeppelin `ReentrancyGuard` on functions that move funds.
4. **No admin access to funds.** The `owner` can only manage the token allowlist. There is no upgradeability, no `pause` that traps funds, and no `rescue` function.
5. **Every state has an exit.** A time-based escape exists from every non-final state.
6. **Custom errors** instead of revert strings (cheaper gas, and viem decodes them in the UI).

## 2. Data Model

```solidity
enum State { None, Created, Accepted, Delivered, Disputed, Released, Refunded, Cancelled }
enum Resolution { None, Release, Refund }

// Packed into 6 storage slots
struct Deal {
    address buyer;            // slot 0 (20 bytes)
    uint40  deliveryDeadline; //        (5) set in accept(): now + deliveryWindow
    State   state;            //        (1)
    address seller;           // slot 1
    uint40  reviewDeadline;   //        set in markDelivered(): now + reviewWindow
    address arbiter;          // slot 2
    uint40  disputeDeadline;  //        set in raiseDispute(): now + DISPUTE_WINDOW
    address token;            // slot 3   address(0) = native ETH
    uint32  deliveryWindow;   //        seconds
    uint32  reviewWindow;     //        seconds
    uint256 amount;           // slot 4
    bytes32 termsHash;        // slot 5   keccak256 / IPFS CID of off-chain terms
}

uint256 public nextDealId;
mapping(uint256 => Deal) public deals;
mapping(uint256 => mapping(address => Resolution)) public votes;   // dispute votes
mapping(address => mapping(address => uint256)) public balances;   // user => token => withdrawable
mapping(address => bool) public allowedTokens;                     // ERC-20 allowlist (ETH always allowed)

uint32 public constant MIN_WINDOW     = 1 hours;
uint32 public constant MAX_WINDOW     = 90 days;
uint32 public constant DISPUTE_WINDOW = 7 days;
```

## 3. Interface

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IP2PEscrow {
    // State, Resolution and Deal from §2 are declared here in the real file
    // ───────────── Events ─────────────
    event DealCreated(uint256 indexed id, address indexed buyer, address indexed seller,
                      address arbiter, address token, uint256 amount, bytes32 termsHash);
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
    error InvalidState(State expected, State actual);
    error NotAuthorized();
    error InvalidParties();          // zero address, or buyer/seller/arbiter not distinct
    error InvalidAmount();
    error InvalidWindow();
    error TokenNotAllowed();
    error DeadlinePassed();
    error DeadlineNotReached();
    error AlreadyVoted();
    error NothingToWithdraw();
    error UnsupportedToken();        // fee-on-transfer: received != amount
    error EthTransferFailed();

    // ───────────── Buyer ─────────────
    /// Creates and funds a deal in one transaction. For ETH: msg.value == amount.
    /// For ERC-20: requires a prior approve(); checks the balance before and after
    /// to reject fee-on-transfer tokens.
    function createDeal(address seller, address arbiter, address token, uint256 amount,
                        uint32 deliveryWindow, uint32 reviewWindow, bytes32 termsHash)
        external payable returns (uint256 id);
    function cancel(uint256 id) external;          // Created → Cancelled (credit buyer)
    function confirm(uint256 id) external;         // Delivered → Released (credit seller)
    function raiseDispute(uint256 id) external;    // Delivered → Disputed (before reviewDeadline)
    function claimRefund(uint256 id) external;     // Accepted → Refunded (after deliveryDeadline)

    // ───────────── Seller ─────────────
    function accept(uint256 id) external;          // Created → Accepted
    function markDelivered(uint256 id) external;   // Accepted → Delivered (before deliveryDeadline)
    function claimPayment(uint256 id) external;    // Delivered → Released (after reviewDeadline)
    function refundBuyer(uint256 id) external;     // Accepted|Delivered|Disputed → Refunded (voluntary)

    // ───────────── Dispute (buyer, seller, arbiter) ─────────────
    /// Records the caller's vote; executes as soon as 2 of the 3 parties agree.
    function voteResolution(uint256 id, Resolution choice) external;
    /// Anyone can call this after disputeDeadline. Fallback outcome: refund the buyer.
    function resolveTimeout(uint256 id) external;

    // ───────────── Funds ─────────────
    function withdraw(address token) external;     // nonReentrant, pull payment

    // ───────────── Admin (allowlist only) ─────────────
    function setTokenAllowed(address token, bool allowed) external; // onlyOwner

    // ───────────── Views ─────────────
    function getDeal(uint256 id) external view returns (Deal memory);
}
```

## 4. Access-Control Matrix

| Function | Buyer | Seller | Arbiter | Anyone | Owner | Required state | Time condition |
|---|:-:|:-:|:-:|:-:|:-:|---|---|
| `createDeal` | ✅ (caller becomes buyer) | | | | | — | — |
| `cancel` | ✅ | | | | | Created | — |
| `accept` | | ✅ | | | | Created | — |
| `markDelivered` | | ✅ | | | | Accepted | `now ≤ deliveryDeadline` |
| `claimRefund` | ✅ | | | | | Accepted | `now > deliveryDeadline` |
| `confirm` | ✅ | | | | | Delivered | — |
| `raiseDispute` | ✅ | | | | | Delivered | `now ≤ reviewDeadline` |
| `claimPayment` | | ✅ | | | | Delivered | `now > reviewDeadline` |
| `refundBuyer` | | ✅ | | | | Accepted / Delivered / Disputed | — |
| `voteResolution` | ✅ | ✅ | ✅ | | | Disputed | `now ≤ disputeDeadline` |
| `resolveTimeout` | | | | ✅ | | Disputed | `now > disputeDeadline` |
| `withdraw` | | | | ✅ (own balance) | | — | — |
| `setTokenAllowed` | | | | | ✅ | — | — |

Implement these checks as modifiers (`onlyBuyer(id)`, `onlySeller(id)`, `onlyParty(id)`, `inState(id, s)`) so they are reusable and easy to test.

## 5. Security Considerations (Draft for the Report)

| Threat | Where it applies | Mitigation |
|---|---|---|
| Reentrancy | `withdraw`, ERC-20 transfers | Pull payments, CEI (zero the balance *before* transferring), `nonReentrant` |
| Integer overflow/underflow | Balances, deadlines | Solidity ≥ 0.8 has checked arithmetic. `uint40` timestamps last until the year 36812. Use `unchecked` only where it is provably safe (e.g. `nextDealId++`) |
| Access-control flaws | Every state transition | Role modifiers per deal; owner has no access to funds; tests cover every unauthorized caller |
| Invalid state transitions | Lifecycle | `inState` modifier; invariant test: a final state never changes |
| Funds locked forever | Silent counterparty | A time-based exit from every state (`claimRefund`, `claimPayment`, `resolveTimeout`) |
| DoS by reverting recipient | ETH payouts | Pull pattern: one recipient's revert cannot block others |
| Unbounded loops | Listing deals | No on-chain arrays per user; the frontend uses `eth_getLogs` filtered by indexed `buyer` / `seller` |
| Malicious or fee-on-transfer ERC-20 | `createDeal` | Token allowlist, `SafeERC20`, balance-difference check |
| Arbiter collusion | Disputes | The arbiter is chosen jointly (the seller sees them before accepting), can only vote, and cannot receive funds unless also a party, which `InvalidParties` forbids |
| Timestamp manipulation | Deadlines | Validators can shift timestamps only by seconds; windows are hours to days |
| Front-running | `confirm` vs `raiseDispute` | Both are buyer-only, so there is no third-party race. A seller `claimPayment` exactly at the deadline is resolved by the strict `>` / `≤` boundaries |
| Accounting mismatch | Overall | Invariant fuzz test: `contract balance(token) == Σ escrowed amounts + Σ balances[*][token]` |

## 6. Test Plan Preview (Weeks 3–4)

- **Unit:** every function's happy path, plus every revert (wrong caller, wrong state, before and after each deadline).
- **Time:** use `vm.warp` to sit exactly on each deadline boundary (`deadline` vs `deadline + 1`).
- **Fuzz:** random amounts, windows and voting orders.
- **Invariant:** the accounting identity above; final states are absorbing; total ETH in equals total ETH out.
- **Attack mocks:** a reentrant receiver contract and a fee-on-transfer token.
- **Gas:** `forge snapshot` before and after optimizations (storage packing, custom errors, `calldata`).
