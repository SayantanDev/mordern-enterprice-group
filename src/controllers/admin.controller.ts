// Admin tools: re-sync from the portal, migrate raw -> models, inspect raw scraped data.
import { NextResponse } from 'next/server';
import { mongoose } from '@/config/db';
import { SyncLog } from '@/models/SyncLog';
import { runSync, currentSync } from '@/scraper/sync';
import { scrapeDetails } from '@/scraper/details';
import { migrate } from '@/migrate';
import { cloneDatabase } from '@/services/cloneDb';
import { bad, HttpError } from '@/utils/http';
import type { ApiContext } from '@/utils/route';

interface AdminJob {
  name: string;
  startedAt: Date;
  log: string[];
}

const globalForAdmin = globalThis as typeof globalThis & {
  __adminJob?: { running: AdminJob | null; last: AdminJob | null };
};

const state = (globalForAdmin.__adminJob ??= { running: null, last: null });

function startJob(name: string, fn: (log: (m: string) => void) => Promise<void>): boolean {
  if (state.running || currentSync()) return false;
  const activeJob: AdminJob = { name, startedAt: new Date(), log: [] };
  state.running = activeJob;
  const log = (m: string) => activeJob.log.push(`${new Date().toISOString()} ${m}`);
  fn(log)
    .then(() => log('done'))
    .catch((e: unknown) => log(`failed: ${e instanceof Error ? e.message : String(e)}`))
    .finally(() => {
      state.last = activeJob;
      state.running = null;
    });
  return true;
}

// POST /api/admin/sync { only?: [...], details?: true, migrate?: true }
export async function sync(ctx: ApiContext) {
  const { only = [], details = true, migrate: doMigrate = true } = (ctx.body || {}) as {
    only?: string[];
    details?: boolean;
    migrate?: boolean;
  };
  const ok = startJob('sync', async (log) => {
    log('sync lists');
    await runSync(only);
    if (details) {
      log('scrape line items');
      await scrapeDetails(undefined, { log });
    }
    if (doMigrate) {
      log('migrate');
      await migrate({ log });
    }
  });
  return NextResponse.json(
    ok ? { message: 'Sync started' } : { message: 'A job is already running' },
    { status: ok ? 202 : 409 }
  );
}

export async function runMigrate() {
  const ok = startJob('migrate', (log) => migrate({ log }));
  return NextResponse.json(
    ok ? { message: 'Migration started' } : { message: 'A job is already running' },
    { status: ok ? 202 : 409 }
  );
}

// POST /api/admin/clone { sourceDb?: "modernv1", targetDb?: "modernv2", collections?: [...], includeRaw?: true, dropTarget?: false, batchSize?: 1000, wait?: false }
export async function cloneDb(ctx: ApiContext) {
  const {
    sourceDb = process.env.DB_NAME || 'modernv1',
    targetDb = process.env.TARGET_DB_NAME || 'modernv2',
    collections,
    includeRaw = true,
    dropTarget = false,
    batchSize,
    wait = false,
  } = (ctx.body || {}) as {
    sourceDb?: string;
    targetDb?: string;
    collections?: string[];
    includeRaw?: boolean;
    dropTarget?: boolean;
    batchSize?: number;
    wait?: boolean;
  };

  const from = String(sourceDb).trim();
  const to = String(targetDb).trim();
  if (!from || !to) throw bad('sourceDb and targetDb are required');
  if (from === to) throw bad('sourceDb and targetDb must be different');

  if (wait) {
    if (state.running || currentSync()) {
      return NextResponse.json({ message: 'A job is already running' }, { status: 409 });
    }
    return cloneDatabase({ sourceDb: from, targetDb: to, collections, includeRaw, dropTarget, batchSize });
  }

  const ok = startJob('clone', async (log) => {
    await cloneDatabase({
      sourceDb: from,
      targetDb: to,
      collections,
      includeRaw,
      dropTarget,
      batchSize,
      log,
    });
  });

  return NextResponse.json(
    ok ? { message: 'Database clone started', sourceDb: from, targetDb: to } : { message: 'A job is already running' },
    { status: ok ? 202 : 409 }
  );
}

export async function jobs() {
  return {
    running: state.running,
    last: state.last,
    syncLogs: await SyncLog.find().sort({ startedAt: -1 }).limit(10).lean(),
  };
}

// Raw scraped data (as copied from the portal)
export async function rawList() {
  const db = mongoose.connection.db!;
  const names = (await db.listCollections().toArray())
    .map((c) => c.name)
    .filter((n) => n.startsWith('raw_'))
    .sort();
  return Promise.all(
    names.map(async (n) => ({ collection: n, count: await db.collection(n).estimatedDocumentCount() }))
  );
}

export async function rawCollection(ctx: ApiContext<{ collection: string }>) {
  const name = ctx.params.collection;
  if (!/^raw_[a-z_]+$/.test(name)) throw new HttpError(404, 'Unknown collection');
  const limit = Math.min(Number(ctx.query.limit) || 50, 1000);
  const page = Math.max(Number(ctx.query.page) || 1, 1);
  const col = mongoose.connection.db!.collection(name);
  const [data, total] = await Promise.all([
    col
      .find()
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    col.countDocuments(),
  ]);
  return { total, page, limit, data };
}
