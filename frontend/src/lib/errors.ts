import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError, InsufficientFundsError } from "viem";
import { STATE_NAMES } from "./format";
import { usdcAbi } from "../contracts";

// Token errors (e.g. ERC20InsufficientBalance) bubble up through the escrow,
// so we add them to every ABI we simulate with, to be able to decode them.
export const tokenErrors = usdcAbi.filter((item) => item.type === "error");

// One readable message for every custom error in P2PEscrow (plus the token and OpenZeppelin errors).
const MESSAGES: Record<string, string> = {
  InvalidState: "This action is not allowed in the deal's current state.",
  NotAuthorized: "Your account is not allowed to do this for this deal.",
  InvalidParties: "Buyer, seller and arbiter must be three different, non-zero addresses.",
  InvalidAmount: "Invalid amount: it must be above zero, and the ETH sent must match it.",
  InvalidWindow: "Time windows must be between 1 hour and 90 days.",
  InvalidChoice: "Choose either Release or Refund.",
  TokenNotAllowed: "This token is not accepted by the escrow.",
  UnsupportedToken: "This token takes a fee on transfer, so it is not supported.",
  DeadlinePassed: "Too late: the deadline for this action has passed.",
  DeadlineNotReached: "Too early: this action unlocks after the deadline.",
  AlreadyVoted: "You have already voted on this dispute.",
  NothingToWithdraw: "You have nothing to withdraw in this currency.",
  EthTransferFailed: "The ETH transfer to your address failed.",
  OwnableUnauthorizedAccount: "Only the contract owner can do this.",
  ReentrancyGuardReentrantCall: "Reentrant call blocked.",
  ERC20InsufficientBalance: "Not enough mUSDC in your wallet. Get some from the Faucet page.",
  ERC20InsufficientAllowance: "The escrow is not approved to spend this much mUSDC. Approve first.",
};

/** Turns any wallet/RPC/contract error into a short sentence for the user. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof BaseError)) return error instanceof Error ? error.message : String(error);

  if (error.walk((e) => e instanceof UserRejectedRequestError)) return "You rejected the transaction in your wallet.";
  if (error.walk((e) => e instanceof InsufficientFundsError)) return "Not enough ETH in your wallet to pay for this transaction and its gas.";

  const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
  if (revert instanceof ContractFunctionRevertedError) {
    const name = revert.data?.errorName;
    if (name === "InvalidState") {
      const actual = Number(revert.data?.args?.[0]);
      return `${MESSAGES.InvalidState} (The deal is ${STATE_NAMES[actual] ?? "unknown"}.)`;
    }
    if (name && MESSAGES[name]) return MESSAGES[name];
    if (name) return `The contract rejected the transaction (${name}).`;
    if (revert.reason) return `The contract rejected the transaction: ${revert.reason}`;
  }

  if (/nonce/i.test(error.message)) return "Nonce mismatch. If you restarted Anvil, clear the activity data in MetaMask (Settings → Advanced).";
  if (/chain/i.test(error.shortMessage) && /mismatch|does not match/i.test(error.message)) return "Your wallet is on a different network. Switch network and try again.";
  return error.shortMessage || error.message;
}
