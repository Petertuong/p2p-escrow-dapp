import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import { escrowAbi } from "../contracts";
import { useApp } from "../hooks/useApp";
import { explorerTx } from "../config";
import { formatDate, RESOLUTION_NAMES, shortAddr } from "../lib/format";

/**
 * The deal's public audit trail, rebuilt from the contract's events.
 * Anyone can verify this history; no database is involved.
 */
export function DealHistory({ id }: { id: bigint }) {
  const { chainId, dep } = useApp();
  const client = usePublicClient({ chainId });

  const history = useQuery({
    queryKey: ["history", chainId, dep.escrow, id.toString()],
    enabled: !!client,
    queryFn: async () => {
      const logs = await client!.getContractEvents({ address: dep.escrow, abi: escrowAbi, fromBlock: dep.deployBlock });
      const mine = logs.filter((log) => "id" in log.args && log.args.id === id);
      // Fetch each block's timestamp once.
      const blocks = [...new Set(mine.map((l) => l.blockNumber))];
      const times = new Map<bigint, bigint>();
      await Promise.all(blocks.map(async (b) => times.set(b, (await client!.getBlock({ blockNumber: b })).timestamp)));
      return mine.map((l) => ({ ...l, time: times.get(l.blockNumber) ?? 0n }));
    },
  });

  if (history.isLoading) return <p className="muted">Loading history…</p>;
  if (history.error) return <p className="muted">History unavailable (the RPC refused the log query).</p>;

  return (
    <ol className="history">
      {history.data?.map((log) => {
        const link = explorerTx(chainId, log.transactionHash);
        const extra =
          log.eventName === "ResolutionVoted"
            ? ` by ${shortAddr(log.args.voter)}: ${RESOLUTION_NAMES[log.args.choice ?? 0]}`
            : "";
        return (
          <li key={`${log.transactionHash}-${log.logIndex}`}>
            <strong>{log.eventName}</strong>
            {extra} <span className="muted small">· {formatDate(log.time)} · block {log.blockNumber.toString()}</span>{" "}
            {link ? (
              <a href={link} target="_blank" rel="noreferrer" className="small">
                tx ↗
              </a>
            ) : (
              <span className="mono small">{log.transactionHash.slice(0, 10)}…</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
