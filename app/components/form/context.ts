import type { InjectionKey } from "vue";
import type { Theme } from "#shared/theme/schema";
import type { Answers, FileRef, FormField, Labels } from "#shared/forms/types";

/** What field inputs need from the form around them. */
export type RunCtx = {
  slug: string;
  preview: boolean;
  /** In the editor: nothing is uploaded. */
  static: boolean;
  labels: Labels;
  /** Letter shortcuts for choices (one-question-at-a-time layouts). */
  keyed: boolean;
  /** Uploaded files' names and sizes by id, so answers can show them. */
  files: Map<string, FileRef & { preview?: string }>;
  headers: () => Record<string, string>;
  /** Everything answered so far, for inputs the server has to price or look up. */
  answers: () => Answers;
  url: Record<string, string>;
  /** What a payment field charges right now, in the smallest currency unit. */
  due: (field: FormField) => number;
};
export const RUN: InjectionKey<RunCtx> = Symbol("fw-run");

/** The theme around whatever is inside a FormTheme. */
export const THEME: InjectionKey<Ref<Theme>> = Symbol("fw-theme");

export type OptionList = "options" | "columns";
/** Provided by the editor's canvas so options can be typed straight into the field. */
export type FieldEditCtx = {
  rename: (list: OptionList, id: string, label: string) => void;
  add: (list: OptionList, afterId?: string) => void;
  remove: (list: OptionList, id: string) => void;
  /** Option to put the cursor in once it renders. */
  focusId: Ref<string | null>;
};
export const FIELD_EDIT: InjectionKey<FieldEditCtx> = Symbol("fw-field-edit");
