import * as cheerio from 'cheerio';
import { mongoose } from '@/config/db';
import { SyncLog, type ISyncLog, type ISyncLogResult } from '@/models/SyncLog';
import SourceClient from './client';
import { sources, type ScraperSource } from './sources';
import { cleanRow, parseDate, parseReportTable, parseForm } from './transform';

const REPORT_FROM = process.env.REPORT_DATE_FROM || '01-01-2015';
const today = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
};

const chunk = <T>(arr: T[], n: number): T[][] =>
  Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

let running: ISyncLog | null = null;

async function syncTable(client: SourceClient, src: ScraperSource, db: NonNullable<typeof mongoose.connection.db>) {
  const { rows, total } = await client.fetchTable(src.path);
  const col = db.collection(src.collection);
  await col.createIndex({ sourceId: 1 }, { unique: true });
  const now = new Date();
  for (const part of chunk(rows, 1000)) {
    await col.bulkWrite(
      part.map((raw) => {
        const doc = cleanRow(raw);
        const sourceId = Number(raw.id);
        const sourceCreatedAt = parseDate(raw.time_stamp);
        return {
          updateOne: {
            filter: { sourceId },
            update: { $set: { ...doc, sourceId, sourceCreatedAt, syncedAt: now } },
            upsert: true,
          },
        };
      }),
      { ordered: false }
    );
  }
  return { count: rows.length, total };
}

async function syncReport(client: SourceClient, src: ScraperSource, db: NonNullable<typeof mongoose.connection.db>) {
  const qs = new URLSearchParams({ date_from: REPORT_FROM, date_to: today(), get_report: 'true' });
  const rows = parseReportTable(await client.getHtml(`${src.path}?${qs}`));
  const col = db.collection(src.collection);
  const now = new Date();
  // Reports have no stable ids, so each sync replaces the whole snapshot.
  await col.deleteMany({});
  for (const part of chunk(rows, 5000)) {
    await col.insertMany(
      part.map((r, i) => ({ ...r, rowNo: i, reportFrom: REPORT_FROM, reportTo: today(), syncedAt: now })),
      { ordered: false }
    );
  }
  return { count: rows.length, total: rows.length };
}

async function syncForm(client: SourceClient, src: ScraperSource, db: NonNullable<typeof mongoose.connection.db>) {
  const doc = parseForm(await client.getHtml(src.path));
  await db
    .collection<{ _id: string }>(src.collection)
    .updateOne({ _id: 'main' }, { $set: { ...doc, syncedAt: new Date() } }, { upsert: true });
  return { count: 1, total: 1 };
}

async function syncOptions(client: SourceClient, src: ScraperSource, db: NonNullable<typeof mongoose.connection.db>) {
  const $ = cheerio.load(await client.getHtml(src.path));
  const rows = $(`${src.select} option`)
    .map((_, o) => ({ sourceId: Number($(o).attr('value')), name: $(o).text().trim() }))
    .get()
    .filter((r) => r.sourceId > 0);
  const col = db.collection(src.collection);
  const now = new Date();
  for (const r of rows) {
    await col.updateOne({ sourceId: r.sourceId }, { $set: { ...r, syncedAt: now } }, { upsert: true });
  }
  return { count: rows.length, total: rows.length };
}

const handlers = { table: syncTable, report: syncReport, form: syncForm, options: syncOptions };

/**
 * Logs into the source site and copies every list into MongoDB.
 */
export async function runSync(only: string[] = []) {
  if (running) throw new Error('A sync is already running');
  const selected = only.length ? sources.filter((s) => only.includes(s.key) || only.includes(s.collection)) : sources;
  if (!selected.length) throw new Error(`No sources match: ${only.join(', ')}`);

  const log = await SyncLog.create({ only });
  running = log;
  try {
    const client = new SourceClient({
      baseURL: process.env.SOURCE_BASE_URL,
      username: process.env.SOURCE_USERNAME,
      password: process.env.SOURCE_PASSWORD,
    });
    await client.login();
    const db = mongoose.connection.db!;

    for (const src of selected) {
      const t0 = Date.now();
      const result: ISyncLogResult = { key: src.key, target: src.collection, kind: src.kind };
      try {
        Object.assign(result, await handlers[src.kind](client, src, db));
        console.log(`  [ok]   ${src.key.padEnd(30)} -> ${src.collection.padEnd(30)} ${result.count}/${result.total}`);
      } catch (err: unknown) {
        result.error = err instanceof Error ? err.message : String(err);
        console.log(`  [fail] ${src.key.padEnd(30)} ${result.error}`);
        // Session may have expired mid-run; log in again for the next source.
        await client.login().catch(() => {});
      }
      result.ms = Date.now() - t0;
      log.results.push(result);
      await log.save();
    }
    const failed = log.results.filter((r) => r.error).length;
    log.status = failed === 0 ? 'success' : failed === log.results.length ? 'failed' : 'partial';
  } catch (err: unknown) {
    log.status = 'failed';
    log.results.push({ key: 'login', error: err instanceof Error ? err.message : String(err) });
    throw err;
  } finally {
    log.finishedAt = new Date();
    await log.save();
    running = null;
  }
  return log;
}

export const currentSync = () => running;
