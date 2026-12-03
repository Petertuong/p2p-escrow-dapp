# End-to-End Test Checklist

**Legend:**
- ✅ = passed.
- ⬜ = to do.
- **Auto** = `npm run test:anvil` (viem against live Anvil).
- **UI** = scripted run of the real web app in a headless browser, using wagmi's mock wallet on Anvil.
- **MetaMask** = a manual run in the browser with 3 MetaMask accounts.
- **Sepolia** = a manual run on the testnet; record the tx hash and gas used.

Verified on 2026-12-03 (MetaMask local pass done by the author the same day; rows marked — in that column are covered by the Auto/UI runs):
- Foundry: 45/45 tests pass.
- Smoke script: happy path and dispute path pass.
- `npm test`: 8/8 pass.
- `npm run test:anvil`: 10/10 pass.
- `npm run build` and lint are clean.

## A. Wallet and network
| # | Check | UI | MetaMask (local) | Sepolia |
|---|---|---|---|---|
| A1 | Connect / disconnect shows address and network badge | ✅ | ✅ | ⬜ |
| A2 | Wrong network shows "Switch to …" and switching works | — | ✅ | ⬜ |
| A3 | No MetaMask shows "Install MetaMask" | ✅ | — | — |

## B. Deal lifecycle (table 3.2)
| # | Path | Auto | UI | MetaMask (local) | Sepolia tx hash / gas |
|---|---|---|---|---|---|
| B1 | Faucet: mint 1,000 mUSDC | ✅ | — | ✅ | ⬜ |
| B2 | Create ETH deal → redirect to deal page | ✅ | ✅ | ✅ | ⬜ |
| B3 | Create mUSDC deal: approve (1/2) then create (2/2) | ✅ | — | ✅ | ⬜ |
| B4 | Buyer cancels a Created deal | ✅ | — | — | ⬜ |
| B5 | Seller accepts | ✅ | ✅ | ✅ | ⬜ |
| B6 | Seller marks delivered | ✅ | ✅ | ✅ | ⬜ |
| B7 | Buyer confirms → Released | ✅ | — | ✅ | ⬜ |
| B8 | Buyer raises dispute | ✅ | ✅ | — | ⬜ |
| B9 | Votes: 2 of 3 refund → Refunded; double vote blocked | ✅ | ✅ | — | ⬜ |
| B10 | Seller refunds buyer | ✅ | — | — | ⬜ |
| B11 | Claim refund after delivery deadline (warp / 1 h window on Sepolia) | ✅ | — | — | ⬜ |
| B12 | Claim payment after review deadline (warp) | ✅ | — | — | ⬜ |
| B13 | Resolve timeout after dispute deadline (anyone, warp 7 d) | ✅ | — | — | ⬜ (needs 7 days) |
| B14 | Withdraw ETH and mUSDC from the header | ✅ | — | ✅ | ⬜ |

## C. Transaction states and errors (R3, R4)
| # | Check | Auto | UI | MetaMask (local) | Sepolia |
|---|---|---|---|---|---|
| C1 | Toast: "Confirm in MetaMask" → "Pending" → "Success ✓ (block, gas)" | — | ✅ | ✅ | ⬜ (with Etherscan link) |
| C2 | Rejecting in MetaMask shows "You rejected the transaction…" | — | — | ✅ | ⬜ |
| C3 | Contract errors are readable (NotAuthorized, InvalidState, Too early, Too late, AlreadyVoted, InvalidParties, InvalidWindow, NothingToWithdraw, missing approval) | ✅ | — | — | — |
| C4 | Time-blocked buttons are disabled with "available in …" | ✅ | ✅ | ✅ | ⬜ |
| C5 | Form validation (bad address, self as seller, amount 0) | — | ✅ | — | — |
| C6 | After success the page updates without a reload | — | ✅ | ✅ | ⬜ |

## D. Views
| # | Check | UI | MetaMask (local) | Sepolia |
|---|---|---|---|---|
| D1 | My Deals tabs (buyer / seller / arbiter) with counts | ✅ | ✅ | ⬜ |
| D2 | Deal page: role, progress, deadlines, votes | ✅ | ✅ | ⬜ |
| D3 | History from events (with Etherscan links on Sepolia) | ✅ | ✅ | ⬜ |
| D4 | Mobile width (DevTools 375 px) | — | ✅ | — |

## Bugs found
| Date | Bug | Fix |
|---|---|---|
| 2026-12-03 | Deadlines of finished stages showed "(passed)" countdowns, which was confusing | Only the current stage's deadline shows a countdown |
