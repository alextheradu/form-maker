// Fields side by side. A page is a flat list of fields with widths; rows are worked out by filling
// twelve columns in order, exactly like the CSS grid that renders them.

import type { FieldType, FieldWidth, FormField } from "./types";

export const COLUMNS: Record<FieldWidth, number> = { full: 12, three_quarters: 9, two_thirds: 8, half: 6, third: 4, quarter: 3 };
const EQUAL: Record<number, FieldWidth> = { 1: "full", 2: "half", 3: "third", 4: "quarter" };
export const MAX_PER_ROW = 4;

/** Too wide to sit beside anything. */
const ALONE = new Set<FieldType>(["matrix", "table", "availability", "schedule", "payment", "rich_text", "section", "divider", "banner"]);
export const canShareRow = (f: FormField) => !ALONE.has(f.type);

export function toRows(fields: FormField[]): FormField[][] {
  const rows: FormField[][] = [];
  let used = 12;
  for (const f of fields) {
    // Hidden fields take no space; keep them with whatever is before them.
    const span = f.type === "hidden" ? 0 : COLUMNS[f.width ?? "full"];
    if (used + span > 12 || !rows.length) {
      rows.push([f]);
      used = span;
    } else {
      rows.at(-1)!.push(f);
      used += span;
    }
  }
  return rows;
}

function resize(row: FormField[]): FormField[] {
  const width = EQUAL[row.filter((f) => f.type !== "hidden").length] ?? "quarter";
  return row.map((f) => {
    if (f.type === "hidden") return f;
    const { width: _, ...rest } = f;
    return width === "full" ? rest : { ...rest, width };
  });
}

/** Where a field lands: on its own before the given row (`row` may be one past the last), or beside another field. */
export type Drop = { row: number } | { beside: string; side: "left" | "right" };

export function insertField(fields: FormField[], field: FormField, at: Drop): FormField[] {
  const rows = toRows(fields);
  if ("row" in at) rows.splice(at.row, 0, resize([field]));
  else {
    const r = rows.findIndex((row) => row.some((f) => f.id === at.beside));
    if (r === -1) return [...fields, ...resize([field])];
    const next = [...rows[r]!];
    next.splice(next.findIndex((f) => f.id === at.beside) + (at.side === "right" ? 1 : 0), 0, field);
    rows[r] = resize(next);
  }
  return rows.flat();
}

/** Takes a field out and lets its neighbours share the space it leaves. */
export function removeField(fields: FormField[], id: string): FormField[] {
  return toRows(fields).flatMap((row) => {
    const rest = row.filter((f) => f.id !== id);
    return rest.length === row.length ? row : resize(rest);
  });
}

export function canDropBeside(fields: FormField[], moving: FormField, target: string): boolean {
  const row = toRows(fields).find((r) => r.some((f) => f.id === target));
  if (!row || !canShareRow(moving)) return false;
  const others = row.filter((f) => f.id !== moving.id && f.type !== "hidden");
  return others.length > 0 && others.length < MAX_PER_ROW && others.every(canShareRow);
}

export function moveField(fields: FormField[], id: string, at: Drop): FormField[] {
  const field = fields.find((f) => f.id === id);
  if (!field || ("beside" in at && at.beside === id)) return fields;
  if ("row" in at) {
    const rows = toRows(fields);
    const from = rows.findIndex((r) => r.some((f) => f.id === id));
    // A field alone in its row leaves no row behind, so later rows shift up by one.
    const vanishes = rows[from]!.length === 1;
    return insertField(removeField(fields, id), field, { row: vanishes && at.row > from ? at.row - 1 : at.row });
  }
  return insertField(removeField(fields, id), field, at);
}

/** Fields after a collapsible section belong to it until the next section or a divider. */
export function toSections(fields: FormField[]): { section: FormField | null; fields: FormField[] }[] {
  const out: { section: FormField | null; fields: FormField[] }[] = [{ section: null, fields: [] }];
  for (const f of fields) {
    if (f.type === "section") out.push({ section: f, fields: [] });
    else if (f.type === "divider" && out.at(-1)!.section) out.push({ section: null, fields: [f] });
    else out.at(-1)!.fields.push(f);
  }
  return out.filter((g) => g.section || g.fields.length);
}
