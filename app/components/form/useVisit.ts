// What this browser remembers about filling in a form: the token that owns anonymous responses,
// a visit id for analytics, and a local copy of answers in case the tab closes.
import type { Answers, FormDefinition } from "#shared/forms/types";
import { withoutPasswords } from "#shared/forms/logic";

const KEEP_LOCAL_MS = 7 * 86_400_000;
const random = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => (b % 36).toString(36)).join("");

function remembered(storage: Storage, key: string, make: () => string) {
  const saved = storage.getItem(key);
  if (saved && /^[A-Za-z0-9_-]{8,100}$/.test(saved)) return saved;
  const fresh = make();
  storage.setItem(key, fresh);
  return fresh;
}

export function useVisit(form: () => { id: string; slug: string; definition: FormDefinition; versionId?: string | null }, opts: { live: () => boolean; saveDrafts: () => boolean }) {
  const visitor = () => remembered(sessionStorage, "fw_visitor", () => random(12));
  const headers = (): Record<string, string> => (import.meta.client ? { "x-fw-token": remembered(localStorage, "fw_token", () => random(32)), "x-fw-visitor": visitor() } : {});
  const localKey = () => `fw:${form().id}:${form().versionId ?? "draft"}`;
  const startedAt = ref<string | null>(null);

  function track(kind: "view" | "start" | "page", pageId: string | null = null) {
    if (!import.meta.client || !opts.live()) return;
    if (kind === "view") {
      const key = `fw_viewed:${form().id}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    }
    // Analytics never gets in the way of filling in the form.
    $fetch(`/api/f/${form().slug}/event`, { method: "POST", body: { visitorId: visitor(), kind, pageId } }).catch(() => {});
  }

  const pushDraft = debounce((answers: Answers) => {
    if (opts.live() && opts.saveDrafts()) $fetch(`/api/f/${form().slug}/draft`, { method: "POST", headers: headers(), body: { answers } }).catch(() => {});
  }, 1500);

  function remember(all: Answers) {
    const answers = withoutPasswords(form().definition, all);
    if (!startedAt.value) {
      startedAt.value = new Date().toISOString();
      track("start");
    }
    if (!opts.live()) return;
    try {
      localStorage.setItem(localKey(), JSON.stringify({ answers, at: Date.now() }));
    } catch {
      // Storage is full or turned off; the server draft still works.
    }
    pushDraft(answers);
  }

  function recall(): Answers | null {
    try {
      const saved = JSON.parse(localStorage.getItem(localKey()) ?? "null") as { answers: Answers; at: number } | null;
      return saved && Date.now() - saved.at < KEEP_LOCAL_MS ? saved.answers : null;
    } catch {
      return null;
    }
  }
  function forget() {
    try {
      localStorage.removeItem(localKey());
    } catch {
      // Nothing was stored.
    }
  }

  return { headers, track, remember, recall, forget, startedAt };
}
