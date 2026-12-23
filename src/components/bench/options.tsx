"use client";

import { type ReactNode, useMemo } from "react";
import { useStarted, useZone } from "@/components/say/use-now";
import { Choice, NumberField, Select, Toggle } from "@/components/ui/fields";
import { t } from "@/i18n";
import type { AnyState, States } from "@/lib/bench/states";
import { COMMON_TIME_ZONES, DURATION_UNITS, ESCAPE_TARGETS, HASH_ALGORITHMS, isValidTimeZone, NANOID_PRESETS, SIZE_UNITS, UNICODE_FORMATS } from "@/lib/bytekit/lists";
import type { Slug } from "@/lib/tools";
import { useLocale } from "@/use-locale";
import { Turn } from "./bench";
import s from "./bench.module.css";
// What can be set for a tool. The same settings stand on its own page and in the step of a chain.

type Change<S extends Slug> = (patch: Partial<States[S]>) => void;
type Props<S extends Slug> = { state: States[S]; set: Change<S>; inChain: boolean };

const ways = [
  { value: "encode", label: "Encode" },
  { value: "decode", label: "Decode" },
] as const;

const urlVariants = [
  { value: "component", label: "A value (encodeURIComponent)", hint: "For one query parameter or path segment. Encodes everything with a special meaning, including & = / ? and #." },
  { value: "strict", label: "A value, strictly (RFC 3986)", hint: "Like a value, and also ! ' ( ) and *. The signatures of OAuth 1.0 and AWS need it this way." },
  { value: "uri", label: "A whole URL (encodeURI)", hint: "Keeps the characters that give a URL its structure (: / ? # & =) and encodes the rest." },
  { value: "form", label: "Form data (+ for space)", hint: "The way HTML forms send it (application/x-www-form-urlencoded): spaces become +." },
  { value: "all", label: "Every character", hint: "Writes every byte as %XX, including letters and digits." },
] as const;

const spelled = (zone: string): string => zone.replaceAll("_", " ");

/** The zone of this browser, the often used ones, and then every one the browser knows. */
function ZoneSelect({ value, onChange }: { value: string; onChange: (zone: string) => void }) {
  const here = useZone();
  const started = useStarted();
  const more = useMemo(() => {
    if (!started) return [];
    try {
      return Intl.supportedValuesOf("timeZone").filter((zone) => !COMMON_TIME_ZONES.includes(zone));
    } catch {
      return [];
    }
  }, [started]);
  const listed = value === "local" || COMMON_TIME_ZONES.includes(value) || more.includes(value) || !isValidTimeZone(value) ? more : [value, ...more];
  return (
    <Select
      label="Show in"
      value={value}
      options={[
        { value: "local", label: t("Your time zone ({zone})", { zone: spelled(here) }) },
        ...COMMON_TIME_ZONES.map((zone) => ({ value: zone, label: spelled(zone), group: "Often used" })),
        ...listed.map((zone) => ({ value: zone, label: spelled(zone), group: "All others" })),
      ]}
      onChange={onChange}
    />
  );
}

const mimeCategories: { value: States["mime-types"]["category"]; label: string }[] = [
  { value: "all", label: "All" },
  { value: "application", label: "Application" },
  { value: "archive", label: "Archives" },
  { value: "audio", label: "Sound" },
  { value: "code", label: "Code" },
  { value: "document", label: "Documents" },
  { value: "font", label: "Fonts" },
  { value: "image", label: "Pictures" },
  { value: "text", label: "Text" },
  { value: "video", label: "Video" },
];

const parts: { [S in Slug]?: (props: Props<S>) => ReactNode } = {
  base64: ({ state: { mode, urlSafe, padding, wrap, dataUrl }, set }) => {
    const why = "A data: URL always uses the standard alphabet with padding, on one line";
    return (
      <>
        <Choice label="Direction" value={mode} options={ways} beside={<Turn />} onChange={(next) => set({ mode: next })} />
        {mode === "encode" ? (
          <>
            <Toggle label="Safe for URLs (- and _)" checked={urlSafe && !dataUrl} disabled={dataUrl} why={why} onChange={(next) => set({ urlSafe: next })} />
            <Toggle label="Padding (=)" checked={padding || dataUrl} disabled={dataUrl} why={why} onChange={(next) => set({ padding: next })} />
            <Toggle label="As a data: URL" checked={dataUrl} onChange={(next) => set({ dataUrl: next })} />
            {dataUrl ? null : (
              <Select
                label="Line length"
                value={wrap}
                options={[
                  { value: "0", label: "One line" },
                  { value: "64", label: "64 (PEM)" },
                  { value: "76", label: "76 (MIME)" },
                ]}
                onChange={(next) => set({ wrap: next })}
              />
            )}
          </>
        ) : (
          <p className={s.hint}>{t("Reads the standard and the URL-safe alphabet and data: URLs. Padding and line breaks do not matter.")}</p>
        )}
      </>
    );
  },
  "url-encode": ({ state: { mode, variant, plus }, set }) => (
    <>
      <Choice label="Direction" value={mode} options={ways} beside={<Turn />} onChange={(next) => set({ mode: next })} />
      {mode === "encode" ? (
        <>
          <Select label="Encode as" value={variant} options={urlVariants} onChange={(next) => set({ variant: next })} />
          <p className={s.hint}>{t(urlVariants.find(({ value }) => value === variant)?.hint ?? "")}</p>
        </>
      ) : (
        <Toggle label="Read + as a space" checked={plus} onChange={(next) => set({ plus: next })} />
      )}
    </>
  ),
  "html-entities": ({ state: { mode, scope, named, hex }, set }) => (
    <>
      <Choice label="Direction" value={mode} options={ways} beside={<Turn />} onChange={(next) => set({ mode: next })} />
      {mode === "encode" ? (
        <>
          <Select
            label="Encode"
            value={scope}
            options={[
              { value: "minimal", label: "Special characters only (& < > \" ')" },
              { value: "non-ascii", label: "Special and non-ASCII characters" },
              { value: "all", label: "Every character" },
            ]}
            onChange={(next) => set({ scope: next })}
          />
          <Toggle label={"Use names (&copy;)"} checked={named} onChange={(next) => set({ named: next })} />
          <Toggle label={"Hex numbers (&#xA9;)"} checked={hex} onChange={(next) => set({ hex: next })} />
        </>
      ) : (
        <p className={s.hint}>{t("Reads names (&copy;), decimal numbers (&#169;) and hexadecimal ones (&#xA9;).")}</p>
      )}
    </>
  ),
  "unicode-escape": ({ state: { mode, format, decodeAs, keepAscii, lowercase }, set }) => {
    const list = format === "codepoints" || format === "utf8-hex" || format === "utf16-hex";
    return (
      <>
        <Choice label="Direction" value={mode} options={ways} beside={<Turn />} onChange={(next) => set({ mode: next })} />
        {mode === "encode" ? (
          <>
            <Select label="Format" value={format} options={UNICODE_FORMATS.map(({ id, label }) => ({ value: id, label }))} onChange={(next) => set({ format: next })} />
            <Toggle label="Leave ASCII as it is" checked={keepAscii && !list} disabled={list} why="This format writes every character" onChange={(next) => set({ keepAscii: next })} />
            <Toggle label="Lowercase hex" checked={lowercase} onChange={(next) => set({ lowercase: next })} />
          </>
        ) : (
          <Select
            label="Input is"
            value={decodeAs}
            options={[
              { value: "escapes", label: "Escape sequences (\\u, \\x, U+)" },
              { value: "utf-8", label: "UTF-8 bytes in hex" },
              { value: "utf-16", label: "UTF-16 code units in hex" },
            ]}
            onChange={(next) => set({ decodeAs: next })}
          />
        )}
      </>
    );
  },
  compress: ({ state: { mode, wrapper, show }, set }) => (
    <>
      <Choice
        label="Direction"
        beside={<Turn />}
        value={mode}
        options={[
          { value: "pack", label: "Compress" },
          { value: "unpack", label: "Decompress" },
        ]}
        onChange={(next) => set({ mode: next })}
      />
      {mode === "pack" ? (
        <>
          <Choice
            label="Format"
            value={wrapper}
            options={[
              { value: "gzip", label: "gzip" },
              { value: "deflate", label: "zlib" },
              { value: "deflate-raw", label: "Raw deflate" },
            ]}
            onChange={(next) => set({ wrapper: next })}
          />
          <Choice
            label="Write it as"
            value={show}
            options={[
              { value: "base64", label: "Base64" },
              { value: "hex", label: "Hex" },
            ]}
            onChange={(next) => set({ show: next })}
          />
        </>
      ) : (
        <p className={s.hint}>{t("Finds out by itself whether it is gzip, zlib or raw deflate, and whether it is written as Base64 or hex.")}</p>
      )}
    </>
  ),
  "string-escape": ({ state: { mode, target, wrap }, set }) => (
    <>
      <Choice
        label="Direction"
        beside={<Turn />}
        value={mode}
        options={[
          { value: "escape", label: "Escape" },
          { value: "unescape", label: "Unescape" },
        ]}
        onChange={(next) => set({ mode: next })}
      />
      <Select label="For" value={target} options={ESCAPE_TARGETS.map(({ id, label, group }) => ({ value: id, label, group }))} onChange={(next) => set({ target: next })} />
      {mode === "escape" && target !== "cmd" ? <Toggle label="With the quotes around it" checked={wrap} onChange={(next) => set({ wrap: next })} /> : null}
      <p className={s.hint}>{t(ESCAPE_TARGETS.find(({ id }) => id === target)?.hint ?? "")}</p>
    </>
  ),
  "query-to-json": ({ state: { mode, nested, dots, coerce, style, encode }, set }) => (
    <>
      <Choice
        label="Direction"
        beside={<Turn />}
        value={mode}
        options={[
          { value: "to-json", label: "Query to JSON" },
          { value: "to-query", label: "JSON to query" },
        ]}
        onChange={(next) => set({ mode: next })}
      />
      {mode === "to-json" ? (
        <>
          <Toggle label="Nest a[b] and a[]" checked={nested} onChange={(next) => set({ nested: next })} />
          <Toggle label="Nest a.b too" checked={dots && nested} disabled={!nested} why="Only works together with nesting" onChange={(next) => set({ dots: next })} />
          <Toggle label="Detect numbers, true, false and null" checked={coerce} onChange={(next) => set({ coerce: next })} />
        </>
      ) : (
        <>
          <Select
            label="Write lists as"
            value={style}
            options={[
              { value: "brackets", label: "tags[]=a&tags[]=b" },
              { value: "indices", label: "tags[0]=a&tags[1]=b" },
              { value: "repeat", label: "tags=a&tags=b" },
              { value: "comma", label: "tags=a,b" },
            ]}
            onChange={(next) => set({ style: next })}
          />
          <Toggle label="Percent-encode" checked={encode} onChange={(next) => set({ encode: next })} />
        </>
      )}
    </>
  ),
  json: ({ state: { indent, sort }, set }) => (
    <>
      <Choice
        label="Indent with"
        value={indent}
        options={[
          { value: "2", label: "2 spaces" },
          { value: "4", label: "4 spaces" },
          { value: "tab", label: "Tabs" },
          { value: "none", label: "Nothing, one line" },
        ]}
        onChange={(next) => set({ indent: next })}
      />
      <Toggle label="Sort the keys" checked={sort} onChange={(next) => set({ sort: next })} />
    </>
  ),
  hash: ({ state: { algorithm, format, hmac }, set, inChain }) => (
    <>
      <Choice label="Algorithm" value={algorithm} options={HASH_ALGORITHMS.map((name) => ({ value: name, label: name }))} onChange={(next) => set({ algorithm: next })} />
      <Choice
        label="Write it as"
        value={format}
        options={[
          { value: "hex", label: "hex" },
          { value: "HEX", label: "HEX" },
          { value: "base64", label: "Base64" },
        ]}
        onChange={(next) => set({ format: next })}
      />
      {inChain ? null : <Toggle label="With a secret key (HMAC)" checked={hmac} onChange={(next) => set({ hmac: next })} />}
    </>
  ),
  uuid: ({ state: { kind, count, style, size, preset }, set }) => (
    <>
      <Choice
        label="Kind of ID"
        value={kind}
        options={[
          { value: "uuid4", label: "UUID v4" },
          { value: "uuid7", label: "UUID v7" },
          { value: "ulid", label: "ULID" },
          { value: "nanoid", label: "NanoID" },
        ]}
        onChange={(next) => set({ kind: next })}
      />
      <NumberField label="How many" value={count} min={1} max={1000} onChange={(next) => set({ count: next })} />
      {kind === "nanoid" ? (
        <>
          <NumberField label="Length" value={size} min={2} max={128} onChange={(next) => set({ size: next })} />
          <Select label="Alphabet" value={preset} options={NANOID_PRESETS.map(({ id, label }) => ({ value: id as typeof preset, label }))} onChange={(next) => set({ preset: next })} />
        </>
      ) : kind === "ulid" ? null : (
        <Select
          label="Written"
          value={style}
          options={[
            { value: "lower", label: "lowercase" },
            { value: "upper", label: "UPPERCASE" },
            { value: "nodash", label: "No dashes" },
            { value: "braces", label: "{Braces}" },
            { value: "urn", label: "urn:uuid:" },
          ]}
          onChange={(next) => set({ style: next })}
        />
      )}
    </>
  ),
  "http-status": ({ state: { family }, set }) => (
    <Choice
      label="Show"
      value={family}
      options={[
        { value: "all", label: "All" },
        { value: "1", label: "1xx" },
        { value: "2", label: "2xx" },
        { value: "3", label: "3xx" },
        { value: "4", label: "4xx" },
        { value: "5", label: "5xx" },
      ]}
      onChange={(next) => set({ family: next })}
    />
  ),
  "mime-types": ({ state: { category }, set }) => <Choice label="Show" value={category} options={mimeCategories} onChange={(next) => set({ category: next })} />,
  "data-size": ({ state: { unit }, set }) => (
    <Select
      label="A bare number is in"
      value={unit}
      options={SIZE_UNITS.map(({ id, label, system }) => ({ value: id, label: `${id} (${t(label)})`, group: system === "base" || system === "si" ? "Decimal" : system === "iec" ? "Binary" : "Bits" }))}
      onChange={(next) => set({ unit: next })}
    />
  ),
  duration: ({ state: { unit }, set }) => <Select label="A bare number is in" value={unit} options={DURATION_UNITS.map(({ id, label }) => ({ value: id, label }))} onChange={(next) => set({ unit: next })} />,
  cron: ({ state: { zone }, set }) => (
    <Choice
      label="Times in"
      value={zone}
      options={[
        { value: "local", label: "My time zone" },
        { value: "utc", label: "UTC" },
      ]}
      onChange={(next) => set({ zone: next })}
    />
  ),
  timestamp: ({ state: { unit, assumeUtc, zone }, set, inChain }) => (
    <>
      <Select
        label="Numbers are"
        value={unit}
        options={[
          { value: "auto", label: "Detect the unit" },
          { value: "s", label: "Seconds" },
          { value: "ms", label: "Milliseconds" },
          { value: "us", label: "Microseconds" },
          { value: "ns", label: "Nanoseconds" },
        ]}
        onChange={(next) => set({ unit: next })}
      />
      {inChain ? null : <ZoneSelect value={zone} onChange={(next) => set({ zone: next })} />}
      <Toggle label="Read dates without a zone as UTC" checked={assumeUtc} onChange={(next) => set({ assumeUtc: next })} />
    </>
  ),
  "number-base": ({ state: { base, uppercase, grouped }, set, inChain }) => (
    <>
      {inChain ? (
        <Choice
          label="The number is"
          value={base}
          options={[
            { value: "10", label: "Decimal" },
            { value: "16", label: "Hexadecimal" },
            { value: "2", label: "Binary" },
            { value: "8", label: "Octal" },
          ]}
          onChange={(next) => set({ base: next })}
        />
      ) : (
        <Toggle label="Group digits" checked={grouped} onChange={(next) => set({ grouped: next })} />
      )}
      <Toggle label="Uppercase letters" checked={uppercase} onChange={(next) => set({ uppercase: next })} />
    </>
  ),
  "text-inspector": ({ state: { eol, hidden, trim, bom, final }, set }) => (
    <>
      <Select
        label="Line endings"
        value={eol}
        options={[
          { value: "keep", label: "Leave as they are" },
          { value: "lf", label: "LF (Unix, macOS)" },
          { value: "crlf", label: "CRLF (Windows)" },
          { value: "cr", label: "CR (classic Mac OS)" },
        ]}
        onChange={(next) => set({ eol: next })}
      />
      <Toggle label="Remove hidden characters" checked={hidden} onChange={(next) => set({ hidden: next })} />
      <Toggle label="Trim line ends" checked={trim} onChange={(next) => set({ trim: next })} />
      <Toggle label="Remove the byte order mark" checked={bom} onChange={(next) => set({ bom: next })} />
      <Toggle label="End with a line break" checked={final} onChange={(next) => set({ final: next })} />
    </>
  ),
};

export const hasOptions = (slug: Slug): boolean => Object.hasOwn(parts, slug);

export function StepOptions({ slug, state, set, inChain = false }: { slug: Slug; state: AnyState; set: (patch: AnyState) => void; inChain?: boolean }) {
  useLocale();
  // The slug and the state always belong together, which the type of the list cannot say.
  const Part = parts[slug] as unknown as ((props: { state: AnyState; set: (patch: AnyState) => void; inChain: boolean }) => ReactNode) | undefined;
  return Part ? Part({ state, set, inChain }) : null;
}
