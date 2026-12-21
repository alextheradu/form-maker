// Time zone and weekly availability helpers (from cont.d). Pure; works in the browser and on the server.

export const DAYS = [
  { key: "mon", label: "Mon" },
  { key: "tue", label: "Tue" },
  { key: "wed", label: "Wed" },
  { key: "thu", label: "Thu" },
  { key: "fri", label: "Fri" },
  { key: "sat", label: "Sat" },
  { key: "sun", label: "Sun" },
] as const;

export const BLOCKS = [
  { key: "morning", label: "Morning", hours: "6–12" },
  { key: "afternoon", label: "Afternoon", hours: "12–18" },
  { key: "evening", label: "Evening", hours: "18–24" },
  { key: "night", label: "Night", hours: "0–6" },
] as const;

export const SLOTS = new Set<string>(DAYS.flatMap((d) => BLOCKS.map((b) => `${d.key}-${b.key}`)));

let zones: Set<string> | null = null;
/** IANA zone names this runtime knows, plus UTC. */
export function timeZones(): string[] {
  const list = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  return list.includes("UTC") ? list : ["UTC", ...list];
}
export function isTimeZone(zone: string) {
  zones ??= new Set(timeZones());
  if (zones.has(zone)) return true;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(zone);
  } catch {
    return false;
  }
}

export function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Minutes ahead of UTC in `zone` at `at`. */
export function offsetMinutes(zone: string, at = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(at);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
    return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
  } catch {
    return 0;
  }
}

export function fmtOffset(minutes: number) {
  const sign = minutes < 0 ? "−" : "+";
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${sign}${h}${m ? `:${String(m).padStart(2, "0")}` : ""}`;
}

/** "Europe/London" → "London". */
export const cityOf = (zone: string) => zone.split("/").at(-1)!.replace(/_/g, " ");

export function localTime(zone: string, at = new Date()) {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit", weekday: "short" }).format(at);
  } catch {
    return "";
  }
}

/** "5h ahead of you", "same time as you". */
export function relativeTo(zone: string, viewerZone: string, at = new Date()) {
  const diff = offsetMinutes(zone, at) - offsetMinutes(viewerZone, at);
  if (diff === 0) return "same time as you";
  const abs = Math.abs(diff);
  const text = abs % 60 ? `${Math.floor(abs / 60)}h ${abs % 60}m` : `${abs / 60}h`;
  return `${text} ${diff > 0 ? "ahead of" : "behind"} you`;
}

export function describeAvailability(slots: string[]) {
  if (!slots.length) return "";
  return DAYS.flatMap((d) => {
    const blocks = BLOCKS.filter((b) => slots.includes(`${d.key}-${b.key}`)).map((b) => b.label.toLowerCase());
    return blocks.length ? [`${d.label} ${blocks.join(", ")}`] : [];
  }).join("; ");
}
