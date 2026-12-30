/**
 * Opens the MongoDB connection while a production server is starting, so the
 * first visitor does not have to wait for it. Not awaited: pages that need no
 * database can be served straight away, and API routes share the same promise.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NODE_ENV !== 'production') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;

  const { connectDB } = await import('@/config/db');
  connectDB().catch((err) => {
    console.error('MongoDB warm-up failed; will retry on the first request', err);
  });
}
