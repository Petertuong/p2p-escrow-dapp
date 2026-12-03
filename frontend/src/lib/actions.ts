import { formatDuration, Resolution, sameAddr, State } from "./format";

/** The deal fields the rules need (a subset of the struct returned by getDeal). */
export type DealLike = {
  state: number;
  buyer: string;
  seller: string;
  arbiter: string;
  deliveryDeadline: number;
  reviewDeadline: number;
  disputeDeadline: number;
};

// Deal functions that take only the deal id.
export type DealFn = "cancel" | "accept" | "markDelivered" | "claimPayment" | "refundBuyer" | "confirm" | "raiseDispute" | "claimRefund" | "resolveTimeout";

export type Action = {
  label: string;
  functionName: DealFn | "voteResolution";
  choice?: number; // only for voteResolution
  blockedReason?: string; // shown when the button is disabled
  confirm?: string; // ask before sending (irreversible actions)
  danger?: boolean;
};

/** Contract rule "only after deadline" (block.timestamp > deadline). */
function after(now: number, deadline: number): string | undefined {
  return now > deadline ? undefined : `available in ${formatDuration(deadline - now + 1)}`;
}
/** Contract rule "only until deadline" (block.timestamp <= deadline). */
function until(now: number, deadline: number): string | undefined {
  return now <= deadline ? undefined : "deadline passed";
}

/**
 * The buttons a user may press, mirroring the contract's rules
 * (role + current state + current time). See table 3.2 in the plan.
 */
export function actionsFor(deal: DealLike, me: string, now: number, myVote: number): Action[] {
  const isBuyer = sameAddr(deal.buyer, me);
  const isSeller = sameAddr(deal.seller, me);
  const isArbiter = sameAddr(deal.arbiter, me);
  const actions: Action[] = [];
  const refundBuyer: Action = {
    label: "Refund buyer",
    functionName: "refundBuyer",
    confirm: "Give up this deal and refund the buyer? This cannot be undone.",
    danger: true,
  };

  switch (deal.state) {
    case State.Created:
      if (isBuyer) actions.push({ label: "Cancel deal", functionName: "cancel", confirm: "Cancel this deal and get your money back?", danger: true });
      if (isSeller) actions.push({ label: "Accept deal", functionName: "accept" });
      break;

    case State.Accepted:
      if (isBuyer) actions.push({ label: "Claim refund (seller missed deadline)", functionName: "claimRefund", blockedReason: after(now, deal.deliveryDeadline) });
      if (isSeller) {
        actions.push({ label: "Mark as delivered", functionName: "markDelivered", blockedReason: until(now, deal.deliveryDeadline) });
        actions.push(refundBuyer);
      }
      break;

    case State.Delivered:
      if (isBuyer) {
        actions.push({ label: "Confirm delivery and pay seller", functionName: "confirm", confirm: "Release the payment to the seller? This cannot be undone." });
        actions.push({ label: "Raise dispute", functionName: "raiseDispute", blockedReason: until(now, deal.reviewDeadline), danger: true });
      }
      if (isSeller) {
        actions.push({ label: "Claim payment (review period over)", functionName: "claimPayment", blockedReason: after(now, deal.reviewDeadline) });
        actions.push(refundBuyer);
      }
      break;

    case State.Disputed: {
      if (isBuyer || isSeller || isArbiter) {
        const voteBlocked = myVote !== Resolution.None ? "you already voted" : until(now, deal.disputeDeadline);
        actions.push({ label: "Vote: release to seller", functionName: "voteResolution", choice: Resolution.Release, blockedReason: voteBlocked });
        actions.push({ label: "Vote: refund buyer", functionName: "voteResolution", choice: Resolution.Refund, blockedReason: voteBlocked });
      }
      if (isSeller) actions.push(refundBuyer);
      // Anyone may close an expired dispute (the buyer is refunded by default).
      actions.push({ label: "Resolve timeout (refund buyer)", functionName: "resolveTimeout", blockedReason: after(now, deal.disputeDeadline) });
      break;
    }
  }
  return actions;
}
