// Core MongoDB database cloning engine (shared by the Next.js API and CLI script).

const FORBIDDEN_TARGETS = new Set(['admin', 'local', 'config']);

/**
 * Clones collections, documents, and secondary indexes from sourceDb to targetDb.
 * @param {import('mongodb').MongoClient} client
 * @param {{
 *   sourceDb?: string,
 *   targetDb?: string,
 *   collections?: string[],
 *   includeRaw?: boolean,
 *   dropTarget?: boolean,
 *   batchSize?: number,
 *   log?: (msg: string) => void
 * }} [options]
 */
export async function cloneDatabaseWithClient(client, options = {}) {
  const sourceDb = String(options.sourceDb || 'modernv1').trim();
  const targetDb = String(options.targetDb || 'modernv2').trim();
  const includeRaw = options.includeRaw !== false;
  const dropTarget = options.dropTarget === true;
  const batchSize = Math.min(Math.max(Number(options.batchSize) || 1000, 100), 10000);
  const only = Array.isArray(options.collections)
    ? options.collections.map((c) => String(c).trim()).filter(Boolean)
    : [];
  const log = options.log || console.log;

  if (!sourceDb || !targetDb) {
    throw new Error('sourceDb and targetDb are required');
  }
  if (sourceDb === targetDb) {
    throw new Error('sourceDb and targetDb must be different');
  }
  if (FORBIDDEN_TARGETS.has(targetDb.toLowerCase())) {
    throw new Error(`Refusing to write to protected database "${targetDb}"`);
  }

  const startedAt = Date.now();
  const src = client.db(sourceDb);
  const dst = client.db(targetDb);

  const rawInfos = await src.listCollections().toArray();
  const collectionNames = rawInfos
    .filter((info) => info.type !== 'view' && !info.name.startsWith('system.'))
    .map((info) => info.name)
    .filter((name) => (includeRaw ? true : !name.startsWith('raw_')))
    .filter((name) => (only.length ? only.includes(name) : true))
    .sort();

  if (!collectionNames.length) {
    throw new Error(`No matching collections found in "${sourceDb}"`);
  }

  log(`Cloning ${collectionNames.length} collections from "${sourceDb}" -> "${targetDb}" (dropTarget=${dropTarget})`);

  const details = [];
  let totalSourceDocuments = 0;
  let totalCopied = 0;
  let totalTargetDocuments = 0;

  for (const name of collectionNames) {
    const srcCol = src.collection(name);
    const dstCol = dst.collection(name);

    const sourceCount = await srcCol.countDocuments();
    if (dropTarget) {
      await dstCol.drop().catch((err) => {
        if (err?.code !== 26 && err?.codeName !== 'NamespaceNotFound') throw err;
      });
    }

    let copied = 0;
    const cursor = srcCol.find({}).batchSize(batchSize);
    let batch = [];

    const flushBatch = async (docs) => {
      if (!docs.length) return;
      if (dropTarget) {
        await dstCol.insertMany(docs, { ordered: false });
      } else {
        await dstCol.bulkWrite(
          docs.map((doc) => ({
            replaceOne: {
              filter: { _id: doc._id },
              replacement: doc,
              upsert: true,
            },
          })),
          { ordered: false }
        );
      }
      copied += docs.length;
    };

    for await (const doc of cursor) {
      batch.push(doc);
      if (batch.length >= batchSize) {
        await flushBatch(batch);
        batch = [];
      }
    }
    await flushBatch(batch);

    // Copy secondary indexes (excluding default _id_)
    const srcIndexes = await srcCol.indexes();
    let indexesCreated = 0;
    for (const idx of srcIndexes) {
      if (idx.name === '_id_') continue;
      const { key, v, ns, ...indexOpts } = idx;
      void v;
      void ns;
      try {
        await dstCol.createIndex(key, indexOpts);
        indexesCreated++;
      } catch (err) {
        log(`  [warn] ${name} index "${idx.name}": ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    const targetCount = await dstCol.countDocuments();
    totalSourceDocuments += sourceCount;
    totalCopied += copied;
    totalTargetDocuments += targetCount;

    details.push({ collection: name, sourceCount, copied, targetCount, indexesCreated });
    log(`  ${name.padEnd(32)} ${copied}/${sourceCount} docs (target=${targetCount}, indexes=${indexesCreated})`);
  }

  const durationMs = Date.now() - startedAt;
  log(`Clone complete in ${(durationMs / 1000).toFixed(2)}s (${totalCopied} docs across ${details.length} collections)`);

  return {
    sourceDb,
    targetDb,
    dropTarget,
    includeRaw,
    collectionsCopied: details.length,
    totalSourceDocuments,
    totalCopied,
    totalTargetDocuments,
    durationMs,
    details,
  };
}
