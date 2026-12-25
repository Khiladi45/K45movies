export type DragoTvProviderId =
  | "JioTvplus"
  | "PlayZTV"
  | "liveTv"
  | "CricfyProvider"
  | "Sportzx"
  | "liveTgTv";

export type DragoTvProviderInfo = {
  id: DragoTvProviderId;
  name: string;
  shortName: string;
  tagline: string;
  accent: string;
  icon: "television-classic" | "play-box-outline" | "broadcast" | "cricket" | "trophy-outline" | "satellite-variant";
};

/** Exact 6 providers allowed in the Drago TV layout. */
export const DRAGO_TV_PROVIDERS: DragoTvProviderInfo[] = [
  {
    id: "JioTvplus",
    name: "Jio TV+",
    shortName: "Jio TV+",
    tagline: "Indian live TV, entertainment & regional bouquets",
    accent: "#3b82f6",
    icon: "television-classic",
  },
  {
    id: "PlayZTV",
    name: "PlayZTV",
    shortName: "PlayZTV",
    tagline: "Indian & global live TV channels",
    accent: "#f59e0b",
    icon: "play-box-outline",
  },
  {
    id: "liveTv",
    name: "Live TV",
    shortName: "Live TV",
    tagline: "TVGarden, PlayBox, IPTV-Org, Sun NXT & Sports",
    accent: "#10b981",
    icon: "broadcast",
  },
  {
    id: "CricfyProvider",
    name: "Cricfy",
    shortName: "Cricfy",
    tagline: "Live cricket & sports streams",
    accent: "#ef4444",
    icon: "cricket",
  },
  {
    id: "Sportzx",
    name: "SportzX",
    shortName: "SportzX",
    tagline: "Live sports channels & events",
    accent: "#8b5cf6",
    icon: "trophy-outline",
  },
  {
    id: "liveTgTv",
    name: "LiveTG TV",
    shortName: "LiveTG",
    tagline: "Public live channel feed",
    accent: "#06b6d4",
    icon: "satellite-variant",
  },
];

export const DRAGO_TV_CATEGORIES = [
  "All",
  "Tamil",
  "India",
  "Sports",
  "News",
  "Movies",
  "Entertainment",
  "Music",
  "Kids",
] as const;

export type DragoTvCategory = (typeof DRAGO_TV_CATEGORIES)[number];

export type TvChannel = {
  key: string;
  title: string;
  image: string;
  link: string;
  tag: string;
  providerId: DragoTvProviderId;
  providerName: string;
  isTamil: boolean;
  isIndia: boolean;
  isSports: boolean;
  category: DragoTvCategory;
  priority: number; // 3 = Tamil, 2 = India, 1 = Sports, 0 = Global
};

export type TvProviderStatus = {
  id: DragoTvProviderId;
  status: "idle" | "loading" | "ok" | "error";
  count: number;
  tamilCount: number;
  indiaCount: number;
  error?: string;
};

const TAMIL_PATTERNS = [
  /\btamil\b/i,
  /\bsun\s*(?:tv|music|news|life|nxt|hd)\b/i,
  /\bstar\s*vijay\b/i,
  /\bvijay\s*(?:tv|super|takkar|hd)\b/i,
  /\bzee\s*tamil\b/i,
  /\bzee\s*thirai\b/i,
  /\bcolors\s*tamil\b/i,
  /\bkalaignar\b/i,
  /\bjaya\s*(?:tv|plus|max|movie|hd)\b/i,
  /\bpolimer\b/i,
  /\bputhiya\s*thalaimurai\b/i,
  /\bthanthi\b/i,
  /\bktv\b/i,
  /\badithya\b/i,
  /\bchutti\b/i,
  /\bsirippoli\b/i,
  /\bisaiaruvi\b/i,
  /\bmurasu\b/i,
  /\braj\s*(?:tv|news|music|digital)\b/i,
  /\bcaptain\s*(?:tv|news)\b/i,
  /\bmakkal\b/i,
  /\bvasanth\b/i,
  /\bnews\s*7\s*tamil\b/i,
  /\bnews\s*18\s*tamil\b/i,
  /\bsathiyam\b/i,
  /\bvendhar\b/i,
  /\bimayam\b/i,
  /\bmega\s*tv\b/i,
  /\bpeppers\b/i,
  /\bdheeran\b/i,
  /\bchennai\b/i,
  /\bkollywood\b/i,
  /\btiranga\s*tamil\b/i,
  /\bdd\s*podhigai\b/i,
  /\bpodhigai\b/i,
  /\bseithigal\b/i,
  /\bmalai\s*murasu\b/i,
  /\bvelicham\b/i,
  /\btamizhan\b/i,
  /\btamizh\b/i,
];

const INDIA_PATTERNS = [
  /\bindia\b/i,
  /\bhindi\b/i,
  /\btelugu\b/i,
  /\bmalayalam\b/i,
  /\bkannada\b/i,
  /\bbengali\b/i,
  /\bbangla\b/i,
  /\bmarathi\b/i,
  /\bpunjabi\b/i,
  /\bgujarati\b/i,
  /\bbhojpuri\b/i,
  /\bodia\b/i,
  /\burdu\b/i,
  /\bassamese\b/i,
  /^\s*in\s*[|:\-]/i,
  /\b(?:star\s*plus|star\s*gold|star\s*maa|star\s*sports|sony\s*sab|sony\s*max|sony\s*pal|sony\s*ten|sony\s*pix|sony\s*yay)\b/i,
  /\b(?:zee\s*tv|zee\s*cinema|zee\s*news|zee\s*anmol|zee\s*bangla|zee\s*telugu|zee\s*kannada|zee\s*marathi)\b/i,
  /\b(?:colors\s*tv|colors\s*hd|colors\s*cineplex|colors\s*rishtey|colors\s*kannada|colors\s*marathi|colors\s*bangla)\b/i,
  /\b(?:aaj\s*tak|republic|ndtv|times\s*now|india\s*today|tv9|abp\s*news|wion|cnbc\s*tv18|cnbc\s*awaaz|zee\s*business|news18)\b/i,
  /\b(?:dd\s*national|dd\s*news|dd\s*sports|dd\s*bharati|dd\s*retro|doordarshan|dangal|shemaroo|b4u|9xm|ptc|etv|asianet|mazhavil|surya\s*tv|gemini\s*tv|udaya\s*tv|suvarna|manorama|kairali)\b/i,
  /\b(?:fancode|jio|playbox)\b/i,
];

const SPORTS_PATTERNS = [
  /\bsport/i,
  /\bcricket\b/i,
  /\bfootball\b/i,
  /\bsoccer\b/i,
  /\btennis\b/i,
  /\bipl\b/i,
  /\bf1\b/i,
  /\bformula\s*1\b/i,
  /\bwwe\b/i,
  /\bufc\b/i,
  /\bboxing\b/i,
  /\bespn\b/i,
  /\bfox\s*sports\b/i,
  /\bsky\s*sports\b/i,
  /\bbein\b/i,
  /\bdazn\b/i,
  /\btnt\s*sports\b/i,
  /\bwillow\b/i,
  /\bfancode\b/i,
  /\bten\s*[1-5]\b/i,
  /\bstar\s*sports\b/i,
  /\bsony\s*sports\b/i,
  /\bptv\s*sports\b/i,
  /\ba\s*sports\b/i,
  /\bmatch\b/i,
  /\barena\b/i,
];

const NEWS_PATTERNS = [/\bnews\b/i, /\b24x7\b/i, /\btv9\b/i, /\baaj\s*tak\b/i, /\bndtv\b/i, /\brepublic\b/i, /\bthanthi\b/i, /\bputhiya\b/i, /\bseithigal\b/i, /\bpolimer\s*news\b/i, /\bwion\b/i, /\bcnn\b/i, /\bbbc\b/i, /\bcnbc\b/i, /\babp\b/i];
const MOVIE_PATTERNS = [/\bmovie/i, /\bcinema/i, /\bfilm/i, /\bthirai\b/i, /\bktv\b/i, /\bflix\b/i, /\bhbo\b/i, /\bcineplex\b/i, /\bmax\b/i, /\bgold\b/i, /\bpix\b/i];
const MUSIC_PATTERNS = [/\bmusic\b/i, /\bmtv\b/i, /\b9xm\b/i, /\bisaiaruvi\b/i, /\bgaana\b/i, /\bvh1\b/i, /\bsongs?\b/i, /\bzoom\b/i, /\bzing\b/i];
const KIDS_PATTERNS = [/\bkids?\b/i, /\bcartoon\b/i, /\bnick\b/i, /\bchutti\b/i, /\bpogo\b/i, /\bhungama\b/i, /\bdisney\b/i, /\bcn\b/i, /\bdiscovery\s*kids\b/i, /\byay\b/i];

export function normalizeChannelTitle(title: string): string {
  return String(title || "")
    .toLowerCase()
    .replace(/^[a-z0-9&+.-]{2,8}\s*[|:\-]\s*/i, "")
    .replace(/\b(?:hd|fhd|uhd|4k|sd|live|tv)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function classifyChannel(
  title: string,
  tag: string,
  providerId: DragoTvProviderId,
  forceIndia = false,
): {
  isTamil: boolean;
  isIndia: boolean;
  isSports: boolean;
  category: DragoTvCategory;
  priority: number;
} {
  const hay = `${title} ${tag}`;
  const isTamil = TAMIL_PATTERNS.some((re) => re.test(hay));
  const isIndia =
    isTamil ||
    forceIndia ||
    providerId === "JioTvplus" ||
    providerId === "PlayZTV" ||
    INDIA_PATTERNS.some((re) => re.test(hay));
  const isSports =
    providerId === "CricfyProvider" ||
    providerId === "Sportzx" ||
    SPORTS_PATTERNS.some((re) => re.test(hay));

  let category: DragoTvCategory = "Entertainment";
  if (isTamil) category = "Tamil";
  else if (isSports) category = "Sports";
  else if (NEWS_PATTERNS.some((re) => re.test(hay))) category = "News";
  else if (MOVIE_PATTERNS.some((re) => re.test(hay))) category = "Movies";
  else if (MUSIC_PATTERNS.some((re) => re.test(hay))) category = "Music";
  else if (KIDS_PATTERNS.some((re) => re.test(hay))) category = "Kids";
  else if (isIndia) category = "India";

  const priority = isTamil ? 3 : isIndia ? 2 : isSports ? 1 : 0;
  return { isTamil, isIndia, isSports, category, priority };
}

export function providerInfo(id: DragoTvProviderId): DragoTvProviderInfo {
  return DRAGO_TV_PROVIDERS.find((p) => p.id === id) ?? DRAGO_TV_PROVIDERS[0];
}
