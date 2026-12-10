import { describe, expect, it } from 'vitest';
import {
  MAX_SLIDE_ROWS,
  buildWeeklySlideRequests,
  completedBlockText,
  deadlineCell,
  longDateLabel,
  pendingCell,
  sitesCell,
  weekAnchor,
  weeklySlideObjectId,
  type WeeklyRunRow,
} from './weekly-run-slide';

function run(over: Partial<WeeklyRunRow> = {}): WeeklyRunRow {
  return {
    label: '12',
    title: 'Prone positioning',
    status: 'open',
    conference: 'ATS 2027',
    deadline: '2026-11-20',
    daysLeft: 16,
    ran: 6,
    applicable: 10,
    pending: ['Emory University', 'Johns Hopkins University'],
    ...over,
  };
}

const base = { slideId: 'weeklyRuns_20261105', pageWidth: 9144000, pageHeight: 5143500, dateLabel: 'Wednesday, November 4, 2026', trackerUrl: 'https://clif-icu.com/portal/project-runs' };

function cellTexts(requests: Record<string, unknown>[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of requests) {
    const t = r.insertText as any;
    if (t?.cellLocation) m.set(`${t.cellLocation.rowIndex},${t.cellLocation.columnIndex}`, t.text);
  }
  return m;
}

describe('weekly slide helpers', () => {
  it('files every day of a week under that week\'s Thursday, so there is one slide per week', () => {
    expect(weekAnchor('2026-11-02')).toBe('2026-11-05'); // Monday
    expect(weekAnchor('2026-11-04')).toBe('2026-11-05'); // Wednesday
    expect(weekAnchor('2026-11-05')).toBe('2026-11-05'); // Thursday itself
    expect(weekAnchor('2026-11-08')).toBe('2026-11-05'); // Sunday
    expect(weekAnchor('2026-11-09')).toBe('2026-11-12'); // next Monday
    expect(weekAnchor('2026-12-30')).toBe('2026-12-31'); // year boundary
    expect(weeklySlideObjectId('2026-11-04')).toBe('weeklyRuns_20261105');
    expect(weeklySlideObjectId('2026-11-05')).toBe('weeklyRuns_20261105');
  });

  it('formats dates without timezone drift', () => {
    expect(longDateLabel('2026-11-04')).toBe('Wednesday, November 4, 2026');
    expect(deadlineCell({ deadline: '2026-11-20', daysLeft: 16 })).toBe('Nov 20 · 16 days left');
    expect(deadlineCell({ deadline: '2026-11-05', daysLeft: 1 })).toBe('Nov 5 · 1 day left');
    expect(deadlineCell({ deadline: '2026-11-04', daysLeft: 0 })).toBe('Nov 4 · today');
    expect(deadlineCell({ deadline: null, daysLeft: null })).toBe('TBD');
  });

  it('shows site tallies and pending sites only for active runs', () => {
    expect(sitesCell({ status: 'open', ran: 6, applicable: 10 })).toBe('6 / 10');
    expect(sitesCell({ status: 'upcoming', ran: null, applicable: null })).toBe('—');
    expect(pendingCell({ status: 'open', pending: ['Emory University', 'Rush University'] })).toBe('Emory University, Rush University');
    expect(pendingCell({ status: 'open', pending: [] })).toBe('None — all sites done');
    expect(pendingCell({ status: 'upcoming', pending: [] })).toBe('—');
  });
});

describe('buildWeeklySlideRequests', () => {
  it('creates the slide first, at the front, with a header row and one row per run', () => {
    const reqs = buildWeeklySlideRequests({ ...base, runs: [run(), run({ label: '13 (run 2)', status: 'upcoming', deadline: null, daysLeft: null, ran: null, applicable: null, conference: null, pending: [] })] });
    const create = reqs[0].createSlide as any;
    expect(create.objectId).toBe('weeklyRuns_20261105');
    expect(create.insertionIndex).toBe(0);

    const table = reqs.find((r) => r.createTable)!.createTable as any;
    expect(table.rows).toBe(3);
    expect(table.columns).toBe(6);
    expect(table.elementProperties.pageObjectId).toBe('weeklyRuns_20261105');

    const cells = cellTexts(reqs);
    expect(cells.get('0,0')).toBe('#');
    expect(cells.get('1,1')).toBe('Prone positioning · ATS 2027');
    expect(cells.get('1,2')).toBe('Active');
    expect(cells.get('1,3')).toBe('Nov 20 · 16 days left');
    expect(cells.get('1,4')).toBe('6 / 10');
    expect(cells.get('1,5')).toBe('Emory University, Johns Hopkins University');
    expect(cells.get('2,0')).toBe('13 (run 2)');
    expect(cells.get('2,2')).toBe('Upcoming');
    expect(cells.get('2,3')).toBe('TBD');
    expect(cells.get('2,4')).toBe('—');
    expect(cells.get('2,5')).toBe('—');

    const title = reqs.find((r) => (r.insertText as any)?.objectId === 'weeklyRuns_20261105_title')!.insertText as any;
    expect(title.text).toBe('Active CLIF project runs · Wednesday, November 4, 2026');
  });

  it('renders an empty state instead of a table when nothing is active', () => {
    const reqs = buildWeeklySlideRequests({ ...base, runs: [] });
    expect(reqs.some((r) => r.createTable)).toBe(false);
    const empty = reqs.find((r) => (r.insertText as any)?.objectId === 'weeklyRuns_20261105_empty')!.insertText as any;
    expect(empty.text).toMatch(/No active or upcoming project runs/);
  });

  it('caps the table and notes the overflow in the footer', () => {
    const runs = Array.from({ length: MAX_SLIDE_ROWS + 3 }, (_, k) => run({ label: String(k + 1) }));
    const reqs = buildWeeklySlideRequests({ ...base, runs });
    expect((reqs.find((r) => r.createTable)!.createTable as any).rows).toBe(MAX_SLIDE_ROWS + 1);
    const footer = reqs.find((r) => (r.insertText as any)?.objectId === 'weeklyRuns_20261105_footer')!.insertText as any;
    expect(footer.text).toMatch(/^\+3 more runs on the tracker\./);
    expect(footer.text).toContain(base.trackerUrl);
  });

  it('never sends an empty text insert, which the Slides API rejects', () => {
    const reqs = buildWeeklySlideRequests({ ...base, runs: [run({ label: '' })] });
    for (const r of reqs) if (r.insertText) expect((r.insertText as any).text.length).toBeGreaterThan(0);
  });
});

describe('completed-work block', () => {
  it('is omitted when nothing finished', () => {
    expect(completedBlockText(undefined)).toBeNull();
    expect(completedBlockText({ runs: [], publications: [] })).toBeNull();
    const reqs = buildWeeklySlideRequests({ ...base, runs: [run()], completed: { runs: [], publications: [] } });
    expect(JSON.stringify(reqs)).not.toContain('_completed');
  });

  it('lists runs and publications with counts and caps long lists', () => {
    const text = completedBlockText({
      runs: ['12 · Prone', '13 · Steroids', '14 · A', '15 · B', '16 · C'],
      publications: ['Sepsis cohort · JAMA'],
    })!;
    expect(text).toContain('Runs closed (5): 12 · Prone; 13 · Steroids; 14 · A; 15 · B; +1 more');
    expect(text).toContain('Published (1): Sepsis cohort · JAMA');
  });

  it('draws the block on the slide', () => {
    const reqs = buildWeeklySlideRequests({ ...base, runs: [run()], completed: { runs: ['12 · Prone'], publications: [] } });
    expect(JSON.stringify(reqs)).toContain('weeklyRuns_20261105_completed');
  });
});
