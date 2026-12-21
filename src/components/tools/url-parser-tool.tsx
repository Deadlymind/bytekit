"use client";

import { t } from "@/i18n";
import { useId, useMemo, useState, type ComponentProps } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CopyButton, InputPanel, Notice, Panel, ResultList, ResultRow, ValidationMessage } from "@/components/kit/ui";
import { useSampleInput } from "@/components/kit/store";
import { UrlParseError, buildQuery, buildUrl, parseUrl, type ParsedUrl, type QueryParam, type UrlParts } from "@/lib/bytekit/url";

const SAMPLE = "https://shop.example.com:8443/products/running-shoes?color=blue&size=42&size=43&utm_source=newsletter&q=trail+%26+road#reviews";

const PART_FIELDS: { key: keyof UrlParts; label: string; placeholder: string }[] = [
  { key: "protocol", label: "Scheme", placeholder: "https:" },
  { key: "hostname", label: "Host", placeholder: "example.com" },
  { key: "port", label: "Port", placeholder: "default" },
  { key: "pathname", label: "Path", placeholder: "/" },
  { key: "hash", label: "Fragment", placeholder: "none" },
  { key: "username", label: "Username", placeholder: "none" },
  { key: "password", label: "Password", placeholder: "none" },
];

function partsOf(url: ParsedUrl): UrlParts {
  return { protocol: url.protocol, username: url.username, password: url.password, hostname: url.hostname, port: url.port, pathname: url.pathname, query: url.query, hash: url.hash };
}

/**
 * The scheme is applied when the field is left (or on Enter), not on every key: a half-typed scheme such as "f:"
 * is a different URL (browsers read a single letter as a drive), so rebuilding per key would scramble the input.
 */
function SchemeInput({ value, onCommit, ...props }: Omit<ComponentProps<typeof Input>, "value" | "onChange" | "onBlur" | "onKeyDown"> & { value: string; onCommit: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      {...props}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== value) onCommit(draft);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}

export default function UrlParserTool() {
  const [input, setInput, loadSample] = useSampleInput<"url">("input", (_, lang) =>
    lang === "en" ? SAMPLE : SAMPLE.replace("trail+%26+road", () => new URLSearchParams({ q: t("running shoes") }).toString().slice(2)),
  );
  const baseId = useId();

  const parsed = useMemo(() => {
    if (input.trim() === "") return { url: null, error: null as string | null };
    try {
      return { url: parseUrl(input), error: null };
    } catch (error) {
      return { url: null, error: error instanceof UrlParseError ? error : "This is not a valid URL." };
    }
  }, [input]);

  const url = parsed.url;

  const setPart = (key: keyof UrlParts, value: string) => {
    if (!url) return;
    // The scheme field shows "https:"; drop any colon or slash typed into it so retyping the scheme works.
    const clean = key === "protocol" ? value.replace(/[:/\s]/g, "") : value;
    setInput(buildUrl({ ...partsOf(url), [key]: clean }));
  };

  const setParams = (params: QueryParam[]) => {
    if (!url) return;
    setInput(buildUrl({ ...partsOf(url), query: buildQuery(params) }));
  };

  // The extra empty row at the end is where a new parameter is typed.
  const rows: QueryParam[] = url ? [...url.params, { key: "", value: "" }] : [];

  const updateRow = (index: number, field: "key" | "value", value: string) => {
    if (!url) return;
    const next = url.params.map((p) => ({ ...p }));
    if (index === next.length) next.push({ key: "", value: "" });
    next[index][field] = value;
    setParams(next);
  };

  return (
    <div className="space-y-4">
      <InputPanel title="URL" value={input} onChange={setInput} invalid={!!parsed.error} placeholder="Paste a URL to take apart…" onSample={() => loadSample("url")} areaClassName="min-h-20" actions={<CopyButton value={input} label="Copy URL" />}>
        {parsed.error ? <Notice tone="error" className="mt-3"><ValidationMessage error={parsed.error} /></Notice> : null}
        {url?.assumedScheme ? <Notice tone="info" className="mt-3">No scheme was given, so this is read as https://. Editing a field below will add it.</Notice> : null}
        {url?.isPunycode ? <Notice tone="info" className="mt-3">The host is an internationalised domain name written in Punycode (xn--).</Notice> : null}
      </InputPanel>

      {url ? (
        <>
          <div className="grid gap-4 xl:grid-cols-2" onInputCapture={() => setInput(input)} onPasteCapture={() => setInput(input)}>
            <Panel title="Parts" meta="edit any field to rebuild the URL">
              <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
                {PART_FIELDS.map((field) => (
                  <div key={field.key} className={field.key === "pathname" ? "sm:col-span-2" : undefined}>
                    <Label htmlFor={`${baseId}-${field.key}`} className="mb-1.5 text-xs font-medium text-muted-foreground">
                      {field.label}
                    </Label>
                    {field.key === "protocol" ? (
                      <SchemeInput
                        id={`${baseId}-${field.key}`}
                        value={url.protocol}
                        onCommit={(value) => setPart("protocol", value)}
                        placeholder={field.placeholder}
                        spellCheck={false}
                        autoComplete="off"
                        className="font-mono text-[13px] md:text-[13px]"
                      />
                    ) : (
                      <Input
                        id={`${baseId}-${field.key}`}
                        value={url[field.key]}
                        onChange={(e) => setPart(field.key, e.target.value)}
                        placeholder={field.placeholder}
                        spellCheck={false}
                        autoComplete="off"
                        className="font-mono text-[13px] md:text-[13px]"
                      />
                    )}
                  </div>
                ))}
              </div>
            </Panel>

            <Panel title="Query parameters" meta={t("Decoded parameters: {count}", { count: url.params.length })}>
              <div className="relative -mx-1 overflow-x-auto px-1">
                <table className="w-full min-w-[22rem] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th scope="col" className="w-2/5 pb-1.5 font-medium">Key</th>
                      <th scope="col" className="pb-1.5 pl-2 font-medium">Value</th>
                      <th scope="col" className="w-8 pb-1.5">
                        <span className="sr-only">Remove</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, index) => {
                      const isNew = index === url.params.length;
                      return (
                        <tr key={index}>
                          <td className="py-1 align-top">
                            <Input
                              value={row.key}
                              onChange={(e) => updateRow(index, "key", e.target.value)}
                              placeholder={isNew ? "add a key" : "key"}
                              aria-label={isNew ? "New parameter key" : t("Key of parameter {index}", { index: index + 1 })}
                              spellCheck={false}
                              autoComplete="off"
                              className="font-mono text-[13px] md:text-[13px]"
                            />
                          </td>
                          <td className="py-1 pl-2 align-top">
                            <Input
                              value={row.value}
                              onChange={(e) => updateRow(index, "value", e.target.value)}
                              placeholder={isNew ? "and a value" : "empty"}
                              aria-label={isNew ? "New parameter value" : t("Value of {key}", { key: row.key || t("parameter {index}", { index: index + 1 }) })}
                              spellCheck={false}
                              autoComplete="off"
                              className="font-mono text-[13px] md:text-[13px]"
                            />
                          </td>
                          <td className="py-1 pl-1 align-top">
                            {isNew ? null : (
                              <Button type="button" variant="ghost" size="icon" aria-label={t("Remove {key}", { key: row.key || t("parameter {index}", { index: index + 1 }) })} onClick={() => setParams(url.params.filter((_, i) => i !== index))}>
                                <Trash2 />
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {url.params.length > 1 ? (
                <div className="mt-2 flex flex-wrap gap-1">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setParams([...url.params].sort((a, b) => a.key.localeCompare(b.key)))}>
                    Sort by key
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setParams(url.params.filter((p) => !/^(utm_|fbclid$|gclid$|mc_eid$|msclkid$)/i.test(p.key)))}>
                    Remove tracking parameters
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setParams([])}>
                    Remove all
                  </Button>
                </div>
              ) : null}
            </Panel>
          </div>

          <ResultList>
            <ResultRow label="Normalised URL" value={url.href} />
            <ResultRow label="Origin" value={url.origin} hint={url.origin ? undefined : "This scheme has no origin."} />
            <ResultRow label="Host and port" value={url.host} hint={url.port === "" && url.effectivePort ? t("Port {port} is implied by the scheme.", { port: url.effectivePort }) : undefined} />
            <ResultRow label="Path segments" value={url.pathSegments.join(" / ")} hint={url.pathSegments.length ? t("Decoded segments: {count}", { count: url.pathSegments.length }) : "The path is the root."} />
            <ResultRow label="Query string" value={url.query} />
            <ResultRow label="Parameters as JSON" value={url.params.length ? JSON.stringify(Object.fromEntries(url.params.map((p) => [p.key, p.value]))) : ""} hint={new Set(url.params.map((p) => p.key)).size < url.params.length ? "Keys that repeat keep only their last value here." : undefined} />
          </ResultList>
        </>
      ) : null}
    </div>
  );
}
