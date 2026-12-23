import { describe, expect, it } from "vitest";
import { formatJson, JsonError, readJson } from "./json";

const fault = (source: string): JsonError => {
  try {
    readJson(source);
  } catch (error) {
    if (error instanceof JsonError) return error;
  }
  throw new Error(`no fault found in ${source}`);
};

describe("the JSON formatter", () => {
  it("keeps every digit and every letter of a value", () => {
    const source = '{"id":12345678901234567890,"price":1.10,"tiny":1e-7,"big":1E400,"name":"\\u00e9\\/x"}';
    expect(formatJson(source, { indent: "none", sort: false })).toBe(source);
    expect(formatJson(source, { indent: "2", sort: false })).toBe(
      '{\n  "id": 12345678901234567890,\n  "price": 1.10,\n  "tiny": 1e-7,\n  "big": 1E400,\n  "name": "\\u00e9\\/x"\n}',
    );
  });

  it("writes the same as JSON.stringify for what a program can hold", () => {
    const value = { a: [1, 2, { b: null, c: [] }], d: {}, e: "x\ny", f: [[true], false] };
    for (const indent of [2, 4] as const) expect(formatJson(JSON.stringify(value), { indent: `${indent}`, sort: false })).toBe(JSON.stringify(value, null, indent));
    expect(formatJson(JSON.stringify(value, null, 3), { indent: "none", sort: false })).toBe(JSON.stringify(value));
    expect(formatJson(JSON.stringify(value), { indent: "tab", sort: false })).toBe(JSON.stringify(value, null, "\t"));
  });

  it("sorts keys on every level and leaves lists alone", () => {
    expect(formatJson('{"b":1,"a":{"d":[3,1],"c":2}}', { indent: "none", sort: true })).toBe('{"a":{"c":2,"d":[3,1]},"b":1}');
  });

  it("counts what is there and names keys that come twice", () => {
    expect(readJson('{"a":1,"b":[1,2,{"a":3}],"a":4}').facts).toEqual({ kind: "object", size: 3, values: 5, depth: 3, repeated: ["a"] });
    expect(readJson("[[1]]").facts.depth).toBe(2);
    expect(readJson("7").facts.depth).toBe(0);
    // The same key in two different objects is fine.
    expect(readJson('[{"a":1},{"a":2}]').facts.repeated).toEqual([]);
  });

  it.each([
    ['{"a": 1,}', "There is a comma, but no value after it.", 1, 9],
    ["[1, 2,]", "There is a comma, but no value after it.", 1, 7],
    ['{\n  "a": 1\n  "b": 2\n}', "“\"” cannot stand here. A comma or a closing } is expected.", 3, 3],
    ["{'a': 1}", "Texts need double quotes in JSON, not single ones.", 1, 2],
    ["{a: 1}", "A key in double quotes is expected here.", 1, 2],
    ['{"a" 1}', 'A colon is expected after the key "a".', 1, 6],
    ['["one]', 'This text is never closed. A " is missing.', 1, 2],
    ['{"a": 01}', "A number cannot start with an extra 0.", 1, 7],
    ['{"a": 1.}', "This is not a number as JSON writes them.", 1, 7],
    ['{"a": 0x1F}', "This is not a number as JSON writes them.", 1, 7],
    ['{"a": undefined}', "“undefined” is not a JSON value. JSON writes null.", 1, 7],
    ['{"a": True}', "“True” is not a JSON value. JSON writes true.", 1, 7],
    ['{"a": NaN}', "“NaN” is not a JSON value. JSON writes null.", 1, 7],
    ['{"a": deck}', "“deck” is not a JSON value. A text needs double quotes.", 1, 7],
    ['{"a": "\\x"}', "“\\x” is not an escape that JSON knows.", 1, 8],
    ['{"a": 1 // one\n}', "JSON has no comments. Remove this one.", 1, 9],
    ['{"a": 1} {"b": 2}', "The JSON is complete here, but more text follows.", 1, 10],
    ['{"a": [1, 2}', "“}” cannot stand here. A comma or a closing ] is expected.", 1, 12],
    ['{"a": {"b": 1}', "This { is never closed.", 1, 1],
    ["", "There is nothing here yet. Paste some JSON.", 1, 1],
  ])("says what is wrong with %s", (source, message, line, column) => {
    const error = fault(source);
    expect(error.message).toBe(message);
    expect([error.line, error.column]).toEqual([line, column]);
  });

  it("agrees with the browser about what is valid", () => {
    const samples = ["1", '"a"', "null", "[]", "{}", " [1 , 2 ] ", '{"a":-0.5e+3}', "[1 2]", "+1", ".5", "0x10", "1_000", "NaN", "tru", '"\t"', '{"a":}', "[,1]", "-", "1e", '"\\u12"', "\u00a01"];
    for (const sample of samples) {
      let valid = true;
      try {
        JSON.parse(sample);
      } catch {
        valid = false;
      }
      let ours = true;
      try {
        readJson(sample);
      } catch {
        ours = false;
      }
      expect(ours, JSON.stringify(sample)).toBe(valid);
    }
  });

  it("stops with a message where the nesting gets out of hand", () => {
    expect(() => readJson("[".repeat(5000) + "]".repeat(5000))).toThrow(/levels deep/);
    expect(readJson("[".repeat(1000) + "]".repeat(1000)).facts.depth).toBe(1000);
  });
});
