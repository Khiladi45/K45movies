// Print / quality tag of a provider post, read from its title — e.g.
// "Leo (2023) Tamil HQ PreDVD - 720p - 1.4GB" → "HQ PreDVD". No imports, so it
// is unit-tested with plain Node (tests/poster-badges.regression.test.cjs).

/** Most specific first; the first match wins. */
const TAGS: { tag: string; re: RegExp }[] = [
  { tag: "TRUE WEB-DL", re: /\btrue[\s._-]*web[\s._-]*dl\b/i },
  { tag: "WEB-DL", re: /\bweb[\s._-]*dl\b/i },
  { tag: "WEBRip", re: /\bweb[\s._-]*rip\b/i },
  { tag: "HQ PreDVD", re: /\bhq[\s._-]*pre[\s._-]*dvd(?:rip)?\b/i },
  { tag: "PreDVD", re: /\bpre[\s._-]*dvd(?:rip)?\b/i },
  { tag: "HDRip", re: /\bhd[\s._-]*rip\b/i },
  { tag: "BluRay", re: /\bblu[\s._-]*ray\b|\bbrrip\b|\bbdrip\b/i },
  { tag: "DVDRip", re: /\bdvd[\s._-]*rip\b/i },
  { tag: "HDTC", re: /\bhd[\s._-]*tc\b|\btelecine\b/i },
  { tag: "HDTS", re: /\bhd[\s._-]*ts\b|\btelesync\b/i },
  { tag: "CAM", re: /\bhd[\s._-]*cam\b|\bcam[\s._-]*rip\b|\bcam\b/i },
  { tag: "DVDScr", re: /\bdvd[\s._-]*scr(?:eener)?\b/i },
  { tag: "Original", re: /\borg\b|\boriginal\b|\borginal\b/i },
  { tag: "HQ", re: /\bhq\b/i },
  { tag: "4K", re: /\b4k\b|\b2160p\b/i },
];

/** Short print label for a post title, or null when the title has none. */
export function printTag(title: string | null | undefined): string | null {
  const text = String(title || "");
  if (!text) return null;
  for (const { tag, re } of TAGS) if (re.test(text)) return tag;
  return null;
}

/** Badge colour: good prints green, early/theatre prints amber/red, Original blue. */
export function printTone(tag: string | null | undefined): string {
  switch (tag) {
    case "TRUE WEB-DL":
    case "WEB-DL":
    case "WEBRip":
    case "BluRay":
    case "HDRip":
    case "DVDRip":
    case "4K":
      return "#16a34a";
    case "HQ PreDVD":
    case "PreDVD":
    case "HDTC":
    case "DVDScr":
    case "HQ":
      return "#d97706";
    case "HDTS":
    case "CAM":
      return "#dc2626";
    case "Original":
      return "#2563eb";
    default:
      return "#525252";
  }
}

/** Release year in the title ("(2024)", "[2024]" or a bare 2024), else null. */
export function yearOf(title: string | null | undefined): number | null {
  const match = String(title || "").match(/(?:^|[\s([._-])((?:19|20)\d{2})(?=$|[\s)\]._-])/);
  if (!match) return null;
  const year = Number(match[1]);
  return year >= 1920 && year <= 2100 ? year : null;
}

const NOISE =
  /\b(?:true|hq|web[\s._-]*dl|web[\s._-]*rip|pre[\s._-]*dvd(?:rip)?|hd[\s._-]*rip|blu[\s._-]*ray|brrip|bdrip|dvd[\s._-]*rip|dvd[\s._-]*scr(?:eener)?|hd[\s._-]*tc|hd[\s._-]*ts|hd[\s._-]*cam|cam(?:[\s._-]*rip)?|org|original|orginal|uncut|proper|x264|x265|hevc|10bit|aac|dd[\s._]*5[\s._]*1|esub|esubs|hd|full\s+movie|watch\s+online|download|dual\s+audio|multi\s+audio|(?:tamil|telugu|hindi|malayalam|kannada|english|bengali|marathi|punjabi)(?:\s+dubbed)?|dubbed|\d{3,4}p|4k|\d+(?:\.\d+)?\s*(?:gb|mb))\b/gi;

/** Title without print, quality, size, language and year — for lookups. */
export function cleanTitle(title: string | null | undefined): string {
  let text = String(title || "");
  // Everything after the year is usually release noise.
  const year = text.match(/[\s([]((?:19|20)\d{2})[\s)\]]?/);
  if (year && year.index != null && year.index > 1) text = text.slice(0, year.index);
  return text
    .replace(/[[(][^\])]*[\])]/g, " ")
    .replace(NOISE, " ")
    .replace(/[._|:-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Lower-case letters and digits only, for comparing titles. */
export const normTitle = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Rating of the best TMDB match for this title/year, or 0 when unsure. */
export function bestRating(
  results: { title: string; year?: string | number | null; rating?: number }[],
  title: string,
  year: number | null,
): number {
  const want = normTitle(title);
  if (!want) return 0;
  const match = results.find((r) => {
    if (normTitle(r.title || "") !== want) return false;
    const y = Number(String(r.year || "").slice(0, 4));
    return !year || !y || Math.abs(y - year) <= 1;
  });
  return match && match.rating && match.rating > 0 ? Math.round(match.rating * 10) / 10 : 0;
}

