import { paypalBase, paypalToken, confirmBooking, json } from '../lib/core.mjs';

export const config = { path: '/api/capture-order', method: 'POST' };

export default async (req) => {
  try {
    const { orderID } = await req.json();
    if (!orderID) return json({ error: 'Missing orderID' }, 400);

    const token = await paypalToken();
    const r = await fetch(`${paypalBase()}/v2/checkout/orders/${orderID}/capture`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
    });
    const cap = await r.json();
    if (cap.status !== 'COMPLETED') { console.error('capture not completed', cap); return json({ error: 'Payment not completed' }, 402); }

    const captureId = cap?.purchase_units?.[0]?.payments?.captures?.[0]?.id || null;
    const booking = await confirmBooking(orderID, captureId);
    if (!booking) return json({ error: 'Booking record missing' }, 404);
    return json({ booking });
  } catch (e) {
    console.error(e);
    return json({ error: 'Server error' }, 500);
  }
};
