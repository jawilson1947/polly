"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SUPPORT_EMAIL } from "@/lib/site";

/** What happened after coming back from Clover. While Clover's confirmation is on its way, it checks again every few seconds. */
export function PaymentResult({ result, status }: { result: string; status: string | null }) {
  const router = useRouter();
  const [tries, setTries] = useState(0);
  const waiting = result === "success" && (status === "pending" || status === "expired");
  useEffect(() => {
    if (!waiting || tries >= 40) return;
    const id = setTimeout(() => {
      setTries(tries + 1);
      router.refresh();
    }, 3000);
    return () => clearTimeout(id);
  }, [waiting, tries, router]);

  if (status === "paid") return <p className="alert alert-ok" role="status">Payment received. Thank you! A receipt is on its way by email.</p>;
  if (waiting)
    return (
      <p className="alert alert-warn" role="status">
        {tries < 40
          ? "Confirming your payment with Clover. This usually takes a few seconds…"
          : `Clover hasn't confirmed the payment yet. Please don't pay again. If this page doesn't show it within an hour, contact ${SUPPORT_EMAIL}.`}
      </p>
    );
  if (status === "declined" || result === "failure") return <p className="alert alert-error" role="alert">The payment didn&apos;t go through and Polly wasn&apos;t paid. Try again, or use another card.</p>;
  if (result === "cancel") return <p className="alert alert-warn" role="status">Payment canceled. Nothing was charged.</p>;
  return null;
}
