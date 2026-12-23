import { InputError } from "./input-error";
// Reads DER, the byte format of certificates and keys: every value says what it is and how long it is.

export class DerError extends InputError {}

export type DerNode = {
  /** The first byte: class, whether it holds other values, and the number of the type. */
  tag: number;
  /** The value without its header, and the whole thing with it. */
  content: Uint8Array;
  raw: Uint8Array;
};

export const TAG = { boolean: 1, integer: 2, bits: 3, bytes: 4, nothing: 5, oid: 6, utf8: 12, printable: 19, teletex: 20, ia5: 22, utcTime: 23, time: 24, universal: 28, bmp: 30, sequence: 0x30, set: 0x31 } as const;

/** Reads one value at `at`. */
export function readNode(bytes: Uint8Array, at = 0): DerNode {
  const broken = () => new DerError("The data breaks off or is damaged at byte {position}.", { position: at + 1 });
  if (at + 2 > bytes.length) throw broken();
  const tag = bytes[at];
  if ((tag & 31) === 31) throw broken();
  let length = bytes[at + 1];
  let start = at + 2;
  if (length === 128) throw broken();
  if (length > 128) {
    const size = length & 127;
    if (size > 4 || start + size > bytes.length) throw broken();
    length = 0;
    for (let index = 0; index < size; index += 1) length = length * 256 + bytes[start + index];
    start += size;
  }
  if (start + length > bytes.length) throw broken();
  return { tag, content: bytes.subarray(start, start + length), raw: bytes.subarray(at, start + length) };
}

/** The values inside a sequence, a set or a tagged value. */
export function children(node: DerNode): DerNode[] {
  const found: DerNode[] = [];
  for (let at = 0; at < node.content.length; ) {
    const next = readNode(node.content, at);
    found.push(next);
    at += next.raw.length;
  }
  return found;
}

export function expectTag(node: DerNode | undefined, tag: number): DerNode {
  if (!node || node.tag !== tag) throw new DerError("This does not have the structure of a certificate or a key.");
  return node;
}

export const isContext = (node: DerNode | undefined, number: number): boolean => node !== undefined && (node.tag & 0xc0) === 0x80 && (node.tag & 31) === number;

export function oidText({ content }: Pick<DerNode, "content">): string {
  const parts: bigint[] = [];
  let value = 0n;
  for (const byte of content) {
    value = (value << 7n) | BigInt(byte & 127);
    if (byte < 128) {
      parts.push(value);
      value = 0n;
    }
  }
  if (!parts.length) return "";
  const [first, ...rest] = parts;
  const root = first < 40n ? 0n : first < 80n ? 1n : 2n;
  return [root, first - root * 40n, ...rest].join(".");
}

const decode = (label: string, bytes: Uint8Array) => new TextDecoder(label).decode(bytes);

/** Any of the text types, or null for something else. */
export function textOf(node: DerNode): string | null {
  switch (node.tag) {
    case TAG.utf8:
      return decode("utf-8", node.content);
    case TAG.printable:
    case TAG.ia5:
    case 18:
    case 26:
      return decode("latin1", node.content);
    case TAG.teletex:
      return decode("latin1", node.content);
    case TAG.bmp:
      return decode("utf-16be", node.content);
    case TAG.universal: {
      const view = new DataView(node.content.buffer, node.content.byteOffset, node.content.length);
      let text = "";
      for (let at = 0; at + 4 <= node.content.length; at += 4) text += String.fromCodePoint(Math.min(view.getUint32(at), 0x10ffff));
      return text;
    }
    default:
      return null;
  }
}

/** A point in time. Years with two digits belong to 1950 to 2049. */
export function timeOf(node: DerNode): number {
  const text = decode("latin1", node.content);
  const found = (node.tag === TAG.utcTime ? /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?(Z|[+-]\d{4})$/ : /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?(?:\.\d+)?(Z|[+-]\d{4})?$/).exec(text);
  if (!found) throw new DerError("“{date}” is not a date as certificates write it.", { date: text.slice(0, 20) });
  const [, years, month, day, hour, minute, second = "0", zone = "Z"] = found;
  const year = node.tag === TAG.utcTime ? Number(years) + (Number(years) < 50 ? 2000 : 1900) : Number(years);
  const date = new Date(0);
  date.setUTCFullYear(year, Number(month) - 1, Number(day));
  date.setUTCHours(Number(hour), Number(minute), Number(second));
  const shift = zone === "Z" ? 0 : (zone.startsWith("-") ? -1 : 1) * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(3)));
  return date.getTime() - shift * 60_000;
}

/** A whole number without its sign byte. */
export function numberBytes({ content }: Pick<DerNode, "content">): Uint8Array {
  let at = 0;
  while (at < content.length - 1 && content[at] === 0) at += 1;
  return content.subarray(at);
}

export function bitCount(bytes: Uint8Array): number {
  const start = bytes.findIndex((byte) => byte !== 0);
  return start < 0 ? 0 : (bytes.length - start - 1) * 8 + (32 - Math.clz32(bytes[start]));
}
