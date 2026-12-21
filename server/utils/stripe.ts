// Payments. The card is only authorized while the form is being filled in; the money is taken when
// the response is saved. If it never is, the hold runs out on its own and nobody is charged.

import type { Form } from "../db/schema";
import { paymentAmount, type Env } from "../../shared/forms/logic";
import { fmtMoney, toMinor } from "../../shared/forms/money";
import type { FormField, PaymentValue } from "../../shared/forms/types";

type Intent = { id: string; status: string; amount: number; amount_capturable: number; amount_received: number; currency: string; client_secret: string; metadata: Record<string, string> };

export async function stripe<T>(secret: string, path: string, body?: Record<string, string>, idempotencyKey?: string): Promise<T> {
  const res = await fetch(`${env.stripe.apiUrl}${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${secret}`, ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}), ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
    body: body && new URLSearchParams(body),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  if (res.status === 401) throw new Error("Stripe didn't accept that secret key");
  if (!res.ok) throw new Error(json.error?.message ?? `Stripe answered HTTP ${res.status}`);
  return json as T;
}

const secretFor = async (form: Pick<Form, "id">, field: FormField) => {
  const account = await connection(form.id, "stripe", field.payment?.connectionId);
  if (!account) throw new Error("This form's Stripe account isn't connected anymore");
  return unseal(account.secret);
};

export const amountDue = (field: FormField, env: Env) => toMinor(paymentAmount(field, env), field.payment?.currency ?? "usd");

export async function startPayment(form: Form, field: FormField, amount: number) {
  const secret = await secretFor(form, field);
  const intent = await stripe<Intent>(secret, "/payment_intents", {
    amount: String(amount),
    currency: field.payment!.currency,
    capture_method: "manual",
    "payment_method_types[]": "card",
    description: form.title.slice(0, 300),
    "metadata[form]": form.id,
    "metadata[field]": field.id,
  });
  return intent.client_secret;
}

/**
 * Checks a card hold covers what's owed now. Returns the answer to save and `capture`, which takes
 * the money; call it last, inside the transaction that saves the response.
 */
export async function checkPayment(form: Form, field: FormField, paid: PaymentValue, due: number, before: PaymentValue | undefined): Promise<{ error: string } | { value: PaymentValue; capture: () => Promise<void> }> {
  const { currency } = field.payment!;
  if (before?.id === paid.id) {
    if (due > before.amount) return { error: `The total went up from ${fmtMoney(before.amount, before.currency)}, and this was already paid` };
    return { value: before, capture: async () => {} };
  }
  const secret = await secretFor(form, field);
  const intent = await stripe<Intent>(secret, `/payment_intents/${paid.id}`);
  if (intent.metadata.form !== form.id || intent.metadata.field !== field.id || intent.currency !== currency) return { error: "Add your card again" };
  // Charged, but saving the response failed after that. The caller makes sure no other response used it.
  if (intent.status === "succeeded" && intent.amount_received >= due) return { value: { id: intent.id, amount: intent.amount_received, currency }, capture: async () => {} };
  if (intent.status !== "requires_capture") return { error: "Your card needs to be added again" };
  if (intent.amount_capturable < due) return { error: `The total is now ${fmtMoney(due, currency)}. Add your card again.` };
  return {
    value: { id: intent.id, amount: due, currency },
    capture: async () => {
      await stripe(secret, `/payment_intents/${intent.id}/capture`, { amount_to_capture: String(due) }, `capture-${intent.id}`);
    },
  };
}
