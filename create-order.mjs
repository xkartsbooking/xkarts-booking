import { SERVICES, MAX_SPOTS, computeTotals, isGrandPrix, gpSlotTimes, availabilityForDate, reserve, paypalBase, paypalToken, json } from '../lib/core.mjs';

export const config = { path: '/api/create-order', method: 'POST' };

export default async (req) => {
  try {
    const d = await req.json();

    const svc = SERVICES[d.service];
    if (!svc) return json({ error: 'Unknown service' }, 400);
    const price = svc.packages?.[d.pkg];
    if (price == null) return json({ error: 'Unknown package' }, 400);

    const racers = parseInt(d.racers);
    if (!(racers >= 1 && racers <= 6)) return json({ error: 'Invalid racer count' }, 400);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) return json({ error: 'Invalid date' }, 400);
    if (!/^\d{2}:\d{2}$/.test(d.time || '')) return json({ error: 'Invalid time' }, 400);
    if (new Date(d.date + 'T' + d.time + ':00') < new Date(Date.now() - 60000))
      return json({ error: 'That time is in the past' }, 400);

    const name = String(d.name || '').trim();
    const email = String(d.email || '').trim();
    const phone = String(d.phone || '').trim();
    if (!name || !email.includes('@') || !phone) return json({ error: 'Missing contact details' }, 400);

    const { total } = computeTotals(price, racers);
    const times = isGrandPrix(d.pkg) ? gpSlotTimes(d.time) : [d.time];

    const counts = await availabilityForDate(d.date);
    for (const t of times) {
      if ((counts[t] || 0) + racers > MAX_SPOTS) return json({ error: 'Not enough spots left for that time' }, 409);
    }

    const token = await paypalToken();
    const itemName = `${svc.name} - ${d.pkg} (${racers} ${racers === 1 ? 'Racer' : 'Racers'})`;
    const r = await fetch(`${paypalBase()}/v2/checkout/orders`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{ amount: { currency_code: 'AUD', value: total.toFixed(2) }, description: itemName.slice(0, 127) }]
      })
    });
    const order = await r.json();
    if (!order.id) { console.error('order create failed', order); return json({ error: 'Could not create PayPal order' }, 502); }

    await reserve({
      orderId: order.id, status: 'pending',
      date: d.date, time: times[0], times, participants: racers,
      name, email, phone, service: `${svc.name} - ${d.pkg}`,
      price, total, emailed: false, created: Date.now()
    });

    return json({ orderID: order.id });
  } catch (e) {
    console.error(e);
    return json({ error: 'Server error' }, 500);
  }
};
