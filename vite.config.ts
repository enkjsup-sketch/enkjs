import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { dispatchMail } from './api/send-mail.js';

function youpiLocalProxy(): Plugin {
  return {
    name: 'youpi-local-proxy',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, '');
      const gatewayUrl = (env.YOUPI_GATEWAY_URL || 'http://localhost:7000').replace(/\/+$/, '');
      const merchantId = env.YOUPI_MERCHANT_ID || 'd913d3ff-6e19-4f97-8c6c-43c55470260f';
      const merchantKey = env.YOUPI_MERCHANT_KEY || '';

      server.middlewares.use('/api/youpi-checkout', async (req, res) => {
        const send = (code: number, data: unknown) => {
          res.statusCode = code;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(data));
        };

        if (!merchantKey) {
          return send(500, { error: 'YOUPI_MERCHANT_KEY missing in .env' });
        }

        const reqUrl = new URL(req.url || '/', 'http://localhost');
        if (req.method === 'GET') {
          const paymentId = reqUrl.searchParams.get('paymentId');
          if (!paymentId) return send(400, { error: 'Missing paymentId' });
          try {
            const upstream = await fetch(`${gatewayUrl}/api/v1/payments/${encodeURIComponent(paymentId)}`, {
              headers: { 'X-Merchant-Id': merchantId, 'X-Merchant-Key': merchantKey },
            });
            res.statusCode = upstream.status;
            res.setHeader('Content-Type', 'application/json');
            return res.end(await upstream.text());
          } catch (err) {
            return send(502, { error: err instanceof Error ? err.message : 'Gateway unreachable' });
          }
        }

        if (req.method === 'POST') {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
            const orderId = String(body.orderId || `ENKJS-${Date.now()}`);
            const upstream = await fetch(`${gatewayUrl}/api/v1/payments`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Merchant-Id': merchantId,
                'X-Merchant-Key': merchantKey,
                'Idempotency-Key': `idem_${orderId}`,
              },
              body: JSON.stringify({
                ...body,
                orderId,
                method: 'MANUAL_UPI',
                currency: 'INR',
              }),
            });
            res.statusCode = upstream.status;
            res.setHeader('Content-Type', 'application/json');
            return res.end(await upstream.text());
          } catch (err) {
            return send(502, { error: err instanceof Error ? err.message : 'Gateway proxy error' });
          }
        }

        return send(405, { error: 'Method not allowed' });
      });

      server.middlewares.use('/api/send-mail', async (req, res) => {
        const send = (code: number, data: unknown) => {
          res.statusCode = code;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(data));
        };

        if (req.method !== 'POST') {
          return send(405, { error: 'Method not allowed' });
        }

        // Hydrate mail env vars from Vite loadEnv into process.env
        for (const key of [
          'RESEND_API_KEY',
          'SMTP_HOST',
          'SMTP_PORT',
          'SMTP_SECURE',
          'SMTP_USER',
          'SMTP_PASS',
          'MAIL_FROM',
        ]) {
          if (env[key] && !process.env[key]) {
            process.env[key] = env[key];
          }
        }

        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }

        try {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          if (!body?.subject || (!body?.html && !body?.text)) {
            return send(400, { error: 'Missing email subject or body.' });
          }
          const result = await dispatchMail({
            to: body.to,
            bcc: body.bcc,
            subject: body.subject,
            html: body.html || `<pre>${body.text || ''}</pre>`,
            text: body.text,
            replyTo: body.replyTo,
          });
          return send(200, result);
        } catch (err) {
          return send(400, { error: err instanceof Error ? err.message : 'Invalid mail request' });
        }
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, process.cwd(), '');
  const env = { ...process.env, ...fileEnv };

  const findEnvBySuffix = (suffixes: string[]) => {
    for (const s of suffixes) {
      if (env[s]) return env[s];
    }
    for (const [k, v] of Object.entries(env)) {
      if (!v || /SERVICE_ROLE|JWT_SECRET|POSTGRES|DATABASE/i.test(k)) continue;
      if (suffixes.some((s) => k.endsWith(`_${s}`))) return v;
    }
    return '';
  };

  const resolvedSupabaseUrl = findEnvBySuffix([
    'VITE_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_URL',
    'SUPABASE_URL',
  ]);

  const resolvedSupabaseAnonKey = findEnvBySuffix([
    'VITE_SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_ANON_KEY',
    'SUPABASE_PUBLISHABLE_KEY',
  ]);

  return {
    plugins: [react(), tailwindcss(), youpiLocalProxy()],
    define: {
      __ENKJS_SUPABASE_URL__: JSON.stringify(resolvedSupabaseUrl),
      __ENKJS_SUPABASE_ANON_KEY__: JSON.stringify(resolvedSupabaseAnonKey),
    },
    server: {
      host: true,
      port: 5173,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('motion')) return 'vendor-motion';
              if (id.includes('@supabase')) return 'vendor-supabase';
              if (id.includes('lucide-react')) return 'vendor-icons';
              if (id.includes('react-dom') || id.includes('react/')) return 'vendor-react';
            }
          },
        },
      },
    },
  };
});
