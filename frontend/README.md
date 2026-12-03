# P2P Escrow: Frontend

React + Vite + TypeScript dApp for the `P2PEscrow` contract, using **wagmi v3 + viem** and **MetaMask**.

## Run locally (Anvil)

```bash
# terminal 1: local blockchain
anvil

# terminal 2: deploy the contracts (from the contracts/ folder)
cd ../contracts
forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast \
  --unlocked --sender 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266

# terminal 2: start the frontend
cd ../frontend
npm install
npm run sync      # copies ABIs + deployed addresses into src/contracts.ts
npm run dev       # http://localhost:5173
```

### MetaMask setup (once)
1. **Add the network:** Settings → Networks → Add network manually.
   - Name: Anvil
   - RPC URL: `http://127.0.0.1:8545`
   - Chain ID: `31337`
   - Currency: ETH
2. **Import 3 Anvil test accounts** (Account menu → Add account → Import account). Their private keys are printed when `anvil` starts.
   - #1: buyer
   - #2: seller
   - #3: arbiter

   These keys are public test keys. Never send real funds to them.
3. **After restarting Anvil,** go to MetaMask → Settings → Advanced → **Clear activity tab data**. Otherwise you get "nonce too high" errors.

### Demo time-locks without waiting
```bash
npm run warp -- 3d   # moves Anvil's clock forward 3 days and mines a block (units: s, m, h, d)
```

## Scripts
| Command | What it does |
|---|---|
| `npm run sync` | Regenerates `src/contracts.ts` from `contracts/out` (ABIs) and `contracts/broadcast/Deploy.s.sol/<chainId>/run-latest.json` (addresses). Run it after every deployment. |
| `npm run dev` | Starts the dev server |
| `npm run build` | Type check + production build |
| `npm run lint` | oxlint |
| `npm test` | Unit tests (formatting, action rules) |
| `npm run test:anvil` | Integration tests against a running Anvil with the contracts deployed (create, accept, deliver, confirm, dispute, time-locks, error messages, deal list, history) |
| `npm run warp -- <time>` | Moves Anvil's time forward |

## Sepolia
Deploy with the Sepolia command in the main README, then `npm run sync`; the app picks up the Sepolia addresses automatically. Optionally put your own RPC in `.env.local` (see `.env.example`).

## Code map
| File | Purpose |
|---|---|
| `src/config.ts` | wagmi config: chains (Anvil, Sepolia), MetaMask connector, RPC transports |
| `src/contracts.ts` | **Generated** ABIs and addresses |
| `src/hooks/useTx.ts` | Every transaction: simulate → sign in MetaMask → wait for receipt, with pending/success/failure toasts |
| `src/lib/errors.ts` | Contract custom errors and wallet errors → readable messages |
| `src/lib/actions.ts` | Which buttons a user sees (role + state + time), mirroring the contract |
| `src/hooks/useDeals.ts` | Loads all deals (`nextDealId` + `getDeal` batch) |
| `src/hooks/useApp.ts` | Connected account / chain / addresses; chain time for countdowns |
| `src/components/` | Header, connect button, network switch, withdrawable balances, toasts, deal actions, deal history (events) |
| `src/pages/` | My Deals, Create Deal, Deal Detail, Faucet |
