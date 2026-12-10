import { describe, expect, it } from 'vitest';
import {
  MAX_GRANT_ROWS,
  buildGrantsSlideRequests,
  grantsSlideObjectId,
  tallyGrants,
  type GrantRow,
} from './grants-slide';

function g(over: Partial<GrantRow & { approvedAt: string | null }> = {}) {
  return {
    title: 'R01 Sepsis',
    type: 'R01',
    agency: 'NIH',
    pi: 'A. Lee',
    institution: 'UChicago',
    deadline: null,
    status: 'approved' as const,
    approvedAt: '2026-12-01',
    ...over,
  };
}
const base = {
  slideId: 'grants_20261210',
  pageWidth: 9144000,
  pageHeight: 5143500,
  dateLabel: 'Thursday, December 10, 2026',
  trackerUrl: 'https://clif-icu.com/portal/los-requests',
};

describe('grants slide', () => {
  it('keys the slide to the day', () => {
    expect(grantsSlideObjectId('2026-12-10')).toBe('grants_20261210');
  });

  it('tallies by status, counts recent approvals, and sorts approved by agency then title', () => {
    const t = tallyGrants(
      [
        g({ title: 'B', agency: 'NIH' }),
        g({ title: 'A', agency: 'NSF', approvedAt: '2026-01-01' }),
        g({ title: 'C', agency: null }),
        g({ status: 'pending' }),
        g({ status: 'declined' }),
      ],
      '2026-11-10'
    );
    expect([t.approved, t.pending, t.declined, t.approvedLast30]).toEqual([3, 1, 1, 2]);
    expect(t.approvedRows.map((r) => r.title)).toEqual(['B', 'A', 'C']);
  });

  it('draws tiles and a table, caps rows, and handles the empty case', () => {
    const rows = Array.from({ length: MAX_GRANT_ROWS + 2 }, (_, i) => g({ title: `Grant ${i}` }));
    const reqs = buildGrantsSlideRequests({ ...base, tally: tallyGrants(rows, '2026-11-10') });
    const json = JSON.stringify(reqs);
    expect(json).toContain('"insertionIndex":1');
    expect(json).toContain('+2 more approved letters');
    expect(reqs.filter((r) => (r as any).createTable)).toHaveLength(1);
    expect((reqs.find((r) => (r as any).createTable) as any).createTable.rows).toBe(
      MAX_GRANT_ROWS + 1
    );

    const empty = JSON.stringify(
      buildGrantsSlideRequests({ ...base, tally: tallyGrants([], '2026-11-10') })
    );
    expect(empty).toContain('No approved letters yet.');
    expect(empty).not.toContain('createTable');
  });
});
