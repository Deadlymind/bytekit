"use client";

import { type CSSProperties, useMemo } from "react";
import { useTool } from "@/components/bench/bench";
import s from "@/components/bench/bench.module.css";
import { CopyBit, Facts, Line, Pane, Panes, Remark, ResultActions, Trouble } from "@/components/bench/parts";
import { attempt } from "@/components/bench/use-outcome";
import { errorText, inWords } from "@/components/say/said";
import { Field } from "@/components/ui/fields";
import { plural, t } from "@/i18n";
import { asNetmask, type Block, contains, describeBlock, readBlock, splitBlock, type SubnetFacts, writeAddress, writeFull } from "@/lib/bytekit/subnet";
import { useLocale } from "@/use-locale";
import own from "./tools.module.css";

/** Large numbers in a form that can be read: exact up to a trillion, above that also as a power of two. */
function amount(value: bigint, lang: string): string {
  if (value < 1_000_000_000_000n) return value.toLocaleString(lang);
  const power = value.toString(2).length - 1;
  return value === 1n << BigInt(power) ? `2^${power}` : value.toLocaleString(lang);
}

/**
 * The address as holes: one column for each bit, a hole in the upper row for 1 and in the lower for 0.
 * The red line between network and machines can be moved.
 */
function Bits({ block, onPrefix }: { block: Block; onPrefix: (prefix: number) => void }) {
  useLocale();
  const total = block.version === 4 ? 32 : 128;
  const digits = block.value.toString(2).padStart(total, "0");
  const lines = Array.from({ length: total / 32 }, (_, index) => index);
  return (
    <div className={own.bits}>
      <div className={own.strips} aria-hidden="true">
        {lines.map((line) => (
          <div key={line} className={own.strip} dir="ltr">
            {[...digits.slice(line * 32, line * 32 + 32)].map((digit, index) => (
              <i key={index} data-one={digit === "1" || undefined} data-net={line * 32 + index < block.prefix || undefined} data-last={line * 32 + index === block.prefix - 1 || undefined} />
            ))}
          </div>
        ))}
      </div>
      <label className={own.slide}>
        <span>
          {block.prefix === total
            ? t("All {count} bits name this one address", { count: total })
            : block.prefix
              ? plural(block.prefix, "The first {count} bit names the network, the rest are free", "The first {count} bits name the network, the rest are free")
              : t("No bit names the network: this is every address there is")}
        </span>
        <input type="range" dir="ltr" min={0} max={total} value={block.prefix} aria-valuetext={`/${block.prefix}`} style={{ "--at": `${(block.prefix / total) * 100}%` } as CSSProperties} onChange={(event) => onPrefix(Number(event.target.value))} />
      </label>
    </div>
  );
}

const SHOWN = 256;

function Pieces({ facts, split, onSplit }: { facts: SubnetFacts; split: string; onSplit: (split: string) => void }) {
  const lang = useLocale();
  const { block } = facts;
  const wanted = split.replace("/", "").trim();
  const { result, error } = useMemo(() => attempt(() => (/^\d+$/.test(wanted) ? splitBlock(block, Number(wanted), SHOWN) : null)), [block, wanted]);
  const shown = result?.blocks ?? [];
  return (
    <Pane label="Cut it into smaller blocks" meta={result ? (result.total > BigInt(shown.length) ? t("the first {limit} of {total}", { limit: shown.length, total: amount(result.total, lang) }) : plural(shown.length, "{count} block", "{count} blocks")) : undefined} actions={<ResultActions text={shown.join("\n")} file={{ name: "blocks", ending: "txt" }} />}>
      <div className={own.sheet}>
        <Field print label="Bits of each piece" inputMode="numeric" value={split} placeholder={String(Math.min(block.prefix + 2, block.version === 4 ? 32 : 128))} onChange={(event) => onSplit(event.target.value)} />
        {error ? <p className={own.wrong}>{errorText(error)}</p> : null}
      </div>
      {shown.length ? (
        <ul className={own.pieces} data-user-content="" dir="ltr" tabIndex={0} aria-label={t("Smaller blocks")}>
          {shown.map((piece) => (
            <li key={piece}>{piece}</li>
          ))}
        </ul>
      ) : null}
    </Pane>
  );
}

function Inside({ block, other, onOther }: { block: Block; other: string; onOther: (other: string) => void }) {
  useLocale();
  const { result, error } = useMemo(() => attempt(() => (other.trim() ? readBlock(other) : null)), [other]);
  const inside = result ? contains(block, result) : false;
  return (
    <Pane label="Is this one inside?" low>
      <div className={own.sheet}>
        <Field print label="Another address or block" value={other} placeholder={block.version === 4 ? "10.29.81.7" : "2001:db8::29"} onChange={(event) => onOther(event.target.value)} />
      </div>
      {error ? <Trouble>{errorText(error)}</Trouble> : null}
      {result ? (
        result.version !== block.version ? (
          <Remark level="bad">{t("No. One is IPv4 and the other is IPv6.")}</Remark>
        ) : (
          <Remark level={inside ? "good" : "bad"}>{inside ? t("Yes, it lies inside.") : contains(result, block) ? t("No, it is the other way round: this block lies inside that one.") : t("No, it lies outside.")}</Remark>
        )
      ) : null}
    </Pane>
  );
}

export default function Subnet() {
  const lang = useLocale();
  const { state, set } = useTool("subnet");
  const { result: facts, error } = useMemo(() => attempt(() => (state.input.trim() ? describeBlock(readBlock(state.input)) : null)), [state.input]);
  const block = facts?.block;
  const mask = block ? asNetmask(block) : null;
  const report = facts ? [facts.cidr, `${facts.firstHost} – ${facts.lastHost}`, facts.mask].join("\n") : "";
  return (
    <Panes>
      <Line label="Address and size" value={state.input} placeholder="10.29.80.0/22 or 2001:db8::/48" error={error ? errorText(error) : null} actions={<ResultActions text={facts?.cidr ?? ""} />} onChange={(input) => set({ input })}>
        {block ? <Bits block={block} onPrefix={(prefix) => set({ input: `${writeAddress(block.value, block.version)}/${prefix}` }, "prefix")} /> : null}
        {mask ? <Remark>{inWords(mask, lang)}</Remark> : null}
      </Line>
      {facts && block ? (
        <>
          <Pane label="The block" wide meta={t(facts.purpose.name) + (facts.purpose.source ? ` (${facts.purpose.source})` : "")} actions={<CopyBit text={report} name={t("The block")} />}>
            <Facts
              columns={2}
              facts={[
                { label: "Network", value: facts.cidr, hint: facts.moved ? t("{address} lies inside this block. The block itself begins here.", { address: writeAddress(block.value, block.version) }) : undefined },
                block.version === 4 ? { label: "Netmask", value: facts.mask } : { label: "Address in full", value: writeFull(block.value) },
                { label: "First address for a machine", value: facts.firstHost },
                { label: "Last address for a machine", value: facts.lastHost },
                facts.broadcast ? { label: "Broadcast address", value: facts.broadcast } : { label: "Last address", value: facts.last },
                {
                  label: "Room for machines",
                  value: amount(facts.hosts, lang),
                  words: true,
                  copies: facts.hosts.toString(),
                  hint: facts.broadcast ? t("{count} addresses, without the first and the last one", { count: amount(facts.size, lang) }) : block.version === 4 && block.prefix === 31 ? t("Both can be used on a link between two machines (RFC 3021).") : undefined,
                },
                ...(facts.wildcard ? [{ label: "Wildcard mask", value: facts.wildcard, hint: t("As access lists of routers want it.") }] : []),
                { label: "Name for reverse lookups", value: facts.reverse },
                { label: "As a number", value: facts.number },
              ]}
            />
          </Pane>
          <Pieces facts={facts} split={state.split} onSplit={(split) => set({ split })} />
          <Inside block={block} other={state.other} onOther={(other) => set({ other })} />
        </>
      ) : (
        <p className={`${s.hint} ${own.empty}`}>{t("Write a slash and the number of bits after the address, or the netmask.")}</p>
      )}
    </Panes>
  );
}
