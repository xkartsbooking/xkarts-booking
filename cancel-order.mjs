import { getOrder, releaseHolds, json } from '../lib/core.mjs';

export const config = { path: '/api/cancel-order', method: 'POST' };

export default async (req) => {
  try {
    const { orderID } = await req.json();
    if (!orderID) return json({ ok: false });
    const o = await getOrder(orderID);
    if (o && o.status === 'pending') await releaseHolds(o);
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ ok: false }, 500);
  }
};
