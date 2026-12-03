import { useReadContracts } from "wagmi";
import { zeroAddress, type Address } from "viem";
import { escrowAbi } from "../contracts";
import { useApp } from "../hooks/useApp";
import { useTx } from "../hooks/useTx";
import { formatAmount } from "../lib/format";

/** Money the escrow owes the user (from settled deals), with a Withdraw button per currency. */
export function Balances() {
  const { address, chainId, dep } = useApp();
  const { send, busy } = useTx();
  const tokens: Address[] = [zeroAddress, dep.usdc];

  const { data } = useReadContracts({
    contracts: tokens.map((token) => ({
      address: dep.escrow,
      abi: escrowAbi,
      functionName: "balances" as const,
      args: [address, token] as const,
      chainId,
    })),
    allowFailure: false,
  });

  return (
    <div className="balances">
      <span className="muted">Withdrawable:</span>
      {tokens.map((token, i) => {
        const amount = data?.[i] ?? 0n;
        return (
          <span key={token} className="row">
            <span>{formatAmount(amount, token)}</span>
            <button
              className="small-btn"
              disabled={busy || amount === 0n}
              onClick={() =>
                send(`Withdraw ${formatAmount(amount, token)}`, {
                  abi: escrowAbi,
                  address: dep.escrow,
                  functionName: "withdraw",
                  args: [token],
                  chainId,
                })
              }
            >
              Withdraw
            </button>
          </span>
        );
      })}
    </div>
  );
}
