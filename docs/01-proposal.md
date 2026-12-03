# Project Proposal — P2P Escrow dApp

**Author:** Tran Dinh Tuong · **Course:** Current Topics in Computer Science · **Duration:** 8 weeks (individual)

## 1. Problem Statement

Two strangers online who want to trade (a freelancer and a client, or a buyer and seller of a second-hand item) face a trust problem: whoever moves first takes the risk. If the buyer pays first, the seller may never deliver. If the seller delivers first, the buyer may never pay.

Today this is solved by trusted intermediaries such as Escrow.com, PayPal Goods & Services, or a marketplace's internal escrow. These intermediaries:

- take custody of the funds and can freeze, delay or reverse them at their own discretion,
- charge percentage-based fees,
- are not available in every country or to every user,
- make dispute decisions that the parties cannot inspect or audit.

## 2. Proposed Solution

A decentralized escrow service in which a **smart contract, not a company, holds the funds**. The release rules are public code. The contract:

1. locks the buyer's payment (ETH or an ERC-20 stablecoin) when a deal is created,
2. releases it to the seller when the buyer confirms delivery, **or automatically** when the buyer's review period ends without complaint,
3. refunds the buyer automatically if the seller fails to deliver before the deadline,
4. settles disputes with a **2-of-3 vote** among buyer, seller and a mutually agreed arbiter. The arbiter can break a tie but can never take the funds.

## 3. Actors

| Actor | Description | Capabilities |
|---|---|---|
| Buyer | Pays for goods or services | Create and fund a deal, cancel before acceptance, confirm delivery, raise a dispute, vote on a resolution, claim a refund after the deadline |
| Seller | Provides goods or services | Accept a deal, mark it delivered, claim payment after the review period, vote on a resolution |
| Arbiter | Neutral third party chosen when the deal is created | Vote on a resolution **only** while a deal is disputed |
| Visitor | Anyone | Read the public status and history of any deal |

## 4. User Stories

| ID | As a… | I want to… | So that… |
|---|---|---|---|
| US1 | Buyer | create a deal that names a seller, an arbiter, an amount, a token and deadlines, and fund it in the same step | the seller can see the money is really locked |
| US2 | Buyer | cancel and be refunded if the seller has not yet accepted | I'm not stuck if the seller never responds |
| US3 | Seller | accept a funded deal | I commit to delivering under these terms |
| US4 | Seller | mark the deal delivered | the buyer's review period starts |
| US5 | Buyer | confirm delivery | the seller is paid immediately |
| US6 | Seller | claim payment once the review period has passed with no dispute | an unresponsive buyer cannot block payment |
| US7 | Buyer | claim a refund if the seller has not delivered by the deadline | an unresponsive seller cannot keep my money locked |
| US8 | Buyer | raise a dispute during the review period | a third party can judge the case |
| US9 | Any party | vote "release to seller" or "refund to buyer" in a dispute | the outcome is decided by 2 of 3 parties |
| US10 | Any user | withdraw the funds credited to me | payouts are safe (pull pattern) |
| US11 | Any user | see all my deals, their states and full event history | I can track every deal transparently |
| US12 | Any user | see live transaction status (pending, confirmed, failed) with readable errors | I know what happened to every action I take |

## 5. Scope

**MVP (required by the brief)**

- A single `P2PEscrow` contract that manages many deals and supports ETH and whitelisted ERC-20 tokens
- The full deal lifecycle with time locks (US1–US10)
- A pull-payment withdrawal pattern, `ReentrancyGuard`, custom errors and events for every state change
- Foundry unit tests and fuzz tests, plus a gas report
- A React frontend: wallet connection, a create-deal form, a "My deals" dashboard, a deal detail page with buttons that change by role, and transaction status toasts
- Deployment to Anvil and Sepolia, with the contract verified on Etherscan

**Stretch goals (only if time allows)**

- An arbiter fee in basis points, paid only when a dispute is resolved
- Split resolutions (for example 70% to the seller and 30% to the buyer)
- Deal terms or evidence stored on IPFS, with only the hash kept on-chain
- An indexer (The Graph) instead of reading event logs directly
- EIP-2612 `permit`, so an ERC-20 deal can be created in one transaction

**Out of scope**

- Verifying physical delivery on-chain (an oracle problem; handled by the arbiter instead)
- KYC/AML, fiat on-ramps, mainnet deployment

## 6. Technology Stack

| Layer | Choice | Reason |
|---|---|---|
| Smart contracts | Solidity ^0.8.24, OpenZeppelin Contracts v5 | Built-in overflow checks; audited `ReentrancyGuard`, `SafeERC20`, `Ownable` |
| Development and testing | Foundry (forge, anvil, cast) | Fast Solidity-native tests, fuzzing, `vm.warp` for time-lock tests, gas snapshots |
| Local network | Anvil | Instant blocks, pre-funded accounts |
| Public testnet | Sepolia, via an Alchemy or Infura RPC | Required by the brief |
| Frontend | React + Vite + TypeScript | A modern framework, as the brief requires |
| Web3 libraries | wagmi v2 + viem, RainbowKit | Typed contract calls, `useWaitForTransactionReceipt` for transaction states |
| Wallet | MetaMask (EIP-1193) | Required by the brief |
| Test token | `MockUSDC` (ERC-20, 6 decimals) | A stablecoin to demo ERC-20 deals on testnet |

## 7. Timeline

| Week | Deliverables |
|---|---|
| 1–2 | This proposal, the justification analysis, the architecture diagrams, a draft contract interface |
| 3–4 | `P2PEscrow.sol` and `MockUSDC.sol`; unit, fuzz and invariant tests (≥ 90% line coverage); gas optimization |
| 5–6 | React UI: wallet connection, create deal, dashboard, deal page, transaction state handling |
| 7 | Sepolia deployment and verification, end-to-end testing with three wallets, bug fixes |
| 8 | README, demo video, final IEEE report (≤ 5 pages) |

## 8. Success Criteria

- Every user story works end-to-end on Sepolia using three separate wallets.
- No path exists by which funds are permanently locked: every non-final state has a time-based exit.
- No party, including the contract owner, can move escrowed funds outside the rules.
- All tests pass, and coverage is at least 90%.
