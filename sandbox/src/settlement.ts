import fs from 'node:fs';
import path from 'node:path';
import { db, tx } from './db.ts';
import { SETTLEMENT_DIR, defect } from './config.ts';
import { addDays, businessDate, nowIso } from './util.ts';

/** Taksit sayısına göre komisyon oranı (baz puan; 249 = %2,49) */
export const COMMISSION_BPS: Record<number, number> = { 1: 249, 2: 349, 3: 349, 6: 549, 9: 749, 12: 949 };

interface Line {
  batch_id: string;
  merchant_id: string;
  payment_id: string;
  order_id: string;
  txn_id: string;
  txn_type: string;
  txn_date: string;
  currency: string;
  installment: number;
  amount: number;
  commission_rate: string;
  commission_amount: number;
  net_amount: number;
  value_date: string;
}

const COLUMNS: (keyof Line)[] = [
  'batch_id', 'merchant_id', 'payment_id', 'order_id', 'txn_id', 'txn_type', 'txn_date', 'currency',
  'installment', 'amount', 'commission_rate', 'commission_amount', 'net_amount', 'value_date',
];

/** Gün sonu: CAPTURED işlemleri ve gün içindeki iadeleri mutabakat dosyasına yazar. */
export function runSettlement() {
  const date = businessDate();
  const seq = (db.prepare('SELECT COUNT(*) AS n FROM settlement_batches WHERE business_date = ?').get(date) as { n: number }).n + 1;
  const batchId = `stl_${date.replaceAll('-', '')}_${String(seq).padStart(2, '0')}`;
  const fileName = `${batchId}.csv`;
  const valueDate = addDays(date, 1);
  const settledAt = nowIso();

  return tx(() => {
    const lines: Line[] = [];
    const statuses = defect('R1-B') ? `('CAPTURED','AUTHORIZED')` : `('CAPTURED')`;
    const payments = db
      .prepare(`SELECT * FROM payments WHERE status IN ${statuses} AND settlement_batch IS NULL ORDER BY created_at`)
      .all() as Record<string, any>[];

    for (const p of payments) {
      const txns = db
        .prepare(`SELECT * FROM transactions WHERE payment_id = ? AND status = 'SUCCESS' AND type IN ('SALE','CAPTURE','AUTH') AND settlement_batch IS NULL ORDER BY rowid`)
        .all(p.id) as Record<string, any>[];
      // Provizyon+kapama akışında AUTH satırı mutabakata girmez, CAPTURE girer.
      const settleable = txns.filter((t) => t.type !== 'AUTH' || p.status === 'AUTHORIZED');
      for (const t of settleable) {
        const bps = COMMISSION_BPS[p.installment] ?? 0;
        const commission = Math.round((t.amount * bps) / 10000);
        lines.push({
          batch_id: batchId, merchant_id: p.merchant_id, payment_id: p.id, order_id: p.order_id, txn_id: t.id,
          txn_type: t.type === 'CAPTURE' || t.type === 'AUTH' ? 'SALE' : t.type, txn_date: t.created_at,
          currency: p.currency, installment: p.installment, amount: t.amount,
          commission_rate: (bps / 100).toFixed(2), commission_amount: commission, net_amount: t.amount - commission,
          value_date: valueDate,
        });
        db.prepare('UPDATE transactions SET settlement_batch = ? WHERE id = ?').run(batchId, t.id);
      }
      db.prepare(`UPDATE payments SET status = 'SETTLED', settlement_batch = ?, settled_at = ?, updated_at = ? WHERE id = ?`)
        .run(batchId, settledAt, settledAt, p.id);
    }

    const refunds = db
      .prepare(
        `SELECT t.*, p.order_id, p.installment FROM transactions t JOIN payments p ON p.id = t.payment_id
         WHERE t.type = 'REFUND' AND t.status = 'SUCCESS' AND t.settlement_batch IS NULL ORDER BY t.rowid`,
      )
      .all() as Record<string, any>[];
    for (const r of refunds) {
      lines.push({
        batch_id: batchId, merchant_id: r.merchant_id, payment_id: r.payment_id, order_id: r.order_id, txn_id: r.id,
        txn_type: 'REFUND', txn_date: r.created_at, currency: r.currency, installment: r.installment,
        amount: -r.amount, commission_rate: '0.00', commission_amount: 0, net_amount: -r.amount, value_date: valueDate,
      });
      db.prepare('UPDATE transactions SET settlement_batch = ? WHERE id = ?').run(batchId, r.id);
    }

    const csv = [COLUMNS.join(';'), ...lines.map((l) => COLUMNS.map((c) => String(l[c])).join(';'))].join('\n') + '\n';
    fs.mkdirSync(SETTLEMENT_DIR, { recursive: true });
    fs.writeFileSync(path.join(SETTLEMENT_DIR, fileName), csv, 'utf8');

    db.prepare('INSERT INTO settlement_batches (id, business_date, file_name, line_count, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(batchId, date, fileName, lines.length, settledAt);

    const totals: Record<string, { currency: string; sales: number; refunds: number; commission: number; net: number }> = {};
    for (const l of lines) {
      const t = (totals[l.currency] ??= { currency: l.currency, sales: 0, refunds: 0, commission: 0, net: 0 });
      if (l.txn_type === 'REFUND') t.refunds += -l.amount;
      else t.sales += l.amount;
      t.commission += l.commission_amount;
      t.net += l.net_amount;
    }

    return {
      batchId,
      businessDate: date,
      valueDate,
      fileName: `data/settlement/${fileName}`,
      lineCount: lines.length,
      settledPayments: payments.length,
      settledRefunds: refunds.length,
      totals: Object.values(totals),
    };
  });
}

export function listBatches() {
  const rows = db.prepare('SELECT * FROM settlement_batches ORDER BY created_at DESC').all() as Record<string, unknown>[];
  return {
    data: rows.map((b) => ({
      batchId: b.id,
      businessDate: b.business_date,
      fileName: `data/settlement/${b.file_name}`,
      lineCount: b.line_count,
      createdAt: b.created_at,
    })),
  };
}
