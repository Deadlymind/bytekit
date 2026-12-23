import { base64Decode, looksLikeText, utf8Decode } from "./bytes";
import { findStatus, STATUS_CLASSES } from "./http-status";
import { InputError } from "./input-error";
import { type Say, say } from "./say";
// Takes HTTP headers apart and says what every instruction in them does.

/** "bad": browsers refuse or ignore it. "warn": it works, but probably not as meant. "good": it protects something. */
export type Level = "info" | "good" | "warn" | "bad";
export type HeaderPart = { name: string; value: string; says: Say; level: Level };
export type HeaderNote = { says: Say; level: Level };
export type HeaderReading = {
  name: string;
  value: string;
  says: Say;
  parts: HeaderPart[];
  notes: HeaderNote[];
  /** False when this page has nothing to say about the header. */
  known: boolean;
  /** The line above the headers: what was asked for, or how it went. */
  opens?: true;
};

export class HeaderError extends InputError {}

/** RFC 9111, 1.2.2: whoever cannot count that far takes the largest number it can. */
const seconds = (value: string): number | null => (/^"?\d+"?$/.test(value) ? Math.min(Number(value.replace(/"/g, "")), Number.MAX_SAFE_INTEGER) : null);
const YEAR = 31_536_000;

type Explained = { says: Say; parts?: HeaderPart[]; notes?: HeaderNote[] };
type Explain = (value: string) => Explained;

const list = (value: string): string[] =>
  value
    .split(",")
    .map((one) => one.trim())
    .filter(Boolean);
const pair = (text: string): [name: string, value: string] => {
  const at = text.indexOf("=");
  return at < 0 ? [text.trim(), ""] : [text.slice(0, at).trim(), text.slice(at + 1).trim()];
};

// --- Cache-Control

type Directive = { time: string; none?: string } | { plain: string };
const cacheWords: Record<string, Directive> = {
  "max-age": { time: "A stored copy may be used for {time} without asking the server.", none: "A stored copy is out of date at once and has to be checked with the server." },
  "s-maxage": { time: "Shared caches such as a CDN may use their copy for {time}. This counts more than max-age there.", none: "Shared caches such as a CDN have to check their copy every time." },
  "no-cache": { plain: "The answer may be stored, but every use has to be checked with the server first. It does not mean “do not store”." },
  "no-store": { plain: "Nothing of this answer may be stored, neither in the browser nor on the way." },
  private: { plain: "Only the browser of this one visitor may store it, no shared cache." },
  public: { plain: "Shared caches may store it too, even when the request carried a login." },
  "must-revalidate": { plain: "Once the copy is out of date it must not be used before the server has confirmed it, not even offline." },
  "proxy-revalidate": { plain: "Like must-revalidate, but only for shared caches." },
  "must-understand": { plain: "Store it only if the cache knows what its status code means." },
  immutable: { plain: "The content never changes while it is fresh, so a reload does not ask again." },
  "no-transform": { plain: "Nobody on the way may change it, for example shrink pictures." },
  "stale-while-revalidate": { time: "For {time} more an old copy may be shown at once while a new one is fetched in the background." },
  "stale-if-error": { time: "If the server fails, an old copy may be used for {time} more." },
  "only-if-cached": { plain: "A request that only wants a stored copy and nothing from the network." },
  "max-stale": { time: "The browser also accepts a copy that has been out of date for {time}." },
  "min-fresh": { time: "The copy should stay fresh for at least {time} more." },
};

const cacheControl: Explain = (value) => {
  const given = new Map<string, string>();
  const parts: HeaderPart[] = [];
  const notes: HeaderNote[] = [];
  for (const one of list(value)) {
    const [raw, text] = pair(one);
    const name = raw.toLowerCase();
    const entry = Object.hasOwn(cacheWords, name) ? cacheWords[name] : undefined;
    if (given.has(name)) notes.push({ level: "warn", says: say("{name} is there twice. Caches do not agree on which one counts.", { name }) });
    given.set(name, text);
    if (!entry) {
      parts.push({ name: raw, value: text, level: "warn", says: say("No cache knows this instruction, so it does nothing.") });
    } else if ("plain" in entry) {
      parts.push({ name, value: text, level: "info", says: say(entry.plain) });
    } else {
      const time = seconds(text);
      if (time === null) parts.push({ name, value: text, level: "bad", says: say("This needs a whole number of seconds, such as {example}.", { example: `${name}=3600` }) });
      else parts.push({ name, value: text, level: "info", says: time === 0 && entry.none ? say(entry.none) : say(entry.time, { time: { seconds: time } }) });
    }
  }
  const age = seconds(given.get("max-age") ?? "");
  if (given.has("no-store") && [...given.keys()].some((name) => /^(max-age|s-maxage|public|immutable|stale)/.test(name))) notes.push({ level: "warn", says: say("no-store wins: the times and permissions next to it have no effect.") });
  else if (given.has("no-cache") && age) notes.push({ level: "warn", says: say("no-cache asks the server every time, so max-age has no effect.") });
  if (given.has("private") && given.has("public")) notes.push({ level: "warn", says: say("private and public contradict each other. Keep the one you mean.") });
  if (given.has("private") && given.has("s-maxage")) notes.push({ level: "warn", says: say("s-maxage is for shared caches, but private keeps those out.") });
  if (given.has("immutable") && !age) notes.push({ level: "warn", says: say("immutable only means something together with a max-age.") });
  if (given.size && !["no-store", "no-cache", "max-age", "s-maxage"].some((name) => given.has(name))) notes.push({ level: "warn", says: say("Without max-age or no-cache, each browser guesses how long the copy stays good.") });
  return { says: say("Says who may keep a copy of the answer, and for how long."), parts, notes };
};

// --- Set-Cookie

const secretName = /sess|sid|auth|token|login|jwt/i;

const setCookie: Explain = (value) => {
  const [first, ...rest] = value.split(";");
  const at = first.indexOf("=");
  const name = at < 0 ? "" : first.slice(0, at).trim();
  const content = (at < 0 ? first : first.slice(at + 1)).trim();
  const parts: HeaderPart[] = [];
  const notes: HeaderNote[] = [];
  if (at < 0) notes.push({ level: "warn", says: say("The cookie has no name. A name, an equals sign and a value are expected first.") });
  parts.push({ name: name || "=", value: content, level: "info", says: content ? say("The name and the value that the browser sends back with every request.") : say("An empty value. This is how servers clear a cookie.") });
  const given = new Map<string, string>();
  for (const one of rest) {
    if (!one.trim()) continue;
    const [raw, text] = pair(one);
    const key = raw.toLowerCase();
    if (given.has(key)) notes.push({ level: "warn", says: say("{name} is there twice. The last one counts.", { name: raw }) });
    given.set(key, text);
    const add = (level: Level, says: Say) => parts.push({ name: raw, value: text, level, says });
    if (key === "secure") add("good", say("Sent over HTTPS only."));
    else if (key === "httponly") add("good", say("Scripts on the page cannot read it, which protects it when somebody else’s script gets in."));
    else if (key === "path") add("info", text === "/" || !text ? say("Sent for every address of the site.") : say("Sent for addresses that begin with {path}.", { path: text }));
    else if (key === "domain") add("info", say("Also sent to all subdomains of {host}. Without this it stays with the host that set it.", { host: text.replace(/^\./, "") || "?" }));
    else if (key === "max-age") {
      const time = /^-?\d+$/.test(text) ? Number(text) : null;
      if (time === null) add("bad", say("This needs a whole number of seconds, such as {example}.", { example: "Max-Age=3600" }));
      else if (time <= 0) add("info", say("The browser deletes the cookie at once."));
      else add("info", say("The browser keeps it for {time}.", { time: { seconds: time } }));
    } else if (key === "expires") {
      const time = Date.parse(text);
      if (Number.isNaN(time)) add("bad", say("This is not a date that browsers understand, so it is ignored."));
      else if (given.has("max-age")) add("warn", say("Ignored, because Max-Age is there too and counts more."));
      else add("info", time < Date.UTC(1971, 0) ? say("A date long ago: the browser deletes the cookie at once.") : say("Kept until this date, by the clock of the browser."));
    } else if (key === "samesite") {
      const mode = text.toLowerCase();
      if (mode === "strict") add("good", say("Only sent when the request comes from the same site, not even when somebody follows a link to it."));
      else if (mode === "lax") add("good", say("Not sent with requests from other sites, except when somebody follows a link."));
      else if (mode === "none") add("info", say("Sent with requests from other sites as well, for example inside a frame."));
      else add("warn", say("Browsers only know Strict, Lax and None here. This counts as Lax."));
    } else if (key === "partitioned") add("info", say("Kept separately for every site that embeds this one."));
    else if (key === "priority") add("info", say("Only Chrome reads it: which cookies go first when there are too many."));
    else add("warn", say("Browsers do not know this attribute and ignore it."));
  }
  const site = given.get("samesite")?.toLowerCase();
  if (site === "none" && !given.has("secure")) notes.push({ level: "bad", says: say("Browsers refuse this cookie: SameSite=None only works together with Secure.") });
  if (given.has("partitioned") && !given.has("secure")) notes.push({ level: "bad", says: say("Browsers refuse this cookie: Partitioned only works together with Secure.") });
  if (/^__Host-/i.test(name) && (!given.has("secure") || given.has("domain") || given.get("path") !== "/")) notes.push({ level: "bad", says: say("Browsers refuse this cookie: a name with __Host- needs Secure and Path=/ and must not have a Domain.") });
  else if (/^__Secure-/i.test(name) && !given.has("secure")) notes.push({ level: "bad", says: say("Browsers refuse this cookie: a name with __Secure- needs Secure.") });
  if (secretName.test(name) && content) {
    if (!given.has("httponly")) notes.push({ level: "warn", says: say("The name suggests a login. Without HttpOnly, any script on the page can read it.") });
    if (!given.has("secure") && site !== "none") notes.push({ level: "warn", says: say("The name suggests a login. Without Secure, it also travels over unencrypted connections.") });
  }
  if (!given.has("samesite")) notes.push({ level: "info", says: say("Without SameSite, Chrome and Edge treat it as Lax. Other browsers may send it everywhere.") });
  if (!given.has("max-age") && !given.has("expires") && content) notes.push({ level: "info", says: say("Without Max-Age or Expires it lasts until the browser is closed.") });
  const age = given.get("max-age");
  if (age && Number(age) > 400 * 86_400) notes.push({ level: "info", says: say("Browsers shorten this to 400 days.") });
  if (name.length + content.length > 4096) notes.push({ level: "bad", says: say("Name and value together are longer than 4096 bytes. Browsers refuse such a cookie.") });
  return { says: say("Asks the browser to store a cookie."), parts, notes };
};

const cookie: Explain = (value) => ({
  says: say("The cookies that the browser sends with a request."),
  parts: value
    .split(";")
    .filter((one) => one.trim())
    .map((one) => {
      const [name, text] = pair(one);
      return { name, value: text, level: "info", says: say("One cookie: its name and its value. How long it lasts is not sent along.") };
    }),
});

// --- Content-Security-Policy

const fetches: Record<string, string> = {
  "default-src": "The rule for every kind of content that has no rule of its own.",
  "script-src": "Where scripts may come from.",
  "script-src-elem": "Where script elements may load from.",
  "script-src-attr": "Rules for scripts inside attributes such as onclick.",
  "style-src": "Where style sheets may come from.",
  "style-src-elem": "Where style elements and style sheets may load from.",
  "style-src-attr": "Rules for style attributes.",
  "img-src": "Where pictures may come from.",
  "font-src": "Where fonts may come from.",
  "connect-src": "Where scripts may connect to, with fetch, WebSocket or EventSource.",
  "media-src": "Where sound and video may come from.",
  "object-src": "Where plug-in content may come from.",
  "frame-src": "What may be shown in a frame on the page.",
  "child-src": "What may run in frames and workers.",
  "worker-src": "Where background workers may load from.",
  "manifest-src": "Where the app manifest may come from.",
  "fenced-frame-src": "What may be shown in a fenced frame.",
  "base-uri": "Which address the page may set as the base for its links.",
  "form-action": "Where forms may be sent to.",
  "frame-ancestors": "Which sites may show this page in a frame.",
};
const policies: Record<string, string> = {
  "upgrade-insecure-requests": "Loads everything over HTTPS, even when the page says http.",
  "block-all-mixed-content": "Out of date. Browsers do this by themselves now.",
  "report-uri": "Where the browser reports what it has blocked. The older way.",
  "report-to": "The name of the group that receives reports about what was blocked.",
  sandbox: "Treats the page like a frame with few rights. The words after it give single rights back.",
  "require-trusted-types-for": "Scripts may only write checked values into dangerous places of the page.",
  "trusted-types": "The names of the checks that may create such values.",
};
const sources: [RegExp, string, Level][] = [
  [/^'self'$/i, "Allows the site itself.", "info"],
  [/^'none'$/i, "Allows nothing at all.", "good"],
  [/^'unsafe-inline'$/i, "Allows code written directly into the page.", "warn"],
  [/^'unsafe-eval'$/i, "Allows code made from texts with eval.", "warn"],
  [/^'wasm-unsafe-eval'$/i, "Allows WebAssembly.", "info"],
  [/^'unsafe-hashes'$/i, "Allows attributes such as onclick, if their hash is listed.", "warn"],
  [/^'strict-dynamic'$/i, "Allows whatever an allowed script loads itself.", "info"],
  [/^'report-sample'$/i, "Puts a sample of the blocked code into the report.", "info"],
  [/^'nonce-[^']+'$/i, "Allows elements that carry this one-time password.", "good"],
  [/^'sha(256|384|512)-[^']+'$/i, "Allows code with exactly this hash.", "good"],
  [/^\*$/, "Allows any address.", "warn"],
  [/^data:$/i, "Allows content written into data: addresses.", "info"],
  [/^blob:$/i, "Allows content that scripts have made.", "info"],
  [/^https:$/i, "Allows any site over HTTPS.", "warn"],
  [/^http:$/i, "Allows any site, also without encryption.", "warn"],
  [/^wss?:$/i, "Allows any WebSocket.", "warn"],
];

const policy =
  (report: boolean): Explain =>
  (value) => {
    const parts: HeaderPart[] = [];
    const notes: HeaderNote[] = [];
    const given = new Map<string, string[]>();
    for (const one of value.split(";")) {
      const words = one.trim().split(/\s+/).filter(Boolean);
      if (!words.length) continue;
      const name = words[0].toLowerCase();
      const values = words.slice(1);
      if (given.has(name)) {
        notes.push({ level: "warn", says: say("{name} is there twice. Only the first one counts.", { name }) });
        continue;
      }
      given.set(name, values);
      const fetching = Object.hasOwn(fetches, name) ? fetches[name] : undefined;
      const other = Object.hasOwn(policies, name) ? policies[name] : undefined;
      if (!fetching) {
        parts.push({ name, value: values.join(" "), level: other ? (name === "block-all-mixed-content" ? "warn" : "info") : "warn", says: say(other ?? "Browsers do not know this rule and ignore it.") });
        continue;
      }
      parts.push({ name, value: values.join(" "), level: "info", says: say(fetching) });
      if (!values.length) parts.push({ name: "", value: "", level: "good", says: say("Nothing is listed, so nothing is allowed.") });
      for (const source of values) {
        const found = sources.find(([pattern]) => pattern.test(source));
        const scripts = /^(default|script)-src/.test(name);
        if (found) parts.push({ name: "", value: source, level: found[2] === "warn" && !scripts ? "info" : found[2], says: say(found[1]) });
        else if (/^(self|none|unsafe-inline|unsafe-eval|strict-dynamic|nonce-.*|sha(256|384|512)-.*)$/i.test(source)) parts.push({ name: "", value: source, level: "bad", says: say("The single quotes are missing, so browsers take this for the name of a host.") });
        else parts.push({ name: "", value: source, level: "info", says: say("Allows this address.") });
      }
      if (values.length > 1 && values.some((source) => /^'none'$/i.test(source))) notes.push({ level: "warn", says: say("{name} lists 'none' next to other sources. Then 'none' is ignored.", { name }) });
    }
    const scripts = given.get("script-src") ?? given.get("default-src");
    const strict = scripts?.some((source) => /^'(nonce-|sha\d|strict-dynamic)/i.test(source));
    if (!scripts) notes.push({ level: "warn", says: say("Neither script-src nor default-src is set, so scripts may come from anywhere.") });
    else {
      if (scripts.some((source) => /^'unsafe-inline'$/i.test(source)) && !strict) notes.push({ level: "warn", says: say("'unsafe-inline' lets injected scripts run. That is the attack this header is there to stop.") });
      if (scripts.some((source) => /^(\*|https?:|data:)$/i.test(source)) && !scripts.some((source) => /^'strict-dynamic'$/i.test(source))) notes.push({ level: "warn", says: say("Scripts are allowed from so many places that an attacker can use one of them.") });
    }
    if (!given.has("object-src") && !given.has("default-src")) notes.push({ level: "info", says: say("object-src is not set. 'none' is right for nearly every page.") });
    if (scripts && !given.has("base-uri")) notes.push({ level: "info", says: say("base-uri does not follow default-src. Without it, an injected base element can redirect relative links.") });
    if (!given.has("frame-ancestors")) notes.push({ level: "info", says: say("frame-ancestors does not follow default-src either. Without it, any site may show the page in a frame.") });
    return {
      says: report ? say("Tries out a policy: the browser reports what it would block, but blocks nothing.") : say("Says what the page may load and run. Everything else is blocked."),
      parts,
      notes,
    };
  };

// --- The others

const words =
  (says: string, known: Record<string, [text: string, level?: Level]>, unknown = "This is not one of the values that browsers know."): Explain =>
  (value) => ({
    says: say(says),
    parts: list(value).map((one) => {
      const entry = Object.hasOwn(known, one.toLowerCase()) ? known[one.toLowerCase()] : undefined;
      return { name: "", value: one, level: entry ? (entry[1] ?? "info") : "warn", says: say(entry?.[0] ?? unknown) };
    }),
  });
const plain =
  (says: string): Explain =>
  () => ({ says: say(says) });

const transport: Explain = (value) => {
  const parts: HeaderPart[] = [];
  const notes: HeaderNote[] = [];
  const given = new Map(value.split(";").filter((one) => one.trim()).map((one) => [pair(one)[0].toLowerCase(), pair(one)[1]]));
  for (const [name, text] of given) {
    const time = seconds(text);
    if (name === "max-age") parts.push({ name, value: text, level: time === null ? "bad" : time ? "good" : "warn", says: time === null ? say("This needs a whole number of seconds, such as {example}.", { example: "max-age=31536000" }) : time ? say("For {time} the browser uses HTTPS for this site, whatever a link says.", { time: { seconds: time } }) : say("Switches the rule off again.") });
    else if (name === "includesubdomains") parts.push({ name: "includeSubDomains", value: "", level: "good", says: say("The same for all subdomains.") });
    else if (name === "preload") parts.push({ name, value: "", level: "info", says: say("Agrees to be put on the list that browsers are delivered with. Leaving that list takes months.") });
    else parts.push({ name, value: text, level: "warn", says: say("Browsers do not know this attribute and ignore it.") });
  }
  const age = seconds(given.get("max-age") ?? "");
  if (!given.has("max-age")) notes.push({ level: "bad", says: say("Without max-age browsers ignore the whole header.") });
  if (given.has("preload") && (!given.has("includesubdomains") || (age ?? 0) < YEAR)) notes.push({ level: "warn", says: say("The preload list only takes sites with includeSubDomains and a max-age of at least one year.") });
  return { says: say("Tells the browser to use nothing but HTTPS for this site."), parts, notes };
};

const contentType: Explain = (value) => {
  const [type, ...rest] = value.split(";").map((one) => one.trim());
  const parts: HeaderPart[] = [{ name: "", value: type, level: "info", says: say("The kind of content that follows.") }];
  for (const one of rest.filter(Boolean)) {
    const [name, text] = pair(one);
    parts.push({ name, value: text, level: "info", says: name.toLowerCase() === "charset" ? say("How the letters are stored as bytes.") : name.toLowerCase() === "boundary" ? say("The line that separates the parts of a form.") : say("A further detail about the kind.") });
  }
  const notes: HeaderNote[] = /^text\/(html|plain|css)/i.test(type) && !/charset/i.test(value) ? [{ level: "warn", says: say("Without a charset the browser guesses how accents and other scripts are stored. Add charset=utf-8.") }] : [];
  return { says: say("Names the kind of content, so that the browser knows what to do with it."), parts, notes };
};

const authorization: Explain = (value) => {
  const [, scheme = "", credentials = ""] = /^(\S+)\s*(.*)$/.exec(value) ?? [];
  const parts: HeaderPart[] = [];
  if (/^basic$/i.test(scheme)) {
    let user = "";
    try {
      const bytes = base64Decode(credentials);
      if (looksLikeText(bytes)) user = utf8Decode(bytes).split(":")[0];
    } catch {
      // Then the credentials are broken, and the note below still holds.
    }
    parts.push({ name: scheme, value: credentials, level: "warn", says: user ? say("User name and password of {user}, only encoded with Base64. Whoever sees this line can read both.", { user }) : say("A user name and a password, only encoded with Base64. Whoever sees this line can read both.") });
  } else if (/^bearer$/i.test(scheme)) parts.push({ name: scheme, value: credentials, level: "warn", says: say("A token. Whoever has it is let in, so treat this line like a password.") });
  else parts.push({ name: scheme, value: credentials, level: "info", says: say("The way of proving who is asking, followed by the proof.") });
  return { says: say("Proves to the server who is asking."), parts };
};

const permissions: Explain = (value) => ({
  says: say("Switches features of the browser off, or allows them for certain sites only."),
  parts: list(value.replace(/\(([^)]*)\)/g, (group) => group.replace(/,/g, " "))).map((one) => {
    const [name, text] = pair(one);
    const nobody = /^\(\s*\)$/.test(text);
    return { name, value: text, level: nobody ? "good" : "info", says: nobody ? say("Nobody may use it, not even the page itself.") : /^\*$/.test(text) ? say("Every site in a frame may use it too.") : /^\(\s*self\s*\)$/.test(text) ? say("Only the page itself may use it.") : say("Only the listed sites may use it.") };
  }),
});

const known: Record<string, Explain> = {
  "cache-control": cacheControl,
  "set-cookie": setCookie,
  cookie,
  "content-security-policy": policy(false),
  "content-security-policy-report-only": policy(true),
  "strict-transport-security": transport,
  "content-type": contentType,
  authorization,
  "permissions-policy": permissions,
  "x-content-type-options": words("Whether the browser may guess the kind of a file.", { nosniff: ["No guessing: what is not declared as a script does not run as one.", "good"] }),
  "x-frame-options": words("Whether other sites may show the page in a frame. frame-ancestors in the policy is the newer way.", {
    deny: ["Nobody may.", "good"],
    sameorigin: ["Only pages of the same site may.", "good"],
  }),
  "referrer-policy": words("How much of the address other sites get to see when somebody follows a link.", {
    "no-referrer": ["Nothing at all.", "good"],
    "no-referrer-when-downgrade": ["The whole address, unless the link leads from HTTPS to HTTP.", "warn"],
    origin: ["Only the site, without the path."],
    "origin-when-cross-origin": ["The whole address inside the site, only the site name elsewhere."],
    "same-origin": ["The whole address inside the site, nothing elsewhere.", "good"],
    "strict-origin": ["Only the site, and nothing when the link leads from HTTPS to HTTP.", "good"],
    "strict-origin-when-cross-origin": ["The whole address inside the site, only the site name elsewhere, and nothing without HTTPS. Browsers do this anyway.", "good"],
    "unsafe-url": ["The whole address to everybody.", "warn"],
  }),
  "content-encoding": words("How the content was compressed for the way.", {
    gzip: ["Compressed with gzip."],
    br: ["Compressed with Brotli."],
    zstd: ["Compressed with Zstandard."],
    deflate: ["Compressed with deflate."],
    identity: ["Not compressed."],
  }),
  "cross-origin-opener-policy": words("Whether pages of other sites keep a connection to this window.", {
    "same-origin": ["No connection to windows of other sites.", "good"],
    "same-origin-allow-popups": ["No connection, except to windows this page has opened."],
    "noopener-allow-popups": ["No connection to the page that opened this one."],
    "unsafe-none": ["Connections are allowed, as without this header."],
  }),
  "cross-origin-embedder-policy": words("Whether everything on the page has to agree to being embedded.", {
    "require-corp": ["Yes, everything has to agree."],
    credentialless: ["What does not agree is loaded without cookies."],
    "unsafe-none": ["No, as without this header."],
  }),
  "cross-origin-resource-policy": words("Which sites may use this file.", {
    "same-origin": ["Only the site itself.", "good"],
    "same-site": ["The site and its subdomains."],
    "cross-origin": ["Every site."],
  }),
  "x-xss-protection": words("An old filter that current browsers no longer have.", {
    "0": ["Switched off, which is the right setting.", "good"],
  }, "Current browsers ignore this. A Content-Security-Policy does the job today."),
  "clear-site-data": words("Asks the browser to delete what it has stored for the site.", {
    '"cache"': ["Stored files."],
    '"cookies"': ["Cookies."],
    '"storage"': ["Local storage and databases."],
    '"*"': ["Everything."],
  }),
  vary: (value) => ({
    says: say("Names the request headers that change the answer. A cache keeps one copy for each combination."),
    notes: value.includes("*") ? [{ level: "warn", says: say("With * no stored copy can ever be used again.") }] : [],
  }),
  "access-control-allow-origin": (value) => ({
    says: say("Which other sites may read the answer with a script."),
    parts: [{ name: "", value, level: "info", says: value === "*" ? say("Every site, but only without cookies.") : value === "null" ? say("Pages without an origin, such as local files. Attackers can create those too.") : say("Only this one.") }],
  }),
  "access-control-allow-credentials": (value) => ({
    says: say("Whether scripts of other sites may send cookies along."),
    notes: value === "true" ? [{ level: "info", says: say("This only works when Access-Control-Allow-Origin names one site and is not *.") }] : [],
  }),
  "access-control-max-age": (value) => ({ says: say("How long the browser remembers that a request was allowed."), parts: seconds(value) === null ? [] : [{ name: "", value, level: "info", says: say("It asks again after {time}. Browsers allow two hours or a day at most.", { time: { seconds: Number(value) } }) }] }),
  "access-control-allow-methods": plain("The methods that scripts of other sites may use."),
  "access-control-allow-headers": plain("The headers that scripts of other sites may send."),
  "access-control-expose-headers": plain("The headers of the answer that scripts of other sites may read."),
  age: (value) => ({ says: say("How long the answer has been lying in a shared cache."), parts: seconds(value) === null ? [] : [{ name: "", value, level: "info", says: say("For {time}.", { time: { seconds: Number(value) } }) }] }),
  "retry-after": (value) => ({ says: say("When it is worth asking again."), parts: seconds(value) === null ? [] : [{ name: "", value, level: "info", says: say("In {time}.", { time: { seconds: Number(value) } }) }] }),
  etag: (value) => ({ says: say("A fingerprint of this version. The browser sends it back to ask whether its copy is still good."), notes: value.startsWith("W/") ? [{ level: "info", says: say("W/ marks a weak one: the content means the same, but may differ in single bytes.") }] : [] }),
  "last-modified": plain("When the content was last changed. The browser uses it to ask whether its copy is still good."),
  expires: plain("The older way to say how long a copy stays good. A max-age in Cache-Control counts more."),
  date: plain("When the server sent the answer."),
  location: plain("Where to go next. With a status of 301, 302, 303, 307 or 308 the browser goes there by itself."),
  "content-length": plain("The size of the content in bytes, after compression."),
  "content-disposition": plain("Whether the content is shown or saved as a file, and under which name."),
  "content-language": plain("The language the content is written for."),
  "content-range": plain("Which part of the file this is. The rest is fetched separately."),
  "accept-ranges": plain("Whether single parts of the file can be fetched, for example to jump in a video."),
  "transfer-encoding": plain("The content arrives in pieces, because its size was not known at the start."),
  connection: plain("Whether the connection stays open. HTTP/2 and later do not use it."),
  "keep-alive": plain("How long the connection stays open. HTTP/2 and later do not use it."),
  "alt-svc": plain("Another way to reach the same site, usually over HTTP/3."),
  link: plain("Related addresses, for example files to load early."),
  "www-authenticate": plain("How the server wants to know who is asking."),
  "x-robots-tag": plain("What search engines may do with this address."),
  "x-forwarded-for": plain("The addresses a request came through. Anybody can write this line, so do not trust it alone."),
  server: plain("The program that answered. Attackers read it too, so leave out the version number."),
  "x-powered-by": plain("The framework behind the site. It helps attackers more than anybody else."),
  "user-agent": plain("What the browser calls itself. Much of it is history and not true."),
  accept: plain("The kinds of content that the browser would like to have."),
  "accept-encoding": plain("The kinds of compression that the browser understands."),
  "accept-language": plain("The languages the visitor prefers. The number after q= is the weight."),
  host: plain("The site the request is for. One server can hold many."),
  origin: plain("The site whose script is asking."),
  referer: plain("The page the visitor came from."),
  "if-none-match": plain("The fingerprint of the copy the browser has. If it still fits, the server answers 304 without content."),
  "if-modified-since": plain("The date of the copy the browser has. If nothing is newer, the server answers 304 without content."),
  "report-to": plain("Names the addresses that receive reports from the browser."),
  "reporting-endpoints": plain("Names the addresses that receive reports from the browser."),
  "server-timing": plain("How long the server took for single steps. The network panel of the browser shows it."),
  "timing-allow-origin": plain("Which sites may measure exactly how long loading took."),
};

export const isKnownHeader = (name: string): boolean => Object.hasOwn(known, name.trim().toLowerCase());

/** Finds the header that a bare value belongs to, for people who copy only what is behind the colon. */
export function guessHeader(value: string): string | null {
  if (/^(default|script|style|img|connect|font|object|media|frame|child|worker|manifest)-src(-elem|-attr)?\s|^(frame-ancestors|base-uri|form-action|upgrade-insecure-requests|sandbox)\b/i.test(value)) return "Content-Security-Policy";
  if (/^[^\s=;,]+=[^;]*;/.test(value) && /;\s*(path|domain|expires|max-age|secure|httponly|samesite|partitioned)\b/i.test(value)) return "Set-Cookie";
  if (/^max-age=\d+\s*;\s*(includesubdomains|preload)/i.test(value)) return "Strict-Transport-Security";
  // "public" or "private" alone is an ordinary word.
  const directives = list(value).map((one) => pair(one)[0].toLowerCase());
  if (/[-=]/.test(value) && directives.length && directives.every((name) => Object.hasOwn(cacheWords, name))) return "Cache-Control";
  return null;
}

export type HeaderLine = { name: string; value: string; opens?: true };

/** "HTTP/1.1 200 OK" above an answer, "GET /deck HTTP/1.1" above a request. */
const opening = /^(?:HTTP\/\d(?:\.\d)?\s+\d{3}(?:\s.*)?|[A-Z]{3,10}\s+\S+\s+HTTP\/\d(?:\.\d)?)$/;

/** Splits a block of lines. Lines that begin with a space belong to the one before. */
export function splitHeaders(text: string): { headers: HeaderLine[]; ignored: string[] } {
  const headers: HeaderLine[] = [];
  const ignored: string[] = [];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  for (const line of lines) {
    if (!line.trim()) continue;
    // curl -v puts arrows in front of the names.
    const clean = line.replace(/^\s*[<>]\s+/, "");
    // HTTP/2 sends the status and the address in the same way as headers, with a colon in front.
    const pseudo = /^\s*(:[a-z]+):\s*(.*)$/.exec(clean);
    if (pseudo) {
      headers.push({ name: pseudo[1], value: pseudo[2].trim(), opens: true });
      continue;
    }
    if (opening.test(clean.trim())) {
      headers.push({ name: clean.trim(), value: "", opens: true });
      continue;
    }
    const before = headers.at(-1);
    if (/^\s/.test(clean) && before && !before.opens) {
      before.value += ` ${clean.trim()}`;
      continue;
    }
    const found = /^([!#$%&'*+.^_`|~\w-]+)\s*:\s*(.*)$/.exec(clean.trim());
    const guess = guessHeader(clean.trim());
    if (found && !(guess && !isKnownHeader(found[1]))) headers.push({ name: found[1], value: found[2].trim() });
    else if (guess) headers.push({ name: guess, value: clean.trim() });
    else ignored.push(clean.trim());
  }
  return { headers, ignored };
}

const openings: Record<string, string> = {
  ":method": "What the request wants to do: GET reads, POST sends something.",
  ":scheme": "Whether the request goes over HTTPS or without encryption.",
  ":authority": "The site the request is for. One server can hold many.",
  ":path": "The address on that site.",
};

function readOpening({ name, value }: HeaderLine): Say {
  const code = Number(/^HTTP\/\S+\s+(\d+)/.exec(name)?.[1] ?? (name === ":status" ? value : Number.NaN));
  if (Number.isNaN(code)) return say(openings[name] ?? "The first line of a request: the method, the address and the version of HTTP.");
  return say(findStatus(code)?.description ?? STATUS_CLASSES[Math.floor(code / 100)]?.summary ?? "This is not one of the status codes of HTTP.");
}

export function readHeaders(text: string): { headers: HeaderReading[]; ignored: string[] } {
  const { headers, ignored } = splitHeaders(text);
  if (!headers.length) throw new HeaderError(text.trim() ? "No header found. A line looks like this: Cache-Control: max-age=3600" : "Paste one or more HTTP headers.");
  const readings = headers.map(({ name, value, opens }): HeaderReading => {
    if (opens) return { name, value, says: readOpening({ name, value }), parts: [], notes: [], known: true, opens };
    const explain = Object.hasOwn(known, name.toLowerCase()) ? known[name.toLowerCase()] : undefined;
    if (!explain) return { name, value, says: say("This page does not know the header. It may belong to one site or program."), parts: [], notes: [], known: false };
    const { says, parts = [], notes = [] } = explain(value);
    return { name, value, says, parts, notes, known: true };
  });
  const has = (name: string) => readings.find((one) => one.name.toLowerCase() === name);
  const origin = has("access-control-allow-origin");
  if (origin?.value === "*" && has("access-control-allow-credentials")?.value === "true") origin.notes.push({ level: "bad", says: say("Browsers refuse this pair: with credentials the header has to name one site, not *.") });
  return { headers: readings, ignored };
}
