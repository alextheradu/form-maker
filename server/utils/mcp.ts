// What a connected AI app can do: read, write and design the person's own forms, always as a draft.
// Publishing, deleting, connections and people's responses stay with the person.

import { createMcpHandler, fromJsonSchema, McpServer, type CallToolResult } from "@modelcontextprotocol/server";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { formMembers, forms, type Form, type User } from "../db/schema";
import { droppedQuestions, fromPlain, toPlain } from "../../shared/ai/convert";
import { FORM_RULES, FORM_SCHEMA } from "../../shared/ai/form";
import { bool, obj, str, type S } from "../../shared/ai/schema";
import { DESIGN_RULES, THEME_SCHEMA } from "../../shared/ai/theme";
import { definitionProblems, sanitizeDefinition } from "../../shared/forms/logic";
import { DEFAULT_SETTINGS } from "../../shared/forms/types";
import { DEFAULT_THEME } from "../../shared/theme/schema";

/** Forms this person made or was added to. Being an admin doesn't widen what an AI app can reach. */
async function reachable(user: User, id?: string): Promise<{ form: Form; canEdit: boolean }[]> {
  const memberships = await db
    .select({ formId: formMembers.formId, role: formMembers.role })
    .from(formMembers)
    .where(or(eq(formMembers.userId, user.id), user.email ? eq(formMembers.email, user.email.toLowerCase()) : undefined));
  const roles = new Map(memberships.map((m) => [m.formId, m.role]));
  const theirs = or(eq(forms.ownerId, user.id), roles.size ? inArray(forms.id, [...roles.keys()]) : undefined);
  const rows = await db
    .select()
    .from(forms)
    .where(id ? and(eq(forms.id, id), theirs) : theirs)
    .orderBy(desc(forms.updatedAt))
    .limit(200);
  return rows.map((form) => ({ form, canEdit: form.ownerId === user.id || roles.get(form.id) === "editor" }));
}
async function find(user: User, id: unknown, edit: boolean): Promise<Form> {
  const [hit] = isUuid(id) ? await reachable(user, id) : [];
  if (!hit) throw new Error("There's no form with that id. Use list_forms to see them.");
  if (edit && !hit.canEdit) throw new Error("They can look at that form but not change it.");
  return hit.form;
}

const link = (f: Form) => `${env.baseUrl}/forms/${f.id}/edit`;
const card = (f: Form) => ({ id: f.id, title: f.title, status: !f.publishedVersionId ? "never published" : f.status === "open" ? "open" : f.status, unpublished_changes: !!f.publishedVersionId && f.dirty, edit_url: link(f), public_url: `${env.baseUrl}/f/${f.slug}` });
const say = (value: unknown): CallToolResult => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 1) }] });
const draftNote = (f: Form) => `It's a draft: people filling in the form see it once the person clicks Publish at ${link(f)}. If that page is already open, it updates by itself.`;

/** The given keys over what's there, so a small change can be sent on its own. */
function over(base: unknown, patch: unknown): unknown {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return patch === undefined ? base : patch;
  const b = (base && typeof base === "object" && !Array.isArray(base) ? base : {}) as Record<string, unknown>;
  return { ...b, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, over(b[k], v)])) };
}

/** The same schema with nothing required, for edits. */
const loosen = (s: S): S => {
  const { required: _r, additionalProperties: _a, ...rest } = s;
  if (rest.properties) rest.properties = Object.fromEntries(Object.entries(rest.properties as Record<string, S>).map(([k, v]) => [k, loosen(v)]));
  if (rest.items) rest.items = loosen(rest.items as S);
  return rest;
};
const props = (s: S) => s.properties as Record<string, S>;
const input = <T>(properties: Record<string, S>, required: string[]) => fromJsonSchema<T>({ type: "object", properties, required, additionalProperties: false } as never);
const FORM_ID = str("The form's id, from list_forms");
const loose = props(loosen(FORM_SCHEMA));
const fieldItem = ((props((loose.pages as { items: S }).items).fields as { items: S }).items);
/** For a new form a question only needs its type and wording. */
const NEW_PAGES: S = { type: "array", minItems: 1, items: { type: "object", properties: { title: str("Page title, or empty"), fields: { type: "array", items: { ...fieldItem, required: ["type", "label"] } } }, required: ["fields"] } };
const EDIT_PAGES: S = {
  type: "array",
  description: "Every page with every question, in order. Whatever is left out is removed from the form. Send back the id of each page and question that stays, from get_form; new ones have no id. For a question that stays, only its id and what changes are needed.",
  items: { type: "object", additionalProperties: true, properties: { id: str(), title: str(), description: str(), fields: { type: "array", items: { ...fieldItem, additionalProperties: true, properties: { id: str("Of a question that stays"), ...props(fieldItem) } } } } },
};
const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

function serverFor(user: User) {
  const server = new McpServer(
    { name: "formwork", title: env.appName, version: "1.0.0", websiteUrl: env.baseUrl },
    {
      instructions: `${env.appName} makes online forms. You can list, read, write and design this person's forms. Everything you change is a draft that they check and publish themselves; you can't publish, delete, or see what people answered. Before designing, call get_design_guide. After changing something, give them the edit link and ask how it looks, since you can't see it.`,
    },
  );
  const { pages: _p, title: _t, description: _d, ...more } = props(FORM_SCHEMA);

  server.registerTool("list_forms", { title: "List forms", description: "The person's forms, most recently changed first.", inputSchema: input<Record<string, never>>({}, []), annotations: READ }, async () => {
    const all = await reachable(user);
    return say(all.length ? all.map(({ form, canEdit }) => ({ ...card(form), ...(canEdit ? {} : { read_only: true }) })) : "They don't have any forms yet. create_form makes one.");
  });

  server.registerTool("get_form", { title: "Read a form", description: "A form's questions, with the ids needed to edit them, and its current theme.", inputSchema: input<{ form_id: string }>({ form_id: FORM_ID }, ["form_id"]), annotations: READ }, async ({ form_id }) => {
    const f = await find(user, form_id, false);
    return say({ ...card(f), description: f.description ?? "", ...toPlain(f.definition), theme: f.theme });
  });

  server.registerTool(
    "create_form",
    { title: "Write a form", description: `Makes a new form as a draft. ${FORM_RULES}`, inputSchema: input<Record<string, unknown>>({ ...props(FORM_SCHEMA), pages: NEW_PAGES }, ["title", "pages"]), annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } },
    async (a) => {
      if (!canCreateForms(user)) throw new Error("This person can't create forms here.");
      const reviewable = a.reviewable === true;
      const f = await createForm(user, {
        title: String(a.title || "Untitled form"),
        description: typeof a.description === "string" ? a.description : undefined,
        definition: fromPlain(a),
        settings: { ...DEFAULT_SETTINGS, access: a.signIn === true ? "signed_in" : "public", reviewable, oneResponse: reviewable, allowEdits: reviewable },
      });
      return say({ created: card(f), problems: definitionProblems(f.definition), note: draftNote(f) });
    },
  );

  server.registerTool(
    "update_form",
    {
      title: "Change a form",
      description: "Changes a form's title, description, questions or thank-you message. Read it with get_form first. Only send what should change, except `pages`, which replaces the whole list.",
      inputSchema: input<Record<string, unknown> & { form_id: string }>({ form_id: FORM_ID, title: str(), description: str(), pages: EDIT_PAGES, endingTitle: more.endingTitle!, endingBody: more.endingBody! }, ["form_id"]),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (a) => {
      const f = await find(user, a.form_id, true);
      if (a.pages !== undefined && (!Array.isArray(a.pages) || !a.pages.length)) throw new Error("`pages` needs at least one page. Leave it out to keep the questions as they are.");
      const definition = sanitizeDefinition(fromPlain({ ...a, pages: a.pages ?? toPlain(f.definition).pages }, f.definition));
      await assertPickerAccess(user.id, definition, f.definition);
      const [saved] = await db
        .update(forms)
        .set({ definition, dirty: true, ...(typeof a.title === "string" && a.title.trim() ? { title: a.title.trim().slice(0, 200) } : {}), ...(typeof a.description === "string" ? { description: a.description.slice(0, 5000) || null } : {}) })
        .where(eq(forms.id, f.id))
        .returning();
      const removed = droppedQuestions(f.definition, definition);
      return say({ saved: card(saved!), ...(removed.length ? { removed_questions: removed, tell_them: "Mention what was removed. Until they publish, they can bring it back with Undo or Discard changes." } : {}), problems: definitionProblems(definition), note: draftNote(saved!) });
    },
  );

  server.registerTool("get_design_guide", { title: "Read the design guide", description: "How to design a theme here, and the format set_theme takes. Call it before set_theme.", inputSchema: input<Record<string, never>>({}, []), annotations: READ }, async () =>
    say(`${DESIGN_RULES}\n\nFor files in a GitHub repository, use raw.githubusercontent.com addresses.\n\nTheme format (JSON schema):\n${JSON.stringify(THEME_SCHEMA)}`),
  );

  server.registerTool(
    "set_theme",
    {
      title: "Design a form",
      description: "Gives a form a new look. Follow get_design_guide. Send a complete theme for a new design, or only the parts to change with start_over false. Unreadable colors are corrected and pictures and fonts are copied over.",
      inputSchema: input<{ form_id: string; theme: Record<string, unknown>; start_over?: boolean }>({ form_id: FORM_ID, theme: { type: "object", additionalProperties: true, description: "In the format from get_design_guide" }, start_over: bool("True (the default) replaces the look. False changes only what's sent.") }, ["form_id", "theme"]),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
    },
    async ({ form_id, theme, start_over }) => {
      const f = await find(user, form_id, true);
      if (!Object.keys(theme).some((k) => k in DEFAULT_THEME)) throw new Error("That isn't a theme. get_design_guide has the format.");
      const made = await finishTheme(over(start_over === false ? f.theme : DEFAULT_THEME, theme) as Record<string, unknown>, user);
      const [saved] = await db.update(forms).set({ theme: made.theme, dirty: true }).where(eq(forms.id, f.id)).returning();
      return say({ saved: card(saved!), theme: made.theme, ...(made.missing.length ? { left_out: made.missing, why: "These pictures or fonts didn't load. Check the addresses." } : {}), note: `${draftNote(saved!)} You can't see the result, so ask them how it looks or for a screenshot.` });
    },
  );
  return server;
}

export const mcp = createMcpHandler(({ authInfo }) => serverFor(authInfo!.extra!.user as User), { responseMode: "auto", onerror: (e) => console.error("[mcp]", e.message) });
