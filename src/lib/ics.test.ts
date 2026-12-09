import { describe, expect, it } from 'vitest';
import { addMinutes, buildIcs, escapeText, foldLine, formatTimeRange, isValidDate } from './ics';

const NOW = new Date('2026-12-09T20:00:00Z');
const base = { id: 'abc', title: 'CLIF WG Meeting', date: '2026-12-10', startTime: '14:00', durationMinutes: 60 };

describe('buildIcs', () => {
  it('emits a single Central-time event with CRLF endings', () => {
    const ics = buildIcs([{ ...base, url: 'https://uchicago.zoom.us/j/1' }], NOW);
    expect(ics).toContain('DTSTART;TZID=America/Chicago:20261210T140000\r\n');
    expect(ics).toContain('DTEND;TZID=America/Chicago:20261210T150000\r\n');
    expect(ics).toContain('UID:abc-2026-12-10@clif-icu.com');
    expect(ics).toContain('DTSTAMP:20261209T200000Z');
    expect(ics).not.toContain('RRULE:FREQ=WEEKLY');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });

  it('marks a series with a weekly rule and a series-wide UID', () => {
    const ics = buildIcs([{ ...base, weekly: true }], NOW);
    expect(ics).toContain('RRULE:FREQ=WEEKLY\r\n');
    expect(ics).toContain('UID:abc@clif-icu.com');
  });

  it('carries the daylight-saving rules for Central time', () => {
    const ics = buildIcs([base], NOW);
    expect(ics).toContain('TZID:America/Chicago');
    expect(ics).toContain('RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU');
    expect(ics).toContain('RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU');
  });
});

describe('helpers', () => {
  it('rolls the end over midnight', () => {
    expect(addMinutes('2026-12-31', '23:30', 60)).toEqual({ date: '2027-01-01', time: '00:30' });
  });
  it('escapes text values', () => {
    expect(escapeText('a, b; c\\d\ne')).toBe('a\\, b\; c\\\\d\\ne');
  });
  it('folds long lines at 75 octets', () => {
    const folded = foldLine('DESCRIPTION:' + 'x'.repeat(200));
    for (const part of folded.split('\r\n')) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, '')).toBe('DESCRIPTION:' + 'x'.repeat(200));
  });
  it('validates dates', () => {
    expect(isValidDate('2026-12-10')).toBe(true);
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('tomorrow')).toBe(false);
  });
  it('formats the time range', () => {
    expect(formatTimeRange('14:00', 60)).toBe('2:00–3:00 PM CT');
    expect(formatTimeRange('11:00', 60)).toBe('11:00 AM–12:00 PM CT');
  });
});
