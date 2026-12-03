# Use-Case Justification Analysis — Why Blockchain?

## 1. The Core Question

Does a P2P escrow *need* a blockchain, or would a database with a REST API do the same job?

Escrow is fundamentally about **who holds the money while two parties don't trust each other**. In a centralized design, the answer is "a company you must trust." With a smart contract, the answer is "code that nobody, not even its deployer, can override." This difference is the core justification. The other properties (transparency, availability) are secondary benefits.

## 2. Centralized Baseline Architecture

```
Browser ──HTTPS──> REST API (Node/Express) ──> PostgreSQL (deals, states)
                         │
                         └──> Payment provider (Stripe/PayPal) holds the funds in the company's account
```

Here the operator controls the database, the business logic and the bank or payment account. Users must trust the operator to:

1. actually hold the funds (and not become insolvent or misappropriate them),
2. apply the release rules honestly and consistently,
3. not freeze accounts or reverse payments arbitrarily,
4. keep the service online and accessible in the users' country.

## 3. Comparison

| Criterion | Centralized (DB + REST + payment provider) | Smart-contract escrow | Advantage |
|---|---|---|---|
| **Custody of funds** | The operator holds them. There is counterparty risk (insolvency, fraud, freezes). | The contract holds them. No private key can withdraw them outside the coded rules. | **Blockchain** |
| **Trust in the rules** | Terms of service can change. Enforcement is opaque. | Rules are public, verified bytecode and immutable once deployed. | **Blockchain** |
| **Transparency and auditability** | Only internal logs, which an administrator can edit. | Every state change emits an event in a permanent, public log. | **Blockchain** |
| **Dispute resolution** | Decided by the company's staff, with no visibility into the process. | A 2-of-3 vote on-chain. The arbiter cannot take the funds and the vote is public. | **Blockchain** |
| **Censorship and access** | Requires an account and KYC; some regions are excluded. | Anyone with a wallet can use it, without permission. | **Blockchain** (but see the regulation row) |
| **Availability** | One operator is a single point of failure. | Runs as long as Ethereum runs, even if the frontend disappears. | **Blockchain** |
| **Throughput and latency** | Thousands of requests per second, millisecond responses. | Around 12 s per block on Ethereum, about 15 transactions per second network-wide. | **Centralized** |
| **Cost per action** | Close to zero per request, plus a percentage fee per deal. | Gas fees for every write, which can be significant on mainnet. Mitigated by deploying to an L2 (future work). | **Centralized** for small deals |
| **Privacy** | Data is private to the operator. | Amounts, addresses and history are public, though pseudonymous. | **Centralized** |
| **Fixing bugs** | Patch and redeploy at any time. | The contract is immutable, so a bug can permanently lock funds. Needs rigorous testing (or a deliberately limited upgrade mechanism). | **Centralized** |
| **User experience** | Email and password, chargebacks, customer support. | Seed phrases, gas, irreversible mistakes. | **Centralized** |
| **Regulation and consumer protection** | Chargebacks and legal recourse. | No chargebacks; legal status depends on the jurisdiction. | **Centralized** |
| **Verifying real-world delivery** | Can integrate courier APIs. | Cannot see the physical world (the *oracle problem*). | Neither fully: both depend on a human or an oracle |

## 4. Critical Evaluation

**Where blockchain is genuinely necessary**

The value of escrow comes entirely from a neutral party holding the funds. A centralized system can only *promise* neutrality. A smart contract *enforces* it: the time locks and the 2-of-3 rule are guarantees that hold even if the developer turns malicious, the company shuts down, or a payment provider decides to freeze the account. This "trust-minimized custody" cannot be reproduced by a database, however well it is engineered, because whoever controls the database controls the money.

**Where blockchain does not help, and how the design handles it**

1. **The oracle problem.** The contract cannot know whether a parcel arrived or the work was done. The design does not pretend otherwise. It relies on (a) buyer confirmation, (b) time-based defaults that punish whichever party stops responding, and (c) a human arbiter whose power is limited: the arbiter can only vote, and only during a dispute.
2. **Cost and latency.** Escrow deals are few, high-value and slow-moving (days, not milliseconds). A 12-second confirmation and a few dollars of gas are acceptable for a deal worth hundreds of dollars, but not for micro-payments. The project targets the first case. An L2 such as Arbitrum or Base would cut costs by orders of magnitude without changing the code.
3. **Privacy.** Deal amounts are public. This is acceptable for a pseudonymous P2P setting, and is noted as a limitation (possible future work: storing only commitments, or a privacy-focused L2).
4. **Immutability risk.** This is handled by keeping the contract small, deliberately non-upgradeable (no administrator backdoor to the funds), extensively tested (unit, fuzz and invariant tests), and by designing every state with a time-based exit so funds cannot be locked forever.

**Conclusion.** For this use case, blockchain is **justified rather than decorative**: the defining requirement (custody by no trusted party, with enforceable, auditable rules) is exactly what smart contracts provide and what centralized systems cannot. The trade-offs in cost, privacy and UX are real, but acceptable for medium- to high-value P2P trades.

## 5. Hybrid Elements (Kept Off-Chain on Purpose)

| Off-chain component | Why it isn't on-chain |
|---|---|
| Deal description and evidence files (stretch: IPFS, with only the hash on-chain) | Storage on-chain is expensive and public |
| Frontend hosting | Any host works; the contract stays usable without it (e.g. through Etherscan) |
| Deal lists and search | Read from event logs instead of on-chain arrays, which avoids loops that grow without limit |
