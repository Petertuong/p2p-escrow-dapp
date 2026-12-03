# P2P Escrow: Smart Contracts

Solidity contracts for the P2P Escrow dApp, built with [Foundry](https://getfoundry.sh).

| File | Purpose |
|---|---|
| `src/P2PEscrow.sol` | The escrow: deals, deadlines, 2-of-3 disputes, withdrawals |
| `src/MockUSDC.sol` | Test stablecoin (6 decimals, anyone can mint) |
| `test/P2PEscrow.t.sol` | 45 tests: unit tests, deadline tests, 2 fuzz tests, a reentrancy attack |
| `test/mocks/` | Helper contracts for tests (a fee-on-transfer token, a reentrant attacker) |
| `script/Deploy.s.sol` | Deploys both contracts and allows MockUSDC |
| `script/Smoke.s.sol` | Live smoke test on Anvil: one happy path (ETH) and one dispute path (mUSDC) |

## Commands

```bash
forge build                 # compile
forge test                  # run all tests
forge test -vvv             # show traces for failing tests
forge coverage --no-match-coverage "(script|test)"
forge test --gas-report     # gas used per function
forge snapshot              # save gas per test to .gas-snapshot
```

## Deploy locally

```bash
anvil                       # terminal 1: local chain on http://localhost:8545
# terminal 2: use the first private key that anvil prints
forge script script/Deploy.s.sol --rpc-url http://localhost:8545 --broadcast --private-key <key>
```

The addresses are printed at the end and saved under `broadcast/`.

## Results

**Coverage of `P2PEscrow.sol`:** 100% lines, 100% functions, 96.9% branches.

**Gas optimization: storage packing.** The `Deal` struct orders its fields so small
values share a slot with an address (5 slots instead of 11). Median gas per call:

| Function | Unpacked | Packed | Saved |
|---|---|---|---|
| `createDeal` | 211,082 | 165,985 | 21% |
| `accept` | 54,772 | 32,970 | 40% |
| `markDelivered` | 56,941 | 35,958 | 37% |
| `raiseDispute` | 54,777 | 35,783 | 35% |
| `confirm` | 59,823 | 57,818 | 3% |

Other choices that save gas: custom errors instead of revert strings, and no on-chain
per-user deal arrays (the frontend reads deals by id; history comes from events).

## Security measures

- **Reentrancy:** pull payments, balance set to zero before the transfer, `ReentrancyGuard`
- **Access control:** `onlyBuyer` / `onlySeller` modifiers; the owner can only edit the token list
- **No locked funds:** every unfinished state has a deadline-based exit
- **Bad tokens:** allow-list, `SafeERC20`, fee-on-transfer tokens rejected
