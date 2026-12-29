import { describe, expect, it } from "vitest";
import { parseCloverEvent } from "../lib/clover-event";
import { addDays, addInterval, billingState, currentReminder, dueDate, money, periodFor, type BillingFacts } from "../lib/billing-rules";

const d = (s: string) => new Date(`${s}T15:00:00Z`);
const facts = (f: Partial<BillingFacts>): BillingFacts => ({ isComplimentary: false, trialEndsAt: null, paidThrough: null, ...f });

describe("billing dates", () => {
  it("adds months and years, clamping to the end of the month", () => {
    expect(addInterval(d("2027-01-31"), "monthly")).toEqual(d("2027-02-28"));
    expect(addInterval(d("2026-12-15"), "monthly")).toEqual(d("2027-01-15"));
    expect(addInterval(d("2028-02-29"), "annual")).toEqual(d("2029-02-28"));
  });
  it("moves through trial, grace and lapsed at the right moments", () => {
    const b = facts({ trialEndsAt: d("2027-01-30") });
    expect(billingState(facts({}))).toBe("not_started");
    expect(billingState(b, d("2027-01-29"))).toBe("trial");
    expect(billingState(b, d("2027-01-30"))).toBe("grace");
    expect(billingState(b, d("2027-02-12"))).toBe("grace");
    expect(billingState(b, d("2027-02-13"))).toBe("lapsed");
    expect(billingState({ ...b, isComplimentary: true }, d("2030-01-01"))).toBe("free");
  });
  it("uses the later of trial and paid-through", () => {
    expect(dueDate(facts({ trialEndsAt: d("2027-03-01"), paidThrough: d("2027-02-01") }))).toEqual(d("2027-03-01"));
  });
  it("runs a payment from the due date when early or in grace, otherwise from today", () => {
    const b = facts({ trialEndsAt: d("2027-01-30") });
    expect(periodFor(b, "annual", d("2027-01-10"))).toEqual({ start: d("2027-01-30"), end: d("2028-01-30") });
    expect(periodFor(b, "monthly", d("2027-02-10"))).toEqual({ start: d("2027-01-30"), end: d("2027-02-28") });
    expect(periodFor(b, "monthly", d("2027-03-05"))).toEqual({ start: d("2027-03-05"), end: d("2027-04-05") });
  });
  it("picks one reminder at a time", () => {
    const trial = facts({ trialEndsAt: d("2027-01-30") });
    const at = (b: BillingFacts, i: "monthly" | "annual" | null, off: number) => currentReminder(b, i, addDays(dueDate(b)!, off))?.day ?? null;
    expect([-8, -7, -2, -1, 0, 2, 3, 7, 13, 14].map((o) => at(trial, null, o))).toEqual([null, -7, -7, -1, 0, 0, 3, 7, 13, null]);
    const paid = facts({ paidThrough: d("2027-06-30") });
    expect([-31, -30, -7, -1].map((o) => at(paid, "annual", o))).toEqual([null, -30, -7, -1]);
    expect([-6, -5, -1].map((o) => at(paid, "monthly", o))).toEqual([null, -5, -1]);
    expect(currentReminder({ ...paid, isComplimentary: true }, "annual", d("2027-06-30"))).toBeNull();
  });
  it("formats money", () => {
    expect([money(1995), money(19900)]).toEqual(["$19.95", "$199"]);
  });
});

describe("Clover webhook body", () => {
  it("reads the checkout number the way live webhooks send it", () => {
    const live = { type: "PAYMENT", id: "PAY1", merchantId: "MID", created: 1, status: "APPROVED", message: "Approved", checkoutSessionId: "abc" };
    expect(parseCloverEvent(JSON.stringify(live))).toEqual({ type: "PAYMENT", status: "APPROVED", merchantId: "MID", paymentId: "PAY1", checkoutSessionId: "abc" });
  });
  it("accepts the older form and rejects anything else", () => {
    expect(parseCloverEvent('{"type":"PAYMENT","data":"old"}')?.checkoutSessionId).toBe("old");
    expect(parseCloverEvent('{"type":"PAYMENT"}')?.checkoutSessionId).toBeNull();
    expect(parseCloverEvent("not json")).toBeNull();
    expect(parseCloverEvent("[]")).toBeNull();
  });
});
