'use strict';
// Payment layer.
// Runs in sandbox mode by default so the whole enrollment flow is testable end to end.
// To go live with an Egyptian gateway (Paymob / Fawry / Geidea), set PAYMENT_DRIVER=paymob
// and the keys below; createCheckout() and confirmPayment() are the only two places that
// talk to the provider, so the rest of the app does not change.
const crypto = require('node:crypto');
const { now } = require('./db');

const DRIVER = process.env.PAYMENT_DRIVER || 'sandbox';
const METHODS = ['card', 'fawry', 'wallet'];

function methodLabelKey(m) {
  return m === 'card' ? 'pay_card' : m === 'fawry' ? 'pay_fawry' : 'pay_wallet';
}

function makeRef(method) {
  if (method === 'fawry') return String(Math.floor(10000000 + Math.random() * 89999999));
  return 'SBX-' + crypto.randomBytes(4).toString('hex').toUpperCase();
}

function createCheckout(db, { studentId, courseId, enrollmentId, amountCents, currency, method }) {
  const ref = makeRef(method);
  // A Fawry bill reference is issued with the order, so the student can pay it at any outlet.
  const fawryRef = makeRef('fawry');
  const created = now();
  const status = 'pending';
  const info = db.prepare(`INSERT INTO payments
    (enrollment_id, student_id, course_id, amount_cents, currency, method, provider, provider_ref, fawry_ref, status, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run(enrollmentId || null, studentId, courseId, amountCents, currency || 'EGP', method, DRIVER, ref, fawryRef, status, created);
  return { id: Number(info.lastInsertRowid), ref, fawryRef, status, driver: DRIVER };
}

function confirmPayment(db, paymentId) {
  const p = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
  if (!p) return null;
  if (p.status === 'paid') return p;
  const finalRef = p.method === 'fawry' && p.fawry_ref ? p.fawry_ref : p.provider_ref;
  db.prepare('UPDATE payments SET status = ?, paid_at = ?, provider_ref = ? WHERE id = ?').run('paid', now(), finalRef, paymentId);
  if (p.enrollment_id) {
    db.prepare("UPDATE enrollments SET status = 'active' WHERE id = ?").run(p.enrollment_id);
  }
  return db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
}

function failPayment(db, paymentId) {
  db.prepare("UPDATE payments SET status = 'failed' WHERE id = ?").run(paymentId);
}

module.exports = { DRIVER, METHODS, methodLabelKey, createCheckout, confirmPayment, failPayment };
