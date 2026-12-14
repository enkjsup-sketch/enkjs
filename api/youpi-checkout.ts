import type { IncomingMessage, ServerResponse } from 'node:http';

const getConfig = () => ({
  gatewayUrl: (process.env.YOUPI_GATEWAY_URL || 'http://localhost:7000').replace(/\/+$/, ''),
  merchantId: process.env.YOUPI_MERCHANT_ID || 'd913d3ff-6e19-4f97-8c6c-43c55470260f',
  merchantKey: process.env.YOUPI_MERCHANT_KEY || '',
});

export default async function handler(
  req: IncomingMessage & { body?: Record<string, unknown>; query?: Record<string, string | string[]> },
  res: ServerResponse & { status?: (code: number) => unknown; json?: (data: unknown) => void }
) {
  const send = (statusCode: number, data: unknown) => {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(data));
  };

  const { gatewayUrl, merchantId, merchantKey } = getConfig();
  if (!merchantKey) {
    return send(500, { error: 'YOUPI_MERCHANT_KEY is not configured on the server.' });
  }

  const reqUrl = new URL(req.url || '/api/youpi-checkout', 'http://localhost');

  if (req.method === 'GET') {
    const paymentId = reqUrl.searchParams.get('paymentId');
    if (!paymentId) {
      return send(400, { error: 'Missing paymentId query parameter.' });
    }
    try {
      const upstream = await fetch(`${gatewayUrl}/api/v1/payments/${encodeURIComponent(paymentId)}`, {
        headers: {
          'X-Merchant-Id': merchantId,
          'X-Merchant-Key': merchantKey,
        },
      });
      const text = await upstream.text();
      res.statusCode = upstream.status;
      res.setHeader('Content-Type', 'application/json');
      return res.end(text);
    } catch (err) {
      return send(502, {
        error: err instanceof Error ? err.message : 'Unable to reach YouPI-PG gateway.',
      });
    }
  }

  if (req.method === 'POST') {
    let payload: Record<string, unknown> | undefined = req.body;
    if (!payload) {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      try {
        payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      } catch {
        return send(400, { error: 'Invalid JSON request body.' });
      }
    }

    const orderId = String(payload?.orderId || `ENKJS-${Date.now()}`);
    try {
      const upstream = await fetch(`${gatewayUrl}/api/v1/payments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Merchant-Id': merchantId,
          'X-Merchant-Key': merchantKey,
          'Idempotency-Key': `idem_${orderId}`,
        },
        body: JSON.stringify({
          orderId,
          amount: String(payload?.amount || '100.00'),
          currency: 'INR',
          method: 'MANUAL_UPI',
          customer: payload?.customer,
          description: payload?.description,
          returnUrl: payload?.returnUrl,
          metadata: payload?.metadata,
        }),
      });
      const text = await upstream.text();
      res.statusCode = upstream.status;
      res.setHeader('Content-Type', 'application/json');
      return res.end(text);
    } catch (err) {
      return send(502, {
        error: err instanceof Error ? err.message : 'Unable to reach YouPI-PG gateway.',
      });
    }
  }

  return send(405, { error: 'Method not allowed' });
}
