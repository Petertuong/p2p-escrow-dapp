# P2P Escrow: a trust-minimized escrow dApp

A buyer locks payment (ETH or a test stablecoin) in a smart contract. The seller is paid when the buyer confirms delivery. Every stage has a deadline, so funds can never be stuck. Disputes are settled by a **2-of-3 vote** between the buyer, the seller and a neutral arbiter, and the arbiter can never take the money.

Individual project for the **Blockchain** course (instructor: To Hoai Viet). Author: **Tran Dinh Tuong**.

| | |
|---|---|
| Contracts | Solidity 0.8.28, Foundry, OpenZeppelin 5.7 |
| Frontend | React 19 + Vite + TypeScript, wagmi 3 + viem, MetaMask |
| Networks | Anvil (local, chain 31337) and Sepolia testnet (11155111) |

## Features
- **Create a deal:** pick a seller, an arbiter, ETH or mUSDC, and the delivery and review windows. The money is locked in one transaction (two for a token: approve, then create).
- **Lifecycle:**
  - The seller accepts the deal, then marks it delivered.
  - The buyer then confirms or raises a dispute.
  - If the seller misses the delivery deadline, the buyer can reclaim the payment.
  - If the buyer stays silent, the seller can claim the payment after the review period.
  - The seller can refund the buyer at any time.
- **Disputes:**
  - The buyer, seller and arbiter each get one vote; 2 matching votes settle the deal.
  - If the vote is still undecided after 7 days, anyone can close it, and the buyer is refunded.
- **Pull payments:** settled money is credited to a balance and withdrawn with one click.
- **Transaction feedback:** every action shows *confirm in wallet → pending → success / failure*, with readable error messages (for example "Too early: this action unlocks after the deadline.").
- **Public audit trail:** each deal's history is rebuilt from on-chain events.

## Architecture
```
 Browser: React pages → hooks → wagmi/viem
     │ reads (free)                    │ writes
     │                                 ▼
     │                         MetaMask (signs)
     ▼                                 │
 JSON-RPC node (Anvil :8545 / Sepolia RPC) ◄──┘
     │
     ▼
 P2PEscrow ──SafeERC20──► MockUSDC
```
See `latex/diagrams/architecture.tex` and the report for the full diagram and the state machine.

## Repository layout
| Path | Content |
|---|---|
| `contracts/` | Foundry project: `src/` contracts, `test/` (45 tests), `script/` (deploy, smoke test). See [contracts/README.md](contracts/README.md). |
| `frontend/` | React dApp. See [frontend/README.md](frontend/README.md). |
| `docs/` | Design docs, final plan, E2E checklist, presentation scripts, screenshots |
| `latex/` | Milestone 1 proposal and slides |
| `report/` | IEEE technical report |

## Prerequisites
- [Foundry](https://getfoundry.sh) (`forge`, `anvil`, `cast`)
- Node.js 20+
- MetaMask

## Quick start (local)
```bash
git clone --recurse-submodules <repo-url> && cd <repo>

# 1. local chain (keep it running)
anvil

# 2. deploy (new terminal)
cd contracts
forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast \
  --unlocked --sender 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266

# 3. frontend
cd ../frontend
npm install
npm run sync     # ABIs + addresses → src/contracts.ts
npm run dev      # open http://localhost:5173
```
Then set up MetaMask: add the Anvil network (chain ID 31337) and import 3 Anvil test accounts as buyer, seller and arbiter. The steps are in [frontend/README.md](frontend/README.md#metamask-setup-once). Use `npm run warp -- 3d` to fast-forward time for the deadline features.

## Deploy to Sepolia
```bash
cd contracts
cast wallet import deployer --interactive      # paste the key of a TEST-ONLY wallet; stored encrypted
cp .env.example .env                           # fill SEPOLIA_RPC_URL and ETHERSCAN_API_KEY (git-ignored)
source .env
forge script script/Deploy.s.sol --rpc-url "$SEPOLIA_RPC_URL" --account deployer --broadcast \
  --verify --etherscan-api-key "$ETHERSCAN_API_KEY"
cd ../frontend && npm run sync                 # picks up the Sepolia addresses
```

### Deployed addresses (Sepolia)
| Contract | Address |
|---|---|
| P2PEscrow | [`0x46E94f8E391291A0A9131D1B9B16c7bA96a67929`](https://sepolia.etherscan.io/address/0x46E94f8E391291A0A9131D1B9B16c7bA96a67929#code) |
| MockUSDC | [`0x37Cf02eeEB06BdbFA5691a9FE05415ea9009c81E`](https://sepolia.etherscan.io/address/0x37Cf02eeEB06BdbFA5691a9FE05415ea9009c81E#code) |

Both contracts are verified on Etherscan and Sourcify (exact match). Deployment gas: 16.42 M on Sepolia vs 2.41 M on Anvil, because Sepolia's Glamsterdam upgrade (EIP-8037) makes state creation more expensive.

> Run the frontend against Sepolia: switch MetaMask to Sepolia, using accounts that hold Sepolia ETH. **Never use the public Anvil test accounts on Sepolia**: bots have attached EIP-7702 "sweepers" to them that steal any ETH sent there.

## Tests and results
```bash
cd contracts && forge test                    # 45 unit, fuzz, deadline and attack tests
cd contracts && forge script script/Smoke.s.sol --rpc-url http://127.0.0.1:8545 --broadcast   # live smoke test
cd frontend && npm test                       # frontend unit tests
cd frontend && npm run test:anvil             # frontend logic against live Anvil (10 scenarios)
# same tests against a fork of Sepolia (the deployed contracts):
anvil --fork-url $SEPOLIA_RPC_URL --chain-id 31337 --port 8546
cd frontend && RPC_URL=http://127.0.0.1:8546 DEPLOYMENT=11155111 npx vitest run test/ --testTimeout 120000
```
- **Coverage of `P2PEscrow.sol`:** 100% of lines, 100% of functions, 96.9% of branches.
- **Gas:** storage packing (5 slots instead of 11) cuts `accept` by 40% and `createDeal` by 21%. See [contracts/README.md](contracts/README.md#results).
- **End-to-end:** [docs/e2e-checklist.md](docs/e2e-checklist.md).

## Screenshots
| My deals | Deal in dispute |
|---|---|
| ![My deals](docs/screenshots/my-deals.png) | ![Disputed deal](docs/screenshots/deal-disputed.png) |

## Security
| Risk | Mitigation | Proven by |
|---|---|---|
| Reentrancy | Pull payments; balance zeroed before transfer (Checks-Effects-Interactions); `ReentrancyGuard` | Attack-contract test |
| Overflow / underflow | Solidity 0.8 checked arithmetic; deadlines as `uint40` (safe until year 36812) | Fuzz tests |
| Access control | `onlyBuyer` / `onlySeller` / party checks; the owner can only manage the token allow-list | Wrong-caller tests for every function |
| Locked funds | Every unfinished state has a deadline-based exit | Deadline boundary tests |
| Malicious tokens | Allow-list, `SafeERC20`, fee-on-transfer tokens rejected | Fee-token test |

## Known limitations
- The deal list reads every deal (O(n)), which is fine for a demo. A production version would use an indexer such as The Graph.
- All deal data is public on-chain (no privacy).
- The arbiter is trusted to break ties. It can't take funds, but it can side with one party.

## License
MIT
