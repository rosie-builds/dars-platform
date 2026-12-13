'use strict';
const crypto = require('node:crypto');
const { now } = require('./db');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.startsWith('scrypt$')) return false;
  const [, salt, hash] = stored.split('$');
  const test = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(test, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const created = now();
  const expires = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?,?,?,?)').run(token, userId, created, expires);
  return token;
}

function destroySession(db, token) {
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

function userFromToken(db, token) {
  if (!token) return null;
  const row = db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token = ? AND s.expires_at > ?`).get(token, now());
  if (!row) return null;
  if (row.status !== 'active') return null;
  return row;
}

function log(db, actorId, action, meta) {
  db.prepare('INSERT INTO activity (actor_id, action, meta, created_at) VALUES (?,?,?,?)')
    .run(actorId || null, action, meta || '', now());
}

module.exports = { hashPassword, verifyPassword, createSession, destroySession, userFromToken, log };
