import mongoose from 'mongoose';
import { ensureAdmin } from './ensureAdmin';

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  adminPromise: Promise<void> | null;
}

const globalForMongoose = globalThis as typeof globalThis & {
  __mongooseCache?: MongooseCache;
};

const cache: MongooseCache = (globalForMongoose.__mongooseCache ??= {
  conn: null,
  promise: null,
  adminPromise: null,
});

export async function connectDB(): Promise<typeof mongoose> {
  if (cache.conn && mongoose.connection.readyState === 1) {
    if (!cache.adminPromise) {
      cache.adminPromise = ensureAdmin().catch((err) => {
        cache.adminPromise = null;
        throw err;
      });
    }
    await cache.adminPromise;
    return cache.conn;
  }

  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error('MONGO_URI environment variable is not set');
  }

  if (!cache.promise) {
    cache.promise = mongoose
      .connect(uri, { dbName: process.env.DB_NAME || 'modernv1' })
      .then((m) => {
        console.log(`MongoDB connected -> ${m.connection.name}`);
        return m;
      })
      .catch((err) => {
        cache.promise = null;
        throw err;
      });
  }

  cache.conn = await cache.promise;

  if (!cache.adminPromise) {
    cache.adminPromise = ensureAdmin().catch((err) => {
      cache.adminPromise = null;
      throw err;
    });
  }
  await cache.adminPromise;

  return cache.conn;
}

export { mongoose };
