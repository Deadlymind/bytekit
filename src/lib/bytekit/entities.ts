/** HTML entity encoding and decoding. */

// HTML 4 Latin-1 names, in code point order from U+00A0 to U+00FF.
const LATIN1 =
  "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest " +
  "Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig " +
  "agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml";

// Greek capitals from U+0391 (U+03A2 is unassigned) and small letters from U+03B1.
const GREEK_UPPER = "Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho - Sigma Tau Upsilon Phi Chi Psi Omega";
const GREEK_LOWER = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigmaf sigma tau upsilon phi chi psi omega";

// Everything else as name=codepoint. The first name listed for a code point is the one used when encoding.
const OTHERS =
  "quot=34 amp=38 apos=39 lt=60 gt=62 " +
  "OElig=338 oelig=339 Scaron=352 scaron=353 Yuml=376 fnof=402 circ=710 tilde=732 thetasym=977 upsih=978 piv=982 " +
  "ensp=8194 emsp=8195 thinsp=8201 zwnj=8204 zwj=8205 lrm=8206 rlm=8207 ndash=8211 mdash=8212 lsquo=8216 rsquo=8217 sbquo=8218 ldquo=8220 rdquo=8221 bdquo=8222 " +
  "dagger=8224 Dagger=8225 bull=8226 hellip=8230 permil=8240 prime=8242 Prime=8243 lsaquo=8249 rsaquo=8250 oline=8254 frasl=8260 euro=8364 image=8465 weierp=8472 real=8476 trade=8482 alefsym=8501 " +
  "larr=8592 uarr=8593 rarr=8594 darr=8595 harr=8596 crarr=8629 lArr=8656 uArr=8657 rArr=8658 dArr=8659 hArr=8660 " +
  "forall=8704 part=8706 exist=8707 empty=8709 nabla=8711 isin=8712 notin=8713 ni=8715 prod=8719 sum=8721 minus=8722 lowast=8727 radic=8730 prop=8733 infin=8734 ang=8736 " +
  "and=8743 or=8744 cap=8745 cup=8746 int=8747 there4=8756 sim=8764 cong=8773 asymp=8776 ne=8800 equiv=8801 le=8804 ge=8805 sub=8834 sup=8835 nsub=8836 sube=8838 supe=8839 " +
  "oplus=8853 otimes=8855 perp=8869 sdot=8901 lceil=8968 rceil=8969 lfloor=8970 rfloor=8971 lang=10216 rang=10217 loz=9674 spades=9824 clubs=9827 hearts=9829 diams=9830 " +
  // A selection of HTML5 additions that turn up in real pages.
  "Tab=9 NewLine=10 excl=33 num=35 dollar=36 percnt=37 lpar=40 rpar=41 ast=42 plus=43 comma=44 period=46 sol=47 colon=58 semi=59 equals=61 quest=63 commat=64 " +
  "lbrack=91 lsqb=91 bsol=92 rbrack=93 rsqb=93 Hat=94 lowbar=95 grave=96 lbrace=123 lcub=123 verbar=124 vert=124 rbrace=125 rcub=125 " +
  "half=189 hyphen=8208 dash=8208 numsp=8199 puncsp=8200 hairsp=8202 ZeroWidthSpace=8203 NoBreak=8288 nldr=8229 mldr=8230 " +
  "frac13=8531 frac23=8532 frac15=8533 frac25=8534 frac35=8535 frac45=8536 frac16=8537 frac56=8538 frac18=8539 frac38=8540 frac58=8541 frac78=8542 " +
  "incare=8453 hbar=8463 planck=8463 ell=8467 numero=8470 copysr=8471 ohm=937 angst=197 " +
  "varr=8597 nwarr=8598 nearr=8599 searr=8600 swarr=8601 map=8614 larrhk=8617 rarrhk=8618 vArr=8661 " +
  "star=9734 starf=9733 phone=9742 female=9792 male=9794 flat=9837 natural=9838 sharp=9839 check=10003 checkmark=10003 cross=10007 malt=10016 sext=10038 " +
  "approx=8776 nequiv=8802 leq=8804 geq=8805 ll=8810 gg=8811 pm=177 mp=8723 times=215 div=247 deg=176 micro=181 middot=183 centerdot=183 rightarrow=8594 leftarrow=8592 Rightarrow=8658 Leftarrow=8656";

const NAME_TO_CODE = new Map<string, number>();
const CODE_TO_NAME = new Map<number, string>();

function register(name: string, code: number) {
  if (!NAME_TO_CODE.has(name)) NAME_TO_CODE.set(name, code);
  if (!CODE_TO_NAME.has(code)) CODE_TO_NAME.set(code, name);
}

LATIN1.split(" ").forEach((name, i) => register(name, 160 + i));
GREEK_UPPER.split(" ").forEach((name, i) => name !== "-" && register(name, 913 + i));
GREEK_LOWER.split(" ").forEach((name, i) => register(name, 945 + i));
OTHERS.split(" ").forEach((pair) => {
  const [name, code] = pair.split("=");
  register(name, Number(code));
});

export const KNOWN_ENTITY_COUNT = NAME_TO_CODE.size;

/** Numeric references in the C1 range are read as Windows-1252, as the HTML standard requires. */
const WINDOWS_1252: Record<number, number> = {
  0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x0192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021, 0x88: 0x02c6, 0x89: 0x2030, 0x8a: 0x0160,
  0x8b: 0x2039, 0x8c: 0x0152, 0x8e: 0x017d, 0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014,
  0x98: 0x02dc, 0x99: 0x2122, 0x9a: 0x0161, 0x9b: 0x203a, 0x9c: 0x0153, 0x9e: 0x017e, 0x9f: 0x0178,
};

export type EntityScope = "minimal" | "non-ascii" | "all";

export interface EntityEncodeOptions {
  /**
   * - `minimal`: only the five characters that are special in HTML (`& < > " '`).
   * - `non-ascii`: those plus every character outside printable ASCII.
   * - `all`: every character.
   */
  scope?: EntityScope;
  /** Use names such as `&copy;` where one exists. Otherwise always numeric. */
  named?: boolean;
  /** Write numeric references in hex (`&#xA9;`) instead of decimal (`&#169;`). */
  hex?: boolean;
}

function reference(code: number, named: boolean, hex: boolean): string {
  if (named) {
    const name = CODE_TO_NAME.get(code);
    if (name) return `&${name};`;
  }
  return hex ? `&#x${code.toString(16).toUpperCase()};` : `&#${code};`;
}

export function encodeEntities(text: string, options: EntityEncodeOptions = {}): string {
  const scope = options.scope ?? "minimal";
  const named = options.named ?? true;
  const hex = options.hex ?? false;
  let out = "";
  for (const char of text) {
    const code = char.codePointAt(0)!;
    const special = code === 38 || code === 60 || code === 62 || code === 34 || code === 39;
    if (special) {
      // &apos; is not defined in HTML 4, so the numeric form is the safe one.
      out += code === 39 ? (hex ? "&#x27;" : "&#39;") : reference(code, named, hex);
    } else if (scope === "all") {
      out += reference(code, named && code > 126, hex);
    } else if (scope === "non-ascii" && (code > 126 || (code < 32 && code !== 9 && code !== 10 && code !== 13))) {
      out += reference(code, named, hex);
    } else {
      out += char;
    }
  }
  return out;
}

export interface EntityDecodeResult {
  text: string;
  /** How many references were decoded. */
  decoded: number;
  /** References that look like entities but are not recognised, left as they were. */
  unknown: string[];
}

/** The oldest names are also read without a semicolon: every page of the nineties relied on it. */
const WITHOUT_SEMICOLON = new Set([...LATIN1.split(" "), "amp", "lt", "gt", "quot", "AMP", "LT", "GT", "QUOT", "COPY", "REG"]);

/**
 * Decodes named, decimal and hex references the way browsers read them in an attribute. There a name without a
 * semicolon only counts when no letter, digit or = follows, so the address ?a=1&copy=2 stays what it is.
 * `resolveNamed` is asked about names that are not in the built-in table; in the browser it is backed by the
 * HTML parser, which knows all 2,231 of them.
 */
export function decodeEntities(text: string, resolveNamed?: (name: string) => string | null): EntityDecodeResult {
  let decoded = 0;
  const unknown: string[] = [];
  const out = text.replace(/&(?:#([xX][0-9a-fA-F]+|[0-9]+);?|([A-Za-z][A-Za-z0-9]{1,31});|([A-Za-z]{2,6}[0-9]{0,2})(?![A-Za-z0-9=]))/g, (match, number?: string, name?: string, old?: string) => {
    if (number) {
      const isHex = /^x/i.test(number);
      let code = parseInt(isHex ? number.slice(1) : number, isHex ? 16 : 10);
      if (Object.hasOwn(WINDOWS_1252, code)) code = WINDOWS_1252[code];
      if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) code = 0xfffd;
      decoded++;
      return String.fromCodePoint(code);
    }
    if (old && !WITHOUT_SEMICOLON.has(old)) return match;
    const code = NAME_TO_CODE.get(name ?? "") ?? NAME_TO_CODE.get(old ?? "") ?? NAME_TO_CODE.get((old ?? "").toLowerCase());
    if (code !== undefined) {
      decoded++;
      return String.fromCodePoint(code);
    }
    const resolved = name ? (resolveNamed?.(name) ?? null) : null;
    if (resolved !== null) {
      decoded++;
      return resolved;
    }
    if (!unknown.includes(match)) unknown.push(match);
    return match;
  });
  return { text: out, decoded, unknown };
}
