// Everything on the dashboard: your forms and folders.
import type { FormRole, FormStatus } from "#shared/forms/types";

export type FormRow = {
  id: string;
  slug: string;
  title: string;
  status: FormStatus;
  /** What visitors get right now: open, or why not. */
  state: string;
  role: FormRole;
  mine: boolean;
  folderId: string | null;
  published: boolean;
  dirty: boolean;
  responses: number;
  newResponses: number;
  updatedAt: string;
  swatch: { bg: string[]; primary: string; card: string; text: string; image: string };
};
export type Folder = { id: string; name: string };

export function useForms() {
  const forms = useState<FormRow[] | null>("forms", () => null);
  const folders = useState<Folder[]>("folders", () => []);
  const canCreate = useState("can-create", () => true);

  async function refresh() {
    const res = await api<{ forms: FormRow[]; folders: Folder[]; canCreate: boolean }>("/api/forms");
    forms.value = res.forms;
    folders.value = res.folders;
    canCreate.value = res.canCreate;
  }
  async function createFolder(name: string) {
    const f = await api<Folder>("/api/folders", { method: "POST", body: { name } });
    folders.value = [...folders.value, f].sort((a, b) => a.name.localeCompare(b.name));
    return f;
  }
  async function renameFolder(id: string, name: string) {
    await api(`/api/folders/${id}`, { method: "PATCH", body: { name } });
    folders.value = folders.value.map((f) => (f.id === id ? { id, name } : f));
  }
  async function deleteFolder(id: string) {
    await api(`/api/folders/${id}`, { method: "DELETE" });
    folders.value = folders.value.filter((f) => f.id !== id);
    forms.value = forms.value?.map((f) => (f.folderId === id ? { ...f, folderId: null } : f)) ?? null;
  }
  async function moveTo(form: FormRow, folderId: string | null) {
    await api(`/api/forms/${form.id}`, { method: "PATCH", body: { folderId } });
    forms.value = forms.value?.map((f) => (f.id === form.id ? { ...f, folderId } : f)) ?? null;
  }
  return { forms, folders, canCreate, refresh, createFolder, renameFolder, deleteFolder, moveTo };
}
