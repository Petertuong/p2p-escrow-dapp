import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useBalance, useReadContract } from "wagmi";
import { isAddress, parseEventLogs, parseUnits, zeroAddress, type Address } from "viem";
import { escrowAbi, usdcAbi } from "../contracts";
import { useApp } from "../hooks/useApp";
import { useTx } from "../hooks/useTx";
import { formatAmount, sameAddr, tokenDecimals } from "../lib/format";

const HOUR = 3600;
const WINDOWS = [
  { label: "1 hour", seconds: HOUR },
  { label: "1 day", seconds: 24 * HOUR },
  { label: "3 days", seconds: 3 * 24 * HOUR },
  { label: "7 days", seconds: 7 * 24 * HOUR },
  { label: "30 days", seconds: 30 * 24 * HOUR },
];

/** Same checks as the contract, so most mistakes are caught before sending. */
function validate(me: Address, seller: string, arbiter: string, amount: bigint | null): string | null {
  if (!isAddress(seller)) return "Seller must be a valid address (0x…).";
  if (!isAddress(arbiter)) return "Arbiter must be a valid address (0x…).";
  if (seller === zeroAddress || arbiter === zeroAddress) return "Addresses cannot be the zero address.";
  if (sameAddr(seller, me) || sameAddr(arbiter, me) || sameAddr(seller, arbiter))
    return "Buyer (you), seller and arbiter must be three different addresses.";
  if (amount === null || amount <= 0n) return "Amount must be a number greater than zero.";
  return null;
}

export function CreateDeal() {
  const { address, chainId, dep } = useApp();
  const navigate = useNavigate();
  const { send, busy } = useTx();

  const [seller, setSeller] = useState("");
  const [arbiter, setArbiter] = useState("");
  const [useUsdc, setUseUsdc] = useState(false);
  const [amountText, setAmountText] = useState("");
  const [deliveryWindow, setDeliveryWindow] = useState(3 * 24 * HOUR);
  const [reviewWindow, setReviewWindow] = useState(3 * 24 * HOUR);
  const [touched, setTouched] = useState(false);

  const token: Address = useUsdc ? dep.usdc : zeroAddress;
  let amount: bigint | null = null;
  try {
    amount = amountText.trim() ? parseUnits(amountText.trim(), tokenDecimals(token)) : null;
  } catch {
    amount = null;
  }

  const ethBalance = useBalance({ address, chainId });
  const usdcBalance = useReadContract({ address: dep.usdc, abi: usdcAbi, functionName: "balanceOf", args: [address], chainId });
  const allowance = useReadContract({
    address: dep.usdc,
    abi: usdcAbi,
    functionName: "allowance",
    args: [address, dep.escrow],
    chainId,
  });

  const walletBalance = useUsdc ? usdcBalance.data : ethBalance.data?.value;
  const error = validate(address, seller, arbiter, amount);
  const needsApproval = useUsdc && amount !== null && (allowance.data ?? 0n) < amount;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (error || amount === null) return;

    if (needsApproval) {
      // Step 1 of 2 for tokens: let the escrow pull exactly this amount.
      await send("Approve mUSDC", {
        abi: usdcAbi,
        address: dep.usdc,
        functionName: "approve",
        args: [dep.escrow, amount],
        chainId,
      });
      return;
    }

    const receipt = await send("Create deal", {
      abi: escrowAbi,
      address: dep.escrow,
      functionName: "createDeal",
      args: [seller as Address, arbiter as Address, token, amount, deliveryWindow, reviewWindow],
      value: useUsdc ? 0n : amount,
      chainId,
    });
    if (!receipt) return;
    // Read the new deal id from the DealCreated event and open the deal page.
    const [created] = parseEventLogs({ abi: escrowAbi, eventName: "DealCreated", logs: receipt.logs });
    if (created) navigate(`/deal/${created.args.id}`);
  }

  return (
    <form className="card form" onSubmit={onSubmit}>
      <h2>Create a deal</h2>
      <p className="muted">You are the buyer. Your payment is locked in the escrow until the deal ends.</p>

      <label>
        Seller address
        <input value={seller} onChange={(e) => setSeller(e.target.value)} placeholder="0x…" spellCheck={false} />
      </label>
      <label>
        Arbiter address (a neutral third party, used only for disputes)
        <input value={arbiter} onChange={(e) => setArbiter(e.target.value)} placeholder="0x…" spellCheck={false} />
      </label>

      <div className="grid2">
        <label>
          Currency
          <select value={useUsdc ? "usdc" : "eth"} onChange={(e) => setUseUsdc(e.target.value === "usdc")}>
            <option value="eth">ETH</option>
            <option value="usdc">mUSDC (test stablecoin)</option>
          </select>
        </label>
        <label>
          Amount
          <input value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="0.1" inputMode="decimal" />
          <span className="muted small">
            Wallet: {walletBalance !== undefined ? formatAmount(walletBalance, token) : "…"}
          </span>
        </label>
        <label>
          Delivery window (after the seller accepts)
          <select value={deliveryWindow} onChange={(e) => setDeliveryWindow(Number(e.target.value))}>
            {WINDOWS.map((w) => (
              <option key={w.seconds} value={w.seconds}>
                {w.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Review window (after delivery)
          <select value={reviewWindow} onChange={(e) => setReviewWindow(Number(e.target.value))}>
            {WINDOWS.map((w) => (
              <option key={w.seconds} value={w.seconds}>
                {w.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {touched && error && <p className="error">{error}</p>}

      <button type="submit" disabled={busy || (touched && !!error)}>
        {busy ? "Waiting…" : !useUsdc ? "Create deal and lock payment" : needsApproval ? "Step 1/2: Approve mUSDC" : "Step 2/2: Create deal"}
      </button>
    </form>
  );
}
