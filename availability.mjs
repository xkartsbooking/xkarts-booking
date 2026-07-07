import { availabilityForDate, json } from '../lib/core.mjs';

export const config = { path: '/api/availability', method: 'GET' };

export default async (req) => {
  try {
    const date = new URL(req.url).searchParams.get('date');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return json({ error: 'Invalid date' }, 400);
    const counts = await availabilityForDate(date);
    return json({ counts });
  } catch (e) {
    console.error(e);
    return json({ error: 'Server error' }, 500);
  }
};
