"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmButton, FormMessage } from "@/components/forms";
import { testPaymentAction } from "./actions";

export function TestPaymentForm({ real }: { real: boolean }) {
  const [state, action] = useActionState(testPaymentAction, undefined);
  return (
    <form action={action} className="stack">
      <FormMessage state={state} />
      <div>
        <ConfirmButton
          className="btn-secondary"
          message={real ? "Open Clover to pay a real $1? The card is charged. Refund it in Clover afterward. It doesn't affect any organization." : "Open Clover's test page for a pretend $1 payment? No real money moves."}
        >
          Make a $1 test payment
        </ConfirmButton>
      </div>
    </form>
  );
}

/** Checks for Clover's confirmation every few seconds for two minutes. */
export function WaitForClover() {
  const router = useRouter();
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (tries >= 40) return;
    const id = setTimeout(() => {
      setTries(tries + 1);
      router.refresh();
    }, 3000);
    return () => clearTimeout(id);
  }, [tries, router]);
  return (
    <p className="alert alert-warn" role="status">
      {tries < 40
        ? "Waiting for Clover's confirmation. If you canceled, nothing was charged and you can ignore this."
        : "No confirmation after two minutes. If you paid, check the webhook address and signing secret in Clover, and the site's logs in Vercel for \"clover webhook\"."}
    </p>
  );
}
