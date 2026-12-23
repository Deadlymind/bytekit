import { describe, expect, it } from "vitest";
import { asNetmask, contains, describeBlock, readAddress, readBlock, splitBlock, writeAddress, writeFull } from "./subnet";

const facts = (text: string) => describeBlock(readBlock(text));

describe("IPv4 blocks", () => {
  // Worked out by hand and with ipcalc's well-known examples.
  it("finds network, range and size", () => {
    expect(facts("192.168.1.77/26")).toMatchObject({
      cidr: "192.168.1.64/26",
      moved: true,
      network: "192.168.1.64",
      broadcast: "192.168.1.127",
      mask: "255.255.255.192",
      wildcard: "0.0.0.63",
      firstHost: "192.168.1.65",
      lastHost: "192.168.1.126",
      size: 64n,
      hosts: 62n,
      reverse: "77.1.168.192.in-addr.arpa",
      number: "3232235853",
    });
    expect(facts("10.20.30.40/22")).toMatchObject({ cidr: "10.20.28.0/22", broadcast: "10.20.31.255", hosts: 1022n });
    expect(facts("0.0.0.0/0")).toMatchObject({ last: "255.255.255.255", size: 4294967296n, hosts: 4294967294n, mask: "0.0.0.0" });
  });

  it("treats the two smallest blocks as they are used", () => {
    expect(facts("10.0.0.5/31")).toMatchObject({ firstHost: "10.0.0.4", lastHost: "10.0.0.5", hosts: 2n, broadcast: null });
    expect(facts("10.0.0.5/32")).toMatchObject({ firstHost: "10.0.0.5", lastHost: "10.0.0.5", hosts: 1n, moved: false });
    expect(facts("10.0.0.5")).toMatchObject({ cidr: "10.0.0.5/32", hosts: 1n });
    expect(facts("10.0.0.0/30")).toMatchObject({ hosts: 2n, broadcast: "10.0.0.3" });
  });

  it("reads netmasks and wildcards", () => {
    expect(readBlock("172.16.5.4 255.255.240.0").prefix).toBe(20);
    expect(readBlock("172.16.5.4/255.255.240.0").prefix).toBe(20);
    expect(readBlock("172.16.5.4 0.0.15.255").prefix).toBe(20);
    expect(() => readBlock("172.16.5.4 255.0.255.0")).toThrow("not a netmask");
  });

  it("knows a netmask on its own", () => {
    const mask = (text: string) => asNetmask(readBlock(text))?.values;
    expect(mask("255.255.255.0")).toEqual({ prefix: 24, count: 256 });
    expect(mask("255.255.240.0")).toEqual({ prefix: 20, count: 4096 });
    expect(mask("255.0.0.0")).toEqual({ prefix: 8, count: 16777216 });
    // The address of everybody, a gap in the ones, a machine, a block
    for (const text of ["255.255.255.255", "255.0.255.0", "192.168.1.10", "255.255.255.0/24", "ff00::"]) expect(mask(text), text).toBeUndefined();
  });

  it.each([
    ["10.0.0", "four numbers"],
    ["10.0.0.256", "too large"],
    ["10.0.0.010", "starts with a zero"],
    ["10.0.0.0/33", "goes up to 32"],
    ["", "Enter an address"],
    ["10.0.0.0/", "four numbers"],
    ["ten.0.0.1", "four numbers"],
  ])("refuses %s", (text, reason) => {
    expect(() => readBlock(text)).toThrow(reason);
  });
});

describe("IPv6 blocks", () => {
  it("writes addresses in the short form of RFC 5952", () => {
    const short = (text: string) => {
      const { value } = readAddress(text);
      return writeAddress(value, 6);
    };
    expect(short("2001:0DB8:0000:0000:0000:0000:0000:0001")).toBe("2001:db8::1");
    expect(short("2001:db8:0:0:1:0:0:1")).toBe("2001:db8::1:0:0:1");
    expect(short("2001:db8:0:1:1:1:1:1")).toBe("2001:db8:0:1:1:1:1:1");
    expect(short("::")).toBe("::");
    expect(short("1::")).toBe("1::");
    expect(short("::ffff:192.0.2.1")).toBe("::ffff:192.0.2.1");
    expect(writeFull(readAddress("2001:db8::ff00:42:8329").value)).toBe("2001:0db8:0000:0000:0000:ff00:0042:8329");
  });

  it("finds the range of a /48 and a /64", () => {
    expect(facts("2001:db8:1234::1/48")).toMatchObject({ cidr: "2001:db8:1234::/48", last: "2001:db8:1234:ffff:ffff:ffff:ffff:ffff", size: 2n ** 80n, broadcast: null, wildcard: null });
    expect(facts("fe80::1%eth0/64".replace("%eth0", ""))).toMatchObject({ size: 2n ** 64n, hosts: 2n ** 64n });
    expect(facts("2001:db8::1").reverse).toBe("1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa");
  });

  it.each([
    ["1::2::3", "only appear once"],
    ["1:2:3", "eight groups"],
    ["1:2:3:4:5:6:7:8:9", "eight groups"],
    ["12345::", "one to four hex digits"],
    ["2001:db8::/129", "goes up to 128"],
  ])("refuses %s", (text, reason) => {
    expect(() => readBlock(text)).toThrow(reason);
  });
});

describe("what a block is for", () => {
  it.each([
    ["10.1.2.3/24", "Private network"],
    ["172.31.0.0/16", "Private network"],
    ["172.32.0.0/16", "Public address"],
    ["100.64.0.0/16", "Shared by providers (carrier-grade NAT)"],
    ["127.0.0.1", "Loopback, this machine itself"],
    ["8.8.8.0/24", "Public address"],
    ["203.0.113.9", "For documentation"],
    ["0.0.0.0/0", "Public and special ranges mixed"],
    ["172.0.0.0/8", "Public and special ranges mixed"],
    ["fd12:3456::/32", "Private network (unique local)"],
    ["2a00::/16", "Public address"],
    ["::1", "Loopback, this machine itself"],
    ["255.255.255.255", "Broadcast to everyone on this link"],
  ])("%s: %s", (text, name) => {
    expect(facts(text).purpose.name).toBe(name);
  });
});

describe("splitting and checking", () => {
  it("cuts a block into smaller ones", () => {
    expect(splitBlock(readBlock("10.0.0.99/24"), 26)).toEqual({ total: 4n, blocks: ["10.0.0.0/26", "10.0.0.64/26", "10.0.0.128/26", "10.0.0.192/26"] });
    const many = splitBlock(readBlock("2001:db8::/32"), 64, 3);
    expect(many.total).toBe(2n ** 32n);
    expect(many.blocks).toEqual(["2001:db8::/64", "2001:db8:0:1::/64", "2001:db8:0:2::/64"]);
    expect(() => splitBlock(readBlock("10.0.0.0/24"), 23)).toThrow("from 24 to 32");
  });

  it("knows what lies inside", () => {
    const block = readBlock("10.20.28.0/22");
    expect(contains(block, readBlock("10.20.31.255"))).toBe(true);
    expect(contains(block, readBlock("10.20.32.0"))).toBe(false);
    expect(contains(block, readBlock("10.20.0.0/16"))).toBe(false);
    expect(contains(block, readBlock("::1"))).toBe(false);
  });
});
