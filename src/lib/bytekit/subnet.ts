import { InputError } from "./input-error";
import { type Say, say } from "./say";
// IPv4 and IPv6 blocks. Addresses are whole numbers (BigInt), so both kinds use the same arithmetic.

export class SubnetError extends InputError {}

export type Address = { version: 4 | 6; value: bigint };
export type Block = Address & {
  prefix: number;
  /** True when no prefix was typed and one single address is meant. */
  single: boolean;
};

const bitsOf = (version: 4 | 6) => (version === 4 ? 32 : 128);

function readV4(text: string): bigint {
  const parts = text.split(".");
  if (parts.length !== 4 || parts.some((part) => !/^\d+$/.test(part))) throw new SubnetError("An IPv4 address has four numbers with dots between them, such as 192.168.1.10.");
  return parts.reduce((sum, part) => {
    // Some programs read 010 as eight, others as ten. Neither guess belongs into a firewall rule.
    if (part.length > 1 && part.startsWith("0")) throw new SubnetError("“{part}” starts with a zero. Some programs read that as an octal number, so write it without.", { part });
    if (Number(part) > 255) throw new SubnetError("“{part}” is too large. Each number of an IPv4 address goes up to 255.", { part });
    return sum * 256n + BigInt(part);
  }, 0n);
}

function readV6(text: string): bigint {
  let source = text.toLowerCase();
  const tail = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(source);
  if (tail) {
    const v4 = readV4(tail[2]);
    source = `${tail[1]}${(v4 >> 16n).toString(16)}:${(v4 & 0xffffn).toString(16)}`;
  }
  const halves = source.split("::");
  if (halves.length > 2) throw new SubnetError("“::” may only appear once in an IPv6 address.");
  const groups = (half: string) => (half === "" ? [] : half.split(":"));
  const [left, right] = [groups(halves[0]), groups(halves[1] ?? "")];
  for (const group of [...left, ...right]) if (!/^[0-9a-f]{1,4}$/.test(group)) throw new SubnetError("“{part}” is not a group of an IPv6 address. Each one has one to four hex digits.", { part: group });
  const given = left.length + right.length;
  if (halves.length === 1 ? given !== 8 : given > 7) throw new SubnetError("An IPv6 address has eight groups. This has {count}.", { count: given });
  const all = halves.length === 1 ? left : [...left, ...Array.from({ length: 8 - given }, () => "0"), ...right];
  return all.reduce((sum, group) => (sum << 16n) | BigInt(`0x${group}`), 0n);
}

export function readAddress(text: string): Address {
  const clean = text.trim().replace(/^\[(.*)\]$/, "$1").replace(/%[\w.-]+$/, "");
  if (clean === "") throw new SubnetError("Enter an address, such as 10.20.0.0/16.");
  return clean.includes(":") ? { version: 6, value: readV6(clean) } : { version: 4, value: readV4(clean) };
}

const ones = (count: number) => (1n << BigInt(count)) - 1n;

export const maskOf = (version: 4 | 6, prefix: number): bigint => ones(prefix) << BigInt(bitsOf(version) - prefix);

/** The length of a netmask such as 255.255.255.0 or of a wildcard such as 0.0.0.255. Null when its ones are not in one piece. */
export function prefixOfMask(value: bigint): number | null {
  for (let prefix = 0; prefix <= 32; prefix += 1) if (value === maskOf(4, prefix)) return prefix;
  for (let prefix = 0; prefix <= 32; prefix += 1) if (value === ones(32 - prefix)) return prefix;
  return null;
}

/** 255.255.255.0 on its own is hardly ever the address of a machine: what it stands for as a netmask. */
export function asNetmask({ version, value, prefix }: Block): Say | null {
  const length = version === 4 && prefix === 32 && value >> 24n === 255n ? (prefixOfMask(value) ?? 32) : 32;
  return length === 32 ? null : say("As a netmask this is /{prefix}, a block of {count} addresses.", { prefix: length, count: 2 ** (32 - length) });
}

/** Reads "10.1.2.3/24", "10.1.2.3 255.255.255.0", "2001:db8::/32" or a bare address. */
export function readBlock(input: string): Block {
  const text = input.trim();
  const at = text.search(/[\s/]/);
  const tail = at < 1 ? "" : text.slice(at).replace(/^\s*\/?\s*/, "");
  const both = tail !== "" && !/\s/.test(tail);
  const address = readAddress(both ? text.slice(0, at) : text);
  const bits = bitsOf(address.version);
  if (!both) return { ...address, prefix: bits, single: true };
  if (/^\d+$/.test(tail)) {
    const prefix = Number(tail);
    if (prefix > bits) throw new SubnetError("The number after the slash goes up to {count} here.", { count: bits });
    return { ...address, prefix, single: false };
  }
  if (address.version === 6) throw new SubnetError("After the slash a number is expected, such as /64.");
  const prefix = prefixOfMask(readV4(tail));
  if (prefix === null) throw new SubnetError("“{part}” is not a netmask: its ones have to come first, without gaps.", { part: tail });
  return { ...address, prefix, single: false };
}

/** An address as text. IPv6 in the short form of RFC 5952: no leading zeros, the longest run of zeros as "::". */
export function writeAddress(value: bigint, version: 4 | 6): string {
  if (version === 4) return [24n, 16n, 8n, 0n].map((shift) => ((value >> shift) & 255n).toString()).join(".");
  const groups = groupsOf(value);
  if (value >> 32n === 0xffffn) return `::ffff:${writeAddress(value & 0xffffffffn, 4)}`;
  let best = { at: -1, length: 1 };
  for (let at = 0; at < 8; at += 1) {
    let length = 0;
    while (at + length < 8 && groups[at + length] === 0n) length += 1;
    if (length > best.length) best = { at, length };
  }
  const hex = groups.map((group) => group.toString(16));
  if (best.at < 0) return hex.join(":");
  return `${hex.slice(0, best.at).join(":")}::${hex.slice(best.at + best.length).join(":")}`;
}

const groupsOf = (value: bigint): bigint[] => Array.from({ length: 8 }, (_, index) => (value >> BigInt(112 - 16 * index)) & 0xffffn);

/** All eight groups with all their zeros. */
export const writeFull = (value: bigint): string =>
  groupsOf(value)
    .map((group) => group.toString(16).padStart(4, "0"))
    .join(":");

export type Special = { name: string; source: string };

const special: [cidr: string, name: string, source: string][] = [
  ["0.0.0.0/8", "This network", "RFC 791"],
  ["10.0.0.0/8", "Private network", "RFC 1918"],
  ["100.64.0.0/10", "Shared by providers (carrier-grade NAT)", "RFC 6598"],
  ["127.0.0.0/8", "Loopback, this machine itself", "RFC 1122"],
  ["169.254.0.0/16", "Link-local, given out without a server", "RFC 3927"],
  ["172.16.0.0/12", "Private network", "RFC 1918"],
  ["192.0.2.0/24", "For documentation", "RFC 5737"],
  ["192.88.99.0/24", "Old 6to4 relays", "RFC 7526"],
  ["192.168.0.0/16", "Private network", "RFC 1918"],
  ["198.18.0.0/15", "For speed tests between networks", "RFC 2544"],
  ["198.51.100.0/24", "For documentation", "RFC 5737"],
  ["203.0.113.0/24", "For documentation", "RFC 5737"],
  ["224.0.0.0/4", "Multicast", "RFC 5771"],
  ["255.255.255.255/32", "Broadcast to everyone on this link", "RFC 919"],
  ["240.0.0.0/4", "Reserved", "RFC 1112"],
  ["::/128", "No address yet", "RFC 4291"],
  ["::1/128", "Loopback, this machine itself", "RFC 4291"],
  ["::ffff:0:0/96", "IPv4 address written as IPv6", "RFC 4291"],
  ["64:ff9b::/96", "IPv4 behind a translator (NAT64)", "RFC 6052"],
  ["2001:db8::/32", "For documentation", "RFC 3849"],
  ["3fff::/20", "For documentation", "RFC 9637"],
  ["2002::/16", "IPv6 through IPv4 (6to4)", "RFC 3056"],
  ["fc00::/7", "Private network (unique local)", "RFC 4193"],
  ["fe80::/10", "Link-local", "RFC 4291"],
  ["ff00::/8", "Multicast", "RFC 4291"],
  ["2000::/3", "Public address", "RFC 4291"],
];

const holds = (block: Address & { prefix: number }, other: Address): boolean => block.version === other.version && (block.value & maskOf(block.version, block.prefix)) === (other.value & maskOf(block.version, block.prefix));

const known = special.map(([cidr, name, source]) => ({ block: readBlock(cidr), name, source }));

/** What the whole block is set aside for. Public IPv4 space has no entry of its own. */
export function purposeOf(block: Block): Special {
  const found = known.find((one) => one.block.prefix <= block.prefix && holds(one.block, block));
  if (found) return { name: found.name, source: found.source };
  // A large block may contain special ranges without being one.
  if (known.some((one) => one.block.version === block.version && one.block.prefix > block.prefix && holds(block, one.block))) return { name: "Public and special ranges mixed", source: "" };
  return block.version === 4 ? { name: "Public address", source: "RFC 791" } : { name: "Not given out", source: "RFC 4291" };
}

export type SubnetFacts = {
  block: Block;
  /** The block as it should be written: with its first address. */
  cidr: string;
  /** The typed address is not the first one of the block. */
  moved: boolean;
  network: string;
  last: string;
  /** Only ordinary IPv4 blocks have one. */
  broadcast: string | null;
  mask: string;
  /** The mask the other way round, as access lists want it. IPv4 only. */
  wildcard: string | null;
  firstHost: string;
  lastHost: string;
  /** Addresses in the block, and how many of them machines can have. */
  size: bigint;
  hosts: bigint;
  purpose: Special;
  /** The name for reverse lookups of the typed address. */
  reverse: string;
  number: string;
};

export function describeBlock(block: Block): SubnetFacts {
  const { version, value, prefix } = block;
  const bits = bitsOf(version);
  const mask = maskOf(version, prefix);
  const first = value & mask;
  const last = first | ones(bits - prefix);
  const size = 1n << BigInt(bits - prefix);
  const ordinary = version === 4 && prefix <= 30;
  const write = (one: bigint) => writeAddress(one, version);
  const nibbles = value.toString(16).padStart(32, "0");
  return {
    block,
    cidr: `${write(first)}/${prefix}`,
    moved: first !== value,
    network: write(first),
    last: write(last),
    broadcast: ordinary ? write(last) : null,
    mask: version === 4 ? write(mask) : `/${prefix}`,
    wildcard: version === 4 ? write(ones(32 - prefix)) : null,
    firstHost: write(ordinary ? first + 1n : first),
    lastHost: write(ordinary ? last - 1n : last),
    size,
    hosts: ordinary ? size - 2n : size,
    purpose: purposeOf(block),
    reverse: version === 4 ? `${write(value).split(".").reverse().join(".")}.in-addr.arpa` : `${[...nibbles].reverse().join(".")}.ip6.arpa`,
    number: value.toString(),
  };
}

/** Cuts a block into equal smaller ones. Only the first `limit` are written out. */
export function splitBlock(block: Block, prefix: number, limit = 256): { total: bigint; blocks: string[] } {
  const bits = bitsOf(block.version);
  if (!Number.isInteger(prefix) || prefix < block.prefix || prefix > bits) throw new SubnetError("Choose a number from {from} to {to}.", { from: block.prefix, to: bits });
  const total = 1n << BigInt(prefix - block.prefix);
  const step = 1n << BigInt(bits - prefix);
  const first = block.value & maskOf(block.version, block.prefix);
  const count = total < BigInt(limit) ? Number(total) : limit;
  return { total, blocks: Array.from({ length: count }, (_, index) => `${writeAddress(first + step * BigInt(index), block.version)}/${prefix}`) };
}

/** Whether an address or a smaller block lies in the block. */
export function contains(block: Block, other: Block): boolean {
  return block.version === other.version && other.prefix >= block.prefix && holds(block, other);
}
