import { getStore } from '@netlify/blobs';

export const MAX_SPOTS = 12;

export const SERVICES = {
  0: { name: 'Adult Kart',    packages: { '1 Race': 35, '2 Races': 65, '3 Races': 90 } },
  1: { name: 'Junior Kart',   packages: { '1 Race': 35, '2 Races': 65, '3 Races': 90 } },
  2: { name: 'Dual Karts',    packages: { '1 Race': 35, '2 Races': 65, '3 Races': 90 } },
  3: { name: 'Grand Prix',    packages: { 'Grand Prix': 85, 'Max Grand Prix': 100 } },
  4: { name: 'Private Track',  packages: { '30 min': 650, '60 min': 1190, '90 min': 1600, '2 hrs': 2000 } },
  5: { name: 'Birthday Party', packages: { 'Mini': 167, 'Medium': 320, 'Large': 480 } }
};

export function computeTotals(price, racers) {
  const subtotal = price * racers;
  const fee = Math.round((subtotal * 0.026 + 0.20) * 100) / 100;
  const total = Math.round((subtotal + fee) * 100) / 100;
  return { subtotal, fee, total };
}

export function isGrandPrix(pkg) { return /Grand Prix|Max/.test(pkg); }

export function gpSlotTimes(time) {
  const [h, m] = time.split(':').map(Number);
  const out = [];
  for (let i = 0; i < 3; i++) {
    const t = h * 60 + m + i * 15;
    out.push(String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'));
  }
  return out;
}

const hhmm = (t) => t.replace(':', '');
const unhhmm = (s) => s.slice(0, 2) + ':' + s.slice(2);

export function store() {
  return getStore({ name: 'xkarts', consistency: 'strong' });
}

export function paypalBase() {
  return process.env.PAYPAL_ENV === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
}

export async function paypalToken() {
  const auth = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_SECRET}`).toString('base64');
  const r = await fetch(`${paypalBase()}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials'
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('PayPal auth failed');
  return j.access_token;
}

export async function availabilityForDate(date) {
  const s = store();
  const { blobs } = await s.list({ prefix: `hold/${date}/` });
  const counts = {};
  for (const b of blobs) {
    const parts = b.key.split('/');
    const time = unhhmm(parts[2]);
    const p = Number(parts[4] || 0);
    counts[time] = (counts[time] || 0) + p;
  }
  return counts;
}

export async function reserve(order) {
  const s = store();
  await s.setJSON(`order/${order.orderId}`, order);
  for (const t of order.times) {
    await s.set(`hold/${order.date}/${hhmm(t)}/${order.orderId}/${order.participants}`, '1');
  }
}

export async function releaseHolds(order) {
  const s = store();
  for (const t of order.times) {
    await s.delete(`hold/${order.date}/${hhmm(t)}/${order.orderId}/${order.participants}`);
  }
  await s.delete(`order/${order.orderId}`);
}

export async function getOrder(orderId) {
  try { return await store().get(`order/${orderId}`, { type: 'json' }); }
  catch (e) { return null; }
}

export function fmtDate(ds) {
  return new Date(ds + 'T00:00:00').toLocaleDateString('en-AU', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Australia/Adelaide' });
}
export function fmtTime(t) {
  const [hr, mn] = t.split(':');
  const h = parseInt(hr);
  const dh = h > 12 ? h - 12 : (h === 0 ? 12 : h);
  return dh + ':' + mn + ' ' + (h >= 12 ? 'PM' : 'AM');
}

export async function sendEmail(o) {
  const body = {
    service_id: process.env.EMAILJS_SERVICE_ID,
    template_id: process.env.EMAILJS_TEMPLATE_ID,
    user_id: process.env.EMAILJS_PUBLIC_KEY,
    accessToken: process.env.EMAILJS_PRIVATE_KEY,
    template_params: {
      order_id: String(o.orderId).slice(-8).toUpperCase(),
      name: o.name,
      email: o.email,
      phone: o.phone,
      service: o.service,
      booking_date: fmtDate(o.date),
      booking_time: fmtTime(o.time),
      participants: o.participants,
      total_price: Number(o.total).toFixed(2)
    }
  };
  const r = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!r.ok) console.error('EmailJS send failed:', r.status, await r.text());
}

export async function confirmBooking(orderId, captureId) {
  const s = store();
  const o = await getOrder(orderId);
  if (!o) return null;
  if (o.status !== 'confirmed') {
    o.status = 'confirmed';
    if (captureId) o.capture_id = captureId;
    await s.setJSON(`order/${orderId}`, o);
  }
  if (!o.emailed) {
    o.emailed = true;
    await s.setJSON(`order/${orderId}`, o);
    try { await sendEmail(o); } catch (e) { console.error('email error', e); }
  }
  return { ref: orderId, service: o.service, date: o.date, time: o.time, racers: o.participants, total: o.total, email: o.email };
}

export function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
}
