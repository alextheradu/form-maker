import type { InjectionKey } from "vue";
import type { FileRef, Labels } from "#shared/forms/types";

/** What field inputs need from the running form. */
export type RunCtx = {
  slug: string;
  preview: boolean;
  /** No network: builder canvas and theme previews. */
  static: boolean;
  labels: Labels;
  /** Letter shortcuts for choices (focus/chat layouts). */
  keyed: boolean;
  /** Uploaded files' names/sizes by id, so answers can show them. */
  files: Map<string, FileRef & { preview?: string }>;
  headers: () => Record<string, string>;
};

export const RUN: InjectionKey<RunCtx> = Symbol("fw-run");
