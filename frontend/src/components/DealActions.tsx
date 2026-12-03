import { escrowAbi } from "../contracts";
import { useApp } from "../hooks/useApp";
import { useTx } from "../hooks/useTx";
import type { DealWithId } from "../hooks/useDeals";
import { actionsFor, type Action } from "../lib/actions";
import { State } from "../lib/format";

export function DealActions({ deal, now, myVote }: { deal: DealWithId; now: number; myVote: number }) {
  const { address, chainId, dep } = useApp();
  const { send, busy } = useTx();
  const actions = actionsFor(deal, address, now, myVote);

  if (actions.length === 0) {
    return <p className="muted">No actions for you right now.{deal.state >= State.Released && " Settled funds can be withdrawn from the header."}</p>;
  }

  async function run(a: Action) {
    if (a.confirm && !window.confirm(a.confirm)) return;
    const base = { abi: escrowAbi, address: dep.escrow, chainId };
    if (a.functionName === "voteResolution") {
      await send(a.label, { ...base, functionName: "voteResolution", args: [deal.id, a.choice ?? 0] });
    } else {
      await send(a.label, { ...base, functionName: a.functionName, args: [deal.id] });
    }
  }

  return (
    <div className="actions">
      {actions.map((a) => (
        <div key={a.label} className="action">
          <button className={a.danger ? "danger" : ""} disabled={busy || !!a.blockedReason} onClick={() => run(a)}>
            {a.label}
          </button>
          {a.blockedReason && <span className="muted small">{a.blockedReason}</span>}
        </div>
      ))}
    </div>
  );
}
