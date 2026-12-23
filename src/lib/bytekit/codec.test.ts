import { describe, expect, it } from "vitest";
import { Base64Error, base64Decode, base64Encode, dataUrlMediaType, looksLikeText, sniffFileType, utf8Decode, utf8Encode } from "./bytes";
import { decodeEntities, encodeEntities } from "./entities";
import { EscapeError, escapeString, unescapeString } from "./escape";
import { ESCAPE_TARGETS } from "./lists";
import { jsonToQuery, keyPath, queryToJson, splitPairs } from "./query-json";
import { decodeHexDump, describeCodePoints, unicodeDecode, unicodeEncode } from "./unicode";
import { buildQuery, buildUrl, parseQuery, parseUrl, urlDecode, urlEncode, withPart } from "./url";

describe("Base64", () => {
  it("matches the RFC 4648 test vectors", () => {
    const vectors: [string, string][] = [
      ["", ""],
      ["f", "Zg=="],
      ["fo", "Zm8="],
      ["foo", "Zm9v"],
      ["foob", "Zm9vYg=="],
      ["fooba", "Zm9vYmE="],
      ["foobar", "Zm9vYmFy"],
    ];
    for (const [plain, encoded] of vectors) {
      expect(base64Encode(utf8Encode(plain))).toBe(encoded);
      expect(utf8Decode(base64Decode(encoded))).toBe(plain);
    }
  });

  it("is UTF-8 safe", () => {
    const text = "héllo wörld ✓ 日本語 😀";
    const encoded = base64Encode(utf8Encode(text));
    expect(encoded).toBe(Buffer.from(text, "utf8").toString("base64"));
    expect(utf8Decode(base64Decode(encoded))).toBe(text);
  });

  it("supports the URL-safe alphabet with and without padding", () => {
    const bytes = Uint8Array.of(0xfb, 0xff, 0xfe, 0x3e);
    expect(base64Encode(bytes)).toBe("+//+Pg==");
    expect(base64Encode(bytes, { urlSafe: true })).toBe("-__-Pg");
    expect(base64Encode(bytes, { urlSafe: true, padding: true })).toBe("-__-Pg==");
    expect(base64Encode(bytes, { padding: false })).toBe("+//+Pg");
    expect(Array.from(base64Decode("-__-Pg"))).toEqual(Array.from(bytes));
    expect(Array.from(base64Decode("+//+Pg=="))).toEqual(Array.from(bytes));
  });

  it("wraps lines and ignores whitespace when decoding", () => {
    const bytes = Uint8Array.from({ length: 100 }, (_, i) => i);
    const wrapped = base64Encode(bytes, { wrap: 76 });
    expect(wrapped.split("\n").every((l) => l.length <= 76)).toBe(true);
    expect(wrapped.split("\n").length).toBe(2);
    expect(Array.from(base64Decode(wrapped))).toEqual(Array.from(bytes));
  });

  it("agrees with Node for every remainder length", () => {
    for (let length = 0; length < 70; length++) {
      const bytes = Uint8Array.from({ length }, (_, i) => (i * 37 + 11) & 255);
      expect(base64Encode(bytes)).toBe(Buffer.from(bytes).toString("base64"));
      expect(base64Encode(bytes, { urlSafe: true })).toBe(Buffer.from(bytes).toString("base64url"));
      expect(Array.from(base64Decode(Buffer.from(bytes).toString("base64")))).toEqual(Array.from(bytes));
    }
  });

  it("rejects input that is not Base64", () => {
    expect(() => base64Decode("abc$")).toThrow(Base64Error);
    expect(() => base64Decode("a")).toThrow(Base64Error);
    expect(() => base64Decode("ab=c")).toThrow(Base64Error);
    expect(() => base64Decode("Zg===")).toThrow(Base64Error);
  });

  it("points at the wrong character where people see it", () => {
    const where = (text: string) => {
      try {
        base64Decode(text);
      } catch (error) {
        return error instanceof Base64Error ? [error.values.char, error.values.position] : null;
      }
      return null;
    };
    expect(where("abc$")).toEqual(["$", 4]);
    for (const text of ["no Base64 at all!", "RG8g\nbm90\n  !b28=", "data:text/plain;base64,ab!d", " data:text/plain;base64,\n ab!d"]) expect(where(text), text).toEqual(["!", text.indexOf("!") + 1]);
    expect(where("RG\u200b8g")).toEqual(["U+200B", 3]);
    expect(where("RG👋8")).toEqual(["👋", 3]);
  });

  it("reads data URLs and sniffs file types", () => {
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    expect(dataUrlMediaType(`data:image/png;base64,${png}`)).toBe("image/png");
    const bytes = base64Decode(`data:image/png;base64,${png}`);
    expect(sniffFileType(bytes)?.mime).toBe("image/png");
    expect(sniffFileType(utf8Encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))?.mime).toBe("image/svg+xml");
    expect(sniffFileType(utf8Encode("%PDF-1.7"))?.image).toBe(false);
    expect(sniffFileType(utf8Encode("hello"))).toBeNull();
    expect(looksLikeText(utf8Encode("hello\nworld"))).toBe(true);
    expect(looksLikeText(bytes)).toBe(false);
  });
});

describe("URL encoding", () => {
  it("encodes in each mode", () => {
    const text = "a b&c=d/é?";
    expect(urlEncode(text, "component")).toBe("a%20b%26c%3Dd%2F%C3%A9%3F");
    expect(urlEncode(text, "uri")).toBe("a%20b&c=d/%C3%A9?");
    expect(urlEncode(text, "form")).toBe("a+b%26c%3Dd%2F%C3%A9%3F");
    expect(urlEncode("Az", "all")).toBe("%41%7A");
    // What encodeURIComponent, URLSearchParams and the signature rules of OAuth 1.0 (RFC 5849, 3.6) give.
    expect(urlEncode("it's (ok)!*~", "component")).toBe("it's%20(ok)!*~");
    expect(urlEncode("it's (ok)!*~", "form")).toBe("it%27s+%28ok%29%21*%7E");
    expect(urlEncode("it's (ok)!*~", "strict")).toBe("it%27s%20%28ok%29%21%2A~");
  });

  it("decodes, and tolerates broken sequences", () => {
    expect(urlDecode("a%20b%26c%3Dd%2F%C3%A9")).toEqual({ text: "a b&c=d/é", invalid: 0 });
    expect(urlDecode("a+b", { plusAsSpace: true }).text).toBe("a b");
    expect(urlDecode("a+b").text).toBe("a+b");
    expect(urlDecode("100%")).toEqual({ text: "100%", invalid: 1 });
    expect(urlDecode("%zz%41")).toEqual({ text: "%zzA", invalid: 1 });
    // A lone continuation byte is kept, the valid part is decoded.
    expect(urlDecode("%E2%9C%93%FF")).toEqual({ text: "✓%FF", invalid: 1 });
    expect(urlDecode("%F0%9F%98%80").text).toBe("😀");
  });

  it("round-trips arbitrary text", () => {
    const text = "key=value&x=ü 😀 #frag?/\\";
    for (const mode of ["component", "form", "all"] as const) {
      expect(urlDecode(urlEncode(text, mode), { plusAsSpace: mode === "form" }).text).toBe(text);
    }
  });
});

describe("URL parser", () => {
  it("breaks a URL into parts", () => {
    const url = parseUrl("https://user:p%40ss@example.com:8443/a%20path/file.html?q=hello+world&lang=en&lang=fr&empty=#section-2");
    expect(url.protocol).toBe("https:");
    expect(url.username).toBe("user");
    expect(url.password).toBe("p@ss");
    expect(url.hostname).toBe("example.com");
    expect(url.port).toBe("8443");
    expect(url.pathname).toBe("/a%20path/file.html");
    expect(url.pathSegments).toEqual(["a path", "file.html"]);
    expect(url.hash).toBe("section-2");
    expect(url.params).toEqual([
      { key: "q", value: "hello world" },
      { key: "lang", value: "en" },
      { key: "lang", value: "fr" },
      { key: "empty", value: "" },
    ]);
    expect(url.assumedScheme).toBe(false);
  });

  it("assumes https when the scheme is missing, and knows default ports", () => {
    const url = parseUrl("example.com/path?x=1");
    expect(url.assumedScheme).toBe(true);
    expect(url.href).toBe("https://example.com/path?x=1");
    expect(url.effectivePort).toBe("443");
    expect(parseUrl("localhost:3000/api").hostname).toBe("localhost");
    expect(parseUrl("localhost:3000/api").port).toBe("3000");
    expect(parseUrl("http://example.com").effectivePort).toBe("80");
    expect(parseUrl("mailto:someone@example.com").protocol).toBe("mailto:");
  });

  it("rejects things that are not URLs", () => {
    expect(() => parseUrl("")).toThrow();
    expect(() => parseUrl("http://")).toThrow();
    expect(() => parseUrl("https://exa mple.com")).toThrow();
  });

  it("rebuilds the URL from edited parameters", () => {
    const url = parseUrl("https://example.com/search?q=cats&page=2#top");
    const params = [...url.params, { key: "sort by", value: "newest & best" }];
    params[1] = { key: "page", value: "3" };
    const rebuilt = buildUrl({ ...url, query: buildQuery(params) });
    expect(rebuilt).toBe("https://example.com/search?q=cats&page=3&sort+by=newest+%26+best#top");
    expect(parseUrl(rebuilt).params).toEqual(params);
  });

  it("writes a part that was typed as a browser sends it", () => {
    const base = "https://cards.example:8443/drawer/nine?hole=12#card-29";
    for (const typed of ["/drawer 9/größe?", "/洞/👋🏽/x", '/a"b<c>d`e{f}#g', "/already%20done", "/"]) {
      const wanted = new URL(base);
      wanted.pathname = typed;
      expect(withPart(parseUrl(base), "pathname", typed)).toBe(wanted.href);
    }
    for (const typed of ["größe 9", 'a"b<c>`d', "洞#洞", ""]) {
      const wanted = new URL(base);
      wanted.hash = typed;
      expect(withPart(parseUrl(base), "hash", typed)).toBe(wanted.href);
    }
    expect(withPart(parseUrl("https://cards.example/größe?a=1"), "port", "99")).toBe("https://cards.example:99/gr%C3%B6%C3%9Fe?a=1");
    expect(withPart(parseUrl(base), "protocol", "http://")).toBe("http://cards.example:8443/drawer/nine?hole=12#card-29");
  });

  it("parses and builds query strings", () => {
    expect(parseQuery("?a=1&b=two%20words&c")).toEqual([
      { key: "a", value: "1" },
      { key: "b", value: "two words" },
      { key: "c", value: "", bare: true },
    ]);
    expect(buildQuery([{ key: "a", value: "1" }, { key: "", value: "" }, { key: "redirect", value: "https://x.test/a?b=c" }])).toBe(
      "a=1&redirect=https://x.test/a%3Fb%3Dc",
    );
    expect(parseQuery(buildQuery([{ key: "k=&", value: "v+ %" }]))).toEqual([{ key: "k=&", value: "v+ %" }]);
  });
});

describe("HTML entities", () => {
  it("encodes the special characters", () => {
    expect(encodeEntities(`<a href="x">Tom & Jerry's</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;");
  });

  it("encodes non-ASCII as named or numeric references", () => {
    expect(encodeEntities("café © 2025 — €5 ✓", { scope: "non-ascii" })).toBe("caf&eacute; &copy; 2025 &mdash; &euro;5 &check;");
    expect(encodeEntities("é😀", { scope: "non-ascii", named: false })).toBe("&#233;&#128512;");
    expect(encodeEntities("é😀", { scope: "non-ascii", named: false, hex: true })).toBe("&#xE9;&#x1F600;");
    expect(encodeEntities("a<", { scope: "all", named: false })).toBe("&#97;&#60;");
  });

  it("decodes named, decimal and hex references", () => {
    const result = decodeEntities("&lt;p&gt;caf&eacute; &amp; cr&#232;me &#x1F600; &copy;&nbsp;&hellip;&lt;/p&gt;");
    expect(result.text).toBe("<p>café & crème 😀 ©\u00a0…</p>");
    expect(result.decoded).toBe(11);
    expect(result.unknown).toEqual([]);
  });

  it("leaves unknown names alone and reports them", () => {
    const result = decodeEntities("&bogus; &amp; &notanentity;");
    expect(result.text).toBe("&bogus; & &notanentity;");
    expect(result.unknown).toEqual(["&bogus;", "&notanentity;"]);
    expect(decodeEntities("&bogus;", (name) => (name === "bogus" ? "!" : null)).text).toBe("!");
  });

  it("handles awkward numeric references the way browsers do", () => {
    expect(decodeEntities("&#128;&#x99;").text).toBe("€™"); // Windows-1252 mapping
    expect(decodeEntities("&#0;&#xD800;&#x110000;").text).toBe("\uFFFD\uFFFD\uFFFD");
    // Worked out by the browser, as the title of a link: the oldest names count without a semicolon, but not inside an address.
    expect(decodeEntities("AT&T &amp without &copy 2026, &#169 &#xA9 &frac12").text).toBe("AT&T & without © 2026, © © ½");
    expect(decodeEntities("/list?a=1&copy=2&region=eu&notes=x&hellip &notit;")).toMatchObject({ text: "/list?a=1&copy=2&region=eu&notes=x&hellip &notit;", unknown: ["&notit;"] });
  });

  it("round-trips", () => {
    const text = `<div class="a">'ü' & "β" → ∞ 😀</div>`;
    for (const scope of ["minimal", "non-ascii", "all"] as const) {
      expect(decodeEntities(encodeEntities(text, { scope })).text).toBe(text);
      expect(decodeEntities(encodeEntities(text, { scope, named: false, hex: true })).text).toBe(text);
    }
  });
});

describe("Unicode escapes", () => {
  it("encodes in each format", () => {
    expect(unicodeEncode("é✓😀", "js")).toBe("\\u00E9\\u2713\\uD83D\\uDE00");
    expect(unicodeEncode("é✓😀", "es6")).toBe("\\u{E9}\\u{2713}\\u{1F600}");
    expect(unicodeEncode("é✓😀", "python")).toBe("\\u00E9\\u2713\\U0001F600");
    expect(unicodeEncode("é✓😀", "codepoints")).toBe("U+00E9 U+2713 U+1F600");
    expect(unicodeEncode("✓", "utf8-escape")).toBe("\\xE2\\x9C\\x93");
    expect(unicodeEncode("✓😀", "utf8-hex", { lowercase: true })).toBe("e2 9c 93 f0 9f 98 80");
    expect(unicodeEncode("😀", "utf16-hex")).toBe("D83D DE00");
    expect(unicodeEncode("✓", "css")).toBe("\\2713 ");
  });

  it("keeps or escapes ASCII as asked", () => {
    expect(unicodeEncode("a✓b", "js")).toBe("a\\u2713b");
    expect(unicodeEncode("ab", "js", { keepAscii: false })).toBe("\\u0061\\u0062");
    expect(unicodeEncode("a\\b", "js")).toBe("a\\\\b");
  });

  it("decodes every notation, including surrogate pairs", () => {
    expect(unicodeDecode("\\u00e9\\u2713\\uD83D\\uDE00").text).toBe("é✓😀");
    expect(unicodeDecode("\\u{1F600} and \\U0001F600").text).toBe("😀 and 😀");
    expect(unicodeDecode("U+0048 U+0069 U+1F600").text).toBe("Hi😀");
    expect(unicodeDecode("\\xE2\\x9C\\x93 done").text).toBe("✓ done");
    expect(unicodeDecode("\\xE9").text).toBe("é"); // not UTF-8, so read as a Latin-1 code unit
    expect(unicodeDecode("line\\nbreak\\ttab \\\\u0041").text).toBe("line\nbreak\ttab \\u0041");
    expect(unicodeDecode("plain text").decoded).toBe(0);
  });

  it("round-trips through each escape format", () => {
    const text = "Tab\there, ünïcödé ✓ 😀 \\ back";
    for (const format of ["js", "es6", "python", "utf8-escape"] as const) {
      expect(unicodeDecode(unicodeEncode(text, format)).text).toBe(text);
    }
  });

  it("decodes hex dumps", () => {
    expect(decodeHexDump("e2 9c 93 f0 9f 98 80", "utf-8")).toBe("✓😀");
    expect(decodeHexDump("0xE2,0x9C,0x93", "utf-8")).toBe("✓");
    expect(decodeHexDump("d83d de00 0041", "utf-16")).toBe("😀A");
    expect(decodeHexDump("xyz", "utf-8")).toBeNull();
  });

  it("describes code points", () => {
    const info = describeCodePoints("A😀\u200b");
    expect(info.map((i) => i.notation)).toEqual(["U+0041", "U+1F600", "U+200B"]);
    expect(info[1].utf8).toBe("F0 9F 98 80");
    expect(info[1].utf16).toBe("D83D DE00");
    expect(info[2].category).toBe("Zero-width space");
  });
});

describe("string escaper", () => {
  const tricky = `He said "hi" & it's \\ fine\n\ttab $HOME \`cmd\` \${x} </script> 100% é😀`;

  it("escapes JSON exactly like JSON.stringify", () => {
    expect(escapeString(tricky, "json")).toBe(JSON.stringify(tricky));
    expect(escapeString('a"b', "json", false)).toBe('a\\"b');
    expect(unescapeString('"a\\"b\\u00e9\\n"', "json")).toBe('a"bé\n');
    expect(unescapeString('a\\"b\\tc', "json")).toBe('a"b\tc');
    expect(unescapeString('say "hi"', "json")).toBe('say "hi"');
    expect(() => unescapeString('"bad \\q"', "json")).toThrow(EscapeError);
  });

  it("produces JavaScript literals that evaluate back to the input", () => {
    for (const target of ["js-single", "js-double", "js-template"] as const) {
      const literal = escapeString(tricky + "\u2028\0" + "1", target);
      expect(new Function(`return ${literal}`)()).toBe(tricky + "\u2028\0" + "1");
      expect(literal).not.toMatch(/<\/script/i);
    }
    expect(escapeString("it's", "js-single")).toBe("'it\\'s'");
    expect(escapeString("a${b}", "js-template")).toBe("`a\\${b}`");
  });

  it("escapes SQL strings", () => {
    expect(escapeString("O'Reilly", "sql")).toBe("'O''Reilly'");
    expect(escapeString("a\\b'c\n", "sql-mysql")).toBe("'a\\\\b''c\\n'");
    // The manual of MySQL, chapter "String Literals": \% and \_ stay two characters, any other backslash goes.
    expect(unescapeString("'50\\% of my\\_table, \\x41, it\\'s \\\\ and \\Z'", "sql-mysql")).toBe("50\\% of my\\_table, x41, it's \\ and \x1a");
    expect(unescapeString("'O''Reilly'", "sql")).toBe("O'Reilly");
    expect(() => escapeString("a\0b", "sql")).toThrow(EscapeError);
  });

  it("escapes shell arguments", () => {
    expect(escapeString("it's $HOME", "shell-posix")).toBe("'it'\\''s $HOME'");
    expect(escapeString("a\nb'c", "shell-ansi")).toBe("$'a\\nb\\'c'");
    expect(escapeString('say "$x" `y` \\', "shell-double")).toBe('"say \\"\\$x\\" \\`y\\` \\\\"');
    expect(escapeString("it's", "powershell")).toBe("'it''s'");
    expect(escapeString("a&b|c 50%", "cmd")).toBe("a^&b^|c 50%%");
    expect(() => escapeString("a\nb", "cmd")).toThrow(EscapeError);
  });

  it("round-trips every target", () => {
    const text = `it's "quoted" \\ back $var \`tick\` 50% a&b`;
    for (const { id } of ESCAPE_TARGETS) {
      expect(unescapeString(escapeString(text, id), id), id).toBe(text);
    }
    const multiline = "line 1\nline 2\ttabbed 'x'";
    for (const id of ["json", "js-single", "js-double", "js-template", "sql", "sql-mysql", "shell-posix", "shell-ansi", "shell-double", "powershell"] as const) {
      expect(unescapeString(escapeString(multiline, id), id), id).toBe(multiline);
    }
  });
});

describe("query string to JSON", () => {
  it("converts a flat query string", () => {
    expect(JSON.parse(queryToJson("?name=Ada+Lovelace&lang=en&lang=fr&empty=&flag").json)).toEqual({
      name: "Ada Lovelace",
      lang: ["en", "fr"],
      empty: "",
      flag: "",
    });
  });

  it("takes the query out of a full URL and ignores the fragment", () => {
    expect(JSON.parse(queryToJson("https://example.com/search?q=a%26b&page=2#results").json)).toEqual({ q: "a&b", page: "2" });
    expect(queryToJson("https://example.com/none").count).toBe(0);
  });

  it("builds nested objects and arrays from bracket and dot keys", () => {
    const input = "user[name]=Ada&user[roles][]=admin&user[roles][]=dev&items[0][id]=1&items[1][id]=2&filter.status=open&plain=1";
    expect(JSON.parse(queryToJson(input, { nested: true, dots: true, coerce: true }).json)).toEqual({
      user: { name: "Ada", roles: ["admin", "dev"] },
      items: [{ id: 1 }, { id: 2 }],
      filter: { status: "open" },
      plain: 1,
    });
    expect(JSON.parse(queryToJson("user[name]=Ada", { nested: false }).json)).toEqual({ "user[name]": "Ada" });
    expect(keyPath("a[b][]", false)).toEqual(["a", "b", ""]);
    expect(keyPath("a.b[0]", true)).toEqual(["a", "b", "0"]);
    expect(keyPath("weird[", false)).toEqual(["weird["]);
  });

  it("coerces only unambiguous values", () => {
    expect(JSON.parse(queryToJson("a=1&b=1.5&c=true&d=null&e=007&f=1e5&g=12345678901234567890&h=-3", { coerce: true }).json)).toEqual({
      a: 1,
      b: 1.5,
      c: true,
      d: null,
      e: "007",
      f: "1e5",
      g: "12345678901234567890",
      h: -3,
    });
  });

  it("reads dev-tools style form data lines", () => {
    expect(splitPairs("username: ada\npassword: s3cr=t\nremember: on")).toEqual([
      { key: "username", value: "ada" },
      { key: "password", value: "s3cr=t" },
      { key: "remember", value: "on" },
    ]);
    expect(splitPairs("A=1\nB=two words")).toEqual([
      { key: "A", value: "1" },
      { key: "B", value: "two words" },
    ]);
  });

  it("does not let __proto__ keys pollute anything", () => {
    const parsed = JSON.parse(queryToJson("__proto__[polluted]=yes&constructor=1", { nested: true }).json);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(parsed)).toEqual(["__proto__", "constructor"]);
  });

  it("converts JSON back to a query string", () => {
    const json = JSON.stringify({ q: "a b&c", tags: ["x", "y"], user: { name: "Ada", langs: ["en"] }, n: 5, none: null, ok: true });
    expect(jsonToQuery(json)).toBe("q=a+b%26c&tags[]=x&tags[]=y&user[name]=Ada&user[langs][]=en&n=5&none=&ok=true");
    expect(jsonToQuery(json, "indices")).toContain("tags[0]=x&tags[1]=y");
    expect(jsonToQuery(json, "repeat")).toContain("tags=x&tags=y");
    expect(jsonToQuery(json, "comma")).toContain("tags=x,y");
    expect(() => jsonToQuery("[1,2]")).toThrow();
    // As they were written: JSON.parse would make 12345678901234567000 and 1.1 of these numbers.
    expect(jsonToQuery('{"id": 12345678901234567890, "price": 1.10, "role": "reader", "role": "owner"}')).toBe("id=12345678901234567890&price=1.10&role=owner");
    // A comma that belongs to a value is told apart from the ones between the values.
    expect(jsonToQuery('{"tags": ["a,b", "c"], "one": ["d,e"], "none": [], "text": "f,g"}', "comma")).toBe("tags=a%2Cb,c&one=d%2Ce&text=f,g");
    expect(() => jsonToQuery("{oops")).toThrow();
    const back = queryToJson(jsonToQuery(json), { nested: true, coerce: true });
    expect(JSON.parse(back.json)).toEqual({ q: "a b&c", tags: ["x", "y"], user: { name: "Ada", langs: ["en"] }, n: 5, none: "", ok: true });
  });
});
