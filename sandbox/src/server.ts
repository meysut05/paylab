import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { initDb, db, resetDb } from './db.ts';
import { ADMIN_KEY, BASE_URL, HOST, LOG_DIR, PORT, currentRelease, releaseVersion } from './config.ts';
import { ApiError, newId, nowIso, sha256 } from './util.ts';
import { maskPan } from './cards.ts';
import {
  capturePayment, createPayment, getPaymentRow, listPayments, listTransactions, refundPayment,
  submitOtp, toApi, voidPayment, OTP_CODE, type Merchant,
} from './payments.ts';
import { listBatches, runSettlement } from './settlement.ts';

initDb();

// ---------------------------------------------------------------------------
// Yardımcılar
// ---------------------------------------------------------------------------

interface Ctx {
  req: http.IncomingMessage;
  res: http.ServerResponse;
  requestId: string;
  url: URL;
  params: Record<string, string>;
  rawBody: string;
  body: unknown;
  merchant?: Merchant;
}

interface Reply {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
  html?: string;
  redirect?: string;
}

type Handler = (ctx: Ctx) => Promise<Reply> | Reply;

interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  auth: 'merchant' | 'admin' | 'none';
  idempotent?: boolean;
  handler: Handler;
}

const routes: Route[] = [];

function route(method: string, pathPattern: string, auth: Route['auth'], handler: Handler, idempotent = false) {
  const keys: string[] = [];
  const pattern = new RegExp(
    '^' + pathPattern.replace(/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$',
  );
  routes.push({ method, pattern, keys, auth, handler, idempotent });
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > 100_000) {
        reject(new ApiError(413, 'PAYLOAD_TOO_LARGE', 'İstek gövdesi 100 KB sınırını aşıyor'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function parseBody(req: http.IncomingMessage, raw: string): unknown {
  if (!raw) return undefined;
  const ct = String(req.headers['content-type'] ?? '');
  if (ct.includes('application/x-www-form-urlencoded')) return Object.fromEntries(new URLSearchParams(raw));
  try {
    return JSON.parse(raw);
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'İstek gövdesi geçerli bir JSON değil');
  }
}

function maskForLog(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(maskForLog);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === 'number' && typeof v === 'string') out[k] = maskPan(v);
      else if (k === 'cvv' || k === 'otp') out[k] = '***';
      else out[k] = maskForLog(v);
    }
    return out;
  }
  return value;
}

function writeLog(entry: Record<string, unknown>) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  fs.appendFile(path.join(LOG_DIR, 'paylab.log'), JSON.stringify(entry) + '\n', () => {});
}

function authenticate(ctx: Ctx, auth: Route['auth']) {
  if (auth === 'merchant') {
    const key = ctx.req.headers['x-api-key'];
    if (!key || typeof key !== 'string') throw new ApiError(401, 'UNAUTHORIZED', 'X-Api-Key başlığı eksik');
    const m = db.prepare('SELECT id, name, api_key FROM merchants WHERE api_key = ?').get(key) as Merchant | undefined;
    if (!m) throw new ApiError(401, 'UNAUTHORIZED', 'Geçersiz API anahtarı');
    ctx.merchant = m;
  } else if (auth === 'admin') {
    if (ctx.req.headers['x-admin-key'] !== ADMIN_KEY) throw new ApiError(401, 'UNAUTHORIZED', 'Geçersiz veya eksik X-Admin-Key');
  }
}

/** Idempotency-Key desteği: aynı anahtar + aynı istek => kayıtlı yanıt tekrar döner. */
async function withIdempotency(ctx: Ctx, run: () => Promise<Reply>): Promise<Reply> {
  const key = ctx.req.headers['idempotency-key'];
  if (key === undefined) return run();
  if (typeof key !== 'string' || key.length < 1 || key.length > 255) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Idempotency-Key 1-255 karakter olmalı');
  }
  const merchantId = ctx.merchant!.id;
  const hash = sha256(`${ctx.req.method} ${ctx.url.pathname} ${ctx.rawBody}`);
  const existing = db
    .prepare('SELECT * FROM idempotency_keys WHERE merchant_id = ? AND idem_key = ?')
    .get(merchantId, key) as { request_hash: string; status_code: number; response_body: string } | undefined;

  if (existing) {
    if (existing.request_hash !== hash) {
      throw new ApiError(422, 'IDEMPOTENCY_KEY_REUSED', 'Bu Idempotency-Key farklı bir istekle daha önce kullanılmış');
    }
    if (existing.status_code === 0) {
      throw new ApiError(409, 'IDEMPOTENCY_IN_PROGRESS', 'Bu Idempotency-Key ile gönderilen istek hâlâ işleniyor');
    }
    return { status: existing.status_code, body: JSON.parse(existing.response_body), headers: { 'Idempotent-Replayed': 'true' } };
  }

  db.prepare('INSERT INTO idempotency_keys (merchant_id, idem_key, request_hash, status_code, response_body, created_at) VALUES (?, ?, ?, 0, ?, ?)')
    .run(merchantId, key, hash, '', nowIso());
  try {
    const reply = await run();
    db.prepare('UPDATE idempotency_keys SET status_code = ?, response_body = ? WHERE merchant_id = ? AND idem_key = ?')
      .run(reply.status, JSON.stringify(reply.body), merchantId, key);
    return reply;
  } catch (err) {
    if (err instanceof ApiError && err.status < 500) {
      const body = errorBody(err, ctx.requestId);
      db.prepare('UPDATE idempotency_keys SET status_code = ?, response_body = ? WHERE merchant_id = ? AND idem_key = ?')
        .run(err.status, JSON.stringify(body), merchantId, key);
    } else {
      db.prepare('DELETE FROM idempotency_keys WHERE merchant_id = ? AND idem_key = ?').run(merchantId, key);
    }
    throw err;
  }
}

function errorBody(err: ApiError, requestId: string) {
  return { error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}), requestId } };
}

function escapeHtml(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function fmtAmount(amount: number, currency: string): string {
  return (amount / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + currency;
}

function page(title: string, inner: string): string {
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f5f7;color:#1d2433;margin:0;padding:40px 16px}
  .card{max-width:440px;margin:0 auto;background:#fff;border-radius:12px;box-shadow:0 2px 12px rgba(0,0,0,.08);padding:28px}
  h1{font-size:20px;margin:0 0 4px} .muted{color:#6b7280;font-size:14px}
  dl{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;margin:20px 0;font-size:14px} dt{color:#6b7280} dd{margin:0;font-weight:600}
  input{width:100%;box-sizing:border-box;font-size:22px;letter-spacing:6px;text-align:center;padding:10px;border:1px solid #d1d5db;border-radius:8px}
  button{width:100%;margin-top:12px;padding:12px;font-size:16px;border:0;border-radius:8px;background:#1f4fd8;color:#fff;cursor:pointer}
  .hint{margin-top:16px;padding:10px;background:#fff8e1;border-radius:8px;font-size:13px}
  .ok{color:#0a7a3f} .bad{color:#b42318} code{background:#f1f2f4;padding:1px 5px;border-radius:4px}
</style></head><body><div class="card">${inner}</div></body></html>`;
}

// ---------------------------------------------------------------------------
// Rotalar
// ---------------------------------------------------------------------------

route('GET', '/', 'none', () => ({
  status: 200,
  body: null,
  html: page('PayLab Sandbox', `<h1>PayLab Sandbox</h1><p class="muted">Sürüm ${releaseVersion()} · Release ${currentRelease()}</p>
  <p>Sandbox çalışıyor. API dokümanı: <code>docs/API.md</code></p>
  <p>Sağlık kontrolü: <a href="/health">/health</a></p>`),
}));

route('GET', '/health', 'none', () => ({
  status: 200,
  body: { status: 'UP', product: 'PayLab Sandbox', version: releaseVersion(), release: currentRelease(), time: nowIso() },
}));

route('POST', '/v1/payments', 'merchant', async (ctx) => ({ status: 201, body: await createPayment(ctx.merchant!, ctx.body) }), true);
route('GET', '/v1/payments', 'merchant', (ctx) => ({ status: 200, body: listPayments(ctx.merchant!, ctx.url.searchParams) }));
route('GET', '/v1/payments/:id', 'merchant', (ctx) => {
  const p = getPaymentRow(ctx.params.id);
  if (!p || p.merchant_id !== ctx.merchant!.id) throw new ApiError(404, 'PAYMENT_NOT_FOUND', `Ödeme bulunamadı: ${ctx.params.id}`);
  return { status: 200, body: toApi(p) };
});
route('GET', '/v1/payments/:id/transactions', 'merchant', (ctx) => ({ status: 200, body: listTransactions(ctx.merchant!, ctx.params.id) }));
route('POST', '/v1/payments/:id/capture', 'merchant', (ctx) => ({ status: 200, body: capturePayment(ctx.merchant!, ctx.params.id, ctx.body) }), true);
route('POST', '/v1/payments/:id/void', 'merchant', (ctx) => ({ status: 200, body: voidPayment(ctx.merchant!, ctx.params.id) }), true);
route('POST', '/v1/payments/:id/refunds', 'merchant', (ctx) => ({ status: 201, body: refundPayment(ctx.merchant!, ctx.params.id, ctx.body) }), true);

// --- 3D Secure ACS simülasyonu (kart sahibinin tarayıcısı) ---
route('GET', '/3ds/acs/:id', 'none', (ctx) => {
  const p = getPaymentRow(ctx.params.id);
  if (!p) return { status: 404, body: null, html: page('Bulunamadı', '<h1>İşlem bulunamadı</h1>') };
  if (p.status !== 'PENDING_3DS') {
    return { status: 409, body: null, html: page('3D Secure', `<h1>Bu işlem için doğrulama beklenmiyor</h1><p class="muted">Durum: ${escapeHtml(p.status)}</p>`) };
  }
  const merchant = db.prepare('SELECT name FROM merchants WHERE id = ?').get(p.merchant_id) as { name: string };
  return {
    status: 200,
    body: null,
    html: page('3D Secure Doğrulama', `<h1>3D Secure Doğrulama</h1><p class="muted">PayLab Test Bankası · ACS Simülatörü</p>
    <dl><dt>İşyeri</dt><dd>${escapeHtml(merchant.name)}</dd><dt>Tutar</dt><dd>${fmtAmount(p.amount, p.currency)}</dd>
    <dt>Kart</dt><dd>${escapeHtml(p.card_bin)}******${escapeHtml(p.card_last4)}</dd><dt>Sipariş</dt><dd>${escapeHtml(p.order_id)}</dd></dl>
    <form method="post" action="/3ds/acs/${escapeHtml(p.id)}"><label class="muted" for="otp">SMS ile gelen şifre</label>
    <input id="otp" name="otp" inputmode="numeric" maxlength="6" autocomplete="one-time-code" autofocus>
    <button type="submit">Onayla</button></form>
    <div class="hint">Test ortamı: doğru şifre <code>${OTP_CODE}</code>. 3 hatalı denemede işlem başarısız olur.</div>`),
  };
});

route('POST', '/3ds/acs/:id', 'none', async (ctx) => {
  const otp = ctx.body && typeof ctx.body === 'object' ? (ctx.body as Record<string, unknown>).otp : undefined;
  const isForm = String(ctx.req.headers['content-type'] ?? '').includes('application/x-www-form-urlencoded');
  const result = await submitOtp(ctx.params.id, otp);
  if (!isForm) return { status: 200, body: result };

  const p = result.payment;
  if (result.result === 'WRONG_OTP') {
    return { status: 200, body: null, html: page('3D Secure', `<h1 class="bad">Hatalı şifre</h1><p>Kalan deneme hakkı: ${'remainingAttempts' in result ? result.remainingAttempts : 0}</p><p><a href="/3ds/acs/${escapeHtml(p.id)}">Tekrar dene</a></p>`) };
  }
  const row = getPaymentRow(p.id)!;
  if (row.return_url) {
    const u = new URL(row.return_url);
    u.searchParams.set('paymentId', p.id);
    u.searchParams.set('status', p.status);
    return { status: 302, body: null, redirect: u.toString() };
  }
  const ok = p.status !== 'FAILED';
  return {
    status: 200,
    body: null,
    html: page('3D Secure', `<h1 class="${ok ? 'ok' : 'bad'}">${ok ? 'Ödeme başarılı' : 'Ödeme başarısız'}</h1>
    <dl><dt>Ödeme</dt><dd>${escapeHtml(p.id)}</dd><dt>Durum</dt><dd>${escapeHtml(p.status)}</dd>
    ${p.responseCode ? `<dt>Yanıt kodu</dt><dd>${escapeHtml(p.responseCode)} – ${escapeHtml(p.responseMessage)}</dd>` : ''}
    ${p.failureReason ? `<dt>Hata nedeni</dt><dd>${escapeHtml(p.failureReason)}</dd>` : ''}</dl>`),
  };
});

// --- Yönetim (test ortamı operasyonları) ---
route('POST', '/admin/settlement', 'admin', () => ({ status: 200, body: runSettlement() }));
route('GET', '/admin/settlement/batches', 'admin', () => ({ status: 200, body: listBatches() }));
route('POST', '/admin/reset', 'admin', () => {
  resetDb();
  return { status: 200, body: { status: 'RESET', release: currentRelease() } };
});
route('GET', '/admin/release', 'admin', () => ({ status: 200, body: { release: currentRelease(), version: releaseVersion() } }));

// ---------------------------------------------------------------------------
// Sunucu
// ---------------------------------------------------------------------------

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  const incomingId = req.headers['x-request-id'];
  const requestId = typeof incomingId === 'string' && incomingId.length <= 64 ? incomingId : newId('req', 12);
  const url = new URL(req.url ?? '/', BASE_URL);
  const ctx: Ctx = { req, res, requestId, url, params: {}, rawBody: '', body: undefined };
  let reply: Reply;

  try {
    const candidates = routes.filter((r) => r.pattern.test(url.pathname));
    if (!candidates.length) throw new ApiError(404, 'NOT_FOUND', `Böyle bir uç nokta yok: ${req.method} ${url.pathname}`);
    const r = candidates.find((c) => c.method === req.method);
    if (!r) throw new ApiError(405, 'METHOD_NOT_ALLOWED', `${req.method} bu uç noktada desteklenmiyor`);

    const m = url.pathname.match(r.pattern)!;
    r.keys.forEach((k, i) => (ctx.params[k] = decodeURIComponent(m[i + 1])));
    authenticate(ctx, r.auth);
    ctx.rawBody = await readBody(req);
    ctx.body = parseBody(req, ctx.rawBody);

    const run = async () => r.handler(ctx);
    reply = r.idempotent && r.auth === 'merchant' ? await withIdempotency(ctx, run) : await run();
  } catch (err) {
    if (err instanceof ApiError) {
      reply = { status: err.status, body: errorBody(err, requestId) };
    } else {
      console.error(`[${requestId}]`, err);
      reply = { status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'Beklenmeyen bir hata oluştu', requestId } } };
    }
  }

  const headers: Record<string, string> = { 'X-Request-Id': requestId, 'X-PayLab-Version': releaseVersion(), ...(reply.headers ?? {}) };
  if (reply.redirect) {
    res.writeHead(302, { ...headers, Location: reply.redirect });
    res.end();
  } else if (reply.html !== undefined) {
    res.writeHead(reply.status, { ...headers, 'Content-Type': 'text/html; charset=utf-8' });
    res.end(reply.html);
  } else {
    res.writeHead(reply.status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(reply.body, null, 2));
  }

  writeLog({
    time: nowIso(),
    requestId,
    merchantId: ctx.merchant?.id ?? null,
    method: req.method,
    path: url.pathname + url.search,
    status: reply.status,
    durationMs: Date.now() - started,
    request: maskForLog(ctx.body ?? null),
    response: reply.html !== undefined ? '<html>' : maskForLog(reply.body),
  });
});

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n  Port ${PORT} zaten kullanımda. Sandbox başka bir terminalde açık olabilir.`);
    console.error('  O terminali kapat ya da orada Ctrl+C ile durdur, sonra tekrar dene.');
    console.error('  Port başka bir programdaysa .env dosyasıyla farklı bir port seç (bkz. README → Port değiştirmek).\n');
  } else {
    console.error('\n  Sunucu başlatılamadı:', err.message, '\n');
  }
  process.exit(1);
});

for (const signal of ['SIGINT', 'SIGTERM', 'SIGBREAK'] as const) {
  process.on(signal, () => {
    console.log(`\n  Sandbox durduruldu (${signal === 'SIGINT' ? 'Ctrl+C' : signal}).\n`);
    process.exit(0);
  });
}

server.listen(PORT, HOST, () => {
  console.log('');
  console.log(`  PayLab Sandbox ${releaseVersion()} (release ${currentRelease()}) çalışıyor`);
  console.log(`  → ${BASE_URL}`);
  console.log(`  → Sağlık kontrolü: ${BASE_URL}/health`);
  console.log('  Durdurmak için Ctrl+C');
  console.log('');
});
