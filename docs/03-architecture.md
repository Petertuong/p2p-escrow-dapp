# System Architecture — P2P Escrow dApp

The diagrams use Mermaid. They render on GitHub and in VS Code, and you can export them to PNG or SVG at https://mermaid.live for the IEEE report.

## 1. System Overview

```mermaid
flowchart LR
    subgraph Client["User's browser"]
        UI["React SPA<br/>(Vite + TypeScript)"]
        WAGMI["wagmi / viem<br/>RainbowKit"]
        UI <--> WAGMI
    end

    subgraph Wallet["Wallet extension"]
        MM["MetaMask<br/>(EIP-1193 provider)<br/>holds private key, signs tx"]
    end

    subgraph Node["Ethereum JSON-RPC node"]
        RPC["Anvil (local)<br/>Alchemy/Infura (Sepolia)"]
    end

    subgraph Chain["Ethereum network"]
        ESC["P2PEscrow.sol<br/>deals · state machine<br/>balances · events"]
        TOK["MockUSDC.sol<br/>(ERC-20)"]
        ESC -- "safeTransferFrom / safeTransfer" --> TOK
    end

    WAGMI -- "write: eth_sendTransaction<br/>(request signature)" --> MM
    MM -- "eth_sendRawTransaction" --> RPC
    WAGMI -- "read: eth_call, eth_getLogs,<br/>eth_getTransactionReceipt" --> RPC
    RPC <--> ESC
    RPC <--> TOK
    ESC -. "events (DealCreated, DealReleased, …)" .-> RPC
    RPC -. "logs / receipts" .-> WAGMI

    ETHERSCAN["Etherscan<br/>(verified source)"] -.-> Chain
```

**How data flows**

- **Reads** (deal data, balances, event history) go from viem straight to the RPC node using `eth_call` and `eth_getLogs`. They need no wallet and cost no gas.
- **Writes** (create, accept, deliver, confirm, dispute, vote, withdraw) are built by wagmi and sent to MetaMask, which asks the user to sign. MetaMask then broadcasts the signed transaction through the RPC node.
- **Transaction state:** `useWriteContract` returns a hash (*pending*). `useWaitForTransactionReceipt` then resolves to `status: success` or `reverted` (*success* / *failure*). Before sending, `simulateContract` decodes custom errors (for example `InvalidState`), so most failures are caught before the user pays gas.
- **Live updates:** `watchContractEvent` refreshes the dashboard whenever a relevant event is emitted.

## 2. Deal State Machine

```mermaid
stateDiagram-v2
    [*] --> Created: createDeal() by buyer<br/>(funds locked)
    Created --> Cancelled: cancel() by buyer<br/>(before acceptance)
    Created --> Accepted: accept() by seller
    Accepted --> Refunded: claimRefund() by buyer<br/>after deliveryDeadline
    Accepted --> Delivered: markDelivered() by seller<br/>before deliveryDeadline
    Delivered --> Released: confirm() by buyer
    Delivered --> Released: claimPayment() by seller<br/>after reviewDeadline
    Delivered --> Disputed: raiseDispute() by buyer<br/>before reviewDeadline
    Disputed --> Released: 2-of-3 vote RELEASE
    Disputed --> Refunded: 2-of-3 vote REFUND
    Disputed --> Refunded: resolveTimeout()<br/>after disputeDeadline (fallback)
    Cancelled --> [*]
    Released --> [*]
    Refunded --> [*]
```

Every non-final state has an exit that any party can trigger once a deadline passes, so **funds can never be locked permanently**. When a deal ends in Released, Refunded or Cancelled, the amount is credited to the recipient's internal balance, and the recipient then calls `withdraw()` (pull payment).

> **Design decision to confirm:** the fallback when a dispute times out (the arbiter is silent and buyer and seller disagree). This draft refunds the buyer, on the reasoning that the seller failed to convince the arbiter. An alternative is a 50/50 split. Both are defensible; justify the choice in the report.

## 3. Sequence: Happy Path (ERC-20 Deal)

```mermaid
sequenceDiagram
    actor B as Buyer
    actor S as Seller
    participant FE as React + wagmi
    participant MM as MetaMask
    participant T as MockUSDC
    participant E as P2PEscrow

    B->>FE: Fill create-deal form
    FE->>MM: approve(escrow, amount)
    MM->>T: tx
    FE->>MM: createDeal(seller, arbiter, token, amount, windows, termsHash)
    MM->>E: tx
    E->>T: safeTransferFrom(buyer, escrow, amount)
    E-->>FE: event DealCreated(id)
    S->>FE: Open deal → Accept
    FE->>MM: accept(id)
    MM->>E: tx → event DealAccepted
    S->>FE: Mark delivered
    FE->>MM: markDelivered(id)
    MM->>E: tx → event DeliveryMarked (review timer starts)
    B->>FE: Confirm receipt
    FE->>MM: confirm(id)
    MM->>E: tx → credit seller balance, event DealReleased
    S->>FE: Withdraw
    FE->>MM: withdraw(token)
    MM->>E: tx
    E->>T: safeTransfer(seller, amount)
```

## 4. Sequence: Dispute Path

```mermaid
sequenceDiagram
    actor B as Buyer
    actor S as Seller
    actor A as Arbiter
    participant E as P2PEscrow

    Note over B,E: Deal is in Delivered state
    B->>E: raiseDispute(id) (before reviewDeadline)
    E-->>B: event DisputeRaised
    S->>E: voteResolution(id, RELEASE)
    B->>E: voteResolution(id, REFUND)
    A->>E: voteResolution(id, REFUND)
    Note over E: 2 of 3 agree on REFUND
    E-->>B: credit buyer, event DealRefunded
    B->>E: withdraw(token)
```

## 5. Deployment Topology

| Environment | Node | Contracts | Wallets | Purpose |
|---|---|---|---|---|
| Local | Anvil (`localhost:8545`, chainId 31337) | Deployed by `forge script` | Anvil's test accounts imported into MetaMask | Development, fast iteration |
| Testnet | Alchemy Sepolia RPC (chainId 11155111) | Deployed by `forge script --broadcast --verify` | 3 MetaMask accounts funded from a faucet | Final demo, end-to-end testing |

The frontend reads contract addresses and the ABI from `deployments/<chainId>.json`, produced by the deploy script.
