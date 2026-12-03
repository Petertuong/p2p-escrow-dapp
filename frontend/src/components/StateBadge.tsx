import { STATE_NAMES } from "../lib/format";

export function StateBadge({ state }: { state: number }) {
  const name = STATE_NAMES[state] ?? "Unknown";
  return <span className={`badge state-${name.toLowerCase()}`}>{name}</span>;
}
