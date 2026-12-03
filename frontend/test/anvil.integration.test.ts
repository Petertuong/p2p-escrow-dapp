/**
 * End-to-end test of the frontend's blockchain logic against a running Anvil node
 * (no browser and no MetaMask; Anvil's unlocked test accounts sign instead).
 * It follows the same steps as the UI: simulate -> write -> wait for receipt,
 * the error messages from lib/errors.ts, the deal list (nextDealId + getDeal)
 * and the history (events).
 *
 * Run:  anvil  +  deploy (see README)  +  npm run sync  +  npm run test:anvil
 */
import { beforeAll, describe, expect, it } from "vitest";
import {
  createPublicClient, createWalletClient, http, parseEther, parseEventLogs, parseUnits, zeroAddress,
  type Abi, type Address,
} from "viem";
import { foundry } from "viem/chains";
import { deployments, escrowAbi, usdcAbi } from "../src/contracts";
import { errorMessage, tokenErrors } from "../src/lib/errors";
import { actionsFor } from "../src/lib/actions";
import { Resolution, State } from "../src/lib/format";

// RPC_URL / DEPLOYMENT let the same tests run against a fork of Sepolia, which tests the
// real deployed contracts:  anvil --fork-url $SEPOLIA_RPC_URL --chain-id 31337 --port 8546
//                           RPC_URL=http://127.0.0.1:8546 DEPLOYMENT=11155111 npm run test:anvil
const RPC = process.env.RPC_URL ?? "http://127.0.0.1:8545";
const FORK = !!process.env.DEPLOYMENT;
// Anvil's default accounts. On a Sepolia fork we use fresh addresses instead: the public
// Anvil accounts have an EIP-7702 "sweeper" installed on Sepolia that steals incoming ETH.
const [buyer, seller, arbiter, stranger] = (
  FORK
    ? ["0xb0b0000000000000000000000000000000000001", "0xb0b0000000000000000000000000000000000002",
       "0xb0b0000000000000000000000000000000000003", "0xb0b0000000000000000000000000000000000004"]
    : ["0x70997970C51812dc3A010C7d01b50e0d17dc79C8", "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
       "0x90F79bf6EB2c4f870365E785982E1f101E93b906", "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65"]
) as [Address, Address, Address, Address];

const pub = createPublicClient({ chain: foundry, transport: http(RPC) });
const wallet = createWalletClient({ chain: foundry, transport: http(RPC) });
const dep = deployments[Number(process.env.DEPLOYMENT ?? foundry.id)];
const DAY = 86400;

/** Same flow as hooks/useTx.ts. Returns the receipt, or throws the readable message. */
async function tx(from: Address, abi: Abi, address: Address, functionName: string, args: unknown[], value = 0n) {
  try {
    const { request } = await pub.simulateContract({
      account: from, address, abi: [...abi, ...tokenErrors], functionName, args, value,
    } as never);
    const hash = await wallet.writeContract(request as never);
    const receipt = await pub.waitForTransactionReceipt({ hash });
    expect(receipt.status).toBe("success");
    return receipt;
  } catch (e) {
    throw new Error(errorMessage(e));
  }
}
const escrow = (from: Address, fn: string, args: unknown[], value = 0n) => tx(from, escrowAbi, dep.escrow, fn, args, value);
const getDeal = (id: bigint) => pub.readContract({ address: dep.escrow, abi: escrowAbi, functionName: "getDeal", args: [id] });
const now = async () => Number((await pub.getBlock()).timestamp);
const warp = async (s: number) => {
  await pub.request({ method: "evm_increaseTime" as never, params: [s] as never });
  await pub.request({ method: "evm_mine" as never });
};

async function createEthDeal(amount = parseEther("0.1")) {
  const r = await escrow(buyer, "createDeal", [seller, arbiter, zeroAddress, amount, DAY, DAY], amount);
  const [ev] = parseEventLogs({ abi: escrowAbi, eventName: "DealCreated", logs: r.logs });
  return ev.args.id;
}

let anvilUp = false;
let startBlock = 0n; // on a fork, only blocks after this are local (older logs would hit the remote RPC)
beforeAll(async () => {
  anvilUp = await pub.getChainId().then(() => true, () => false);
  if (anvilUp) startBlock = await pub.getBlockNumber();
  if (anvilUp && dep) anvilUp = (await pub.getCode({ address: dep.escrow })) !== undefined;
  if (anvilUp && FORK) {
    // Let Anvil sign for the fresh addresses and give them test ETH.
    for (const who of [buyer, seller, arbiter, stranger]) {
      await pub.request({ method: "anvil_impersonateAccount" as never, params: [who] as never });
      await pub.request({ method: "anvil_setBalance" as never, params: [who, "0x3635C9ADC5DEA00000"] as never }); // 1000 ETH
    }
  }
}, 60_000);

describe.runIf(process.env.ANVIL !== "0")("frontend logic against Anvil", () => {
  it("Anvil is running with the contracts deployed (run `anvil`, deploy, `npm run sync`)", () => {
    expect(anvilUp).toBe(true);
  });

  it("happy path in ETH: create → accept → deliver → confirm → withdraw", async () => {
    const id = await createEthDeal();
    expect((await getDeal(id)).state).toBe(State.Created);

    await escrow(seller, "accept", [id]);
    await escrow(seller, "markDelivered", [id]);
    await escrow(buyer, "confirm", [id]);
    expect((await getDeal(id)).state).toBe(State.Released);

    const before = await pub.getBalance({ address: seller });
    const owed = await pub.readContract({ address: dep.escrow, abi: escrowAbi, functionName: "balances", args: [seller, zeroAddress] });
    expect(owed).toBeGreaterThanOrEqual(parseEther("0.1"));
    await escrow(seller, "withdraw", [zeroAddress]);
    expect(await pub.getBalance({ address: seller })).toBeGreaterThan(before);

    // History (components/DealHistory.tsx): events filtered by deal id.
    const logs = await pub.getContractEvents({ address: dep.escrow, abi: escrowAbi, fromBlock: FORK ? startBlock : dep.deployBlock });
    const names = logs.filter((l) => "id" in l.args && l.args.id === id).map((l) => l.eventName);
    expect(names).toEqual(["DealCreated", "DealAccepted", "DeliveryMarked", "DealReleased"]);
  });

  it("wrong caller, wrong state and too-early calls show readable errors", async () => {
    const id = await createEthDeal();
    await expect(escrow(seller, "cancel", [id])).rejects.toThrow("not allowed to do this");
    await expect(escrow(buyer, "confirm", [id])).rejects.toThrow("(The deal is Created.)");
    await escrow(seller, "accept", [id]);
    await expect(escrow(buyer, "claimRefund", [id])).rejects.toThrow("Too early");
    await expect(escrow(buyer, "createDeal", [buyer, arbiter, zeroAddress, 1n, DAY, DAY], 1n)).rejects.toThrow("three different");
    await expect(escrow(buyer, "createDeal", [seller, arbiter, zeroAddress, 1n, 60, DAY], 1n)).rejects.toThrow("between 1 hour and 90 days");
    await expect(escrow(stranger, "withdraw", [dep.usdc])).rejects.toThrow("nothing to withdraw");
  });

  it("mUSDC: missing approval is explained, then approve → create works", async () => {
    const amount = parseUnits("50", 6);
    await tx(buyer, usdcAbi, dep.usdc, "mint", [buyer, parseUnits("1000", 6)]);
    await tx(buyer, usdcAbi, dep.usdc, "approve", [dep.escrow, 0n]);
    await expect(escrow(buyer, "createDeal", [seller, arbiter, dep.usdc, amount, DAY, DAY])).rejects.toThrow("Approve first");
    await tx(buyer, usdcAbi, dep.usdc, "approve", [dep.escrow, amount]);
    const r = await escrow(buyer, "createDeal", [seller, arbiter, dep.usdc, amount, DAY, DAY]);
    const [ev] = parseEventLogs({ abi: escrowAbi, eventName: "DealCreated", logs: r.logs });
    expect(ev.args.amount).toBe(amount);
  });

  it("dispute path: 2 of 3 votes refund the buyer", async () => {
    const id = await createEthDeal();
    await escrow(seller, "accept", [id]);
    await escrow(seller, "markDelivered", [id]);
    await escrow(buyer, "raiseDispute", [id]);
    await escrow(buyer, "voteResolution", [id, Resolution.Refund]);
    await expect(escrow(buyer, "voteResolution", [id, Resolution.Release])).rejects.toThrow("already voted");
    await escrow(seller, "voteResolution", [id, Resolution.Release]);
    expect((await getDeal(id)).state).toBe(State.Disputed); // 1 vs 1: still open
    await escrow(arbiter, "voteResolution", [id, Resolution.Refund]);
    expect((await getDeal(id)).state).toBe(State.Refunded);
  });

  it("time locks: the UI rules and the contract agree before and after a warp", async () => {
    const id = await createEthDeal();
    await escrow(seller, "accept", [id]);
    let d = await getDeal(id);
    expect(actionsFor(d, buyer, await now(), 0)[0].blockedReason).toMatch(/available in/);

    await warp(DAY + 1);
    d = await getDeal(id);
    expect(actionsFor(d, buyer, await now(), 0)[0].blockedReason).toBeUndefined();
    await expect(escrow(seller, "markDelivered", [id])).rejects.toThrow("Too late");
    await escrow(buyer, "claimRefund", [id]);
    expect((await getDeal(id)).state).toBe(State.Refunded);
  });

  it("buyer cancels a Created deal; seller refunds an Accepted deal", async () => {
    const a = await createEthDeal();
    expect(actionsFor(await getDeal(a), buyer, await now(), 0).map((x) => x.functionName)).toEqual(["cancel"]);
    await escrow(buyer, "cancel", [a]);
    expect((await getDeal(a)).state).toBe(State.Cancelled);

    const b = await createEthDeal();
    await escrow(seller, "accept", [b]);
    await expect(escrow(buyer, "refundBuyer", [b])).rejects.toThrow("not allowed to do this");
    await escrow(seller, "refundBuyer", [b]);
    expect((await getDeal(b)).state).toBe(State.Refunded);
  });

  it("seller claims payment only after the review period", async () => {
    const id = await createEthDeal();
    await escrow(seller, "accept", [id]);
    await escrow(seller, "markDelivered", [id]);
    const claim = async () => actionsFor(await getDeal(id), seller, await now(), 0).find((a) => a.functionName === "claimPayment");
    expect((await claim())?.blockedReason).toMatch(/available in/);
    await expect(escrow(seller, "claimPayment", [id])).rejects.toThrow("Too early");

    await warp(DAY + 1);
    expect((await claim())?.blockedReason).toBeUndefined();
    await expect(escrow(buyer, "raiseDispute", [id])).rejects.toThrow("Too late");
    await escrow(seller, "claimPayment", [id]);
    expect((await getDeal(id)).state).toBe(State.Released);
  });

  it("split vote: anyone resolves the dispute after 7 days (buyer refunded)", async () => {
    const id = await createEthDeal();
    await escrow(seller, "accept", [id]);
    await escrow(seller, "markDelivered", [id]);
    await escrow(buyer, "raiseDispute", [id]);
    await escrow(buyer, "voteResolution", [id, Resolution.Refund]);
    await escrow(seller, "voteResolution", [id, Resolution.Release]);

    const strangerActions = async () => actionsFor(await getDeal(id), stranger, await now(), 0);
    expect((await strangerActions())[0].blockedReason).toMatch(/available in/);
    await expect(escrow(stranger, "resolveTimeout", [id])).rejects.toThrow("Too early");

    await warp(7 * DAY + 1);
    const [only] = await strangerActions();
    expect(only.functionName).toBe("resolveTimeout");
    expect(only.blockedReason).toBeUndefined();
    await expect(escrow(arbiter, "voteResolution", [id, Resolution.Release])).rejects.toThrow("Too late");
    await escrow(stranger, "resolveTimeout", [id]);
    expect((await getDeal(id)).state).toBe(State.Refunded);
  });

  it("deal list (hooks/useDeals.ts): nextDealId + getDeal batch finds the buyer's deals", async () => {
    const n = await pub.readContract({ address: dep.escrow, abi: escrowAbi, functionName: "nextDealId" });
    const all = await Promise.all(Array.from({ length: Number(n) }, (_, i) => getDeal(BigInt(i))));
    // This test file created at least 5 deals with these roles.
    expect(all.filter((d) => d.buyer.toLowerCase() === buyer.toLowerCase()).length).toBeGreaterThanOrEqual(5);
    expect(all.filter((d) => d.arbiter.toLowerCase() === arbiter.toLowerCase()).length).toBeGreaterThanOrEqual(5);
    expect(all.every((d) => d.state !== State.None)).toBe(true);
  });
});
