/**
 * Regression test: on Android, React Native's fetch defaults to
 * withCredentials=true, and OkHttp then replaces an explicit Cookie header
 * with the shared Android cookie store's cookies for that host. Providers that
 * set their own Cookie header (NetMirror's ott=/studio= scope) lost it, so the
 * Hotstar/Disney+ catalogs got Netflix's home page.
 *
 * SandboxManager must pass credentials: "omit" (-> CookieJar.NO_COOKIES) when
 * the outgoing request carries its own Cookie header, and only then.
 *
 *   node tests/sandbox-cookie-credentials.regression.test.cjs
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const failures = [];
const check = (label, ok, detail) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail ? ` — ${detail}` : ""}`);
  if (!ok) failures.push(label);
};

const src = fs.readFileSync(path.join(ROOT, "src/services/SandboxManager.ts"), "utf8");
const call = src.match(/response = await fetch\(rawUrl, \{([\s\S]*?)\n\s*\}\);/);
check("native fetch call found in handleHttpRequest", !!call);

const body = call ? call[1] : "";
check(
  "fetch omits native cookies when a Cookie header is present",
  /hasHeader\(headers, "cookie"\)[\s\S]*credentials: "omit"/.test(body),
  "credentials: \"omit\" must be conditional on an explicit Cookie header",
);
check(
  "credentials are not omitted unconditionally",
  !/^\s*credentials: "omit"/m.test(body),
  "requests without a Cookie header must keep the native cookie store",
);

// The behaviour this relies on, in the installed React Native.
const fetchPolyfill = fs.readFileSync(
  path.join(ROOT, "node_modules/whatwg-fetch/dist/fetch.umd.js"),
  "utf8",
);
check(
  "whatwg-fetch maps credentials 'omit' to withCredentials=false",
  /credentials === 'omit'\)\s*\{\s*xhr\.withCredentials = false/.test(fetchPolyfill),
);
const networking = path.join(
  ROOT,
  "node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/modules/network/NetworkingModule.kt",
);
if (fs.existsSync(networking)) {
  check(
    "RN Android uses CookieJar.NO_COOKIES when withCredentials is false",
    /if \(!withCredentials\) \{\s*clientBuilder\.cookieJar\(CookieJar\.NO_COOKIES\)/.test(
      fs.readFileSync(networking, "utf8"),
    ),
  );
}

console.log(`RESULT: ${failures.length ? `FAIL — ${failures.length} check(s)` : "PASS"}`);
process.exit(failures.length ? 1 : 0);
