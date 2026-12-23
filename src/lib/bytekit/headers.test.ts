import { describe, expect, it } from "vitest";
import { guessHeader, readHeaders, splitHeaders } from "./headers";

const one = (text: string) => readHeaders(text).headers[0];
const notes = (text: string) => one(text).notes.map(({ level, says }) => `${level}: ${says.text}`);
const part = (text: string, name: string) => one(text).parts.find((entry) => entry.name.toLowerCase() === name);

describe("splitting a block of headers", () => {
  it("knows the line above the headers, and joins folded lines", () => {
    const { headers, ignored } = splitHeaders("HTTP/2 200\r\ncache-control: max-age=60,\r\n  public\r\nETag: \"a:b\"\r\n\r\n");
    expect(headers).toEqual([
      { name: "HTTP/2 200", value: "", opens: true },
      { name: "cache-control", value: "max-age=60, public" },
      { name: "ETag", value: '"a:b"' },
    ]);
    expect(ignored).toEqual([]);
  });

  it("reads what curl -v and network panels print", () => {
    expect(splitHeaders("< Vary: Accept\n< Age: 5").headers.map(({ name }) => name)).toEqual(["Vary", "Age"]);
    expect(splitHeaders(":status: 200\nage: 5")).toEqual({
      headers: [
        { name: ":status", value: "200", opens: true },
        { name: "age", value: "5" },
      ],
      ignored: [],
    });
    expect(splitHeaders("* Connected to cards.example\n> GET /deck HTTP/1.1\n> Host: cards.example").ignored).toEqual(["* Connected to cards.example"]);
  });

  it("says what the line above the headers means", () => {
    const says = (line: string) => readHeaders(line).headers.map(({ says: { text } }) => text);
    expect(says("HTTP/1.1 200 OK")).toEqual(["The request succeeded. What the body contains depends on the method."]);
    expect(says("HTTP/1.1 301 Moved Permanently\nLocation: /deck\n\nHTTP/2 404\nAge: 5")).toHaveLength(4);
    expect(says("HTTP/2 404")[0]).toContain("cannot find the resource");
    // A code that nobody has registered still says which kind it is.
    expect(says("HTTP/1.1 299 Odd")).toEqual(["The request was received, understood and accepted."]);
    expect(says("HTTP/1.1 799 Odd")).toEqual(["This is not one of the status codes of HTTP."]);
    expect(says(":status: 204")[0]).toContain("no body");
    expect(says("GET /deck?card=29 HTTP/1.1")).toEqual(["The first line of a request: the method, the address and the version of HTTP."]);
    expect(says(":method: GET\n:path: /\n:scheme: https\n:authority: cards.example\n:protocol: websocket")).toHaveLength(5);
    // A value on the next line does not become part of it.
    expect(splitHeaders("HTTP/1.1 200 OK\n Age: 5").headers).toEqual([{ name: "HTTP/1.1 200 OK", value: "", opens: true }, { name: "Age", value: "5" }]);
  });

  it("knows a bare value by its contents", () => {
    expect(guessHeader("max-age=3600, public")).toBe("Cache-Control");
    expect(guessHeader("default-src 'self'; img-src *")).toBe("Content-Security-Policy");
    expect(guessHeader("sid=31d4; Path=/; HttpOnly")).toBe("Set-Cookie");
    expect(guessHeader("max-age=31536000; includeSubDomains")).toBe("Strict-Transport-Security");
    for (const no of ["hello world", "a=1; b=2", "public", "private, public", "note: this is a sentence", "private, public meeting"]) expect(guessHeader(no), no).toBeNull();
  });

  it("says what to paste when there is no header at all", () => {
    expect(() => readHeaders("")).toThrow("Paste one or more");
    expect(() => readHeaders("just some words")).toThrow("No header found");
  });
});

describe("Cache-Control", () => {
  it("explains each instruction with its time", () => {
    const { parts } = one("Cache-Control: public, max-age=3600, s-maxage=0, stale-while-revalidate=60");
    expect(parts.map(({ name }) => name)).toEqual(["public", "max-age", "s-maxage", "stale-while-revalidate"]);
    expect(parts[1].says.values).toEqual({ time: { seconds: 3600 } });
    expect(parts[2].says.text).toContain("every time");
  });

  it("notices what contradicts itself", () => {
    expect(notes("Cache-Control: no-store, max-age=60")[0]).toContain("no-store wins");
    expect(notes("Cache-Control: no-cache, max-age=60")[0]).toContain("no-cache asks the server");
    expect(notes("Cache-Control: private, public, max-age=1")[0]).toContain("contradict");
    expect(notes("Cache-Control: public")[0]).toContain("guesses");
    expect(notes("Cache-Control: public, max-age=60, immutable")).toEqual([]);
    expect(part("Cache-Control: max-age=soon", "max-age")?.level).toBe("bad");
    expect(part("Cache-Control: max-stale-ish", "max-stale-ish")?.level).toBe("warn");
  });
});

describe("Set-Cookie", () => {
  it("accepts a well-made login cookie without a warning", () => {
    expect(notes("Set-Cookie: __Host-sid=abc; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=3600")).toEqual([]);
  });

  it("names cookies that browsers refuse", () => {
    expect(notes("Set-Cookie: a=1; SameSite=None; Max-Age=1").some((note) => note.startsWith("bad"))).toBe(true);
    expect(notes("Set-Cookie: __Host-a=1; Secure; Path=/shop; SameSite=Lax; Max-Age=1").some((note) => note.startsWith("bad"))).toBe(true);
    expect(notes("Set-Cookie: __Secure-a=1; SameSite=Lax; Max-Age=1").some((note) => note.startsWith("bad"))).toBe(true);
    expect(notes(`Set-Cookie: a=${"x".repeat(4200)}; SameSite=Lax; Max-Age=1`).some((note) => note.startsWith("bad"))).toBe(true);
  });

  it("warns about a login that scripts can read, but not about a colour", () => {
    expect(notes("Set-Cookie: session=1; Secure; SameSite=Lax; Max-Age=9").join()).toContain("HttpOnly");
    expect(notes("Set-Cookie: theme=dark; Secure; SameSite=Lax; Max-Age=9")).toEqual([]);
  });

  it("knows which of two lifetimes counts", () => {
    expect(part("Set-Cookie: a=1; Max-Age=60; Expires=Wed, 21 Oct 2065 07:28:00 GMT", "expires")?.level).toBe("warn");
    expect(part("Set-Cookie: a=1; Max-Age=0", "max-age")?.says.text).toContain("deletes");
    expect(part("Set-Cookie: a=1; Expires=soon", "expires")?.level).toBe("bad");
    expect(notes("Set-Cookie: a=1; SameSite=Lax; Max-Age=94608000")).toEqual(["info: Browsers shorten this to 400 days."]);
  });
});

describe("Content-Security-Policy", () => {
  it("explains rules and sources", () => {
    const { parts } = one("Content-Security-Policy: default-src 'self'; img-src * data:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'");
    expect(parts.filter(({ name }) => name).map(({ name }) => name)).toEqual(["default-src", "img-src", "object-src", "frame-ancestors", "base-uri"]);
    expect(parts[1]).toMatchObject({ value: "'self'", says: { text: "Allows the site itself." } });
    expect(notes("Content-Security-Policy: default-src 'self'; base-uri 'self'; frame-ancestors 'none'")).toEqual([]);
  });

  it("finds the holes in a policy", () => {
    expect(notes("Content-Security-Policy: script-src 'self' 'unsafe-inline'; base-uri 'self'; frame-ancestors 'self'; object-src 'none'").join()).toContain("injected scripts");
    // With a nonce, browsers ignore 'unsafe-inline'. It is there for old ones.
    expect(notes("Content-Security-Policy: script-src 'nonce-abc' 'unsafe-inline'; base-uri 'self'; frame-ancestors 'self'; object-src 'none'")).toEqual([]);
    expect(notes("Content-Security-Policy: img-src *").join()).toContain("scripts may come from anywhere");
    expect(notes("Content-Security-Policy: script-src 'self'; script-src *").join()).toContain("Only the first one counts");
    expect(one("Content-Security-Policy: script-src self").parts[1]).toMatchObject({ level: "bad" });
    expect(notes("Content-Security-Policy: default-src 'none' cards.example; base-uri 'self'; frame-ancestors 'self'").join()).toContain("'none' is ignored");
  });
});

describe("the other headers", () => {
  it("checks the rules of the preload list", () => {
    expect(notes("Strict-Transport-Security: max-age=300; includeSubDomains; preload").join()).toContain("at least one year");
    expect(notes("Strict-Transport-Security: max-age=31536000; includeSubDomains; preload")).toEqual([]);
    expect(notes("Strict-Transport-Security: includeSubDomains").join()).toContain("ignore the whole header");
  });

  it("reads the user name out of a Basic login, but not the password", () => {
    const { parts } = one("Authorization: Basic Y2xlcms6cHVuY2g=");
    expect(parts[0].says.values).toEqual({ user: "clerk" });
    expect(JSON.stringify(parts[0].says)).not.toContain("punch");
  });

  it("knows the pair that browsers refuse", () => {
    const { headers } = readHeaders("Access-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true");
    expect(headers[0].notes[0].level).toBe("bad");
  });

  it("does not pretend to know a header it has never heard of", () => {
    expect(one("X-Card-Reader: 029")).toMatchObject({ known: false, parts: [] });
    expect(one("constructor: x").known).toBe(false);
  });
});
