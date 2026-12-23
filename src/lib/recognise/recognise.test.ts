import { execFileSync } from "node:child_process";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { errorText, inWords } from "@/components/say/said";
import { sampleToken, settle, startOf } from "../bench/states";
import { request, sshKeys } from "../bytekit/x509.fixtures";
import { sampleCertificate } from "../samples/certificates";
import { type Guess, isClear, looksSecret, recognise } from "./index";

const NOW = Date.UTC(2026, 5, 1);
const first = (text: string): Guess => recognise(text, { now: NOW })[0];
const slugs = (text: string) => recognise(text, { now: NOW, most: 20 }).map(({ slug }) => slug);
const main = (guess: Guess | undefined) => {
  const shown = guess?.main;
  if (shown === undefined || typeof shown === "string") return shown;
  if ("error" in shown) return errorText(shown.error);
  if ("time" in shown) return new Date(shown.time).toISOString();
  if ("cron" in shown) return `cron ${shown.cron}`;
  if ("seconds" in shown) return `${shown.seconds} s`;
  if ("number" in shown) return String(shown.number);
  if ("bits" in shown) return `${shown.bits} bits`;
  return inWords(shown, "en");
};

describe("what a text is", () => {
  it.each([
    // Tokens and keys
    [sampleToken, "jwt", "Nora Punch"],
    [`Authorization: Bearer ${sampleToken}`, "jwt", "Nora Punch"],
    [sampleCertificate, "certificate", "cardroom.example"],
    [sampleCertificate.split("\n").slice(1, -1).join("\n"), "certificate", "cardroom.example"],
    [request, "certificate", "cardroom.example"],
    [sshKeys, "certificate", "Ed25519"],
    // Encoded
    ["RG8gbm90IGZvbGQ=", "base64", "Do not fold"],
    ["R3LDvMOfZSBhdXMgZGVtIEtlbGxlcg", "base64", "Grüße aus dem Keller"],
    ["Basic bm9yYTpob3BwZXIyOQ==", "base64", "nora:hopper29"],
    ["data:text/plain;base64,aGk=", "base64", "hi"],
    ["iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ", "base64", "PNG image"],
    ["cards%20%26%20holes", "url-encode", "cards & holes"],
    ["Punched &amp; sorted &copy; 1928", "html-entities", "Punched & sorted © 1928"],
    ["&#72;&#x69;", "html-entities", "Hi"],
    ["Gr\\u00fc\\u00dfe", "unicode-escape", "Grüße"],
    ["U+2713 U+1F44B", "unicode-escape", "✓👋"],
    ["48 65 6c 6c 6f", "unicode-escape", "Hello"],
    ["\"one\\ntwo \\\"three\\\"\"", "string-escape", "one\ntwo \"three\""],
    // Web
    ["https://cards.example/drawer/9?card=29&hole=1", "url-parser", "cards.example"],
    ["cards.example/drawer/9", "url-parser", "cards.example"],
    ["mailto:nora@cards.example", "url-parser", "nora@cards.example"],
    ["deck=nine&hole[]=1&hole[]=12", "query-to-json", "3 parameters"],
    ["?card=29", "query-to-json", "1 parameter"],
    ["Cache-Control: no-store", "http-headers", undefined],
    ["max-age=600, must-revalidate", "http-headers", undefined],
    ["HTTP/1.1 200 OK\nContent-Type: text/html\nETag: \"29\"", "http-headers", "2 headers"],
    ["192.168.1.17", "subnet", "Private network"],
    ["10.29.80.12/22", "subnet", "10.29.80.0 – 10.29.83.255"],
    ["10.0.0.0 255.255.255.0", "subnet", "10.0.0.0 – 10.0.0.255"],
    ["2001:db8::1", "subnet", undefined],
    ["[::1]:8080", "subnet", undefined],
    ["404", "http-status", "404 Not Found"],
    ["HTTP 418", "http-status", "418 I'm a teapot"],
    ["503 Service Unavailable", "http-status", "503 Service Unavailable"],
    ["image/webp", "mime-types", "WebP image"],
    ["text/html; charset=utf-8", "mime-types", "HTML document"],
    ['multipart/form-data; boundary="card 29"', "mime-types", undefined],
    ["report.pdf", "mime-types", "application/pdf"],
    // Hashes and IDs
    ["d41d8cd98f00b204e9800998ecf8427e", "hash", "MD5"],
    ["da39a3ee5e6b4b0d3255bfef95601890afd80709", "hash", "SHA-1"],
    ["e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  deck.tar", "hash", "SHA-256"],
    ["sha384-oqVuAfXRKap7fdgcCY5uykM6+R9GqQ8K/uxy9rx7HNQlGYl1kPzQho1wx4JwY8wC", "hash", "SHA-384"],
    ["0199d6c1-7e00-7029-8080-123456789abc", "uuid", "UUID, version 7"],
    ["{6BA7B810-9DAD-11D1-80B4-00C04FD430C8}", "uuid", "UUID, version 1"],
    ["9b2f8c5e7d3a4f1e8a6b0c2d4e6f8a1b", "uuid", "UUID, version 4"],
    ["01K7BC2ZG0ABCDEFGHJKMNPQRS", "uuid", "ULID"],
    // Conversions
    ["1700000000", "timestamp", "2023-11-14T22:13:20.000Z"],
    ["1700000000000", "timestamp", "2023-11-14T22:13:20.000Z"],
    ["2026-02-28T23:59:60Z", "timestamp", undefined],
    ["2025-03-14T09:26:53Z", "timestamp", "2025-03-14T09:26:53.000Z"],
    ["Fri, 14 Mar 2025 09:26:53 GMT", "timestamp", "2025-03-14T09:26:53.000Z"],
    ["14 March 2025", "timestamp", "2025-03-14T00:00:00.000Z"],
    ["0xDEADBEEF", "number-base", "3,735,928,559"],
    ["0b1010", "number-base", "10"],
    ["1928", "number-base", "0x788"],
    ["#F6C9BD", "color", "rgb(246 201 189)"],
    ["#7fff00", "color", "chartreuse"],
    ["oklch(0.7 0.1 200)", "color", undefined],
    ["PapayaWhip", "color", "#ffefd5"],
    ["7fff00", "color", undefined],
    ["1.5 GiB", "data-size", "1,610,612,736 bytes"],
    ["100 Mbit/s", "data-size", "12,500,000 bytes"],
    ["2023-11-14 22:13:20,123", "timestamp", "2023-11-14T22:13:20.123Z"],
    ["[14/Nov/2023:22:13:20 +0000]", "timestamp", "2023-11-14T22:13:20.000Z"],
    ["14.11.2023 22:13", "timestamp", "2023-11-14T22:13:00.000Z"],
    ["2023-11-14 22:13:20+00", "timestamp", "2023-11-14T22:13:20.000Z"],
    ["Tue Nov 14 23:13:20 CET 2023", "timestamp", "2023-11-14T22:13:20.000Z"],
    ["20231114T221320Z", "timestamp", "2023-11-14T22:13:20.000Z"],
    ["11/14/2023, 10:13:20 PM", "timestamp", "2023-11-14T22:13:20.000Z"],
    ["2023-W46", "timestamp", "2023-11-13T00:00:00.000Z"],
    ["18446744073709551615 bytes", "data-size", "18,446,744,073,709,551,615 bytes"],
    ["512Mi", "data-size", "536,870,912 bytes"],
    ["5,2 Mo", "data-size", "5,200,000 bytes"],
    ["1,44 МБ", "data-size", "1,440,000 bytes"],
    ["1 day, 2:30:00", "duration", "95400 s"],
    ["2-03:04:05", "duration", "183845 s"],
    ["1h30", "duration", "5400 s"],
    ["3 mo", "duration", undefined],
    ["10 sec.", "duration", "10 s"],
    ["9223372036854775807 ns", "duration", "9223372036.854775807 s"],
    ["2d 5h 30m", "duration", "192600 s"],
    ["PT1H30M", "duration", "5400 s"],
    ["90 minutes", "duration", "5400 s"],
    ["1:30:00", "duration", "5400 s"],
    // Text and system
    ['{"deck":"nine","cards":[29,30]}', "json", "An object with 2 keys"],
    ["[1, 2, 3]", "json", "A list with 3 entries"],
    ["[true]", "json", "A list with 1 entry"],
    ['{"id": 29}', "json", "An object with 1 key"],
    ["*/15 9-17 * * 1-5", "cron", "cron */15 9-17 * * 1-5"],
    ["@daily", "cron", "cron @daily"],
    ["0 9 * * mon", "cron", "cron 0 9 * * mon"],
    ["755", "chmod", "rwxr-xr-x"],
    ["0644", "chmod", "rw-r--r--"],
    ["10.0.0.0/255.255.255.0", "subnet", "10.0.0.0 – 10.0.0.255"],
    ["localhost:3000/tools", "url-parser", "localhost:3000"],
    ["transparent", "color", "#00000000"],
    ["-rwxr-x---", "chmod", "750"],
    ["chmod -R 750 /srv/cards", "chmod", "rwxr-x---"],
    ["u+x", "chmod", "--x------"],
    ["pass\u200bword", "text-inspector", "Zero-width space"],
  ])("%s", (text, slug, answer) => {
    // A second that does not exist is no date.
    if (text.includes(":60Z")) return expect(first(text).sure).toBeLessThan(60);
    const guess = first(text);
    expect(guess.slug).toBe(slug);
    expect(isClear([guess]) || text === "1928").toBe(true);
    if (answer !== undefined) expect(main(guess)).toBe(answer);
  });

  it("unpacks what is packed inside Base64", async () => {
    const guess = first(gzipSync("Card 29: do not fold").toString("base64"));
    expect(guess.slug).toBe("compress");
    expect(await guess.later?.()).toMatchObject({ main: "Card 29: do not fold" });
  });

  it("notices that a token has expired, and does not claim it without a clock", () => {
    const token = `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: "nora", exp: 1700000000 })).toString("base64url")}.xx`;
    expect(main(first(token))).toBe("This token has expired");
    expect(main(recognise(token)[0])).toBe("nora");
  });

  it("says when only half of a token was copied", () => {
    expect(first(sampleToken.slice(0, 120))).toMatchObject({ slug: "jwt" });
    expect(main(first(sampleToken.slice(0, 120)))).toBe("A signed JWT has three parts separated by dots (header.payload.signature). This has 2.");
    expect(main(first("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXV.eyJhIjoxfQ.xx"))).toBe("The header is not valid Base64URL: The length is not valid for Base64 (one character is missing or extra).");
  });

  it("names the place where JSON is broken", () => {
    const guess = first('{\n  "deck": nine\n}');
    expect(guess).toMatchObject({ slug: "json", rows: [{ label: "Line", value: "2" }] });
  });

  it("says when a date can be read in two ways, does not exist or lacks its year", () => {
    expect(first("12/11/2023")).toMatchObject({ slug: "timestamp", why: { values: { other: "2023-11-12" } } });
    expect(first("13/11/2023")).toMatchObject({ slug: "timestamp", why: { text: "A date in the order day, month, year." } });
    expect(first("2024-02-30")).toMatchObject({ slug: "timestamp" });
    expect(main(first("2024-02-30"))).toBe("2024-02-30 is not a day that exists.");
    expect(first("Nov 14 22:13:20")).toMatchObject({ slug: "timestamp" });
    expect(main(first("Nov 14 22:13:20"))).toBe("There is no year in that date. Write it like 2023-11-14.");
    expect(first("4.0K")).toMatchObject({ slug: "data-size", main: { values: { count: 4096 } }, why: { values: { unit: "K" } } });
    expect(first("1,500 MB")).toMatchObject({ slug: "data-size", why: { values: { read: { digits: "1500" } } } });
    expect(first("1,500 ms")).toMatchObject({ slug: "duration", why: { values: { read: { digits: "1500" } } } });
    // Numbers of versions and parts are no dates.
    for (const text of ["1.2.3", "2024-99-99", "3/4", "10.12.23.4", "march"]) expect(slugs(text)).not.toContain("timestamp");
  });

  it.each([
    // A terminal
    ["*/5 * * * * /usr/bin/backup.sh --full", "cron", "cron */5 * * * *"],
    ["# m h dom mon dow command\nMAILTO=nora\n0 5 * * 1 tar -zcf /var/home.tgz /home/\n@daily true", "cron", "cron 0 5 * * 1"],
    ["17 *\t* * *\troot    cd / && run-parts /etc/cron.hourly", "cron", "cron 17 * * * *"],
    ["-rwxr-x--- 1 nora staff 1024 Nov 14 22:13 my deck.txt", "chmod", "750"],
    ["  File: deck.txt\nAccess: (0644/-rw-r--r--)  Uid: ( 1000/    nora)", "chmod", "rw-r--r--"],
    ["SHA256 (deck.tar) = e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "hash", "SHA-256"],
    ["SHA2-512(deck.tar)= " + "0a".repeat(64), "hash", "SHA-512"],
    ["MD5             D41D8CD98F00B204E9800998ECF8427E                       C:\\deck.tar", "hash", "MD5"],
    ["nginx@sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "hash", "SHA-256"],
    ["inet 192.168.1.10/24 brd 192.168.1.255 scope global eth0", "subnet", "192.168.1.0 – 192.168.1.255"],
    ["inet 10.1.2.3 netmask 0xffffff00 broadcast 10.1.2.255", "subnet", "10.1.2.0 – 10.1.2.255"],
    ["4.0K\tdeck.txt", "data-size", "4,096 bytes"],
    // A style sheet, a program, a settings file
    ["--accent: #b3261e;", "color", "rgb(179 38 30)"],
    ["color: rgb(179 38 30 / 80%);", "color", "#b3261ecc"],
    ["lab(46.2775% -47.5621 48.5837)", "color", "#008000"],
    ['"createdAt": "2023-11-14T22:13:20.123Z",', "timestamp", "2023-11-14T22:13:20.123Z"],
    ['"exp":1700000000', "timestamp", "2023-11-14T22:13:20.000Z"],
    [`TOKEN=${sampleToken}`, "jwt", "Nora Punch"],
    ["- cron: '30 5 * * 1,3'", "cron", "cron 30 5 * * 1,3"],
    ["status: 404", "http-status", "404 Not Found"],
    ["TimeoutStartSec=90s", "duration", "90 s"],
    ["expires 30d;", "duration", "2592000 s"],
    ["client_max_body_size 20m;", "data-size", "20,971,520 bytes"],
    ["memory_limit = 128M", "data-size", "134,217,728 bytes"],
    ["allow 192.168.1.0/24;", "subnet", "192.168.1.0 – 192.168.1.255"],
    ["created = new Date(1700000000000);", "timestamp", "2023-11-14T22:13:20.000Z"],
    ["TIMESTAMP '2023-11-14T22:13:20Z'", "timestamp", "2023-11-14T22:13:20.000Z"],
    ["uuid.UUID('0199d6c1-7e00-7029-8080-123456789abc')", "uuid", "UUID, version 7"],
    ['background: url("https://cards.example/a.png");', "url-parser", "cards.example"],
    // Numbers without a unit, which their name gives them
    ['"expires_in": 3600,', "duration", "3600 s"],
    ["ttl=86400", "duration", "86400 s"],
    ["timeout_ms: 1500", "duration", "1.5 s"],
    ['"size_bytes": 1048576,', "data-size", "1,048,576 bytes"],
    ["IPv4 Address. . . . . . . . . . . : 192.168.1.10", "subnet", "Private network"],
    ["Subnet Mask . . . . . . . . . . . : 255.255.255.0", "subnet", "As a netmask this is /24, a block of 256 addresses."],
  ])("finds the part that counts in %s", (text, slug, answer) => {
    expect(first(text).slug).toBe(slug);
    expect(main(first(text))).toBe(answer);
  });

  // The program itself, where the tests run on Linux
  it.skipIf(process.platform !== "linux")("reads what ls prints for every file", { timeout: 30_000 }, () => {
    const run = (program: string, ...rest: string[]) => execFileSync(program, rest, { encoding: "utf8", maxBuffer: 2e7, env: { ...process.env, LC_ALL: "C" } }).split("\n").filter(Boolean);
    let read = 0;
    for (const folder of ["/usr/bin", "/dev", "/etc"]) {
      const rights = new Map(run("/usr/bin/find", folder, "-mindepth", "1", "-maxdepth", "1", "-printf", "%f\\t%m\\n").map((line) => line.split("\t") as [string, string]));
      for (const style of ["locale", "long-iso", "full-iso"]) {
        for (const line of run("/usr/bin/ls", "-l", `--time-style=${style}`, folder).slice(1, 200)) {
          const guess = first(line);
          expect(guess.slug, line).toBe("chmod");
          const name = String((guess.state as { file?: string }).file);
          expect(String(Number(guess.main)), line).toBe(rights.get(name));
          read += 1;
        }
      }
    }
    expect(read).toBeGreaterThan(300);
  });

  it("says what keeps an object of JavaScript or Python from being JSON", () => {
    for (const [text, mistake] of [
      ["{a: 1, b: 'x'}", "A key in double quotes is expected here."],
      ["{'a': 1, 'b': None}", "Texts need double quotes in JSON, not single ones."],
      ['{"a": 1, "b": None}', "“None” is not a JSON value. JSON writes null."],
      ['{\n  // the target\n  "target": "ES2022"\n}', "JSON has no comments. Remove this one."],
      ["['a', 'b']", "Texts need double quotes in JSON, not single ones."],
    ]) {
      expect(first(text).slug, text).toBe("json");
      expect(main(first(text)), text).toBe(mistake);
    }
    for (const text of ["{{name}}", "{name}", "[14/Nov/2023:22:13:20 +0000]", "[1] A footnote", "[link](https://cards.example)", "[[Page]]", "{ return deck; }"]) expect(slugs(text), text).not.toContain("json");
  });

  it("finds the address and the headers in a curl command", () => {
    const copied = "curl 'https://cards.example/api?deck=9' \\\n  -H 'accept: application/json' \\\n  -H $'x-name: it\\'s' \\\n  --header \"cache-control: no-cache\" \\\n  -b 'theme=dark; deck=9' \\\n  --compressed";
    const guesses = recognise(copied, { now: NOW });
    expect(guesses.slice(0, 2).map(({ slug }) => slug)).toEqual(["url-parser", "http-headers"]);
    expect(guesses[0].state).toEqual({ input: "https://cards.example/api?deck=9" });
    expect(guesses[1].state).toEqual({ input: "accept: application/json\nx-name: it's\ncache-control: no-cache\ncookie: theme=dark; deck=9" });
    expect(slugs("curl -I https://cards.example/")[0]).toBe("url-parser");
    expect(slugs("curl --help")).not.toContain("url-parser");
  });

  it("counts only the lines that are like the first", () => {
    const more = (text: string) => first(text).rows?.find(({ label }) => label === "More lines like it")?.value;
    expect(more("0 5 * * 1 tar -c cards\n# at night\n30 2 * * * true\nnot a job\n@daily true")).toEqual({ number: 2 });
    expect(more("total 8\n-rw-r--r-- 1 nora staff 12 Nov 14 22:13 a\ndrwxr-xr-x 2 nora staff 64 Nov 14 22:13 b\nand so on")).toEqual({ number: 1 });
    expect(more("0 5 * * 1 tar -c cards\nnot a job")).toBeUndefined();
  });

  it("hands over only that part, and the name of the file", () => {
    expect(first("*/5 * * * * /usr/bin/backup.sh --full").state).toEqual({ input: "*/5 * * * *" });
    expect(first("-rwxr-x--- 1 nora staff 1024 2023-11-14 22:13 my deck.txt").state).toEqual({ text: "-rwxr-x---", file: "my deck.txt" });
    // ls -lF, a device, a link, and the date as it is written in Germany
    expect(first("-rwxr-xr-x 1 nora 197609 72418 Mar 17  2025 punch.sh*").state).toEqual({ text: "-rwxr-xr-x", file: "punch.sh" });
    expect(first("crw-rw-rw- 1 root root 1,   3 Dec 23 10:30 null").state).toEqual({ text: "crw-rw-rw-", file: "null" });
    expect(first("lrwxrwxrwx 1 root root 7 Nov 14 2023 bin -> usr/bin").state).toEqual({ text: "lrwxrwxrwx", file: "bin" });
    expect(first("drwxr-xr-x. 2 nora nora 4,0K 14. Nov 22:13 Meine Karten").state).toEqual({ text: "drwxr-xr-x", file: "Meine Karten" });
    expect(first("inet 192.168.1.10  netmask 255.255.255.0  broadcast 192.168.1.255").state).toEqual({ input: "192.168.1.10 255.255.255.0" });
  });

  it("leaves names and numbers alone that only look like something", () => {
    for (const text of ["Room: 755", "Bus: 418", "Name: Tan", "version: 1.2.3.4", "* one * two * three", "9-17 * * * lunch", "60 * 60 * 24 * 7", "SHA3-256(x)= e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "Note: see below", "const x = 5;", "age: 29,", "origin: [", "date: (value) => {", "Time: 10:30", "f(755)", "size: 42", "timeout: 3000", "defaultMode: 420", "PIN: 4711", "id: 12345678", "Score: 5m", "print(rose)"]) {
      expect(isClear(recognise(text, { now: NOW })), text).toBe(false);
    }
  });

  it.each([
    ["60 * * * *", "cron", "Minute must be between 0 and 59, but got 60."],
    ["0 0 32 * *", "cron", "Day of month must be between 1 and 31, but got 32."],
    ["0 9 * * mon-fre", "cron", "“fre” is not a valid day of week."],
    ["0 0 L * *", "cron", "“L” uses Quartz syntax (L, W or #), which standard cron does not have."],
    ["@reboot", "cron", "@reboot runs once when the cron daemon starts, so it has no schedule to show."],
    ["256.1.1.1", "subnet", "“256” is too large. Each number of an IPv4 address goes up to 255."],
    ["192.168.4.0/33", "subnet", "The number after the slash goes up to 32 here."],
    ["2001:db8::1::2", "subnet", "“::” may only appear once in an IPv6 address."],
  ])("says what is wrong in %s", (text, slug, answer) => {
    expect(first(text).slug).toBe(slug);
    expect(main(first(text))).toBe(answer);
  });

  it("does not take everything with stars and colons for a mistake", () => {
    expect(slugs("60 * 60 * 24")).not.toContain("cron");
    expect(slugs("a * b * c")).not.toContain("cron");
    for (const text of ["00:1a:2b:3c:4d:5e", "12:34:56", "10:20"]) expect(slugs(text)).not.toContain("subnet");
  });

  it("offers several readings where there are several", () => {
    expect(slugs("20231114").slice(0, 2)).toEqual(["timestamp", "number-base"]);
    expect(slugs("700")).toEqual(expect.arrayContaining(["chmod", "number-base"]));
    expect(slugs("400").slice(0, 2)).toEqual(["http-status", "chmod"]);
    expect(slugs("1700000000")).toContain("number-base");
    expect(slugs("https://cards.example/?q=a%20b")).toEqual(expect.arrayContaining(["url-parser", "url-encode"]));
  });

  it("hands over a state that the tool accepts", () => {
    for (const text of [sampleToken, "RG8gbm90IGZvbGQ=", "chmod 755 a b.sh", "0x1f", "2025-03-14T09:26:53", "Basic bm9yYTpob3BwZXIyOQ==", "a=1&b=2", "hello & <you>"]) {
      for (const guess of recognise(text, { most: 20 })) expect(settle(guess.slug, guess.state), `${text} ${guess.slug}`).toMatchObject(guess.state);
    }
    expect(settle("chmod", first("chmod 755 a b.sh").state)).toEqual({ text: "755", file: "a b.sh" });
    expect(startOf("chmod").text).toBe("755");
  });
});

describe("what a text is not", () => {
  it.each([
    "password",
    "Do not fold, spindle or mutilate.",
    "deadbeef",
    "cafe",
    "beef",
    "decade",
    "some five words right here",
    "1 2 3 4 5",
    "nora@cards.example",
    "ratio 16:9",
    "Total: 5",
    "Note: remember the milk",
    "It is 50% off today",
    "AT&T and Marks & Spencer",
    "C:\\new\\table",
    "and/or",
    "24/7",
    "he/she",
    "3.14",
    "20",
    "2024",
    "v1.2.3",
    "Hello, World",
    "supercalifragilistic",
    "ABCDEFGHIJKLMNOP",
    "a-b-c",
    "00:1a:2b:3c:4d:5e",
    "+44 20 7946 0958",
    "12345678",
    "Mississippi",
    "x = 5",
    "true",
    "{ color }",
    "[draft] minutes of the meeting",
    "P.S.",
    "5 apples",
    "10 downing street",
    "Karl der Große",
    "今日は",
    "مرحبا بالعالم",
    "me=you",
  ])("“%s” is nothing special", (text) => {
    const guesses = recognise(text, { now: NOW });
    expect(isClear(guesses), `${guesses[0]?.slug} ${guesses[0]?.sure}`).toBe(false);
    expect(guesses.length).toBeGreaterThan(0);
  });

  it("says nothing about nothing", () => {
    expect(recognise("")).toEqual([]);
    expect(recognise("  \n\t")).toEqual([]);
  });

  it("does not fail, whatever comes", () => {
    const parts = ["%", "%zz", "\\u", "&;", "{", "[[[[", "data:", "data:;base64,", "-----BEGIN X-----", "eyJ.", "#", "@", "0x", "::", "//", "?=&", "\u0000", "\ud800", "MI".padEnd(90, "A"), "ssh-rsa AAAA", "%E0%A4%A", "PT", "1e999 GB", "9".repeat(300)];
    for (const a of parts) for (const b of parts) expect(() => recognise(a + b, { now: NOW }), a + b).not.toThrow();
  });

  it("stays quick with a long text", () => {
    const start = performance.now();
    recognise("Card 29: do not fold. ".repeat(20_000), { now: NOW });
    recognise("a".repeat(400_000), { now: NOW });
    recognise("%41".repeat(100_000), { now: NOW });
    expect(performance.now() - start).toBeLessThan(4000);
  });
});

describe("texts that open a door", () => {
  it.each([sampleToken, "Authorization: Basic bm9yYTpob3BwZXI=", "-----BEGIN OPENSSH PRIVATE KEY-----\nb3Bl", "ghp_0123456789abcdefghijklmnopqrstuvwxyz", "AKIAIOSFODNN7EXAMPLE", "password=hopper29", "https://nora:hopper@cards.example/", 'const apiKey = "0123456789"', "Cookie: session=29"])("%s", (text) => {
    expect(looksSecret(text)).toBe(true);
  });
  it.each(["Do not fold", "The secret of good cards", "https://cards.example:8443/a@b", "-----BEGIN CERTIFICATE-----", "a password is needed", "basic training", "0199d6c1-7e00-7029-8080-123456789abc"])("not %s", (text) => {
    expect(looksSecret(text)).toBe(false);
  });
});
