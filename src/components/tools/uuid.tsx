"use client";

import { RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { useTool } from "@/components/bench/bench";
import { type Fact, Facts, Output, Panes, Remark, Writing } from "@/components/bench/parts";
import { useNow, useStarted, useZone } from "@/components/say/use-now";
import { Button } from "@/components/ui/button";
import { plural, t } from "@/i18n";
import type { States } from "@/lib/bench/states";
import { createUlidGenerator, createUuidV7Generator, inspectId, nanoid, nanoidEntropy, styleUuid, uuidV4 } from "@/lib/bytekit/ids";
import { NANOID_PRESETS } from "@/lib/bytekit/lists";
import { humanInZone, relativeTime } from "@/lib/bytekit/time";
import { datesIn } from "@/lib/dates";
import { useLocale } from "@/use-locale";

type Settings = Pick<States["uuid"], "kind" | "size" | "preset">;
const MOST = 1000;

const notes: Record<Settings["kind"], string> = {
  uuid4: "122 random bits. The usual choice when an ID only has to be unique.",
  uuid7: "A 48-bit millisecond timestamp followed by random bits, so IDs sort by creation time. Good for database keys.",
  ulid: "26 characters of Crockford Base32: a 48-bit timestamp and 80 random bits. Sorts by time and has no ambiguous letters.",
  nanoid: "A short random string from an alphabet you choose. Size and alphabet decide how collision-resistant it is.",
};

const alphabetOf = (preset: string): string => (NANOID_PRESETS.find(({ id }) => id === preset) ?? NANOID_PRESETS[0]).alphabet;

/** Always as many as can be asked for, so that asking for more keeps the ones that are there. */
function make({ kind, size, preset }: Settings): string[] {
  const next = { uuid4: () => uuidV4(), uuid7: createUuidV7Generator(), ulid: createUlidGenerator(), nanoid: () => nanoid(size, alphabetOf(preset)) }[kind];
  return Array.from({ length: MOST }, () => next());
}

/** What the page shows before it has started: the shape of the IDs, since nobody should get the same ones. */
const shape = ({ kind, size }: Settings): string => ({ uuid4: "xxxxxxxx-xxxx-4xxx-xxxx-xxxxxxxxxxxx", uuid7: "xxxxxxxx-xxxx-7xxx-xxxx-xxxxxxxxxxxx", ulid: "x".repeat(26), nanoid: "x".repeat(size) })[kind];

/** Values that are words rather than data. */
const worded = new Set(["Variant", "Meaning", "Random bits", "Derived from"]);

export default function Uuid() {
  const lang = useLocale();
  const { state, set } = useTool("uuid");
  const { kind, count, style, size, preset, inspect } = state;
  const [batch, setBatch] = useState(0);
  const started = useStarted();
  // A new batch means new IDs, although nothing else has changed.
  const ids = useMemo(() => (started && batch >= 0 ? make({ kind, size, preset }) : Array.from({ length: MOST }, () => shape({ kind, size, preset }))), [started, batch, kind, size, preset]);
  const uuid = kind === "uuid4" || kind === "uuid7";
  const text = ids
    .slice(0, count)
    .map((id) => (uuid ? styleUuid(id, style) : id))
    .join("\n");
  const bits = Math.round(nanoidEntropy(size, alphabetOf(preset)));
  const info = useMemo(() => (inspect.trim() ? inspectId(inspect, lang === "en" ? undefined : t) : null), [inspect, lang]);
  const now = useNow();
  const zone = useZone();
  const facts: Fact[] = info
    ? [
        { label: "Canonical form", value: info.canonical },
        ...(info.timestamp === null ? [] : [{ label: "Created", value: humanInZone(info.timestamp, zone, datesIn(lang)), words: true, copies: false as const, hint: now === null ? zone : `${zone}, ${relativeTime(info.timestamp, now, lang)}` }]),
        ...info.fields.map(({ label, value }) => ({ label, value: worded.has(label) || value === "out of range" ? t(value) : value, words: worded.has(label) })),
      ]
    : [];
  return (
    <Panes>
      <Output
        label="New IDs"
        text={text}
        meta={plural(count, "{count} ID", "{count} IDs")}
        file={{ name: kind, ending: "txt" }}
        actions={
          <Button kind="quiet" icon={RefreshCw} onClick={() => setBatch((now) => now + 1)}>
            {t("Make new ones")}
          </Button>
        }
      >
        <Remark>{t(notes[kind])}</Remark>
        {kind === "nanoid" ? (
          <Remark level={bits < 64 ? "warn" : "good"}>
            {t("About {bits} random bits per ID.", { bits })}
            {bits < 64 ? ` ${t("Low entropy. Use only where collisions are harmless.")}` : ""}
          </Remark>
        ) : null}
        <Remark>{t("The random bits come from the browser’s cryptographic generator, and the IDs are not kept.")}</Remark>
      </Output>
      <Writing
        low
        label="Read an ID"
        value={inspect}
        placeholder="Paste a UUID of any version, with or without dashes, or a ULID"
        meta=""
        error={inspect.trim() && !info ? t("This is neither a UUID (32 hex digits) nor a ULID (26 Crockford Base32 characters).") : null}
        onChange={(next) => set({ inspect: next })}
      >
        {info ? (
          <>
            <Remark level="good">{info.summary}</Remark>
            <Facts long facts={facts} />
          </>
        ) : null}
      </Writing>
    </Panes>
  );
}
