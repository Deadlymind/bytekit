"use client";

import { ArrowDownAZ, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useTool } from "@/components/bench/bench";
import { Facts, Pane, Panes, Remark, ResultActions, Writing } from "@/components/bench/parts";
import { attempt } from "@/components/bench/use-outcome";
import { errorText } from "@/components/say/said";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/fields";
import { plural, t } from "@/i18n";
import { queryToJson } from "@/lib/bytekit/query-json";
import { buildQuery, buildUrl, type ParsedUrl, parseUrl, type QueryParam, type UrlParts, withPart } from "@/lib/bytekit/url";
import { useLocale } from "@/use-locale";
import own from "./tools.module.css";

const fields = [
  { key: "protocol", label: "Scheme", placeholder: "https:" },
  { key: "hostname", label: "Host", placeholder: "cards.example" },
  { key: "port", label: "Port", placeholder: "the usual one" },
  { key: "pathname", label: "Path", placeholder: "/" },
  { key: "hash", label: "Fragment", placeholder: "none" },
  { key: "username", label: "User name", placeholder: "none" },
  { key: "password", label: "Password", placeholder: "none" },
] as const satisfies readonly { key: keyof UrlParts; label: string; placeholder: string }[];

/** So many parameters have fields of their own. The others stay in the address as they are. */
const MOST = 200;

const partsOf = ({ protocol, username, password, hostname, port, pathname, query, hash }: ParsedUrl): UrlParts => ({ protocol, username, password, hostname, port, pathname, query, hash });
const tracking = /^(utm_|fbclid$|gclid$|mc_eid$|msclkid$)/i;

/**
 * The field shows what is typed, letter by letter. In the address it stands as addresses are written: a space
 * becomes %20. Some parts wait until the field is left, or until Enter is pressed: a half-typed scheme or port
 * makes another address of it.
 */
function PartField({ label, value, placeholder, late, onCommit }: { label: string; value: string; placeholder: string; late: boolean; onCommit: (value: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const commit = () => {
    if (late && typed !== null && typed !== value) onCommit(typed);
    setTyped(null);
  };
  return (
    <Field
      label={label}
      print
      value={typed ?? value}
      placeholder={t(placeholder)}
      dir="ltr"
      onChange={(event) => {
        setTyped(event.target.value);
        if (!late) onCommit(event.target.value);
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
      }}
    />
  );
}

export default function UrlParser() {
  useLocale();
  const { state, set } = useTool("url-parser");
  const { result: url, error } = useMemo(() => attempt(() => (state.input.trim() ? parseUrl(state.input) : null)), [state.input]);
  const setPart = (key: keyof UrlParts, value: string) => {
    if (url) set({ input: withPart(partsOf(url), key, value) }, key);
  };
  const setParams = (params: QueryParam[], label: string) => {
    if (url) set({ input: buildUrl({ ...partsOf(url), query: buildQuery(params) }) }, label);
  };
  const edit = (index: number, change: Partial<QueryParam>) => {
    if (!url) return;
    // One more than there are: the empty row in which a new one is typed.
    const next = index === url.params.length ? [...url.params, { key: "", value: "" }] : url.params;
    setParams(
      next.map((param, at) => (at === index ? { ...param, ...change } : param)),
      `param ${index}`,
    );
  };
  const tracked = url?.params.filter(({ key }) => tracking.test(key)).length ?? 0;
  const json = useMemo(() => (url?.params.length ? queryToJson(url.query, { nested: true }).json : ""), [url]);
  const total = url?.params.length ?? 0;
  const rows = url?.params.slice(0, MOST) ?? [];
  // The empty row at the end, in which a new one is typed.
  if (url && total < MOST) rows.push({ key: "", value: "" });
  const named = (key: string, index: number) => key || t("parameter {index}", { index: index + 1 });
  return (
    <Panes>
      <Writing wide low label="Address" value={state.input} placeholder="Paste a web address to take it apart" error={error ? errorText(error) : null} meta="" actions={<ResultActions text={state.input} />} onChange={(input) => set({ input })}>
        {url?.assumedScheme ? <Remark>{t("There is no scheme, so it is read as an https address. Changing a field below adds it.")}</Remark> : null}
        {url?.isPunycode ? <Remark>{t("The host has letters outside ASCII. They are written in Punycode, which begins with xn--.")}</Remark> : null}
      </Writing>
      {url ? (
        <>
          <Pane label="Parts">
            <div className={own.parts}>
              {fields.map(({ key, label, placeholder }) => (
                <PartField key={key} label={label} placeholder={placeholder} value={url[key]} late={key === "protocol" || key === "port" || key === "hostname"} onCommit={(value) => setPart(key, value)} />
              ))}
            </div>
          </Pane>
          <Pane label="Query" meta={total > MOST ? t("the first {limit} of {total}", { limit: MOST, total }) : plural(total, "{count} parameter", "{count} parameters")}>
            <div className={own.params}>
              <ul>
                {rows.map(({ key, value }, index) => {
                  const fresh = index === total;
                  return (
                    <li key={index}>
                      <Field hideLabel print dir="ltr" label={fresh ? "Name of a new parameter" : "Name"} aria-label={fresh ? undefined : t("Name of parameter {index}", { index: index + 1 })} value={key} placeholder={fresh ? t("another name") : t("name")} onChange={(event) => edit(index, { key: event.target.value })} />
                      <Field hideLabel print dir="ltr" label={fresh ? "Value of a new parameter" : "Value"} aria-label={fresh ? undefined : t("Value of {key}", { key: named(key, index) })} value={value} placeholder={fresh ? t("and its value") : t("empty")} onChange={(event) => edit(index, { value: event.target.value })} />
                      {fresh ? null : (
                        <Button kind="quiet" bare icon={X} onClick={() => setParams(url.params.filter((_, at) => at !== index), `remove ${Date.now()}`)}>
                          {t("Remove {key}", { key: named(key, index) })}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p>
                <Button kind="plain" icon={ArrowDownAZ} disabled={url.params.length < 2} title={url.params.length < 2 ? t("There is nothing to sort") : undefined} onClick={() => setParams([...url.params].sort((a, b) => a.key.localeCompare(b.key, "en")), "sort")}>
                  {t("Sort by name")}
                </Button>
                <Button kind="plain" disabled={!tracked} title={tracked ? undefined : t("There are no tracking parameters")} onClick={() => setParams(url.params.filter(({ key }) => !tracking.test(key)), "tracking")}>
                  {t("Remove tracking")}
                </Button>
                <Button kind="plain" icon={Trash2} disabled={!url.params.length} title={url.params.length ? undefined : t("There are no parameters")} onClick={() => setParams([], "all")}>
                  {t("Remove all")}
                </Button>
              </p>
            </div>
          </Pane>
          <Pane label="Read as a whole" wide>
            <Facts
              facts={[
                { label: "Normalised address", value: url.href },
                { label: "Origin", value: url.origin, hint: url.origin ? undefined : t("This scheme has no origin.") },
                { label: "Host and port", value: url.host, hint: url.port === "" && url.effectivePort ? t("Port {port} goes without saying for this scheme.", { port: url.effectivePort }) : undefined },
                { label: "Path, piece by piece", value: url.pathSegments.join(" / "), hint: url.pathSegments.length ? undefined : t("The path is the root.") },
                { label: "Query", value: url.query, hint: url.query ? undefined : t("There is none.") },
                ...(json ? [{ label: "Parameters as JSON", value: json }] : []),
              ]}
            />
          </Pane>
        </>
      ) : null}
    </Panes>
  );
}
