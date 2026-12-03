// Scrapes per-document line items (sales invoices, quotations, purchase invoices)
// that the list endpoints don't include. GET requests only. Resumable: documents already
// fetched are skipped unless their source time_stamp changed or { refresh: true } is passed.
import * as cheerio from 'cheerio';
import { mongoose } from '@/config/db';
import SourceClient from './client';

const num = (s: unknown): number => {
  const n = Number(String(s ?? '').replace(/[,\s]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const txt = ($el: ReturnType<cheerio.CheerioAPI>) => $el.text().replace(/\s+/g, ' ').trim();

// view-sales-invoice / view-sales-quotation: "Sl No | Item Name(+cutting size) | Description | Wholesale | Unit | Area | Qty | Net"
export function parseSalesView(html: string) {
  const $ = cheerio.load(html);
  const table = $('table').filter((_, t) => /^Sl No/i.test(txt($(t).find('tr').first()))).first();
  const lines: Record<string, unknown>[] = [];
  table
    .find('tr')
    .slice(1)
    .each((_, tr) => {
      const td = $(tr).find('td');
      if (td.length < 8 || !txt(td.eq(0))) return;
      const ps = td.eq(1).find('p');
      lines.push({
        itemName: ps.length ? txt(ps.eq(0)) : txt(td.eq(1)),
        cuttingSize: ps.length > 1 ? txt(ps.eq(1)) : '',
        description: txt(td.eq(2)),
        wholesalePrice: num(txt(td.eq(3))),
        unitPrice: num(txt(td.eq(4))),
        area: num(txt(td.eq(5))),
        quantity: num(txt(td.eq(6))),
        netPrice: num(txt(td.eq(7))),
      });
    });
  return lines;
}

// add-purchase-invoice?e_id= : editable rows with item ids and discount details
export function parsePurchaseEdit(html: string) {
  const $ = cheerio.load(html);
  const lines: Record<string, unknown>[] = [];
  $('select[name="item_id[]"]').each((_, sel) => {
    const tr = $(sel).closest('tr');
    const opt = $(sel).find('option[selected]');
    const val = (n: string) => tr.find(`[name="${n}[]"]`).attr('value') ?? '';
    const itemId = Number(opt.attr('value'));
    if (!itemId) return;
    lines.push({
      item: itemId,
      itemName: txt(opt),
      cuttingSize: val('cutting_size'),
      quantity: num(val('quantity')),
      mrp: num(val('mrp')),
      purchaseCost: num(val('purchase_cost')),
      discountType: tr.find('[name="discount_type[]"] option[selected]').attr('value') || '',
      discount: num(val('discount')),
      discountAmount: num(val('discount_amount')),
      totalAmount: num(val('total_amount')),
    });
  });
  return lines;
}

export const TARGETS: Record<
  string,
  {
    from: string;
    to: string;
    url: (id: number) => string;
    parse: (html: string) => Record<string, unknown>[];
  }
> = {
  'sales-invoice-lines': {
    from: 'raw_sales_invoices',
    to: 'raw_sales_invoice_lines',
    url: (id) => `view-sales-invoice?view_id=${id}`,
    parse: parseSalesView,
  },
  'quotation-lines': {
    from: 'raw_sales_quotations',
    to: 'raw_sales_quotation_lines',
    url: (id) => `view-sales-quotation?view_id=${id}`,
    parse: parseSalesView,
  },
  'purchase-invoice-lines': {
    from: 'raw_purchase_invoices',
    to: 'raw_purchase_invoice_lines',
    url: (id) => `add-purchase-invoice?e_id=${id}`,
    parse: parsePurchaseEdit,
  },
};

export async function scrapeDetails(
  which: string[] = Object.keys(TARGETS),
  { concurrency = 8, refresh = false, log = console.log }: { concurrency?: number; refresh?: boolean; log?: (msg: string) => void } = {}
) {
  const db = mongoose.connection.db!;
  const client = new SourceClient({
    baseURL: process.env.SOURCE_BASE_URL,
    username: process.env.SOURCE_USERNAME,
    password: process.env.SOURCE_PASSWORD,
  });
  await client.login();
  let relogin: Promise<void> | null = null;
  const ensureLogin = () => (relogin ||= client.login().finally(() => (relogin = null)));

  const summary: Record<string, { total: number; fetched: number; failed: number }> = {};
  for (const key of which) {
    const t = TARGETS[key];
    if (!t) throw new Error(`Unknown detail target "${key}"`);
    const out = db.collection<{ _id: number; stamp?: string; lines?: Record<string, unknown>[]; fetchedAt?: Date }>(t.to);
    const docs = await db
      .collection<{ sourceId: number; time_stamp?: string }>(t.from)
      .find({}, { projection: { sourceId: 1, time_stamp: 1 } })
      .toArray();
    const done = new Map((await out.find({}, { projection: { stamp: 1 } }).toArray()).map((d) => [d._id, d.stamp]));
    const todo = docs.filter((d) => refresh || done.get(d.sourceId) !== String(d.time_stamp));
    log(`${key}: ${docs.length} documents, ${todo.length} to fetch`);

    let i = 0;
    let ok = 0;
    let failed = 0;
    const worker = async () => {
      while (i < todo.length) {
        const d = todo[i++];
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            const html = await client.getHtml(t.url(d.sourceId));
            if (/name="login_now"/.test(html)) {
              await ensureLogin();
              throw new Error('session expired');
            }
            const lines = t.parse(html);
            await out.updateOne(
              { _id: d.sourceId },
              { $set: { lines, stamp: String(d.time_stamp), fetchedAt: new Date() } },
              { upsert: true }
            );
            ok++;
            break;
          } catch (e: unknown) {
            if (attempt === 3) {
              failed++;
              log(`  [fail] ${key} #${d.sourceId}: ${e instanceof Error ? e.message : String(e)}`);
            } else {
              await new Promise((r) => setTimeout(r, 1000 * attempt));
            }
          }
        }
        if ((ok + failed) % 500 === 0) log(`  ${key}: ${ok + failed}/${todo.length}`);
      }
    };
    await Promise.all(Array.from({ length: concurrency }, worker));
    summary[key] = { total: docs.length, fetched: ok, failed };
    log(`${key}: done (${ok} fetched, ${failed} failed)`);
  }
  return summary;
}
