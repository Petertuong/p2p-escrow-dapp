# Final Requirements Check (D3)

Checked on 2026-12-03 against `Web3.docx` (requirements R1–R14) and our own proposal (user stories US1–US12).

## Brief requirements

| # | Requirement | Status | Evidence |
|---|---|---|---|
| R1 | Frontend with a modern framework | ✅ | React 19 + Vite + TypeScript (`frontend/`) |
| R2 | Web3 library connecting MetaMask | ✅ | wagmi 3 + viem, `injected()` connector (`src/config.ts`); MetaMask pass in `e2e-checklist.md` (A1, A2) |
| R3 | Transaction states: pending, success, failure | ✅ | `src/hooks/useTx.ts` + toasts; checklist C1 (UI + MetaMask) |
| R4 | Error handling for user actions | ✅ | `src/lib/errors.ts` (13 custom errors, plus wallet errors); checklist C2, C3, C5 |
| R5 | Contract integration via viem | ✅ | Generated ABIs (`src/contracts.ts`); reads via wagmi, writes via simulate, write, wait |
| R6 | Local deployment | ✅ | `Deploy.s.sol` on Anvil; `Smoke.s.sol` passes |
| R7 | Sepolia deployment | ✅ | P2PEscrow `0x46E94f8E391291A0A9131D1B9B16c7bA96a67929` and MockUSDC `0x37Cf02eeEB06BdbFA5691a9FE05415ea9009c81E`, both verified on Etherscan and Sourcify |
| R8 | End-to-end testing and bug fixing | ✅ | 45 Foundry tests; 8 unit and 10 integration tests (local and Sepolia fork); scripted UI run; MetaMask pass; live Sepolia flow in the demo; bugs logged in `e2e-checklist.md` |
| R9 | Source code repository | ◐ | Local git repo with pinned submodules; a fresh clone is verified. **Push to GitHub pending** (needs repo name, visibility and the author's OK) |
| R10 | README documentation | ✅ | `README.md`, `contracts/README.md`, `frontend/README.md` |
| R11 | Report ≤ 5 pages, IEEE format | ✅ | `report/report.pdf`: 4 pages, IEEEtran conference class |
| R12 | Blockchain necessity vs DB + REST | ✅ | Report §II + Table I |
| R13 | Architecture diagram (frontend, provider, RPC node, contracts) | ✅ | Report Fig. 1 (plus the state machine in Fig. 2) |
| R14 | Security: reentrancy, overflow, access control | ✅ | Report §V + Table II, each with a test as evidence |

## Proposal user stories

| Story | Status | Where it's verified |
|---|---|---|
| US1 create and fund a deal (ETH / mUSDC) | ✅ | checklist B2, B3 |
| US2 cancel before acceptance | ✅ | B4 |
| US3 accept | ✅ | B5 |
| US4 mark delivered | ✅ | B6 |
| US5 confirm | ✅ | B7 |
| US6 claim payment after review | ✅ | B12 |
| US7 claim refund after missed delivery | ✅ | B11 |
| US8 raise dispute | ✅ | B8 |
| US9 2-of-3 vote + timeout fallback | ✅ | B9, B13 |
| (extra) seller refunds voluntarily | ✅ | B10 |
| US10 withdraw | ✅ | B14 |
| US11 my deals + history | ✅ | D1, D3 |
| US12 live tx status with readable errors | ✅ | C1–C4 |

## Changes from the proposal (explained in the report)
- **Wallet UI:** RainbowKit was replaced by a plain wagmi injected connector. It needs no WalletConnect ID, and the brief only asks for MetaMask.
- **Deal list:** read by id instead of from event logs. This avoids RPC log-range limits and works for the arbiter role too.
- **Live Sepolia E2E:** done as part of the demo instead of a separate manual pass (the author's decision), backed by the Sepolia-fork test run.

## Left to do
1. Push to GitHub (R9).
2. Record the demo video (`docs/demo-video-script.md`).
