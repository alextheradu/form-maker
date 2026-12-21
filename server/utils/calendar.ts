// Busy times from a calendar's private iCal address (Google, Outlook, Apple, Fastmail…).

import { eq } from "drizzle-orm";
import { integrations, type Form } from "../db/schema";
import type { Interval, ScheduleConfig } from "../../shared/forms/schedule";

const FRESH_MS = 3 * 60_000;
const cache = new Map<string, { at: number; text: string }>();

export async function fetchCalendar(address: string): Promise<string> {
  const { res, body } = await safeFetch(address.replace(/^webcals?:/i, "https:"), { timeoutMs: 10_000, maxBytes: 10 * 1024 * 1024 });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = body.toString("utf8");
  if (!text.includes("BEGIN:VCALENDAR")) throw new Error("that address isn't an iCal feed");
  return text;
}

/** Fails when the calendar can't be read and there's no recent copy: better no slots than double bookings. */
export async function calendarBusy(form: Pick<Form, "id">, c: ScheduleConfig, now = Date.now()): Promise<Interval[]> {
  if (!c.calendarId) return [];
  const row = await connection(form.id, "calendar", c.calendarId);
  if (!row) throw new Error("This form's calendar isn't connected anymore");
  let saved = cache.get(row.id);
  if (!saved || now - saved.at > FRESH_MS) {
    try {
      saved = { at: now, text: await fetchCalendar(unseal(row.secret)) };
      cache.set(row.id, saved);
      await db.update(integrations).set({ lastRunAt: new Date(), lastError: null }).where(eq(integrations.id, row.id));
    } catch (e) {
      await db.update(integrations).set({ lastRunAt: new Date(), lastError: (e as Error).message.slice(0, 500) }).where(eq(integrations.id, row.id));
      if (!saved || now - saved.at > 60 * 60_000) throw new Error("Couldn't check the calendar. Try again in a minute.");
    }
  }
  return busyTimes(saved.text, now, now + (c.days + 2) * 86_400_000, c.timezone);
}
