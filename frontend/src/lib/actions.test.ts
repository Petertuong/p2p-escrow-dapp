import { describe, expect, it } from "vitest";
import { actionsFor, type DealLike } from "./actions";
import { Resolution, State } from "./format";

const buyer = "0x1111111111111111111111111111111111111111";
const seller = "0x2222222222222222222222222222222222222222";
const arbiter = "0x3333333333333333333333333333333333333333";
const stranger = "0x4444444444444444444444444444444444444444";
const T = 1_000_000;

const deal = (state: number, extra: Partial<DealLike> = {}): DealLike => ({
  state, buyer, seller, arbiter, deliveryDeadline: T, reviewDeadline: T, disputeDeadline: T, ...extra,
});
const names = (d: DealLike, me: string, now = T, vote = 0) =>
  actionsFor(d, me, now, vote).map((a) => `${a.functionName}${a.blockedReason ? " (blocked)" : ""}`);

describe("action rules mirror the contract (plan table 3.2)", () => {
  it("Created: buyer cancels, seller accepts", () => {
    expect(names(deal(State.Created), buyer)).toEqual(["cancel"]);
    expect(names(deal(State.Created), seller)).toEqual(["accept"]);
    expect(names(deal(State.Created), arbiter)).toEqual([]);
  });

  it("Accepted: refund only after the deadline, delivery only until it", () => {
    expect(names(deal(State.Accepted), buyer, T)).toEqual(["claimRefund (blocked)"]);
    expect(names(deal(State.Accepted), buyer, T + 1)).toEqual(["claimRefund"]);
    expect(names(deal(State.Accepted), seller, T)).toEqual(["markDelivered", "refundBuyer"]);
    expect(names(deal(State.Accepted), seller, T + 1)).toEqual(["markDelivered (blocked)", "refundBuyer"]);
  });

  it("Delivered: buyer confirms or disputes, seller claims after review", () => {
    expect(names(deal(State.Delivered), buyer, T)).toEqual(["confirm", "raiseDispute"]);
    expect(names(deal(State.Delivered), buyer, T + 1)).toEqual(["confirm", "raiseDispute (blocked)"]);
    expect(names(deal(State.Delivered), seller, T)).toEqual(["claimPayment (blocked)", "refundBuyer"]);
    expect(names(deal(State.Delivered), seller, T + 1)).toEqual(["claimPayment", "refundBuyer"]);
  });

  it("Disputed: the three parties vote once; anyone resolves after timeout", () => {
    expect(names(deal(State.Disputed), arbiter, T)).toEqual(["voteResolution", "voteResolution", "resolveTimeout (blocked)"]);
    expect(names(deal(State.Disputed), buyer, T, Resolution.Refund)).toEqual([
      "voteResolution (blocked)", "voteResolution (blocked)", "resolveTimeout (blocked)",
    ]);
    expect(names(deal(State.Disputed), seller, T)).toContain("refundBuyer");
    expect(names(deal(State.Disputed), stranger, T + 1)).toEqual(["resolveTimeout"]);
  });

  it("final states have no actions", () => {
    for (const s of [State.Released, State.Refunded, State.Cancelled]) {
      for (const who of [buyer, seller, arbiter, stranger]) expect(names(deal(s), who, T + 999)).toEqual([]);
    }
  });
});
