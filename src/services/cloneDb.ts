import { connectDB, mongoose } from '@/config/db';
import { bad } from '@/utils/http';
import { cloneDatabaseWithClient } from './cloneDbCore.mjs';

export interface CloneDatabaseOptions {
  sourceDb?: string;
  targetDb?: string;
  collections?: string[];
  includeRaw?: boolean;
  dropTarget?: boolean;
  batchSize?: number;
  log?: (msg: string) => void;
}

export interface CloneCollectionSummary {
  collection: string;
  sourceCount: number;
  copied: number;
  targetCount: number;
  indexesCreated: number;
}

export interface CloneDatabaseResult {
  sourceDb: string;
  targetDb: string;
  dropTarget: boolean;
  includeRaw: boolean;
  collectionsCopied: number;
  totalSourceDocuments: number;
  totalCopied: number;
  totalTargetDocuments: number;
  durationMs: number;
  details: CloneCollectionSummary[];
}

export async function cloneDatabase(options: CloneDatabaseOptions = {}): Promise<CloneDatabaseResult> {
  const sourceDb = String(options.sourceDb || process.env.DB_NAME || 'modernv1').trim();
  const targetDb = String(options.targetDb || process.env.TARGET_DB_NAME || 'modernv2').trim();

  if (!sourceDb || !targetDb) throw bad('sourceDb and targetDb are required');
  if (sourceDb === targetDb) throw bad('sourceDb and targetDb must be different');

  await connectDB();
  const client = mongoose.connection.getClient();

  try {
    return (await cloneDatabaseWithClient(client, {
      ...options,
      sourceDb,
      targetDb,
    })) as CloneDatabaseResult;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes('must be different') ||
      msg.includes('are required') ||
      msg.includes('protected database') ||
      msg.includes('No matching collections')
    ) {
      throw bad(msg);
    }
    throw err;
  }
}
