import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { LOCKOUT, lockRemainingSeconds, lockUntil, shouldLock } from '@/lib/auth/lockout';
import { forceHttps } from '@/lib/env';
import { allowedOrigins, httpsRedirect, isOriginAllowed } from '@/lib/http/network-policy';
import { cloudinarySignature } from '@/lib/storage';
import { hasAllowedExtension, sniffImage } from '@/lib/uploads';

describe('account lockout', () => {
  it('locks after the fifth failure, for fifteen minutes', () => {
    expect(LOCKOUT).toEqual({ maxFailures: 5, lockMinutes: 15 });
    expect([4, 5, 6].map(shouldLock)).toEqual([false, true, true]);
    const now = new Date('2026-01-01T10:00:00Z');
    expect(lockUntil(now).toISOString()).toBe('2026-01-01T10:15:00.000Z');
  });
  it('reports the time left and clears itself afterwards', () => {
    const now = new Date('2026-01-01T10:00:00Z');
    expect(lockRemainingSeconds(new Date('2026-01-01T10:15:00Z'), now)).toBe(900);
    expect(lockRemainingSeconds(new Date('2026-01-01T09:59:59Z'), now)).toBe(0);
    expect(lockRemainingSeconds(null, now)).toBe(0);
  });
});

describe('CORS origins', () => {
  it('defaults to the site origin and normalises a configured list', () => {
    expect(allowedOrigins(undefined, 'https://vexora.example/')).toEqual(['https://vexora.example']);
    expect(allowedOrigins('https://a.example, https://www.a.example/path, not-a-url', 'https://x.example')).toEqual(['https://a.example', 'https://www.a.example']);
  });
  it('refuses other sites in production and allows everything in development', () => {
    const allowed = ['https://vexora.example'];
    expect(isOriginAllowed('https://vexora.example', allowed, false)).toBe(true);
    expect(isOriginAllowed('https://evil.example', allowed, false)).toBe(false);
    expect(isOriginAllowed('null', allowed, false)).toBe(false);
    expect(isOriginAllowed(undefined, allowed, false)).toBe(true);
    expect(isOriginAllowed('http://192.168.1.5:3000', allowed, true)).toBe(true);
  });
});

describe('HTTPS enforcement', () => {
  const base = { forceHttps: true, host: 'vexora.example', url: '/live?x=1' };
  it('redirects plain http requests reported by the proxy', () => {
    expect(httpsRedirect({ ...base, forwardedProto: 'http' })).toBe('https://vexora.example/live?x=1');
    expect(httpsRedirect({ ...base, forwardedProto: 'HTTP, https' })).toBe('https://vexora.example/live?x=1');
  });
  it('leaves https, direct, disabled and health-check requests alone', () => {
    expect(httpsRedirect({ ...base, forwardedProto: 'https' })).toBeNull();
    expect(httpsRedirect({ ...base, forwardedProto: undefined })).toBeNull();
    expect(httpsRedirect({ ...base, forceHttps: false, forwardedProto: 'http' })).toBeNull();
    expect(httpsRedirect({ ...base, url: '/health', forwardedProto: 'http' })).toBeNull();
    expect(httpsRedirect({ ...base, url: '/api/health', forwardedProto: 'http' })).toBeNull();
  });
  it('is on by default in production only', () => {
    expect(forceHttps({ NODE_ENV: 'production', FORCE_HTTPS: undefined })).toBe(true);
    expect(forceHttps({ NODE_ENV: 'development', FORCE_HTTPS: undefined })).toBe(false);
    expect(forceHttps({ NODE_ENV: 'production', FORCE_HTTPS: 'false' })).toBe(false);
  });
});

describe('uploads', () => {
  it('only accepts image file names, and files without an extension', () => {
    for (const name of ['logo.png', 'LOGO.JPG', 'a.jpeg', 'x.webp', 'y.gif', 'blob']) expect(hasAllowedExtension(name), name).toBe(true);
    for (const name of ['shell.php', 'logo.png.exe', 'page.html', 'icon.svg', 'x.', 'archive.zip']) expect(hasAllowedExtension(name), name).toBe(false);
  });
  it('identifies images by content, never by name (SVG and scripts are refused)', () => {
    expect(sniffImage(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))?.ext).toBe('png');
    expect(sniffImage(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(sniffImage(new TextEncoder().encode('<?php echo 1;'))).toBeNull();
  });
  it('signs Cloudinary uploads over the sorted parameters plus the secret', () => {
    const params = { timestamp: 1700000000, folder: 'vexora', public_id: 'abc', overwrite: 'false', allowed_formats: 'png,jpg,webp,gif' };
    const expected = createHash('sha1').update('allowed_formats=png,jpg,webp,gif&folder=vexora&overwrite=false&public_id=abc&timestamp=1700000000' + 'secret').digest('hex');
    expect(cloudinarySignature(params, 'secret')).toBe(expected);
    expect(cloudinarySignature(params, 'other')).not.toBe(expected);
  });
});
