import { useState } from "react";
import { useConfig } from "wagmi";
import { simulateContract, waitForTransactionReceipt, writeContract } from "wagmi/actions";
import { useQueryClient } from "@tanstack/react-query";
import type { Abi, Address, ContractFunctionArgs, ContractFunctionName, TransactionReceipt } from "viem";
import { errorMessage, tokenErrors } from "../lib/errors";
import { explorerTx, type ChainId } from "../config";
import { useToasts } from "./useToasts";

type Writable = "nonpayable" | "payable";

export type TxCall<abi extends Abi, fn extends ContractFunctionName<abi, Writable>> = {
  abi: abi;
  address: Address;
  functionName: fn;
  args: ContractFunctionArgs<abi, Writable, fn>;
  value?: bigint;
  chainId: ChainId;
};

/**
 * Sends one transaction with full status reporting:
 *   1. simulate  -> catches reverts before the user pays gas
 *   2. write     -> MetaMask asks the user to sign
 *   3. wait      -> wait for the receipt (mined)
 * Each step updates a toast. On success, all cached reads are refreshed.
 */
export function useTx() {
  const config = useConfig();
  const queryClient = useQueryClient();
  const toasts = useToasts();
  const [busy, setBusy] = useState(false);

  async function send<abi extends Abi, fn extends ContractFunctionName<abi, Writable>>(
    label: string,
    call: TxCall<abi, fn>,
  ): Promise<TransactionReceipt | undefined> {
    const id = toasts.push({ kind: "info", title: label, text: "Confirm the transaction in MetaMask…" });
    setBusy(true);
    try {
      const params = { ...call, abi: [...call.abi, ...tokenErrors] };
      // The generic types of wagmi are too deep for TypeScript here; call sites are typed by TxCall.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { request } = await simulateContract(config, params as any);
      const hash = await writeContract(config, request);
      toasts.update(id, {
        kind: "pending",
        text: `Pending… tx ${hash.slice(0, 10)}… is waiting to be mined.`,
        link: explorerTx(call.chainId, hash),
      });

      const receipt = await waitForTransactionReceipt(config, { hash, chainId: call.chainId });
      if (receipt.status !== "success") throw new Error("The transaction was reverted on-chain.");

      toasts.update(id, { kind: "success", text: `Success ✓ (block ${receipt.blockNumber}, gas ${receipt.gasUsed})` });
      await queryClient.invalidateQueries(); // refresh deals, balances, allowances…
      return receipt;
    } catch (error) {
      console.error(error);
      toasts.update(id, { kind: "error", text: `Failed: ${errorMessage(error)}` });
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  return { send, busy };
}
