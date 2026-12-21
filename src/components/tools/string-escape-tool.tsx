"use client";

import { t } from "@/i18n";
import { useMemo } from "react";
import { Choice, InputPanel, Notice, OptionSwitch, OutputPanel, Segmented, SwapButton, Toolbar, TwoPane, ValidationMessage } from "@/components/kit/ui";
import { useSampleInput, useToolState } from "@/components/kit/store";
import { ESCAPE_TARGETS, escapeString, unescapeString, type EscapeTarget } from "@/lib/bytekit/escape";

type Mode = "escape" | "unescape";

const OPTIONS = ESCAPE_TARGETS.map((t) => ({ value: t.id, label: t.label, group: t.group }));

const SAMPLE = `She said "it's 5 o'clock" & left.\nPath: C:\\temp\\new\tCost: $HOME \`100%\``;

export default function StringEscapeTool() {
  const [mode, setMode] = useToolState<Mode>("mode", "escape");
  const [target, setTarget] = useToolState<EscapeTarget>("target", "json");
  const [wrap, setWrap] = useToolState("wrap", true);
  const [input, setInput, loadSample] = useSampleInput<{ mode: Mode; target: EscapeTarget }>("input", ({ mode, target }, lang) => {
    // cmd.exe cannot escape a line break, so its sample is a single line.
    const example = lang === "en" ? SAMPLE : t('She said "it\'s 5 o\'clock" & left.') + "\n" + t("Path") + ": C:\\temp\\new\t" + t("Cost") + ": '$HOME' `100%`";
    const sample = target === "cmd" ? example.replace(/\r?\n/g, " ") : example;
    return mode === "escape" ? sample : escapeString(sample, target, true);
  });

  const info = ESCAPE_TARGETS.find((t) => t.id === target)!;
  const result = useMemo(() => {
    if (input === "") return { text: "", error: null as string | null };
    try {
      return { text: mode === "escape" ? escapeString(input, target, wrap) : unescapeString(input, target), error: null };
    } catch (error) {
      return { text: "", error: error instanceof Error ? error : "Could not convert this text." };
    }
  }, [mode, target, wrap, input]);

  return (
    <div className="space-y-4">
      <Toolbar>
        <Segmented label="Direction" value={mode} onChange={setMode} options={[{ value: "escape", label: "Escape" }, { value: "unescape", label: "Unescape" }]} />
        <Choice label="For" value={target} onChange={setTarget} options={OPTIONS} className="min-w-60" />
        {mode === "escape" && target !== "cmd" ? <OptionSwitch label="Include the quotes" checked={wrap} onChange={setWrap} /> : null}
      </Toolbar>
      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{t(info.group)}:</span> {info.hint}
      </p>
      <TwoPane>
        <InputPanel
          title={mode === "escape" ? "Raw text" : "Escaped string"}
          value={input}
          onChange={setInput}
          invalid={!!result.error}
          placeholder={mode === "escape" ? "Type or paste the text exactly as it should end up…" : "Paste an escaped string, with or without its quotes…"}
          onSample={() => loadSample({ mode, target })}
        >
          {result.error ? <Notice tone="error" className="mt-3"><ValidationMessage error={result.error} /></Notice> : null}
        </InputPanel>
        <OutputPanel
          title={mode === "escape" ? "Escaped" : "Raw text"}
          value={result.text}
          actions={
            <SwapButton
              disabled={result.text === ""}
              onClick={() => {
                setInput(result.text);
                setMode(mode === "escape" ? "unescape" : "escape");
              }}
            />
          }
        >
          {mode === "escape" && info.group === "SQL" && result.text ? (
            <Notice tone="warn" className="mt-3">Prefer parameterised queries. Escaping by hand is easy to get wrong and depends on the database and its settings.</Notice>
          ) : null}
        </OutputPanel>
      </TwoPane>
    </div>
  );
}
