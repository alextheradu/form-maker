// Bookable time slots, worked out from weekly hours in the organizer's time zone.

import { offsetMinutes } from "./time";

export type ScheduleConfig = {
  /** Minutes. */
  duration: number;
  /** Minutes kept free after each booking. */
  buffer: number;
  /** Hours of warning needed before a slot. */
  notice: number;
  /** How many days ahead can be booked. */
  days: number;
  /** People per slot. */
  capacity: number;
  timezone: string;
  /** Opening hours by weekday, 0 = Sunday, as ["09:00", "17:00"]. A missing day is closed. */
  hours: Partial<Record<Weekday, [string, string]>>;
  /** Where it happens: a room, an address or a call link. */
  location?: string;
  /** Calendar connection whose events block slots. */
  calendarId?: string;
};
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type Slot = { start: string; end: string };
export type Interval = { start: number; end: number };

const DAY = 86_400_000;
const MINUTE = 60_000;

export const defaultSchedule = (timezone = "America/New_York"): ScheduleConfig => ({
  duration: 30,
  buffer: 0,
  notice: 4,
  days: 14,
  capacity: 1,
  timezone,
  hours: { 1: ["09:00", "17:00"], 2: ["09:00", "17:00"], 3: ["09:00", "17:00"], 4: ["09:00", "17:00"], 5: ["09:00", "17:00"] },
});

/** The moment it's `minutes` past midnight on `day` (YYYY-MM-DD) in `zone`. */
export function zonedTime(day: string, minutes: number, zone: string): number {
  const wall = Date.parse(`${day}T00:00:00Z`) + minutes * MINUTE;
  // The offset depends on the answer; a second pass settles days when clocks change.
  const guess = wall - offsetMinutes(zone, new Date(wall)) * MINUTE;
  return wall - offsetMinutes(zone, new Date(guess)) * MINUTE;
}

export const dayIn = (at: number, zone: string) => new Date(at + offsetMinutes(zone, new Date(at)) * MINUTE).toISOString().slice(0, 10);
const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Every slot the hours allow from now on, before looking at bookings. */
export function possibleSlots(c: ScheduleConfig, now = Date.now()): Interval[] {
  const out: Interval[] = [];
  const earliest = now + c.notice * 3_600_000;
  const first = Date.parse(`${dayIn(now, c.timezone)}T00:00:00Z`);
  for (let i = 0; i <= c.days; i++) {
    const day = new Date(first + i * DAY);
    const hours = c.hours[day.getUTCDay() as Weekday];
    if (!hours) continue;
    const [from, to] = hours.map(minutesOf) as [number, number];
    for (let m = from; m + c.duration <= to; m += c.duration + c.buffer) {
      const start = zonedTime(day.toISOString().slice(0, 10), m, c.timezone);
      if (start >= earliest) out.push({ start, end: start + c.duration * MINUTE });
    }
  }
  return out;
}

const overlaps = (a: Interval, b: Interval, buffer: number) => a.start < b.end + buffer && b.start < a.end + buffer;

/** Slots with room left. `booked` are other people's bookings; `busy` is time blocked by a calendar. */
export function openSlots(c: ScheduleConfig, booked: Interval[], busy: Interval[], now = Date.now()): Interval[] {
  const buffer = c.buffer * MINUTE;
  return possibleSlots(c, now).filter((s) => !busy.some((b) => overlaps(s, b, 0)) && booked.filter((b) => overlaps(s, b, buffer)).length < c.capacity);
}

const icsTime = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d+/, "");
const icsText = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

export function toIcs(e: Slot & { uid: string; title: string; location?: string; now?: Date }): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Formwork//EN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${e.uid}`,
    `DTSTAMP:${icsTime((e.now ?? new Date()).toISOString())}`,
    `DTSTART:${icsTime(e.start)}`,
    `DTEND:${icsTime(e.end)}`,
    `SUMMARY:${icsText(e.title)}`,
    ...(e.location ? [`LOCATION:${icsText(e.location)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

export function fmtSlot(s: Slot, zone: string): string {
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: zone, ...o }).format(new Date(iso));
  return `${fmt(s.start, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}, ${fmt(s.start, { hour: "numeric", minute: "2-digit" })} to ${fmt(s.end, { hour: "numeric", minute: "2-digit", timeZoneName: "short" })}`;
}
