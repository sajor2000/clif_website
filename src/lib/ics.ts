/**
 * iCalendar (.ics) invites for portal calendar events.
 *
 * Event times are stored as US Central wall-clock ("HH:MM" plus a length in
 * minutes) and emitted with a TZID and VTIMEZONE block, so a weekly series
 * keeps its local time across daylight saving changes.
 */

export const CALENDAR_TZ = 'America/Chicago';

export interface IcsEvent {
  /** Stable id (the calendar_events row id); the UID is derived from it. */
  id: string;
  title: string;
  /** First (or only) occurrence, YYYY-MM-DD in Central time. */
  date: string;
  /** 24-hour HH:MM in Central time. */
  startTime: string;
  durationMinutes: number;
  description?: string | null;
  location?: string | null;
  url?: string | null;
  /** Repeat every week from `date`. */
  weekly?: boolean;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

export function isValidTime(s: string): boolean {
  return TIME_RE.test(s);
}

/** "2026-12-10" + "14:00" -> "20261210T140000" (floating local time). */
function localStamp(date: string, time: string): string {
  return `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;
}

/** Add minutes to a local date + time, rolling the date over midnight if needed. */
export function addMinutes(date: string, time: string, minutes: number): { date: string; time: string } {
  const [h, m] = time.split(':').map(Number);
  const base = new Date(`${date}T00:00:00Z`);
  base.setUTCMinutes(h * 60 + m + minutes);
  const iso = base.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

function utcStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Escape a TEXT value per RFC 5545. */
export function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Fold a content line at 75 octets, continuing with a leading space. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > (out.length === 0 ? 75 : 74)) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  `TZID:${CALENDAR_TZ}`,
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:-0600',
  'TZOFFSETTO:-0500',
  'TZNAME:CDT',
  'DTSTART:19700308T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:-0500',
  'TZOFFSETTO:-0600',
  'TZNAME:CST',
  'DTSTART:19701101T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

export function buildIcs(events: IcsEvent[], now: Date = new Date()): string {
  const lines: string[] = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CLIF Consortium//Portal Calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...VTIMEZONE];
  for (const e of events) {
    const end = addMinutes(e.date, e.startTime, e.durationMinutes);
    // A series and a single occurrence of the same meeting are different calendar objects.
    const uid = e.weekly ? `${e.id}@clif-icu.com` : `${e.id}-${e.date}@clif-icu.com`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART;TZID=${CALENDAR_TZ}:${localStamp(e.date, e.startTime)}`,
      `DTEND;TZID=${CALENDAR_TZ}:${localStamp(end.date, end.time)}`
    );
    if (e.weekly) lines.push('RRULE:FREQ=WEEKLY');
    lines.push(`SUMMARY:${escapeText(e.title)}`);
    if (e.description) lines.push(`DESCRIPTION:${escapeText(e.description)}`);
    if (e.location) lines.push(`LOCATION:${escapeText(e.location)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

/** "14:00" + 60 -> "2:00–3:00 PM CT" for display. */
export function formatTimeRange(startTime: string, durationMinutes: number): string {
  const fmt = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return { h12: ((h + 11) % 12) + 1, m, ap: h < 12 ? 'AM' : 'PM' };
  };
  const s = fmt(startTime);
  const e = fmt(addMinutes('2000-01-01', startTime, durationMinutes).time);
  const mm = (n: number) => String(n).padStart(2, '0');
  const start = `${s.h12}:${mm(s.m)}`;
  const end = `${e.h12}:${mm(e.m)} ${e.ap}`;
  return s.ap === e.ap ? `${start}–${end} CT` : `${start} ${s.ap}–${end} CT`;
}
