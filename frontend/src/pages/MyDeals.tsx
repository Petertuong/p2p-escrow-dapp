import { useState } from "react";
import { Link } from "react-router-dom";
import { nextDeadline, useAllDeals } from "../hooks/useDeals";
import { useApp, useChainNow } from "../hooks/useApp";
import { StateBadge } from "../components/StateBadge";
import { formatAmount, formatDuration, sameAddr, shortAddr } from "../lib/format";
import { errorMessage } from "../lib/errors";

type Role = "buyer" | "seller" | "arbiter";
const TABS: { role: Role; label: string }[] = [
  { role: "buyer", label: "As buyer" },
  { role: "seller", label: "As seller" },
  { role: "arbiter", label: "As arbiter" },
];

export function MyDeals() {
  const { address, chainId } = useApp();
  const now = useChainNow(chainId);
  const { deals, isLoading, error } = useAllDeals();
  const [tab, setTab] = useState<Role>("buyer");

  const mine = (role: Role) => deals.filter((d) => sameAddr(d[role], address)).reverse(); // newest first
  const rows = mine(tab);

  return (
    <div className="card">
      <h2>My deals</h2>
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.role} className={tab === t.role ? "tab active" : "tab"} onClick={() => setTab(t.role)}>
            {t.label} ({mine(t.role).length})
          </button>
        ))}
      </div>

      {isLoading && <p className="muted">Loading deals from the blockchain…</p>}
      {error && <p className="error">Could not load deals: {errorMessage(error)}</p>}
      {!isLoading && !error && rows.length === 0 && (
        <p className="muted center">
          No deals here yet. {tab === "buyer" && <Link to="/create">Create your first deal →</Link>}
        </p>
      )}

      {rows.length > 0 && (
        <table className="deals">
          <thead>
            <tr>
              <th>#</th>
              <th>{tab === "buyer" ? "Seller" : "Buyer"}</th>
              <th>Amount</th>
              <th>State</th>
              <th>Next deadline</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => {
              const deadline = nextDeadline(d);
              return (
                <tr key={d.id.toString()}>
                  <td>
                    <Link to={`/deal/${d.id}`}>#{d.id.toString()}</Link>
                  </td>
                  <td className="mono">{shortAddr(tab === "buyer" ? d.seller : d.buyer)}</td>
                  <td>{formatAmount(d.amount, d.token)}</td>
                  <td>
                    <StateBadge state={d.state} />
                  </td>
                  <td className="small">
                    {deadline
                      ? `${deadline.label} ${deadline.at > now ? "in " + formatDuration(deadline.at - now) : "(passed)"}`
                      : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
