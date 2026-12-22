import { describe, expect, it } from 'vitest';
import { dayKey, describeEvent, formatDateRange, formatDateTime, formatPrizePool, matchFormatLabel } from '@/lib/format';
import { slugify, uniqueSlug } from '@/lib/slug';
import { mimeForUpload, sniffImage, UPLOAD_NAME_PATTERN } from '@/lib/uploads';
import type { TimelineEventDTO } from '@/lib/types';

describe('slugify', () => {
  it('produces clean URL slugs', () => {
    expect(slugify('Vexora Champions Series #1')).toBe('vexora-champions-series-1');
    expect(slugify('  Café   Açaí Cup!! ')).toBe('cafe-acai-cup');
    expect(slugify('!!!')).toBe('tournament');
    expect(slugify('a'.repeat(100))).toHaveLength(60);
  });

  it('finds the first free slug', async () => {
    const taken = new Set(['cup', 'cup-2']);
    expect(await uniqueSlug('Cup', async (slug) => taken.has(slug))).toBe('cup-3');
    expect(await uniqueSlug('Fresh', async (slug) => taken.has(slug))).toBe('fresh');
  });
});

describe('formatting', () => {
  it('formats date ranges without time zone drift', () => {
    expect(formatDateRange('2026-12-01', '2026-12-05')).toBe('1 Dec 2026 to 5 Dec 2026');
    expect(formatDateRange('2026-12-01', '2026-12-01')).toBe('1 Dec 2026');
  });

  it('formats times in the requested zone', () => {
    expect(formatDateTime('2026-12-02T15:00:00.000Z', 'UTC')).toContain('15:00');
    expect(formatDateTime('2026-12-02T15:00:00.000Z', 'Asia/Kolkata')).toContain('20:30');
    expect(dayKey('2026-12-02T20:00:00.000Z', 'Asia/Kolkata')).toBe('2026-12-03');
    expect(dayKey('2026-12-02T20:00:00.000Z', 'UTC')).toBe('2026-12-02');
  });

  it('labels formats and prize pools', () => {
    expect(matchFormatLabel('BO3', 3)).toBe('Best of 3');
    expect(matchFormatLabel('CUSTOM', 7)).toBe('Best of 7');
    expect(formatPrizePool(null)).toBe('To be announced');
    expect(formatPrizePool('₹1,00,000')).toBe('₹1,00,000');
  });

  it('describes timeline events in plain language', () => {
    const base: TimelineEventDTO = { id: 1, action: 'SCORE_INCREMENT', side: 'A', mapNumber: 2, oldScore: 6, newScore: 7, createdAt: '' };
    const names = { A: 'Nova', B: 'Iron' };
    expect(describeEvent(base, names)).toEqual({ title: 'Nova scored', detail: 'Map 2, 6 to 7' });
    expect(describeEvent({ ...base, action: 'END_MAP', side: 'B', oldScore: 0, newScore: 1 }, names)).toEqual({
      title: 'Iron won map 2',
      detail: 'Series wins: 1',
    });
    expect(describeEvent({ ...base, action: 'PAUSE_MATCH', side: null, mapNumber: null }, names).title).toBe('Match paused');
    expect(describeEvent({ ...base, action: 'FINISH_MATCH', side: 'A' }, names).title).toBe('Nova won the match');
  });
});

describe('upload helpers', () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0]);
  const gif = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0]);
  const webp = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

  it('detects images by their content, not their name', () => {
    expect(sniffImage(png)?.ext).toBe('png');
    expect(sniffImage(jpg)?.ext).toBe('jpg');
    expect(sniffImage(gif)?.ext).toBe('gif');
    expect(sniffImage(webp)?.ext).toBe('webp');
    expect(sniffImage(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(sniffImage(new TextEncoder().encode('<?php echo 1;'))).toBeNull();
    expect(sniffImage(new Uint8Array())).toBeNull();
  });

  it('only serves strictly named files', () => {
    expect(UPLOAD_NAME_PATTERN.test('123e4567-e89b-12d3-a456-426614174000.png')).toBe(true);
    expect(UPLOAD_NAME_PATTERN.test('../secret.png')).toBe(false);
    expect(UPLOAD_NAME_PATTERN.test('123e4567-e89b-12d3-a456-426614174000.svg')).toBe(false);
    expect(mimeForUpload('x.png')).toBe('image/png');
    expect(mimeForUpload('x.jpg')).toBe('image/jpeg');
  });
});
