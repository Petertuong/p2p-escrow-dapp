import { Link, useParams } from "react-router-dom";
import { useReadContract, useReadContracts } from "wagmi";
import { escrowAbi } from "../contracts";
import { useApp, useChainNow } from "../hooks/useApp";
import { StateBadge } from "../components/StateBadge";
import { DealActions } from "../components/DealActions";
import { DealHistory } from "../components/DealHistory";
import { explorerAddress } from "../config";
import { formatAmount, formatDate, formatDuration, RESOLUTION_NAMES, sameAddr, shortAddr, State, STATE_NAMES } from "../lib/format";
import { errorMessage } from "../lib/errors";

const STEPS = [State.Created, State.Accepted, State.Delivered] as const;
const STEP_NAMES = ["Funded", "Accepted", "Delivered"];

/** A deadline row. Only the deadline of the current stage gets a live countdown. */
function Deadline({ label, at, now, active }: { label: string; at: number; now: number; active: boolean }) {
  if (at === 0) return null; // not set yet
  return (
    <tr>
      <th>{label}</th>
      <td>
        {formatDate(at)}{" "}
        {active && (
          <span className={at > now ? "muted small" : "warn small"}>({at > now ? `in ${formatDuration(at - now)}` : "passed"})</span>
        )}
      </td>
    </tr>
  );
}

export function DealDetail() {
  const { id: idParam } = useParams();
  const { address, chainId, dep } = useApp();
  const now = useChainNow(chainId);
  const id = /^\d+$/.test(idParam ?? "") ? BigInt(idParam!) : null;

  const deal = useReadContract({
    address: dep.escrow,
    abi: escrowAbi,
    functionName: "getDeal",
    args: [id ?? 0n],
    chainId,
    query: { enabled: id !== null },
  });
  const d = deal.data;

  const parties = d ? ([d.buyer, d.seller, d.arbiter] as const) : [];
  const votes = useReadContracts({
    contracts: parties.map((p) => ({
      address: dep.escrow,
      abi: escrowAbi,
      functionName: "votes" as const,
      args: [id ?? 0n, p] as const,
      chainId,
    })),
    allowFailure: false,
    query: { enabled: !!d && d.state === State.Disputed },
  });

  if (id === null) return <div className="card">Invalid deal id.</div>;
  if (deal.isLoading) return <div className="card">Loading deal #{id.toString()}…</div>;
  if (deal.error) return <div className="card error">Could not load the deal: {errorMessage(deal.error)}</div>;
  if (!d || d.state === State.None) return <div className="card">Deal #{id.toString()} does not exist.</div>;

  const dealWithId = { id, ...d };
  const role = sameAddr(d.buyer, address) ? "Buyer" : sameAddr(d.seller, address) ? "Seller" : sameAddr(d.arbiter, address) ? "Arbiter" : "Observer";
  const myIndex = ["Buyer", "Seller", "Arbiter"].indexOf(role);
  const myVote = myIndex >= 0 ? Number(votes.data?.[myIndex] ?? 0) : 0;
  const ended = d.state >= State.Released;

  const addr = (a: string) => {
    const link = explorerAddress(chainId, a);
    const text = `${shortAddr(a)}${sameAddr(a, address) ? " (you)" : ""}`;
    return link ? (
      <a className="mono" href={link} target="_blank" rel="noreferrer" title={a}>
        {text}
      </a>
    ) : (
      <span className="mono" title={a}>
        {text}
      </span>
    );
  };

  return (
    <div className="stack">
      <div className="card">
        <div className="row spread">
          <h2>
            Deal #{id.toString()} <StateBadge state={d.state} />
          </h2>
          <span className="badge">You: {role}</span>
        </div>

        {/* Progress: Funded → Accepted → Delivered → final state */}
        <div className="steps">
          {STEPS.map((s, i) => (
            <span key={s} className={d.state >= s && d.state !== State.Cancelled ? "step done" : "step"}>
              {STEP_NAMES[i]}
            </span>
          ))}
          <span className={ended ? "step done" : d.state === State.Disputed ? "step warn" : "step"}>
            {ended ? STATE_NAMES[d.state] : d.state === State.Disputed ? "Disputed" : "Settled"}
          </span>
        </div>

        <table className="info">
          <tbody>
            <tr>
              <th>Amount</th>
              <td>
                <strong>{formatAmount(d.amount, d.token)}</strong>
              </td>
            </tr>
            <tr>
              <th>Buyer</th>
              <td>{addr(d.buyer)}</td>
            </tr>
            <tr>
              <th>Seller</th>
              <td>{addr(d.seller)}</td>
            </tr>
            <tr>
              <th>Arbiter</th>
              <td>{addr(d.arbiter)}</td>
            </tr>
            <tr>
              <th>Windows</th>
              <td>
                delivery {formatDuration(d.deliveryWindow)} · review {formatDuration(d.reviewWindow)}
              </td>
            </tr>
            <Deadline label="Delivery deadline" at={d.deliveryDeadline} now={now} active={d.state === State.Accepted} />
            <Deadline label="Review deadline" at={d.reviewDeadline} now={now} active={d.state === State.Delivered} />
            <Deadline label="Dispute deadline" at={d.disputeDeadline} now={now} active={d.state === State.Disputed} />
          </tbody>
        </table>
      </div>

      {d.state === State.Disputed && (
        <div className="card">
          <h3>Dispute votes (2 of 3 needed)</h3>
          <ul>
            {(["Buyer", "Seller", "Arbiter"] as const).map((name, i) => (
              <li key={name}>
                {name}: {RESOLUTION_NAMES[Number(votes.data?.[i] ?? 0)]}
              </li>
            ))}
          </ul>
          <p className="muted small">If no option gets 2 votes before the dispute deadline, anyone can close the dispute and the buyer is refunded.</p>
        </div>
      )}

      <div className="card">
        <h3>Actions</h3>
        <DealActions deal={dealWithId} now={now} myVote={myVote} />
      </div>

      <div className="card">
        <h3>History (from on-chain events)</h3>
        <DealHistory id={id} />
      </div>

      <Link to="/">← Back to my deals</Link>
    </div>
  );
}
