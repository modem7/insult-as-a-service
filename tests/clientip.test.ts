// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Alex Lane (modem7)
import { describe, expect, it } from 'vitest';
import { rateLimitKey } from '../src/core/clientip.js';

describe('rateLimitKey', () => {
  it('keeps IPv4 addresses whole', () => {
    expect(rateLimitKey('203.0.113.7')).toBe('203.0.113.7');
  });
  it('turns IPv4-mapped IPv6 into the IPv4 address', () => {
    expect(rateLimitKey('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(rateLimitKey('::FFFF:cb00:7107')).toBe('203.0.113.7');
  });
  it('reduces IPv6 to the /64 prefix', () => {
    expect(rateLimitKey('2001:db8:1:2:aaaa:bbbb:cccc:dddd')).toBe('2001:db8:1:2::/64');
  });
  it('gives every address in one /64 the same key', () => {
    const a = rateLimitKey('2001:db8:1:2::1');
    expect(rateLimitKey('2001:db8:1:2:ffff:ffff:ffff:ffff')).toBe(a);
    expect(rateLimitKey('2001:0db8:0001:0002:0:0:0:5')).toBe(a);
    expect(rateLimitKey('2001:db8:1:3::1')).not.toBe(a);
  });
  it('handles compressed forms', () => {
    expect(rateLimitKey('::1')).toBe('0:0:0:0::/64');
    expect(rateLimitKey('2001:db8::')).toBe('2001:db8:0:0::/64');
    expect(rateLimitKey('::')).toBe('0:0:0:0::/64');
  });
  it('drops zone ids and brackets', () => {
    expect(rateLimitKey('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
    expect(rateLimitKey('[2001:db8:1:2::9]')).toBe('2001:db8:1:2::/64');
    expect(rateLimitKey('[2001:db8:1:2::9]:8080')).toBe('2001:db8:1:2::/64');
  });
  it('accepts an embedded IPv4 tail that is not ::ffff:', () => {
    expect(rateLimitKey('64:ff9b::192.0.2.1')).toBe('64:ff9b:0:0::/64');
  });
  it('does not throw on malformed input', () => {
    for (const bad of [
      '2001:db8::1::2',
      '1:2:3:4:5:6:7:8:9',
      '1:2:3',
      'gggg::1',
      '::ffff:999.1.1.1',
      '::1.2.3',
      '%',
      '[',
      '[::1',
      ':::',
    ]) {
      expect(() => rateLimitKey(bad)).not.toThrow();
      expect(rateLimitKey(bad)).toBeTruthy();
    }
  });
  it('returns "unknown" for empty input', () => {
    expect(rateLimitKey('')).toBe('unknown');
    expect(rateLimitKey(undefined)).toBe('unknown');
  });
});
