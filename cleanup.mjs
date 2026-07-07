import { store, releaseHolds } from '../lib/core.mjs';

export const config = { schedule: '*/15 * * * *' };

export default async () => {
  const s = store();
  const cutoff = Date.now() - 20 * 60 * 1000;
  const { blobs } = await s.list({ prefix: 'order/' });
  for (const b of blobs) {
    const o = await s.get(b.key, { type: 'json' }).catch(() => null);
    if (o && o.status === 'pending' && (o.created || 0) < cutoff) {
      await releaseHolds(o);
    }
  }
};
