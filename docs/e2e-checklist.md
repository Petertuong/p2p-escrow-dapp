# End-to-End Test Checklist

**Legend:**
- ✅ = passed.
- ⬜ = to do.
- **Auto** = `npm run test:anvil` (viem against live Anvil).
- **UI** = scripted run of the real web app in a headless browser, using wagmi's mock wallet on Anvil.
- **MetaMask** = a manual run in the browser with 3 MetaMask accounts.
- **Sepolia** column:
  - **fork** means the row passes in `test:anvil` run against a fork of Sepolia, using the deployed bytecode.
  - **demo** means it's shown live on Sepolia in the demo video. The author chose the demo as the live Sepolia run instead of a separate test pass.

Verified on 2026-12-03 (MetaMask local pass done by the author the same day; rows marked — in that column are covered by the Auto/UI runs):
- Foundry: 45/45 tests pass.
- Smoke script: happy path and dispute path pass.
- `npm test`: 8/8 pass.
- `npm run test:anvil`: 10/10 pass.
- `npm run build` and lint are clean.
- Sepolia deployment succeeded (3 tx in block 12,262,955) and both contracts are verified on Etherscan and Sourcify.
- `test:anvil` against a Sepolia fork: 10/10 pass.

## A. Wallet and network
| # | Check | UI | MetaMask (local) | Sepolia |
|---|---|---|---|---|
| A1 | Connect / disconnect shows address and network badge | ✅ | ✅ | demo |
| A2 | Wrong network shows "Switch to …" and switching works | — | ✅ | demo |
| A3 | No MetaMask shows "Install MetaMask" | ✅ | — | — |

## B. Deal lifecycle (table 3.2)
| # | Path | Auto | UI | MetaMask (local) | Sepolia tx hash / gas |
|---|---|---|---|---|---|
| B1 | Faucet: mint 1,000 mUSDC | ✅ | — | ✅ | demo |
| B2 | Create ETH deal → redirect to deal page | ✅ | ✅ | ✅ | fork + demo |
| B3 | Create mUSDC deal: approve (1/2) then create (2/2) | ✅ | — | ✅ | fork + demo |
| B4 | Buyer cancels a Created deal | ✅ | — | — | fork + demo |
| B5 | Seller accepts | ✅ | ✅ | ✅ | fork + demo |
| B6 | Seller marks delivered | ✅ | ✅ | ✅ | fork + demo |
| B7 | Buyer confirms → Released | ✅ | — | ✅ | fork + demo |
| B8 | Buyer raises dispute | ✅ | ✅ | — | fork + demo |
| B9 | Votes: 2 of 3 refund → Refunded; double vote blocked | ✅ | ✅ | — | fork + demo |
| B10 | Seller refunds buyer | ✅ | — | — | fork + demo |
| B11 | Claim refund after delivery deadline (warp / 1 h window on Sepolia) | ✅ | — | — | fork + demo |
| B12 | Claim payment after review deadline (warp) | ✅ | — | — | fork + demo |
| B13 | Resolve timeout after dispute deadline (anyone, warp 7 d) | ✅ | — | — | fork |
| B14 | Withdraw ETH and mUSDC from the header | ✅ | — | ✅ | fork + demo |

## C. Transaction states and errors (R3, R4)
| # | Check | Auto | UI | MetaMask (local) | Sepolia |
|---|---|---|---|---|---|
| C1 | Toast: "Confirm in MetaMask" → "Pending" → "Success ✓ (block, gas)" | — | ✅ | ✅ | demo |
| C2 | Rejecting in MetaMask shows "You rejected the transaction…" | — | — | ✅ | demo |
| C3 | Contract errors are readable (NotAuthorized, InvalidState, Too early, Too late, AlreadyVoted, InvalidParties, InvalidWindow, NothingToWithdraw, missing approval) | ✅ | — | — | — |
| C4 | Time-blocked buttons are disabled with "available in …" | ✅ | ✅ | ✅ | fork + demo |
| C5 | Form validation (bad address, self as seller, amount 0) | — | ✅ | — | — |
| C6 | After success the page updates without a reload | — | ✅ | ✅ | demo |

## D. Views
| # | Check | UI | MetaMask (local) | Sepolia |
|---|---|---|---|---|
| D1 | My Deals tabs (buyer / seller / arbiter) with counts | ✅ | ✅ | demo |
| D2 | Deal page: role, progress, deadlines, votes | ✅ | ✅ | demo |
| D3 | History from events (with Etherscan links on Sepolia) | ✅ | ✅ | demo |
| D4 | Mobile width (DevTools 375 px) | — | ✅ | — |

## Bugs found
| Date | Bug | Fix |
|---|---|---|
| 2026-12-03 | Alchemy's free tier limits `eth_getLogs` to 10 blocks, so the History panel would fail on Sepolia | Frontend reads Sepolia through public RPCs (PublicNode, then viem's default) that allow the full range |
| 2026-12-03 | On the Sepolia fork, the seller's ETH vanished after withdraw | Not a contract bug: the public Anvil accounts carry an EIP-7702 sweeper on Sepolia. Tests use fresh addresses on the fork |
| 2026-12-03 | Deadlines of finished stages showed "(passed)" countdowns, which was confusing | Only the current stage's deadline shows a countdown |
