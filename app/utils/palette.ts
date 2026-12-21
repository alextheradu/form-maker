// What the editor offers to add. Several entries can share a field type and differ in how it starts.
import type { FieldType, FormField } from "#shared/forms/types";
import { FIELDS, newField, opt } from "#shared/forms/fields";

export type PaletteItem = { key: string; label: string; icon: string; type: FieldType; with?: () => Partial<FormField>; keywords?: string };
export type PaletteGroup = { label: string; items: PaletteItem[] };

const item = (type: FieldType, extra: Partial<Omit<PaletteItem, "type">> = {}): PaletteItem => ({ key: extra.label ? `${type}:${extra.label}` : type, label: FIELDS[type].label, icon: FIELDS[type].icon, type, ...extra });

export const PALETTE: PaletteGroup[] = [
  {
    label: "Frequently used",
    items: [item("short_text", { keywords: "text input" }), item("single_choice", { keywords: "radio select" }), item("email")],
  },
  {
    label: "Display text",
    items: [item("heading", { keywords: "title" }), item("statement", { keywords: "text description" }), item("banner", { keywords: "alert callout notice" })],
  },
  {
    label: "Choices",
    items: [
      item("dropdown", { keywords: "select" }),
      item("single_choice", { label: "Picture choice", icon: "i-lucide-images", keywords: "image", with: () => ({ choiceStyle: "cards", choiceColumns: 3, options: [opt("Option 1"), opt("Option 2"), opt("Option 3")] }) }),
      item("multi_select", { keywords: "tags dropdown" }),
      item("multi_choice", { keywords: "multiple" }),
      item("yes_no", { keywords: "boolean" }),
      item("consent", { keywords: "agree terms" }),
      item("consent", { label: "Switch", icon: "i-lucide-toggle-right", keywords: "toggle", with: () => ({ toggle: true, label: "Turn this on" }) }),
      item("consent", { label: "Agreements", icon: "i-lucide-list-checks", keywords: "terms statements consent", with: () => ({ label: "Agreements", required: true, options: [opt("I agree to the terms"), opt("Everything above is true")] }) }),
      item("matrix", { keywords: "grid likert" }),
    ],
  },
  {
    label: "Time",
    items: [item("date"), item("datetime"), item("time"), item("date_range"), item("schedule", { keywords: "booking appointment calendar meeting" }), item("availability", { keywords: "schedule week" }), item("timezone")],
  },
  {
    label: "Rating and ranking",
    items: [
      item("ranking", { keywords: "order sort" }),
      item("rating"),
      item("slider"),
      item("scale", { keywords: "linear" }),
      item("scale", { label: "NPS", icon: "i-lucide-chart-no-axes-column-increasing", keywords: "net promoter score", with: () => ({ label: "How likely are you to recommend us to a friend?", min: 0, max: 10, minLabel: "Not likely", maxLabel: "Very likely" }) }),
    ],
  },
  {
    label: "Text",
    items: [item("long_text", { keywords: "paragraph textarea" }), item("rich_text", { keywords: "formatted editor" }), item("password", { keywords: "secret code" })],
  },
  {
    label: "Contact info",
    items: [
      item("short_text", { label: "Full name", icon: "i-lucide-user-round", with: () => ({ label: "Full name", ref: "name" }) }),
      item("phone"),
      item("address"),
      item("url", { keywords: "link website" }),
      item("social", { keywords: "instagram github twitter profile" }),
      item("github", { keywords: "code project" }),
    ],
  },
  {
    label: "Number",
    items: [item("number"), item("number", { label: "Currency", icon: "i-lucide-dollar-sign", keywords: "money price", with: () => ({ label: "Amount", prefix: "$", min: 0 }) })],
  },
  {
    label: "Miscellaneous",
    items: [item("payment", { keywords: "stripe card money" }), item("file", { keywords: "upload attachment" }), item("signature", { keywords: "sign" }), item("audio", { keywords: "audio microphone" }), item("location", { keywords: "map gps" }), item("table", { keywords: "subform rows repeat" }), item("submission_picker", { keywords: "form responses lookup" }), item("record_picker", { keywords: "airtable lookup" }), item("color"), item("hidden", { keywords: "url parameter" })],
  },
  {
    label: "Layout and media",
    items: [item("section", { keywords: "accordion fold group" }), item("divider"), item("image_block", { keywords: "picture" }), item("video", { keywords: "youtube" }), item("pdf", { keywords: "document" }), item("html", { keywords: "embed code iframe" })],
  },
];

export const PALETTE_ITEMS = PALETTE.flatMap((g) => g.items);

export function makeField(i: PaletteItem): FormField {
  return { ...newField(i.type), ...i.with?.() };
}

export function searchPalette(query: string): PaletteGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return PALETTE;
  const hit = (i: PaletteItem) => `${i.label} ${i.keywords ?? ""}`.toLowerCase().includes(q);
  return PALETTE.map((g) => ({ ...g, items: g.items.filter(hit) })).filter((g) => g.items.length);
}
