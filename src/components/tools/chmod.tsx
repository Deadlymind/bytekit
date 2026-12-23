"use client";

import { useMemo, useState } from "react";
import { useTool } from "@/components/bench/bench";
import { Facts, Line, Pane, Panes, Remark, ResultActions } from "@/components/bench/parts";
import { attempt } from "@/components/bench/use-outcome";
import { errorText } from "@/components/say/said";
import { Field } from "@/components/ui/fields";
import { t } from "@/i18n";
import { COMMON_MODES, describeMode, parseMode, SETGID, SETUID, shellPath, STICKY, toClauses, toOctal, toSymbolic } from "@/lib/bytekit/chmod";
import { useLocale } from "@/use-locale";
import own from "./tools.module.css";

const SPECIAL = SETUID | SETGID | STICKY;

/** Four columns with three holes each: the digits of the octal number, from left to right. */
const columns = [
  { name: "Special", holes: [{ bit: SETUID, label: "setuid" }, { bit: SETGID, label: "setgid" }, { bit: STICKY, label: "sticky" }] },
  { name: "Owner (u)", holes: [{ bit: 0o400, label: "Read" }, { bit: 0o200, label: "Write" }, { bit: 0o100, label: "Execute" }] },
  { name: "Group (g)", holes: [{ bit: 0o40, label: "Read" }, { bit: 0o20, label: "Write" }, { bit: 0o10, label: "Execute" }] },
  { name: "Others (o)", holes: [{ bit: 0o4, label: "Read" }, { bit: 0o2, label: "Write" }, { bit: 0o1, label: "Execute" }] },
];

export default function Chmod() {
  const lang = useLocale();
  const { state, set } = useTool("chmod");
  const { result, error } = useMemo(() => attempt(() => (state.text.trim() ? parseMode(state.text) : null)), [state.text]);
  // While something is half typed the card keeps the last mode that could be read.
  const [last, setLast] = useState(0o755);
  if (result !== null && result !== last) setLast(result);
  const mode = result ?? last;
  const octal = toOctal(mode);
  const digits = toOctal(mode, true);
  const info = describeMode(mode, lang === "en" ? undefined : (rights) => new Intl.ListFormat(lang).format(rights.map((right) => t(right[0].toUpperCase() + right.slice(1)))));
  const target = state.file.trim() ? shellPath(state.file) : "file";
  const command = `chmod ${octal} ${target}`;
  return (
    <Panes>
      <Line wide={false} label="Mode" value={state.text} placeholder="755, rwxr-xr-x or u=rwx,go=rx" error={error ? errorText(error) : null} onChange={(text) => set({ text })}>
        <table className={own.rights}>
          <thead>
            <tr>
              {columns.map(({ name }, index) => (
                <th key={name} scope="col">
                  <b translate="no">{digits[index]}</b>
                  {t(name)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[4, 2, 1].map((worth, row) => (
              <tr key={worth}>
                {columns.map(({ name, holes }) => {
                  const { bit, label } = holes[row];
                  return (
                    <td key={name}>
                      <label>
                        <input type="checkbox" checked={(mode & bit) !== 0} aria-label={`${t(name)}: ${t(label)}`} onChange={(event) => set({ text: toOctal(event.target.checked ? mode | bit : mode & ~bit) }, `bit${bit}`)} />
                        <i aria-hidden="true" />
                        <span>{t(label)}</span>
                      </label>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Line>
      <Pane label="Command" actions={<ResultActions text={command} />}>
        <div className={own.command}>
          <output data-value="" dir="ltr">
            {command}
          </output>
          <Field print label="File or folder" value={state.file} placeholder="punch.sh" onChange={(event) => set({ file: event.target.value })} />
        </div>
        {info.warnings.map((warning) => (
          <Remark key={warning} level="warn">
            {t(warning)}
          </Remark>
        ))}
        <dl className={own.who}>
          {info.lines.map(({ who, text }) => (
            <div key={who}>
              <dt>{t(who)}</dt>
              <dd>{t(text)}</dd>
            </div>
          ))}
        </dl>
        {info.special.map((line) => (
          <Remark key={line}>{t(line)}</Remark>
        ))}
      </Pane>
      <Pane label="Modes that are often used">
        <ul className={own.modes}>
          {COMMON_MODES.map(({ mode: one, label }) => (
            <li key={one}>
              <button type="button" aria-pressed={one === mode} onClick={() => set({ text: toOctal(one) }, `mode${one}`)}>
                <b translate="no">{toOctal(one)}</b>
                <span>{t(label)}</span>
              </button>
            </li>
          ))}
        </ul>
      </Pane>
      <Pane label="Written in other ways">
        <Facts
          facts={[
            { label: "Octal", value: octal },
            { label: "Symbolic", value: toSymbolic(mode), hint: t("As shown by ls -l, after the file type character.") },
            { label: "Symbolic command", value: `chmod ${toClauses(mode)} ${target}`, hint: t("Does the same as the number.") },
            { label: "Recursive", value: `chmod -R ${octal} ${target}`, hint: t("Applies to a directory and everything inside it.") },
            {
              label: "umask",
              value: info.umask,
              hint: mode & SPECIAL ? t("No umask gives the special bits. This one gives the rest.") : t("The umask that gives new directories this mode (and new files the same without execute)."),
            },
          ]}
        />
        {mode & (SETUID | SETGID) ? null : <Remark>{t("On most Linux systems a directory keeps the setuid and setgid bits it already has. {command} clears them.", { command: `chmod 0${digits} ${target}` })}</Remark>}
      </Pane>
    </Panes>
  );
}
