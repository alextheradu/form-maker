// The form being worked on, shared by every tab under /forms/:id. Tabs change `form.value` directly;
// deep watchers save the draft.

import type { InjectionKey, Ref } from "vue";
import type { FormDefinition, FormSettings, FormRole, MemberRole } from "#shared/forms/types";
import type { Theme } from "#shared/theme/schema";
import { definitionProblems } from "#shared/forms/logic";

export type EditorForm = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  status: "draft" | "open" | "closed" | "archived";
  definition: FormDefinition;
  theme: Theme;
  settings: FormSettings;
  hasPassword: boolean;
  dirty: boolean;
  published: boolean;
  publishedVersionId: string | null;
  ownerId: string | null;
  createdAt: string;
  updatedAt: string;
  problems: string[];
};

export type AdminData = {
  form: EditorForm;
  role: FormRole;
  me: { id: string; name: string | null; email: string | null };
  owner: { id: string; name: string | null; email: string | null } | null;
  members: { email: string; role: MemberRole; userId: string | null; name: string | null; slackId: string | null }[];
  counts: Record<string, number>;
  versions: { id: string; version: number; title: string; publishedAt: string; publishedBy: string | null }[];
  url: string;
  /** `slack`: this form has a bot. The others are set up on the server. */
  integrations: { slack: boolean; email: boolean; captcha: boolean };
};

export type FormAdmin = ReturnType<typeof createFormAdmin>;
const KEY: InjectionKey<FormAdmin> = Symbol("form-admin");

const RANK: Record<FormRole, number> = { viewer: 1, reviewer: 2, editor: 3, owner: 4 };

export function createFormAdmin(id: string) {
  const data = ref<AdminData | null>(null) as Ref<AdminData | null>;
  const form = ref<EditorForm | null>(null) as Ref<EditorForm | null>;
  const saving = ref(false);
  const saveError = ref<string | null>(null);
  const savedAt = ref<Date | null>(null);
  const pending = new Set<"title" | "description" | "definition" | "theme" | "settings">();
  let ready = false;
  let inflight: Promise<void> | null = null;
  // Forwards the session cookie when this runs during server rendering.
  const requestFetch = useRequestFetch();

  const role = computed<FormRole>(() => data.value?.role ?? "viewer");
  const can = (min: FormRole) => RANK[role.value] >= RANK[min];
  const problems = computed(() => (form.value ? definitionProblems(form.value.definition) : []));

  async function load() {
    let d: AdminData;
    try {
      d = (await requestFetch(`/api/forms/${id}`)) as AdminData;
    } catch (e) {
      throw new Error(errorMessage(e));
    }
    ready = false;
    data.value = d;
    form.value = structuredClone(d.form);
    await nextTick();
    ready = true;
  }

  async function save() {
    if (!form.value || !pending.size) return;
    if (inflight) {
      await inflight;
      return save();
    }
    const keys = [...pending];
    pending.clear();
    const body: Record<string, unknown> = {};
    for (const k of keys) body[k] = form.value[k];
    saving.value = true;
    inflight = (async () => {
      try {
        const res = await api<{ form: EditorForm }>(`/api/forms/${id}`, { method: "PATCH", body, toast: false });
        // Keep what the person is typing; only take server-owned flags back.
        form.value!.dirty = res.form.dirty;
        form.value!.updatedAt = res.form.updatedAt;
        if (data.value) data.value.form = res.form;
        saveError.value = null;
        savedAt.value = new Date();
      } catch (e) {
        for (const k of keys) pending.add(k);
        saveError.value = (e as Error).message;
        notifyError(`Couldn't save: ${(e as Error).message}`);
      } finally {
        saving.value = false;
        inflight = null;
      }
    })();
    await inflight;
  }
  const scheduleSave = debounce(save, 700);

  for (const key of ["title", "description", "definition", "theme", "settings"] as const) {
    watch(
      () => form.value?.[key],
      () => {
        if (!ready || !form.value || !can("editor")) return;
        pending.add(key);
        if (key !== "settings") form.value.dirty = form.value.published;
        scheduleSave();
      },
      { deep: true },
    );
  }

  async function flush() {
    scheduleSave.flush();
    if (inflight) await inflight;
  }

  async function publish() {
    await flush();
    const res = await api<{ form: EditorForm }>(`/api/forms/${id}/publish`, { method: "POST" });
    applyServer(res.form);
    notifySuccess("Published");
    await load();
  }

  /** Swaps in a draft the server just rewrote. */
  async function replaceDraft(url: string) {
    await flush();
    const res = await api<{ form: EditorForm }>(url, { method: "POST" });
    ready = false;
    form.value = structuredClone(res.form);
    if (data.value) data.value.form = res.form;
    await nextTick();
    ready = true;
  }
  const discard = () => replaceDraft(`/api/forms/${id}/discard`);
  const restoreVersion = (versionId: string) => replaceDraft(`/api/forms/${id}/versions/${versionId}/restore`);

  async function setStatus(status: "open" | "closed" | "archived") {
    await flush();
    const res = await api<{ form: EditorForm }>(`/api/forms/${id}/status`, { method: "POST", body: { status } });
    applyServer(res.form);
  }

  async function changeSlug(slug: string) {
    const res = await api<{ form: EditorForm }>(`/api/forms/${id}`, { method: "PATCH", body: { slug } });
    applyServer(res.form);
    if (data.value) data.value.url = data.value.url.replace(/\/f\/[^/]+$/, `/f/${res.form.slug}`);
  }

  /** Takes over changes made somewhere else, like by a connected AI. True if there were any. */
  async function catchUp(): Promise<boolean> {
    if (!form.value || pending.size || inflight || saveError.value) return false;
    const known = form.value.updatedAt;
    const { updatedAt } = await $fetch<{ updatedAt: string }>(`/api/forms/${id}/stamp`);
    // Someone may have started typing while we asked.
    if (updatedAt === known || form.value.updatedAt !== known || pending.size || inflight) return false;
    const { form: fresh } = await $fetch<AdminData>(`/api/forms/${id}`);
    if (pending.size || inflight) return false;
    const same = (["title", "description", "definition", "theme", "settings"] as const).every((k) => JSON.stringify(fresh[k]) === JSON.stringify(form.value![k]));
    ready = false;
    if (same) Object.assign(form.value, { updatedAt: fresh.updatedAt, dirty: fresh.dirty });
    else form.value = structuredClone(fresh);
    if (data.value) data.value.form = fresh;
    await nextTick();
    ready = true;
    return !same;
  }

  /** Server-owned fields only (status, slug, flags), without touching the draft being edited. */
  function applyServer(f: EditorForm) {
    if (!form.value) return;
    ready = false;
    Object.assign(form.value, { status: f.status, slug: f.slug, dirty: f.dirty, published: f.published, publishedVersionId: f.publishedVersionId, hasPassword: f.hasPassword, updatedAt: f.updatedAt });
    if (data.value) data.value.form = f;
    nextTick(() => (ready = true));
  }

  const publicUrl = computed(() => data.value?.url ?? "");
  const previewUrl = computed(() => (form.value ? `/f/${form.value.slug}?preview=1` : ""));

  return { id, data, form, role, can, saving, saveError, savedAt, problems, load, save, flush, publish, discard, restoreVersion, setStatus, changeSlug, applyServer, catchUp, publicUrl, previewUrl };
}

export function provideFormAdmin(ctx: FormAdmin) {
  provide(KEY, ctx);
}

export function useFormAdmin(): FormAdmin {
  const ctx = inject(KEY);
  if (!ctx) throw new Error("useFormAdmin() outside /forms/:id");
  return ctx;
}
