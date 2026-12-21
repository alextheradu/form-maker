// Reads busy times out of an iCal feed. Pure.

import ICAL from "ical.js";
import { zonedTime, type Interval } from "../../shared/forms/schedule";

/** When the calendar is taken between two moments. All-day events count in `zone`. */
export function busyTimes(text: string, from: number, to: number, zone: string): Interval[] {
  const root = new ICAL.Component(ICAL.parse(text));
  for (const tz of root.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(tz);
  const events = root.getAllSubcomponents("vevent").map((c) => new ICAL.Event(c));
  const at = (t: ICAL.Time) => (t.isDate ? zonedTime(t.toString(), 0, zone) : t.zone === ICAL.Timezone.localTimezone ? zonedTime(t.toString().slice(0, 10), t.hour * 60 + t.minute, zone) : t.toJSDate().getTime());
  const out: Interval[] = [];
  const add = (e: ICAL.Event, start: ICAL.Time, end: ICAL.Time) => {
    const free = e.component.getFirstPropertyValue("transp") === "TRANSPARENT" || e.component.getFirstPropertyValue("status") === "CANCELLED";
    const span = { start: at(start), end: at(end) };
    if (!free && span.start < to && span.end > from) out.push(span);
  };
  const changed = events.filter((e) => e.isRecurrenceException());
  for (const e of events) {
    if (e.isRecurrenceException()) continue;
    if (!e.isRecurring()) {
      add(e, e.startDate, e.endDate);
      continue;
    }
    for (const x of changed) if (x.uid === e.uid) e.relateException(x);
    const repeats = e.iterator();
    // A cap, so a daily event from years ago can't stall the request.
    for (let i = 0; i < 20_000; i++) {
      const next = repeats.next();
      if (!next || at(next) >= to) break;
      const o = e.getOccurrenceDetails(next);
      add(o.item, o.startDate, o.endDate);
    }
  }
  return out;
}
