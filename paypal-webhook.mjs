import { paypalBase, paypalToken, confirmBooking } from '../lib/core.mjs';

export const config = { path: '/api/paypal-webhook', method: 'POST' };

export default async (req) => {
  try {
    const evt = JSON.parse(await req.text());
    const token = await paypalToken();
    const v = await fetch(`${paypalBase()}/v1/notifications/verify-webhook-signature`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        auth_algo: req.headers.get('paypal-auth-algo'),
        cert_url: req.headers.get('paypal-cert-url'),
        transmission_id: req.headers.get('paypal-transmission-id'),
        transmission_sig: req.headers.get('paypal-transmission-sig'),
        transmission_time: req.headers.get('paypal-transmission-time'),
        webhook_id: process.env.PAYPAL_WEBHOOK_ID,
        webhook_event: evt
      })
    });
    const vr = await v.json();
    if (vr.verification_status !== 'SUCCESS') return new Response('bad signature', { status: 400 });

    if (evt.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
      const orderId = evt?.resource?.supplementary_data?.related_ids?.order_id;
      const captureId = evt?.resource?.id || null;
      if (orderId) await confirmBooking(orderId, captureId);
    }
    return new Response('ok', { status: 200 });
  } catch (e) {
    console.error('webhook error', e);
    return new Response('error', { status: 500 });
  }
};
