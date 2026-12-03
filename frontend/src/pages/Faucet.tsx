import { useBalance, useReadContract } from "wagmi";
import { parseUnits, zeroAddress } from "viem";
import { usdcAbi } from "../contracts";
import { useApp } from "../hooks/useApp";
import { useTx } from "../hooks/useTx";
import { formatAmount } from "../lib/format";

const MINT_AMOUNT = parseUnits("1000", 6);

export function Faucet() {
  const { address, chainId, dep } = useApp();
  const { send, busy } = useTx();
  const eth = useBalance({ address, chainId });
  const usdc = useReadContract({ address: dep.usdc, abi: usdcAbi, functionName: "balanceOf", args: [address], chainId });

  return (
    <div className="card">
      <h2>Faucet</h2>
      <p>Your wallet holds:</p>
      <ul>
        <li>{eth.data ? formatAmount(eth.data.value, zeroAddress) : "…"}</li>
        <li>{usdc.data !== undefined ? formatAmount(usdc.data, dep.usdc) : "…"}</li>
      </ul>
      <p className="muted">
        mUSDC is a test stablecoin (6 decimals, like real USDC). Anyone can mint it. It has no real value.
        {chainId === 11155111 && " For Sepolia ETH, use a public Sepolia faucet."}
      </p>
      <button
        disabled={busy}
        onClick={() =>
          send("Mint 1,000 mUSDC", {
            abi: usdcAbi,
            address: dep.usdc,
            functionName: "mint",
            args: [address, MINT_AMOUNT],
            chainId,
          })
        }
      >
        Mint 1,000 mUSDC to me
      </button>
    </div>
  );
}
