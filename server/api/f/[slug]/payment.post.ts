// Starts a card payment, or with `setup` just says which Stripe account draws the card form. The amount is worked out here from the answers, never taken from the browser.
import type { StripeConfig } from "../../../../shared/integrations";
import { pruneDraft, validateAnswers } from "../../../../shared/forms/logic";

export default defineEventHandler(async (event) => {
  rateLimit(event, "payment", 15, 60);
  const body = (await readBody<{ fieldId?: string; setup?: boolean; answers?: unknown; url?: Record<string, string> }>(event)) ?? {};
  const { form, view, field, user, preview } = await fieldRequest(event, ["payment"], body.fieldId);
  if (preview) throw createError({ statusCode: 409, statusMessage: "Payments are off in the preview" });
  if (body.setup) {
    const account = await connection(form.id, "stripe", field.payment?.connectionId);
    if (!account) throw createError({ statusCode: 409, statusMessage: "This form's Stripe account isn't connected anymore" });
    return { publishableKey: (account.config as StripeConfig).publishableKey, scriptUrl: env.stripe.scriptUrl };
  }
  const url = Object.fromEntries(Object.entries(body.url ?? {}).filter(([, v]) => typeof v === "string"));
  const { walk } = validateAnswers(view.def, pruneDraft(view.def, body.answers), respondentOf(user), url);
  const amount = amountDue(field, walk.env);
  if (amount <= 0) throw createError({ statusCode: 409, statusMessage: "There's nothing to pay" });
  try {
    return { clientSecret: await startPayment(form, field, amount), amount, currency: field.payment!.currency };
  } catch (e) {
    throw unavailable(e);
  }
});
