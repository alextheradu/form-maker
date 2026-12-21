<script setup lang="ts">
// A card form drawn by Stripe, so card numbers never touch this app. Adding a card only places a hold;
// the server takes the money when the response is saved.
import type { FormField, PaymentValue } from "#shared/forms/types";
import { fmtMoney } from "#shared/forms/money";
import { RUN } from "../context";

type StripeElement = { mount: (el: HTMLElement) => void; on: (event: "ready" | "loaderror", fn: () => void) => void };
type Elements = { create: (kind: "payment", o: object) => StripeElement; submit: () => Promise<{ error?: { message?: string } }>; update: (o: object) => void };
type Stripe = { elements: (o: object) => Elements; confirmPayment: (o: object) => Promise<{ error?: { message?: string }; paymentIntent?: { id: string; status: string } }> };
const loaded = () => (window as unknown as { Stripe?: (key: string) => Stripe }).Stripe;

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [PaymentValue | null] }>();
const run = inject(RUN)!;
const currency = computed(() => props.field.payment?.currency ?? "usd");
const due = computed(() => run.due(props.field));
const total = computed(() => fmtMoney(due.value, currency.value));
const paid = computed(() => (props.modelValue && typeof props.modelValue === "object" ? (props.modelValue as PaymentValue) : null));
/** The card on file covers the total. If the total grew, a new hold is needed. */
const covered = computed(() => !!paid.value && paid.value.amount >= due.value && !props.invalid);
const live = computed(() => !run.static && !run.preview && due.value > 0 && !covered.value);

const box = ref<HTMLElement | null>(null);
const state = ref<"loading" | "ready" | "busy">("loading");
const error = ref<string | null>(null);
let stripe: Stripe | null = null;
let elements: Elements | null = null;

const post = <T,>(body: object) => $fetch<T>(`/api/f/${run.slug}/payment`, { method: "POST", headers: run.headers(), body: { fieldId: props.field.id, ...body } });
const messageOf = (e: unknown) => (e as { data?: { statusMessage?: string } }).data?.statusMessage ?? (e as Error).message ?? "Something went wrong. Try again.";

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (loaded()) return resolve();
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Couldn't load the card form"));
    document.head.append(script);
  });
}
async function mount() {
  const host = box.value;
  if (!host) return;
  state.value = "loading";
  error.value = null;
  try {
    const setup = await post<{ publishableKey: string; scriptUrl: string }>({ setup: true });
    await loadScript(setup.scriptUrl);
    if (box.value !== host) return;
    const css = getComputedStyle(host);
    const theme = (name: string) => css.getPropertyValue(name).trim();
    stripe = loaded()!(setup.publishableKey);
    elements = stripe.elements({
      mode: "payment",
      amount: due.value,
      currency: currency.value,
      captureMethod: "manual",
      paymentMethodTypes: ["card"],
      appearance: { variables: { colorPrimary: theme("--fw-primary"), colorText: theme("--fw-input-text"), colorBackground: theme("--fw-card-solid"), colorDanger: theme("--fw-error"), borderRadius: theme("--fw-input-radius") } },
    });
    const card = elements.create("payment", { layout: "tabs" });
    card.on("ready", () => (state.value = "ready"));
    card.on("loaderror", () => (error.value = "Couldn't load the card form"));
    card.mount(host);
  } catch (e) {
    error.value = messageOf(e);
  }
}
// The box comes and goes with page transitions and with "Use another card".
watch(box, (el) => el && mount());
watch(due, (amount) => amount > 0 && elements?.update({ amount }));

async function addCard() {
  if (!stripe || !elements) return;
  state.value = "busy";
  error.value = null;
  try {
    const checked = await elements.submit();
    if (checked.error) throw new Error(checked.error.message);
    const intent = await post<{ clientSecret: string; amount: number; currency: string }>({ answers: run.answers(), url: run.url });
    const result = await stripe.confirmPayment({ elements, clientSecret: intent.clientSecret, redirect: "if_required", confirmParams: { return_url: window.location.href } });
    if (result.error) throw new Error(result.error.message);
    if (result.paymentIntent?.status !== "requires_capture") throw new Error("Your bank didn't approve the card. Try another.");
    emit("update:modelValue", { id: result.paymentIntent.id, amount: intent.amount, currency: intent.currency });
  } catch (e) {
    error.value = messageOf(e);
  }
  state.value = "ready";
}
</script>

<template>
  <div :id="inputId" class="fw-pay">
    <div class="fw-pay-total"><span>Total</span><strong>{{ total }}</strong></div>
    <p v-if="due <= 0" class="fw-help">There's nothing to pay.</p>
    <p v-else-if="covered" class="fw-pay-done"><UIcon name="i-lucide-circle-check" /><span>Card added. You'll be charged {{ total }} when you submit.</span><button v-if="!disabled" type="button" class="fw-link-btn" @click="emit('update:modelValue', null)">Use another card</button></p>
    <template v-else-if="live">
      <div ref="box" class="fw-pay-card" />
      <p v-if="state === 'loading' && !error" class="fw-help">Loading the card form</p>
      <button v-else-if="state !== 'loading'" type="button" class="fw-btn fw-btn-secondary" :disabled="state === 'busy' || disabled" @click="addCard"><UIcon v-if="state === 'busy'" name="i-lucide-loader-circle" class="fw-spinning" />Add card</button>
      <p class="fw-help">You're charged when you submit, not before.</p>
    </template>
    <template v-else>
      <div class="fw-input fw-pay-sample"><UIcon name="i-lucide-credit-card" /><span>Card number</span><span>MM / YY</span><span>CVC</span></div>
      <p v-if="run.preview && !run.static" class="fw-help">Payments are off in the preview, so you can submit without one.</p>
    </template>
    <p v-if="error" class="fw-error" role="alert">{{ error }}</p>
  </div>
</template>
