import { formatUnits, zeroAddress, type Address } from "viem";

// Same order as the Solidity enum P2PEscrow.State
export const STATE_NAMES = ["None", "Created", "Accepted", "Delivered", "Disputed", "Released", "Refunded", "Cancelled"] as const;
export const State = { None: 0, Created: 1, Accepted: 2, Delivered: 3, Disputed: 4, Released: 5, Refunded: 6, Cancelled: 7 } as const;
export const Resolution = { None: 0, Release: 1, Refund: 2 } as const;
export const RESOLUTION_NAMES = ["—", "Release to seller", "Refund buyer"] as const;

export const isFinal = (state: number) => state >= State.Released;

export const isEth = (token: Address) => token.toLowerCase() === zeroAddress;
export const tokenSymbol = (token: Address) => (isEth(token) ? "ETH" : "mUSDC");
export const tokenDecimals = (token: Address) => (isEth(token) ? 18 : 6);

/** 1234500000n (mUSDC) -> "1,234.5 mUSDC" */
export function formatAmount(amount: bigint, token: Address): string {
  const [whole, frac] = formatUnits(amount, tokenDecimals(token)).split(".");
  const grouped = BigInt(whole).toLocaleString("en-US");
  const shortFrac = frac ? "." + frac.slice(0, 6).replace(/0+$/, "") : "";
  return `${grouped}${shortFrac === "." ? "" : shortFrac} ${tokenSymbol(token)}`;
}

export const shortAddr = (a?: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

export const sameAddr = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** 93784 -> "1d 2h 3m" (at most the two biggest units) */
export function formatDuration(seconds: number): string {
  if (seconds <= 0) return "0s";
  const parts: string[] = [];
  const units: [string, number][] = [["d", 86400], ["h", 3600], ["m", 60], ["s", 1]];
  for (const [label, size] of units) {
    const n = Math.floor(seconds / size);
    if (n > 0) {
      parts.push(`${n}${label}`);
      seconds -= n * size;
    }
    if (parts.length === 2) break;
  }
  return parts.join(" ");
}

export function formatDate(unixSeconds: number | bigint): string {
  return new Date(Number(unixSeconds) * 1000).toLocaleString();
}
