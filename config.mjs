export const config = { path: '/api/config', method: 'GET' };

export default async () => {
  return new Response(
    JSON.stringify({ clientId: process.env.PAYPAL_CLIENT_ID || '', currency: 'AUD' }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
