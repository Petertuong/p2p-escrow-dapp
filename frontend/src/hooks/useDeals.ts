import { useReadContract, useReadContracts } from "wagmi";
import { escrowAbi } from "../contracts";
import { useApp } from "./useApp";
import { State } from "../lib/format";

/**
 * Loads every deal: read nextDealId, then getDeal(0..n-1) in one batch.
 * Simple and works on any RPC. It is O(n), which is fine for a demo;
 * a production app would use an indexer such as The Graph.
 */
export function useAllDeals() {
  const { chainId, dep } = useApp();
  const count = useReadContract({ address: dep.escrow, abi: escrowAbi, functionName: "nextDealId", chainId });
  const n = Number(count.data ?? 0n);

  const deals = useReadContracts({
    contracts: Array.from({ length: n }, (_, i) => ({
      address: dep.escrow,
      abi: escrowAbi,
      functionName: "getDeal" as const,
      args: [BigInt(i)] as const,
      chainId,
    })),
    allowFailure: false,
    query: { enabled: n > 0 },
  });

  const list = (deals.data ?? []).map((deal, i) => ({ id: BigInt(i), ...deal }));
  return {
    deals: list,
    isLoading: count.isLoading || (n > 0 && deals.isLoading),
    error: count.error ?? deals.error,
  };
}

export type DealWithId = ReturnType<typeof useAllDeals>["deals"][number];

/** The deadline that matters in the deal's current state, if any. */
export function nextDeadline(d: DealWithId): { label: string; at: number } | null {
  if (d.state === State.Accepted) return { label: "Delivery due", at: d.deliveryDeadline };
  if (d.state === State.Delivered) return { label: "Review ends", at: d.reviewDeadline };
  if (d.state === State.Disputed) return { label: "Vote ends", at: d.disputeDeadline };
  return null;
}
