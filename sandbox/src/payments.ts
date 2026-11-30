import { db, tx } from './db.ts';
import { BASE_URL, defect } from './config.ts';
import { findCard, detectBrand, luhnValid, RESPONSE_MESSAGES, type CardProfile } from './cards.ts';
import { ApiError, newId, nowIso, randomDigits, sleep } from './util.ts';

export interface Merchant {
  id: string;
  name: string;
  api_key: string;
}

export interface PaymentRow {
  id: string;
  merchant_id: string;
  order_id: string;
  status: string;
  amount: number;
  currency: string;
  installment: number;
  capture_mode: string;
  captured_amount: number;
  refunded_amount: number;
  card_brand: string | null;
  card_type: string | null;
  card_country: string | null;
  card_bin: string | null;
  card_last4: string | null;
  card_holder: string | null;
  card_ref: string | null;
  three_ds: number;
  three_ds_status: string | null;
  three_ds_attempts: number;
  return_url: string | null;
  auth_code: string | null;
  rrn: string | null;
  response_code: string | null;
  response_message: string | null;
  failure_reason: string | null;
  settlement_batch: string | null;
  settled_at: string | null;
  created_at: string;
  updated_at: string;
}

export const STATUSES = [
  'PENDING_3DS',
  'AUTHORIZED',
  'CAPTURED',
  'SETTLED',
  'VOIDED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
  'FAILED',
] as const;

export const CURRENCIES = ['TRY', 'USD', 'EUR'];
export const INSTALLMENTS = [1, 2, 3, 6, 9, 12];
export const MIN_AMOUNT = 100; // 1,00
export const MAX_AMOUNT = 50_000_000; // 500.000,00
export const MIN_INSTALLMENT_AMOUNT = 10_000; // 100,00 TL
export const OTP_CODE = '123456';
export const MAX_OTP_ATTEMPTS = 3;

// ---------------------------------------------------------------------------
// Serileştirme
// ---------------------------------------------------------------------------

export function toApi(p: PaymentRow) {
  return {
    id: p.id,
    orderId: p.order_id,
    merchantId: p.merchant_id,
    status: p.status,
    amount: p.amount,
    currency: p.currency,
    installment: p.installment,
    captureMode: p.capture_mode,
    capturedAmount: p.captured_amount,
    refundedAmount: p.refunded_amount,
    card: {
      brand: p.card_brand,
      type: p.card_type,
      country: p.card_country,
      bin: p.card_bin,
      last4: p.card_last4,
      holder: p.card_holder,
    },
    threeDS: {
      enabled: p.three_ds === 1,
      status: p.three_ds_status,
      acsUrl: p.status === 'PENDING_3DS' ? `${BASE_URL}/3ds/acs/${p.id}` : null,
    },
    authCode: p.auth_code,
    rrn: p.rrn,
    responseCode: p.response_code,
    responseMessage: p.response_message,
    failureReason: p.failure_reason,
    settlementBatch: p.settlement_batch,
    settledAt: p.settled_at,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
  };
}

export function getPaymentRow(id: string): PaymentRow | undefined {
  return db.prepare('SELECT * FROM payments WHERE id = ?').get(id) as PaymentRow | undefined;
}

export function getMerchantPayment(merchant: Merchant, id: string): PaymentRow {
  const p = getPaymentRow(id);
  if (!p || p.merchant_id !== merchant.id) {
    throw new ApiError(404, 'PAYMENT_NOT_FOUND', `Ödeme bulunamadı: ${id}`);
  }
  return p;
}

function insertTxn(p: PaymentRow, type: string, amount: number, status: 'SUCCESS' | 'FAILED', responseCode: string | null) {
  const id = newId('txn');
  db.prepare(
    `INSERT INTO transactions (id, payment_id, merchant_id, type, amount, currency, status, response_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, p.id, p.merchant_id, type, amount, p.currency, status, responseCode, nowIso());
  return id;
}

function update(id: string, fields: Record<string, string | number | null>): void {
  const keys = Object.keys(fields);
  const sets = keys.map((k) => `${k} = ?`).join(', ');
  db.prepare(`UPDATE payments SET ${sets}, updated_at = ? WHERE id = ?`).run(
    ...keys.map((k) => fields[k]),
    nowIso(),
    id,
  );
}

// ---------------------------------------------------------------------------
// Doğrulama
// ---------------------------------------------------------------------------

interface CreateInput {
  orderId: string;
  amount: number;
  currency: string;
  installment: number;
  capture: boolean;
  threeDS: boolean;
  returnUrl: string | null;
  card: { number: string; expMonth: number; expYear: number; cvv: string; holder: string };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function validateCreate(body: unknown): CreateInput {
  const errors: { field: string; message: string }[] = [];
  const err = (field: string, message: string) => errors.push({ field, message });

  if (!isObj(body)) throw new ApiError(400, 'VALIDATION_ERROR', 'İstek gövdesi bir JSON nesnesi olmalı');

  const { orderId, amount, currency, installment = 1, capture = true, threeDS = false, returnUrl = null, card } = body;

  if (typeof orderId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(orderId)) {
    err('orderId', '1-64 karakter olmalı; sadece harf, rakam, - ve _ içerebilir');
  }
  if (typeof amount !== 'number' || !Number.isInteger(amount)) {
    err('amount', 'Kuruş cinsinden tam sayı olmalı');
  } else if (amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
    err('amount', `${MIN_AMOUNT} ile ${MAX_AMOUNT} arasında olmalı`);
  }
  if (typeof currency !== 'string' || !CURRENCIES.includes(currency)) {
    err('currency', `Şunlardan biri olmalı: ${CURRENCIES.join(', ')}`);
  }
  if (typeof installment !== 'number' || !INSTALLMENTS.includes(installment)) {
    err('installment', `Şunlardan biri olmalı: ${INSTALLMENTS.join(', ')}`);
  }
  if (typeof capture !== 'boolean') err('capture', 'true veya false olmalı');
  if (typeof threeDS !== 'boolean') err('threeDS', 'true veya false olmalı');
  if (returnUrl !== null && (typeof returnUrl !== 'string' || !/^https?:\/\/\S+$/.test(returnUrl))) {
    err('returnUrl', 'Geçerli bir http(s) URL olmalı');
  }

  if (!isObj(card)) {
    err('card', 'Kart bilgisi zorunlu');
  } else {
    const { number, expMonth, expYear, cvv, holder } = card;
    if (typeof number !== 'string' || !/^\d{12,19}$/.test(number)) {
      err('card.number', '12-19 haneli, sadece rakamlardan oluşmalı');
    } else if (!luhnValid(number)) {
      err('card.number', 'Kart numarası geçersiz (Luhn kontrolü başarısız)');
    }
    const monthOk = typeof expMonth === 'number' && Number.isInteger(expMonth) && expMonth >= 1 && expMonth <= 12;
    const yearOk = typeof expYear === 'number' && Number.isInteger(expYear) && expYear >= 2000 && expYear <= 2099;
    if (!monthOk) err('card.expMonth', '1-12 arasında tam sayı olmalı');
    if (!yearOk) err('card.expYear', '4 haneli yıl olmalı (ör. 2028)');
    if (monthOk && yearOk) {
      const now = new Date();
      const cur = now.getFullYear() * 12 + now.getMonth() + 1;
      if ((expYear as number) * 12 + (expMonth as number) < cur) err('card.expYear', 'Kartın son kullanma tarihi geçmiş');
    }
    if (typeof cvv !== 'string' || !/^\d{3}$/.test(cvv)) err('card.cvv', '3 haneli olmalı');
    if (typeof holder !== 'string' || holder.trim().length < 2 || holder.trim().length > 50) {
      err('card.holder', '2-50 karakter olmalı');
    }
  }

  if (errors.length) throw new ApiError(400, 'VALIDATION_ERROR', 'İstek doğrulanamadı', errors);

  const c = card as Record<string, unknown>;
  return {
    orderId: orderId as string,
    amount: amount as number,
    currency: currency as string,
    installment: installment as number,
    capture: capture as boolean,
    threeDS: threeDS as boolean,
    returnUrl: returnUrl as string | null,
    card: {
      number: c.number as string,
      expMonth: c.expMonth as number,
      expYear: c.expYear as number,
      cvv: c.cvv as string,
      holder: (c.holder as string).trim(),
    },
  };
}

function validateOptionalAmount(body: unknown): number | undefined {
  if (body === undefined || body === null) return undefined;
  if (!isObj(body)) throw new ApiError(400, 'VALIDATION_ERROR', 'İstek gövdesi bir JSON nesnesi olmalı');
  if (body.amount === undefined) return undefined;
  const a = body.amount;
  if (typeof a !== 'number' || !Number.isInteger(a) || a < 1) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'İstek doğrulanamadı', [
      { field: 'amount', message: 'Pozitif tam sayı olmalı (kuruş)' },
    ]);
  }
  return a;
}

function assertNoDuplicateOrder(merchant: Merchant, orderId: string): void {
  const existing = db
    .prepare(`SELECT id FROM payments WHERE merchant_id = ? AND order_id = ? AND status <> 'FAILED' LIMIT 1`)
    .get(merchant.id, orderId) as { id: string } | undefined;
  if (existing) {
    throw new ApiError(409, 'DUPLICATE_ORDER', `Bu orderId ile başarılı/devam eden bir ödeme zaten var: ${existing.id}`);
  }
}

// ---------------------------------------------------------------------------
// Ödeme oluşturma (satış / provizyon)
// ---------------------------------------------------------------------------

interface CardRef {
  pan: string;
  cvvOk: boolean;
}

export async function createPayment(merchant: Merchant, body: unknown) {
  const input = validateCreate(body);
  const profile = findCard(input.card.number);

  // Taksit kuralları (iş kuralı -> 422)
  if (input.installment > 1) {
    const reasons: string[] = [];
    if (input.currency !== 'TRY') reasons.push('taksit sadece TRY işlemlerde yapılabilir');
    if (input.amount < MIN_INSTALLMENT_AMOUNT) reasons.push('taksitli işlem tutarı en az 100,00 TL olmalı');
    if (profile && profile.type !== 'CREDIT') reasons.push('banka kartına taksit yapılamaz');
    if (profile && profile.country !== 'TR') reasons.push('yurt dışı kartlara taksit yapılamaz');
    if (reasons.length) throw new ApiError(422, 'INSTALLMENT_NOT_ALLOWED', `Taksit yapılamaz: ${reasons.join('; ')}`);
  }

  assertNoDuplicateOrder(merchant, input.orderId);

  const now = nowIso();
  const id = newId('pay');
  const brand = profile?.brand ?? detectBrand(input.card.number);
  const base = {
    id,
    merchant_id: merchant.id,
    order_id: input.orderId,
    amount: input.amount,
    currency: input.currency,
    installment: input.installment,
    capture_mode: input.capture ? 'AUTO' : 'MANUAL',
    card_brand: brand,
    card_type: profile?.type ?? null,
    card_country: profile?.country ?? null,
    card_bin: input.card.number.slice(0, 6),
    card_last4: input.card.number.slice(-4),
    card_holder: input.card.holder,
    three_ds: input.threeDS ? 1 : 0,
    return_url: input.returnUrl,
    created_at: now,
    updated_at: now,
  };

  // Bilinmeyen kart: issuer 14 döner
  if (!profile) {
    return tx(() => {
      assertNoDuplicateOrder(merchant, input.orderId);
      insertPayment({ ...base, status: 'FAILED', response_code: '14', response_message: RESPONSE_MESSAGES['14'], failure_reason: 'ISSUER_DECLINED' });
      const p = getPaymentRow(id)!;
      insertTxn(p, input.capture ? 'SALE' : 'AUTH', p.amount, 'FAILED', '14');
      return toApi(p);
    });
  }

  const cardRef: CardRef = { pan: input.card.number, cvvOk: input.card.cvv !== '000' };

  if (input.threeDS) {
    return tx(() => {
      assertNoDuplicateOrder(merchant, input.orderId);
      insertPayment({ ...base, status: 'PENDING_3DS', three_ds_status: 'PENDING', card_ref: JSON.stringify(cardRef) });
      return toApi(getPaymentRow(id)!);
    });
  }

  const decision = await issuerDecision(profile, input.amount, cardRef.cvvOk);
  return tx(() => {
    assertNoDuplicateOrder(merchant, input.orderId);
    insertPayment({ ...base, status: 'FAILED' });
    applyAuthorization(getPaymentRow(id)!, decision);
    return toApi(getPaymentRow(id)!);
  });
}

function insertPayment(fields: Record<string, string | number | null>): void {
  const keys = Object.keys(fields);
  db.prepare(`INSERT INTO payments (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).run(
    ...keys.map((k) => fields[k]),
  );
}

async function issuerDecision(profile: CardProfile, amount: number, cvvOk: boolean): Promise<string> {
  if (profile.delayMs) await sleep(profile.delayMs);
  if (!cvvOk) return '82';
  if (profile.responseCode !== '00') return profile.responseCode;
  if (profile.limit !== undefined && amount > profile.limit) return '51';
  return '00';
}

function applyAuthorization(p: PaymentRow, code: string): void {
  const auto = p.capture_mode === 'AUTO';
  const txnType = auto ? 'SALE' : 'AUTH';
  if (code === '00') {
    update(p.id, {
      status: auto ? 'CAPTURED' : 'AUTHORIZED',
      captured_amount: auto ? p.amount : 0,
      auth_code: randomDigits(6),
      rrn: randomDigits(12),
      response_code: '00',
      response_message: RESPONSE_MESSAGES['00'],
      failure_reason: null,
    });
    insertTxn(p, txnType, p.amount, 'SUCCESS', '00');
  } else {
    update(p.id, {
      status: 'FAILED',
      response_code: code,
      response_message: RESPONSE_MESSAGES[code] ?? 'İşlem reddedildi',
      failure_reason: 'ISSUER_DECLINED',
    });
    insertTxn(p, txnType, p.amount, 'FAILED', code);
  }
}

// ---------------------------------------------------------------------------
// 3D Secure (ACS simülasyonu)
// ---------------------------------------------------------------------------

export async function submitOtp(paymentId: string, otp: unknown) {
  const p = getPaymentRow(paymentId);
  if (!p) throw new ApiError(404, 'PAYMENT_NOT_FOUND', `Ödeme bulunamadı: ${paymentId}`);
  if (p.status !== 'PENDING_3DS') {
    throw new ApiError(409, 'INVALID_STATE', `3DS doğrulaması sadece PENDING_3DS durumunda yapılabilir (mevcut: ${p.status})`);
  }
  const ref = JSON.parse(p.card_ref ?? '{}') as CardRef;
  const profile = findCard(ref.pan)!;

  const fail3ds = () =>
    tx(() => {
      update(p.id, { status: 'FAILED', three_ds_status: 'FAILED', failure_reason: '3DS_AUTH_FAILED', three_ds_attempts: p.three_ds_attempts + 1 });
      insertTxn(p, 'THREEDS', 0, 'FAILED', null);
      return { result: '3DS_FAILED', payment: toApi(getPaymentRow(p.id)!) };
    });

  if (profile.acsAlwaysFails) return fail3ds();

  if (otp !== OTP_CODE) {
    const attempts = p.three_ds_attempts + 1;
    if (attempts >= MAX_OTP_ATTEMPTS) return fail3ds();
    update(p.id, { three_ds_attempts: attempts });
    return { result: 'WRONG_OTP', remainingAttempts: MAX_OTP_ATTEMPTS - attempts, payment: toApi(getPaymentRow(p.id)!) };
  }

  tx(() => {
    update(p.id, { three_ds_status: 'SUCCESS', three_ds_attempts: p.three_ds_attempts + 1 });
    insertTxn(p, 'THREEDS', 0, 'SUCCESS', null);
  });
  const decision = await issuerDecision(profile, p.amount, ref.cvvOk);
  return tx(() => {
    applyAuthorization(getPaymentRow(p.id)!, decision);
    const final = getPaymentRow(p.id)!;
    return { result: final.status === 'FAILED' ? 'AUTH_FAILED' : 'SUCCESS', payment: toApi(final) };
  });
}

// ---------------------------------------------------------------------------
// Kapama (capture / postauth)
// ---------------------------------------------------------------------------

export function capturePayment(merchant: Merchant, id: string, body: unknown) {
  const p = getMerchantPayment(merchant, id);
  const requested = validateOptionalAmount(body);
  if (p.status !== 'AUTHORIZED') {
    throw new ApiError(409, 'INVALID_STATE', `Kapama sadece AUTHORIZED durumunda yapılabilir (mevcut: ${p.status})`);
  }
  const amount = requested ?? p.amount;
  if (amount > p.amount) {
    throw new ApiError(422, 'CAPTURE_AMOUNT_EXCEEDED', `Kapama tutarı provizyon tutarını aşamaz (provizyon: ${p.amount})`);
  }
  return tx(() => {
    update(p.id, { status: 'CAPTURED', captured_amount: amount });
    insertTxn(p, 'CAPTURE', amount, 'SUCCESS', '00');
    return toApi(getPaymentRow(p.id)!);
  });
}

// ---------------------------------------------------------------------------
// İptal (void) — gün sonundan önce
// ---------------------------------------------------------------------------

export function voidPayment(merchant: Merchant, id: string) {
  const p = getMerchantPayment(merchant, id);

  if (p.status === 'VOIDED' && defect('R1-A')) {
    tx(() => insertTxn(p, 'VOID', p.captured_amount || p.amount, 'SUCCESS', '00'));
    return toApi(getPaymentRow(p.id)!);
  }
  if (p.status === 'FAILED' && defect('R1-C')) {
    return tx(() => {
      update(p.id, { status: 'VOIDED' });
      insertTxn(p, 'VOID', p.amount, 'SUCCESS', '00');
      return toApi(getPaymentRow(p.id)!);
    });
  }

  if (p.status === 'SETTLED' || p.status === 'PARTIALLY_REFUNDED' || p.status === 'REFUNDED') {
    throw new ApiError(409, 'INVALID_STATE', 'Gün sonu yapılmış işlem iptal edilemez, iade (refund) kullanın');
  }
  if (p.status !== 'AUTHORIZED' && p.status !== 'CAPTURED') {
    throw new ApiError(409, 'INVALID_STATE', `İptal sadece AUTHORIZED veya CAPTURED durumunda yapılabilir (mevcut: ${p.status})`);
  }
  const amount = p.status === 'CAPTURED' ? p.captured_amount : p.amount;
  return tx(() => {
    update(p.id, { status: 'VOIDED' });
    insertTxn(p, 'VOID', amount, 'SUCCESS', '00');
    return toApi(getPaymentRow(p.id)!);
  });
}

// ---------------------------------------------------------------------------
// İade (refund) — gün sonundan sonra
// ---------------------------------------------------------------------------

export function refundPayment(merchant: Merchant, id: string, body: unknown) {
  const p = getMerchantPayment(merchant, id);
  const requested = validateOptionalAmount(body);
  if (p.status === 'CAPTURED') {
    throw new ApiError(409, 'INVALID_STATE', 'Gün sonu yapılmamış işlem iade edilemez, iptal (void) kullanın');
  }
  if (p.status !== 'SETTLED' && p.status !== 'PARTIALLY_REFUNDED') {
    throw new ApiError(409, 'INVALID_STATE', `İade sadece SETTLED veya PARTIALLY_REFUNDED durumunda yapılabilir (mevcut: ${p.status})`);
  }
  const remaining = p.captured_amount - p.refunded_amount;
  const amount = requested ?? remaining;
  if (amount > remaining) {
    throw new ApiError(422, 'REFUND_AMOUNT_EXCEEDED', `İade tutarı iade edilebilir tutarı aşamaz (kalan: ${remaining})`);
  }
  return tx(() => {
    const refunded = p.refunded_amount + amount;
    update(p.id, {
      refunded_amount: refunded,
      status: refunded === p.captured_amount ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
    });
    const refundId = insertTxn(p, 'REFUND', amount, 'SUCCESS', '00');
    return { refund: { id: refundId, amount, currency: p.currency, createdAt: nowIso() }, payment: toApi(getPaymentRow(p.id)!) };
  });
}

// ---------------------------------------------------------------------------
// Sorgular
// ---------------------------------------------------------------------------

export function listPayments(merchant: Merchant, query: URLSearchParams) {
  const where = ['merchant_id = ?'];
  const params: (string | number)[] = [merchant.id];
  const orderId = query.get('orderId');
  const status = query.get('status');
  if (orderId) {
    where.push('order_id = ?');
    params.push(orderId);
  }
  if (status) {
    if (!(STATUSES as readonly string[]).includes(status)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'İstek doğrulanamadı', [{ field: 'status', message: `Şunlardan biri olmalı: ${STATUSES.join(', ')}` }]);
    }
    where.push('status = ?');
    params.push(status);
  }
  const limitRaw = query.get('limit');
  const limit = limitRaw === null ? 20 : Number(limitRaw);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'İstek doğrulanamadı', [{ field: 'limit', message: '1-100 arasında tam sayı olmalı' }]);
  }
  const rows = db
    .prepare(`SELECT * FROM payments WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ?`)
    .all(...params, limit) as unknown as PaymentRow[];
  return { data: rows.map(toApi), count: rows.length };
}

export function listTransactions(merchant: Merchant, id: string) {
  const p = getMerchantPayment(merchant, id);
  const rows = db
    .prepare('SELECT * FROM transactions WHERE payment_id = ? ORDER BY created_at ASC, rowid ASC')
    .all(p.id) as Record<string, unknown>[];
  return {
    paymentId: p.id,
    data: rows.map((t) => ({
      id: t.id,
      type: t.type,
      amount: t.amount,
      currency: t.currency,
      status: t.status,
      responseCode: t.response_code,
      settlementBatch: t.settlement_batch,
      createdAt: t.created_at,
    })),
  };
}
