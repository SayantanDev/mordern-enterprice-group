import * as cheerio from 'cheerio';

// UI-only columns (buttons, links, row numbers) and secrets that must not be copied.
const DROP = new Set([
  'action',
  'delete',
  'delete_now',
  'print',
  'payment',
  'return',
  'view_ledger',
  'slno',
  'password',
  'tmp_password',
]);
const NUMERIC = /(amount|total|price|discount|charge|balance|stock|quantity|qty|credit_note|cr_limit|mrp|count|profit|loss)/i;
const NOT_NUMERIC = /mobile|phone|_id$|^id$/i;
const HTML = /<[a-z][\s\S]*>/i;

const htmlToText = (s: string) =>
  cheerio
    .load(`<div>${s.replace(/<br\s*\/?>/gi, '\n')}</div>`)('div')
    .text()
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*/g, '\n')
    .trim();

function toNumber(v: unknown) {
  if (v === '' || v === null || v === undefined) return v;
  const n = Number(String(v).replace(/[,\s]/g, '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) && /\d/.test(String(v)) ? n : v;
}

// "26-11-2026", "26-11-2026 11:16 AM", "2026-11-26", "2026-11-26 11:16:42" -> Date
export function parseDate(v: unknown): Date | null {
  if (!v || typeof v !== 'string') return null;
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)));
  m = v.match(/^(\d{2})-(\d{2})-(\d{4})/);
  if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  return null;
}

export function cleanRow(raw: Record<string, unknown>): Record<string, unknown> {
  const doc: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (DROP.has(k)) continue;
    let val = typeof v === 'string' && HTML.test(v) ? htmlToText(v) : v;
    if (NUMERIC.test(k) && !NOT_NUMERIC.test(k)) val = toNumber(val);
    doc[k] = val;
  }
  return doc;
}

const snake = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'col';

// Parses the first <table> of a report into objects keyed by its header row.
export function parseReportTable(html: string): Record<string, unknown>[] {
  const $ = cheerio.load(html);
  const table = $('table').first();
  if (!table.length) return [];
  const headerRow = table.find('thead tr').first().length ? table.find('thead tr').first() : table.find('tr').first();
  const headers = headerRow.find('th,td').map((_, c) => snake($(c).text().trim())).get();
  const rows: Record<string, unknown>[] = [];
  table.find('tr').each((_, tr) => {
    if (tr === headerRow[0]) return;
    const cells = $(tr).find('td');
    if (!cells.length) return;
    const doc: Record<string, unknown> = {};
    cells.each((i, td) => {
      const key = headers[i] || `col_${i}`;
      const text = $(td).text().replace(/\s+/g, ' ').trim();
      doc[key] = NUMERIC.test(key) ? toNumber(text) : text;
    });
    rows.push(doc);
  });
  return rows;
}

// Reads the values out of a settings form (skips passwords, files, hidden "old_" fields).
export function parseForm(html: string): Record<string, string> {
  const $ = cheerio.load(html);
  const doc: Record<string, string> = {};
  $('form [name]').each((_, el) => {
    const $el = $(el);
    const name = $el.attr('name');
    if (!name || /password|^old_|logo/i.test(name) || $el.attr('type') === 'file' || $el.is('button')) return;
    if ($el.is('select')) doc[name] = $el.find('option[selected]').attr('value') || '';
    else if ($el.is('textarea')) doc[name] = $el.text();
    else doc[name] = $el.attr('value') || '';
  });
  return doc;
}
