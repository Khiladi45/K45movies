// Regression test: print badge (HDRip / PreDVD / Original…) and ★ ratings on
// thumbnails. Run: node tests/poster-badges.regression.test.cjs
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const p = require(path.join(root, "src", "lib", "printTag.ts"));

// Print tag: most specific wins; a print beats "Original".
const cases = {
  "Leo (2023) Tamil HQ PreDVD - 720p - 1.4GB": "HQ PreDVD",
  "Jailer 2023 Org Tamil HDRip": "HDRip",
  "Kalki 2898 AD (2024) Tamil TRUE WEB-DL 1080p": "TRUE WEB-DL",
  "Some Film [2022] Telugu Dubbed WEB-DL": "WEB-DL",
  "Film 2021 Tamil WEBRip": "WEBRip",
  "Vettaiyan (2024) Tamil HDTC x264": "HDTC",
  "New Release 2024 PreDVDRip": "PreDVD",
  "Old (2019) BluRay": "BluRay",
  "Cinema 2024 HDCAM": "CAM",
  "Cinema 2024 HDTS": "HDTS",
  "Movie 2010 DVDScr": "DVDScr",
  "Amaran 2024 Original Tamil": "Original",
  "Amaran 2024 Orginal Audio": "Original",
  "Amaran (2024) Tamil Org": "Original",
  "Plain Title": null,
  "Camera Man (2020)": null, // "cam" only as a word
  "": null,
};
for (const [title, tag] of Object.entries(cases)) assert.strictEqual(p.printTag(title), tag, title);
assert.strictEqual(p.printTone("HDRip"), "#16a34a");
assert.strictEqual(p.printTone("PreDVD"), "#d97706");
assert.strictEqual(p.printTone("CAM"), "#dc2626");
assert.strictEqual(p.printTone("Original"), "#2563eb");

// Year + clean title for the rating lookup.
assert.strictEqual(p.yearOf("Leo (2023) Tamil"), 2023);
assert.strictEqual(p.yearOf("Kalki 2898 AD (2024)"), 2024);
assert.strictEqual(p.yearOf("No year"), null);
assert.strictEqual(p.cleanTitle("Leo (2023) Tamil HQ PreDVD - 720p - 1.4GB"), "Leo");
assert.strictEqual(p.cleanTitle("Kalki 2898 AD (2024) Tamil TRUE WEB-DL 1080p"), "Kalki 2898 AD");
assert.strictEqual(p.cleanTitle("Some Movie [2022] Telugu Dubbed WEB-DL"), "Some Movie");
assert.strictEqual(p.cleanTitle("Jailer Tamil HDRip 720p"), "Jailer");

// Rating match: exact title, year within 1; otherwise no stars (never a wrong one).
const results = [
  { title: "Leo", year: "2023", rating: 7.24 },
  { title: "Leo", year: "2002", rating: 6.1 },
  { title: "Leopard", year: "2023", rating: 8 },
];
assert.strictEqual(p.bestRating(results, "Leo", 2023), 7.2);
assert.strictEqual(p.bestRating(results, "Leo", 2002), 6.1);
assert.strictEqual(p.bestRating(results, "Leo", 2015), 0);
assert.strictEqual(p.bestRating(results, "Unknown", 2023), 0);
assert.strictEqual(p.bestRating([{ title: "Leo", year: "2023", rating: 0 }], "Leo", 2023), 0);

// Hook: cached 7 days, max 3 lookups at once.
const hook = read("src/hooks/usePostRating.ts");
assert.ok(hook.includes("const WEEK = 7 * 24 * 60 * 60 * 1000;") && hook.includes("const MAX_PARALLEL = 3;"));
assert.ok(hook.includes('storage.set(key, JSON.stringify({ rating, at: Date.now() }))'), "not-found cached too");

// Wiring.
const tvPost = read("src/TV/provider/PostCard.tsx");
assert.ok(tvPost.includes("<PrintBadge tag={printTag(post.title)} />") && tvPost.includes("<RatingBadge rating={rating} />"));
assert.ok(read("src/TV/components/PosterRow.tsx").includes("<RatingBadge rating={item.rating} />"), "TV Movie posters show stars");
assert.ok(read("src/TV/provider/ProviderHero.tsx").includes("<HeroBadges title={post.title} />"));
assert.ok(read("src/TV/screens/TvDetailScreen.tsx").includes("printTag(option.matchTitle) || printTag(option.label)"));
assert.ok(read("src/TV/screens/TvMyListScreen.tsx").includes("rating: entry.rating || 0"));
for (const f of ["src/Home/screens/HomeScreen.tsx", "src/Home/screens/CategoryScreen.tsx", "src/components/search.tsx", "src/Tools/SearchResults.tsx", "src/components/watchlist.tsx"]) {
  assert.ok(read(f).includes("<PostBadges title={item.title} />"), f);
}
const home = read("src/Home/screens/HomeScreen.tsx");
assert.ok(!home.includes('<Text style={styles.metadataText}>2024</Text>'), "no hardcoded 2024 / HD / Action");
assert.ok(home.includes("<CarouselMeta title={item.title} />"));
assert.ok(read("src/Tmdb/components/SourcesPanel.tsx").includes("printTag(option.matchTitle)"));

console.log("poster-badges regression: OK");
