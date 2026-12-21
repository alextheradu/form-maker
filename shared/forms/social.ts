export const SOCIALS = [
  { key: "github", label: "GitHub", icon: "i-simple-icons-github", base: "https://github.com/" },
  { key: "instagram", label: "Instagram", icon: "i-simple-icons-instagram", base: "https://www.instagram.com/" },
  { key: "x", label: "X", icon: "i-simple-icons-x", base: "https://x.com/" },
  { key: "bluesky", label: "Bluesky", icon: "i-simple-icons-bluesky", base: "https://bsky.app/profile/" },
  { key: "youtube", label: "YouTube", icon: "i-simple-icons-youtube", base: "https://www.youtube.com/@" },
  { key: "tiktok", label: "TikTok", icon: "i-simple-icons-tiktok", base: "https://www.tiktok.com/@" },
  { key: "twitch", label: "Twitch", icon: "i-simple-icons-twitch", base: "https://www.twitch.tv/" },
  { key: "facebook", label: "Facebook", icon: "i-simple-icons-facebook", base: "https://www.facebook.com/" },
  { key: "linkedin", label: "LinkedIn", icon: "i-lucide-briefcase-business", base: "https://www.linkedin.com/in/" },
  { key: "mastodon", label: "Mastodon", icon: "i-simple-icons-mastodon", base: "" },
  { key: "website", label: "Website", icon: "i-lucide-globe", base: "" },
] as const;
export type SocialKey = (typeof SOCIALS)[number]["key"];

/** "@ada", "ada" or a full link to a profile link. Null when it's neither. */
export function socialLink(key: string, raw: string): string | null {
  const site = SOCIALS.find((s) => s.key === key);
  const text = raw.trim();
  if (!site || !text || text.length > 300 || /\s/.test(text)) return null;
  if (/^https?:\/\//i.test(text) || /^(www\.)?[\w-]+(\.[\w-]+)+\//.test(text) || !site.base) {
    try {
      const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text.replace(/^@/, "")}`);
      if (!url.hostname.includes(".")) return null;
      if (!site.base) return url.href;
      const host = (h: string) => h.replace(/^www\./, "");
      const same = host(url.hostname) === host(new URL(site.base).hostname) || host(url.hostname).endsWith(`.${host(new URL(site.base).hostname)}`) || (key === "x" && host(url.hostname) === "twitter.com");
      return same && url.pathname.length > 1 ? url.href : null;
    } catch {
      return null;
    }
  }
  const handle = text.replace(/^@/, "");
  return /^[\w.-]{1,100}$/.test(handle) ? site.base + handle : null;
}
