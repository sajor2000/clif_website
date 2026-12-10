import { getDb } from './turso';
import { todayInConsortiumTz } from './project-run-deadline';
import { getServiceAccountAccessToken, parseServiceAccountKey } from './google-service-account';
import {
  BURGUNDY,
  EMU_PER_INCH,
  GRAY,
  SLIDES_SCOPE,
  WHITE,
  box,
  emu,
  longDateLabel,
  pt,
  textBox,
} from './weekly-run-slide';

/**
 * Grants slide for the weekly meeting deck: how many grants the consortium has
 * supported with a letter of collaboration, from the letter-of-support tracker
 * (los_requests). The tracker records no award amounts, so this is counts and a
 * list of approved letters, not dollars.
 *
 * Inserted right after the weekly project-run slide (index 1) with an object id
 * keyed to the day, so running it twice on one day does nothing.
 */

export const MAX_GRANT_ROWS = 9;
const HEADERS = ['Grant', 'Type', 'Agency', 'PI', 'Institution'];
const COLUMN_FRACTIONS = [0.38, 0.1, 0.12, 0.18, 0.22];

export interface GrantRow {
  title: string;
  type: string | null;
  agency: string | null;
  pi: string | null;
  institution: string | null;
  deadline: string | null;
  status: 'pending' | 'approved' | 'declined';
}

export interface GrantTally {
  approved: number;
  pending: number;
  declined: number;
  /** Approved letters whose approval landed in the last 30 days. */
  approvedLast30: number;
  approvedRows: GrantRow[];
}

export interface GrantsSlideInput {
  slideId: string;
  pageWidth: number;
  pageHeight: number;
  dateLabel: string;
  tally: GrantTally;
  trackerUrl: string;
}

export function grantsSlideObjectId(ymd: string): string {
  return `grants_${ymd.replace(/-/g, '')}`;
}

/** Counts per status plus the approved rows (agency, then title), from raw tracker rows. */
export function tallyGrants(
  rows: (GrantRow & { approvedAt?: string | null })[],
  cutoff30: string
): GrantTally {
  const approved = rows.filter((r) => r.status === 'approved');
  return {
    approved: approved.length,
    pending: rows.filter((r) => r.status === 'pending').length,
    declined: rows.filter((r) => r.status === 'declined').length,
    approvedLast30: approved.filter((r) => (r.approvedAt || '') >= cutoff30).length,
    approvedRows: approved
      .map(({ approvedAt: _a, ...r }) => r)
      .sort(
        (a, b) =>
          Number(!a.agency) - Number(!b.agency) ||
          (a.agency || '').localeCompare(b.agency || '') ||
          a.title.localeCompare(b.title)
      ),
  };
}

/** Pure: the batchUpdate requests that draw the grants slide at position 1 of the deck. */
export function buildGrantsSlideRequests(i: GrantsSlideInput): Record<string, unknown>[] {
  const { slideId, tally } = i;
  const margin = 0.4 * EMU_PER_INCH;
  const width = i.pageWidth - 2 * margin;
  const titleH = 0.55 * EMU_PER_INCH;
  const tilesH = 0.8 * EMU_PER_INCH;
  const footerH = 0.3 * EMU_PER_INCH;
  const tilesTop = margin + titleH + 0.05 * EMU_PER_INCH;
  const tableTop = tilesTop + tilesH + 0.1 * EMU_PER_INCH;
  const bodyH = i.pageHeight - tableTop - footerH - margin;

  const requests: Record<string, unknown>[] = [
    {
      createSlide: {
        objectId: slideId,
        insertionIndex: 1,
        slideLayoutReference: { predefinedLayout: 'BLANK' },
      },
    },
    ...textBox(
      `${slideId}_title`,
      slideId,
      margin,
      margin,
      width,
      titleH,
      `Grants supported by CLIF letters · ${i.dateLabel}`,
      { bold: true, fontSize: pt(22), foregroundColor: { opaqueColor: { rgbColor: BURGUNDY } } },
      'bold,fontSize,foregroundColor'
    ),
  ];

  const tiles: [string, number][] = [
    ['Letters approved', tally.approved],
    ['Approved in last 30 days', tally.approvedLast30],
    ['Pending', tally.pending],
    ['Declined', tally.declined],
  ];
  const tileW = width / tiles.length;
  tiles.forEach(([label, n], idx) => {
    const id = `${slideId}_tile${idx}`;
    const text = `${n}\n${label}`;
    requests.push(
      ...textBox(
        id,
        slideId,
        margin + idx * tileW,
        tilesTop,
        tileW,
        tilesH,
        text,
        { fontSize: pt(11), foregroundColor: { opaqueColor: { rgbColor: GRAY } } },
        'fontSize,foregroundColor'
      ),
      {
        updateTextStyle: {
          objectId: id,
          textRange: { type: 'FIXED_RANGE', startIndex: 0, endIndex: String(n).length },
          style: {
            bold: true,
            fontSize: pt(28),
            foregroundColor: { opaqueColor: { rgbColor: BURGUNDY } },
          },
          fields: 'bold,fontSize,foregroundColor',
        },
      }
    );
  });

  const shown = tally.approvedRows.slice(0, MAX_GRANT_ROWS);
  const hidden = tally.approvedRows.length - shown.length;
  if (shown.length === 0) {
    requests.push(
      ...textBox(
        `${slideId}_empty`,
        slideId,
        margin,
        tableTop,
        width,
        0.5 * EMU_PER_INCH,
        'No approved letters yet.',
        { fontSize: pt(14), foregroundColor: { opaqueColor: { rgbColor: GRAY } } },
        'fontSize,foregroundColor'
      )
    );
  } else {
    const tableId = `${slideId}_table`;
    const rows = shown.length + 1;
    const rowH = Math.min(0.3 * EMU_PER_INCH, bodyH / rows);
    requests.push({
      createTable: {
        objectId: tableId,
        elementProperties: box(slideId, margin, tableTop, width, rowH * rows),
        rows,
        columns: HEADERS.length,
      },
    });
    COLUMN_FRACTIONS.forEach((f, c) => {
      requests.push({
        updateTableColumnProperties: {
          objectId: tableId,
          columnIndices: [c],
          tableColumnProperties: { columnWidth: emu(width * f) },
          fields: 'columnWidth',
        },
      });
    });
    requests.push({
      updateTableCellProperties: {
        objectId: tableId,
        tableRange: {
          location: { rowIndex: 0, columnIndex: 0 },
          rowSpan: 1,
          columnSpan: HEADERS.length,
        },
        tableCellProperties: {
          tableCellBackgroundFill: { solidFill: { color: { rgbColor: BURGUNDY } } },
        },
        fields: 'tableCellBackgroundFill.solidFill.color',
      },
    });
    const cells = [
      HEADERS,
      ...shown.map((r) => [
        r.title,
        r.type || '—',
        r.agency || '—',
        r.pi || '—',
        r.institution || '—',
      ]),
    ];
    cells.forEach((row, rowIndex) =>
      row.forEach((text, columnIndex) => {
        const cellLocation = { rowIndex, columnIndex };
        requests.push({ insertText: { objectId: tableId, cellLocation, insertionIndex: 0, text } });
        requests.push({
          updateTextStyle: {
            objectId: tableId,
            cellLocation,
            textRange: { type: 'ALL' },
            style:
              rowIndex === 0
                ? {
                    bold: true,
                    fontSize: pt(9),
                    foregroundColor: { opaqueColor: { rgbColor: WHITE } },
                  }
                : { fontSize: pt(9) },
            fields: rowIndex === 0 ? 'bold,fontSize,foregroundColor' : 'fontSize',
          },
        });
      })
    );
  }

  const footer =
    (hidden > 0
      ? `+${hidden} more approved letter${hidden === 1 ? '' : 's'} on the tracker. `
      : '') + `From the letter-of-support tracker (no award amounts recorded): ${i.trackerUrl}`;
  requests.push(
    ...textBox(
      `${slideId}_footer`,
      slideId,
      margin,
      i.pageHeight - margin - footerH,
      width,
      footerH,
      footer,
      { fontSize: pt(9), foregroundColor: { opaqueColor: { rgbColor: GRAY } } },
      'fontSize,foregroundColor'
    )
  );
  return requests;
}

export async function collectGrants(now: Date = new Date()): Promise<GrantTally> {
  const res = await getDb().execute(
    `SELECT grant_title, grant_type, funding_agency, applicant_pi, applicant_institution,
            grant_deadline, status, approved_at FROM los_requests`
  );
  const today = todayInConsortiumTz(now);
  const [y, m, d] = today.split('-').map(Number);
  const cutoff30 = new Date(Date.UTC(y, m - 1, d - 30)).toISOString().slice(0, 10);
  const rows = (res.rows as any[]).map((r) => ({
    title: String(r.grant_title),
    type: (r.grant_type as string) || null,
    agency: (r.funding_agency as string) || null,
    pi: (r.applicant_pi as string) || null,
    institution: (r.applicant_institution as string) || null,
    deadline: (r.grant_deadline as string) || null,
    status: (['approved', 'declined'].includes(r.status)
      ? r.status
      : 'pending') as GrantRow['status'],
    approvedAt: (r.approved_at as string) || null,
  }));
  return tallyGrants(rows, cutoff30);
}

export interface GrantsSlideOutcome {
  slideId: string;
  created: boolean;
  approved: number;
}

/** Insert today's grants slide after the weekly run slide. No-op if one already exists for today. */
export async function insertGrantsSlide(
  origin: string,
  now: Date = new Date()
): Promise<GrantsSlideOutcome> {
  const presentationId =
    process.env.WEEKLY_SLIDE_PRESENTATION_ID || import.meta.env.WEEKLY_SLIDE_PRESENTATION_ID;
  if (!presentationId) throw new Error('WEEKLY_SLIDE_PRESENTATION_ID is not configured');
  const key = parseServiceAccountKey(
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON || import.meta.env.GOOGLE_SERVICE_ACCOUNT_JSON
  );
  const token = await getServiceAccountAccessToken(key, [SLIDES_SCOPE]);
  const base = `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(presentationId)}`;
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  const deckRes = await fetch(`${base}?fields=pageSize,slides.objectId`, { headers });
  const deck = (await deckRes.json().catch(() => ({}))) as any;
  if (!deckRes.ok)
    throw new Error(
      `Slides API read failed (${deckRes.status}): ${deck?.error?.message || 'unknown error'}`
    );

  const today = todayInConsortiumTz(now);
  const slideId = grantsSlideObjectId(today);
  const tally = await collectGrants(now);
  if ((deck.slides ?? []).some((s: any) => s.objectId === slideId))
    return { slideId, created: false, approved: tally.approved };

  const requests = buildGrantsSlideRequests({
    slideId,
    pageWidth: Number(deck.pageSize?.width?.magnitude) || 9144000,
    pageHeight: Number(deck.pageSize?.height?.magnitude) || 5143500,
    dateLabel: longDateLabel(today),
    tally,
    trackerUrl: `${origin}/portal/los-requests`,
  });
  const upd = await fetch(`${base}:batchUpdate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ requests }),
  });
  if (!upd.ok) {
    const err = (await upd.json().catch(() => ({}))) as any;
    throw new Error(
      `Slides API update failed (${upd.status}): ${err?.error?.message || 'unknown error'}`
    );
  }
  return { slideId, created: true, approved: tally.approved };
}
