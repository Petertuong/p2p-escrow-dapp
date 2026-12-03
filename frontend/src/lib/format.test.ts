import { describe, expect, it } from "vitest";
import { zeroAddress } from "viem";
import { formatAmount, formatDuration, sameAddr } from "./format";

const usdc = "0x5fbdb2315678afecb367f032d93f642f64180aa3";

describe("format", () => {
  it("formats ETH and mUSDC amounts with the right decimals", () => {
    expect(formatAmount(10n ** 17n, zeroAddress)).toBe("0.1 ETH");
    expect(formatAmount(1_234_500_000n, usdc)).toBe("1,234.5 mUSDC");
    expect(formatAmount(0n, usdc)).toBe("0 mUSDC");
  });
  it("formats durations with the two biggest units", () => {
    expect(formatDuration(93784)).toBe("1d 2h");
    expect(formatDuration(3600)).toBe("1h");
    expect(formatDuration(59)).toBe("59s");
    expect(formatDuration(-5)).toBe("0s");
  });
  it("compares addresses case-insensitively", () => {
    expect(sameAddr("0xAbC", "0xabc")).toBe(true);
    expect(sameAddr(undefined, "0xabc")).toBe(false);
  });
});
