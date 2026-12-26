// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
/**
 * Reduce a client address to the value the rate limiter should key on.
 *
 * IPv4 and IPv4-mapped IPv6 (::ffff:a.b.c.d) give the dotted IPv4 address. Any other IPv6
 * address is reduced to its /64 prefix, because one subscriber normally controls a whole /64
 * and could otherwise rotate through addresses to dodge the limit. Zone ids (fe80::1%eth0)
 * and brackets are dropped. Input that does not parse is returned trimmed and unchanged, and
 * this never throws.
 */
export function rateLimitKey(raw: string | undefined | null): string {
  const input = (raw ?? '').trim();
  if (!input) return 'unknown';

  let addr = input;
  if (addr.startsWith('[')) {
    const end = addr.indexOf(']');
    if (end > 0) addr = addr.slice(1, end);
  }
  const zone = addr.indexOf('%');
  if (zone >= 0) addr = addr.slice(0, zone);

  if (!addr.includes(':')) return input; // IPv4, a hostname or junk: leave as is

  const groups = expandIpv6(addr);
  if (!groups) return input;

  // ::ffff:a.b.c.d
  const [, , , , , g5 = 0, g6 = 0, g7 = 0] = groups;
  if (groups.slice(0, 5).every((g) => g === 0) && g5 === 0xffff) {
    return `${g6 >> 8}.${g6 & 0xff}.${g7 >> 8}.${g7 & 0xff}`;
  }
  return `${groups
    .slice(0, 4)
    .map((g) => g.toString(16))
    .join(':')}::/64`;
}

/** Parse an IPv6 address (no zone, no brackets) into eight 16-bit groups, or null if invalid. */
function expandIpv6(addr: string): number[] | null {
  let text = addr;
  // A trailing dotted quad stands for the last two groups.
  const dot = text.lastIndexOf('.');
  if (dot >= 0) {
    const colon = text.lastIndexOf(':');
    const quad = text.slice(colon + 1).split('.');
    if (quad.length !== 4) return null;
    const [b0, b1, b2, b3] = quad.map((q) => (/^\d{1,3}$/.test(q) ? Number(q) : Number.NaN));
    if ([b0, b1, b2, b3].some((b) => b === undefined || !(b >= 0 && b <= 255))) return null;
    const hi = (((b0 ?? 0) << 8) | (b1 ?? 0)).toString(16);
    const lo = (((b2 ?? 0) << 8) | (b3 ?? 0)).toString(16);
    text = `${text.slice(0, colon + 1)}${hi}:${lo}`;
  }

  const halves = text.split('::');
  if (halves.length > 2) return null;
  const parse = (part: string): number[] | null => {
    if (part === '') return [];
    const out: number[] = [];
    for (const g of part.split(':')) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
      out.push(Number.parseInt(g, 16));
    }
    return out;
  };
  const head = parse(halves[0] ?? '');
  const tail = halves.length === 2 ? parse(halves[1] ?? '') : [];
  if (!head || !tail) return null;

  if (halves.length === 1) return head.length === 8 ? head : null;
  const fill = 8 - head.length - tail.length;
  if (fill < 1) return null;
  return [...head, ...new Array<number>(fill).fill(0), ...tail];
}
