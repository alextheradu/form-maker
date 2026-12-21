export function debounce<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  let t: ReturnType<typeof setTimeout> | null = null;
  const d = (...a: A) => {
    if (t) clearTimeout(t);
    t = setTimeout(() => {
      t = null;
      fn(...a);
    }, ms);
  };
  d.flush = (...a: A) => {
    if (t) clearTimeout(t);
    t = null;
    fn(...a);
  };
  d.pending = () => t !== null;
  return d;
}

export function fmtDate(d: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) {
  if (!d) return "";
  return new Intl.DateTimeFormat("en-US", opts).format(new Date(d));
}
export function fmtDateTime(d: string | Date | null | undefined) {
  return fmtDate(d, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
export function timeAgo(d: string | Date | null | undefined) {
  if (!d) return "";
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)}d ago`;
  return fmtDate(d);
}
export async function copyText(text: string, label = "Copied") {
  await navigator.clipboard.writeText(text);
  useToast().success(label);
}
