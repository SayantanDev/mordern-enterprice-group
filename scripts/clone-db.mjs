// CLI: npm run clone-db -- [--from=modernv1] [--to=modernv2] [--collections=a,b] [--no-raw] [--drop] [--batch=1000]
import mongoose from 'mongoose';
import { cloneDatabaseWithClient } from '../src/services/cloneDbCore.mjs';

const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: npm run clone-db -- [options]

Options:
  --from=<db>           Source database name (default: DB_NAME or "modernv1")
  --to=<db>             Target database name (default: TARGET_DB_NAME or "modernv2")
  --collections=<a,b>   Comma-separated list of collection names to clone
  --no-raw              Skip raw_* scraped collections
  --drop                Drop each target collection before inserting (fresh clone)
  --batch=<n>           Batch size per write (100-10000, default: 1000)
  -h, --help            Show this help message`);
  process.exit(0);
}

const getArg = (prefix) => {
  const found = args.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
};

const sourceDb = getArg('--from=') || process.env.DB_NAME || 'modernv1';
const targetDb = getArg('--to=') || process.env.TARGET_DB_NAME || 'modernv2';
const colsArg = getArg('--collections=');
const collections = colsArg ? colsArg.split(',').map((s) => s.trim()).filter(Boolean) : undefined;
const includeRaw = !args.includes('--no-raw');
const dropTarget = args.includes('--drop');
const batchSize = getArg('--batch=') ? Number(getArg('--batch=')) : undefined;

if (!process.env.MONGO_URI) {
  console.error('MONGO_URI is not set. Run via `npm run clone-db` or `node --env-file=.env scripts/clone-db.mjs`.');
  process.exit(1);
}

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const summary = await cloneDatabaseWithClient(mongoose.connection.getClient(), {
    sourceDb,
    targetDb,
    collections,
    includeRaw,
    dropTarget,
    batchSize,
  });
  console.log(JSON.stringify(summary, null, 2));
  await mongoose.disconnect();
})().catch(async (err) => {
  console.error('Clone failed:', err instanceof Error ? err.message : err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
