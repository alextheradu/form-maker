// Cloudflare Turnstile, loaded only when a form uses it.
type Turnstile = { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id: string) => void };
const api = () => (window as unknown as { turnstile?: Turnstile }).turnstile;

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (api()) return resolve();
    let script = document.querySelector<HTMLScriptElement>("script[data-turnstile]");
    if (!script) {
      script = document.createElement("script");
      script.src = `${src}${src.includes("?") ? "&" : "?"}render=explicit`;
      script.async = true;
      script.dataset.turnstile = "";
      document.head.append(script);
    }
    script.addEventListener("load", () => resolve());
    script.addEventListener("error", () => reject(new Error("Couldn't load the captcha")));
  });
}

export function useTurnstile(o: { siteKey: () => string; scriptUrl: () => string }) {
  const token = ref("");
  const el = ref<HTMLElement | null>(null);
  let widget: string | null = null;
  watch(el, async (target) => {
    widget = null;
    token.value = "";
    if (!target) return;
    await loadScript(o.scriptUrl()).catch(() => {});
    if (el.value === target && !widget) widget = api()?.render(target, { sitekey: o.siteKey(), callback: (t: string) => (token.value = t), "expired-callback": () => (token.value = "") }) ?? null;
  });
  const reset = () => {
    token.value = "";
    if (widget) api()?.reset(widget);
  };
  return { el, token, reset };
}
