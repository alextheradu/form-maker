// Answers that depend on something outside the form: records that must exist, time slots that must be
// free, cards that must hold enough. Checked on submit, after the ordinary validation.

import { and, eq, ne, notInArray, sql } from "drizzle-orm";
import { responses, type Form, type Response } from "../db/schema";
import type { Walk } from "../../shared/forms/logic";
import { openSlots, type Interval } from "../../shared/forms/schedule";
import type { Answers, FormField, PaymentValue, PickValue, ScheduleValue } from "../../shared/forms/types";

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type LiveCheck = {
  errors: Record<string, string>;
  /** Answers as they should be saved. */
  answers: Answers;
  /** Holds each slot; throws if one was just taken. Run first in the saving transaction. */
  reserve: (tx: Tx) => Promise<void>;
  /** Takes the money. Run last in the saving transaction, so a failed charge saves nothing. */
  charge: () => Promise<void>;
};

export async function bookedTimes(at: Tx | typeof db, formId: string, fieldId: string, except?: string): Promise<Interval[]> {
  const value = sql`${responses.answers}->${fieldId}`;
  const rows = await at
    .select({ start: sql<string>`${value}->>'start'`, end: sql<string>`${value}->>'end'` })
    .from(responses)
    .where(and(eq(responses.formId, formId), notInArray(responses.status, ["draft", "withdrawn", "rejected"]), sql`${value}->>'start' is not null`, except ? ne(responses.id, except) : undefined));
  return rows.map((r) => ({ start: Date.parse(r.start), end: Date.parse(r.end) }));
}

export const invalid = (errors: Record<string, string>) => createError({ statusCode: 422, statusMessage: "Some answers need another look", data: { errors } });

export async function checkLive(form: Form, walk: Walk, given: Answers, before: Response | null, preview: boolean): Promise<LiveCheck> {
  const errors: Record<string, string> = {};
  const answers = { ...given };
  const slots: { field: FormField; value: ScheduleValue; busy: Interval[] }[] = [];
  const payments: { field: FormField; id: string; capture: () => Promise<void> }[] = [];

  const check = async (field: FormField) => {
    const value = answers[field.id];
    if (field.type === "password" && field.secret && value !== undefined) {
      const kept = value === true && before?.answers[field.id] === true;
      if (!kept && value !== field.secret) errors[field.id] = "That's not the right password";
    } else if ((field.type === "submission_picker" || field.type === "record_picker") && value && field.picker) {
      const r = await checkPicks(form, field.picker, value as PickValue);
      if ("error" in r) errors[field.id] = r.error;
      else answers[field.id] = r.value;
    } else if (field.type === "schedule" && value && field.schedule) {
      const v = value as ScheduleValue;
      if ((before?.answers[field.id] as ScheduleValue | undefined)?.start === v.start) return;
      const busy = await calendarBusy(form, field.schedule);
      const length = field.schedule.duration * 60_000;
      if (Date.parse(v.end) - Date.parse(v.start) !== length) errors[field.id] = "Pick a time from the list";
      else slots.push({ field, value: v, busy });
    } else if (field.type === "payment" && !preview) {
      const due = amountDue(field, walk.env);
      if (due <= 0) delete answers[field.id];
      else if (value) {
        const r = await checkPayment(form, field, value as PaymentValue, due, before?.answers[field.id] as PaymentValue | undefined);
        if ("error" in r) errors[field.id] = r.error;
        else {
          answers[field.id] = r.value;
          payments.push({ field, id: r.value.id, capture: r.capture });
        }
      }
    } else if (field.type === "payment") delete answers[field.id];
  };
  for (const field of walk.steps.flatMap((s) => s.fields)) await check(field).catch((e: Error) => (errors[field.id] = e.message));

  const takeSlots = async (at: Tx | typeof db) => {
    for (const { field, value, busy } of slots) {
      const free = openSlots(field.schedule!, await bookedTimes(at, form.id, field.id, before?.id), busy);
      if (!free.some((s) => s.start === Date.parse(value.start))) throw invalid({ [field.id]: "That time was just taken. Pick another." });
    }
  };
  /** One payment pays for one response. */
  const unusedPayments = async (tx: Tx) => {
    for (const { field, id } of payments) {
      const [used] = await tx
        .select({ id: responses.id })
        .from(responses)
        .where(and(eq(responses.formId, form.id), ne(responses.status, "draft"), sql`${responses.answers}->${field.id}->>'id' = ${id}`, before ? ne(responses.id, before.id) : undefined))
        .limit(1);
      if (used) throw invalid({ [field.id]: "Your card needs to be added again" });
    }
  };
  return {
    errors,
    answers,
    reserve: async (tx) => {
      // One at a time per form, so two people can't both see the last spot, or one payment, as free.
      if (slots.length || payments.length) await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`live:${form.id}`}))`);
      await takeSlots(tx);
      await unusedPayments(tx);
    },
    charge: async () => {
      for (const p of payments) await p.capture();
    },
  };
}
