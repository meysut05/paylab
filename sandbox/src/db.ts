import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { DATA_DIR, ensureDirs } from './config.ts';

ensureDirs();

export const DB_PATH = path.join(DATA_DIR, 'paylab.db');
export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = DELETE; PRAGMA busy_timeout = 5000;');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS merchants (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  api_key     TEXT NOT NULL UNIQUE,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id                 TEXT PRIMARY KEY,
  merchant_id        TEXT NOT NULL REFERENCES merchants(id),
  order_id           TEXT NOT NULL,
  status             TEXT NOT NULL,
  amount             INTEGER NOT NULL,
  currency           TEXT NOT NULL,
  installment        INTEGER NOT NULL DEFAULT 1,
  capture_mode       TEXT NOT NULL,           -- AUTO (satış) / MANUAL (provizyon)
  captured_amount    INTEGER NOT NULL DEFAULT 0,
  refunded_amount    INTEGER NOT NULL DEFAULT 0,
  card_brand         TEXT,
  card_type          TEXT,
  card_country       TEXT,
  card_bin           TEXT,
  card_last4         TEXT,
  card_holder        TEXT,
  card_ref           TEXT,                    -- 3DS sonrası yetkilendirme için test kartı referansı
  three_ds           INTEGER NOT NULL DEFAULT 0,
  three_ds_status    TEXT,                    -- PENDING / SUCCESS / FAILED
  three_ds_attempts  INTEGER NOT NULL DEFAULT 0,
  return_url         TEXT,
  auth_code          TEXT,
  rrn                TEXT,
  response_code      TEXT,
  response_message   TEXT,
  failure_reason     TEXT,
  settlement_batch   TEXT,
  settled_at         TEXT,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_payments_order ON payments(merchant_id, order_id);

CREATE TABLE IF NOT EXISTS transactions (
  id                TEXT PRIMARY KEY,
  payment_id        TEXT NOT NULL REFERENCES payments(id),
  merchant_id       TEXT NOT NULL,
  type              TEXT NOT NULL,            -- SALE / AUTH / CAPTURE / VOID / REFUND / THREEDS
  amount            INTEGER NOT NULL,
  currency          TEXT NOT NULL,
  status            TEXT NOT NULL,            -- SUCCESS / FAILED
  response_code     TEXT,
  settlement_batch  TEXT,
  created_at        TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_txn_payment ON transactions(payment_id);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  merchant_id    TEXT NOT NULL,
  idem_key       TEXT NOT NULL,
  request_hash   TEXT NOT NULL,
  status_code    INTEGER NOT NULL,
  response_body  TEXT NOT NULL,
  created_at     TEXT NOT NULL,
  PRIMARY KEY (merchant_id, idem_key)
);

CREATE TABLE IF NOT EXISTS settlement_batches (
  id                 TEXT PRIMARY KEY,
  business_date      TEXT NOT NULL,
  file_name          TEXT NOT NULL,
  line_count         INTEGER NOT NULL,
  created_at         TEXT NOT NULL
);
`;

export const MERCHANTS = [
  { id: 'mrc_demo_market', name: 'Demo Market A.Ş.', apiKey: 'sk_test_demo_market_001' },
  { id: 'mrc_kitapci', name: 'Kitapçı Ltd. Şti.', apiKey: 'sk_test_kitapci_002' },
];

export function initDb(): void {
  db.exec(SCHEMA);
  const count = (db.prepare('SELECT COUNT(*) AS n FROM merchants').get() as { n: number }).n;
  if (count === 0) seed();
}

function seed(): void {
  const now = new Date().toISOString();
  const stmt = db.prepare('INSERT INTO merchants (id, name, api_key, created_at) VALUES (?, ?, ?, ?)');
  for (const m of MERCHANTS) stmt.run(m.id, m.name, m.apiKey, now);
}

export function resetDb(): void {
  db.exec(`
    DROP TABLE IF EXISTS idempotency_keys;
    DROP TABLE IF EXISTS transactions;
    DROP TABLE IF EXISTS payments;
    DROP TABLE IF EXISTS settlement_batches;
    DROP TABLE IF EXISTS merchants;
  `);
  initDb();
}

export function tx<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
