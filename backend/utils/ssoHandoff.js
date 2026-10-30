// ─────────────────────────────────────────────────────────────────────────────
// Single sign-on hand-over to a module on ANOTHER server.
// IDENTICAL copy lives in ePULSE and in every such module (SAM) — keep them in sync.
//
// The eil_sso cookie (utils/sso.js) only reaches modules on the same host as
// ePULSE. For a module elsewhere, the gateway link goes to ePULSE's
// /sso/go/<APP>, which sends the browser on to the module with a one-time
// ticket in the URL: { typ: 'handoff', sub: employeeId, app, exp, jti },
// signed with SSO_SECRET (the SAME value in every app's .env).
// A ticket is for one named app, valid 60 seconds, and accepted only once.
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

const crypto = require('crypto');

const TTL_MS = 60 * 1000;
const used = new Map(); // jti -> exp, so a ticket can't be replayed while still valid

function secret() {
  const s = process.env.SSO_SECRET;
  if (!s || s.length < 32) throw new Error('SSO_SECRET missing or too short (min 32 chars) in .env');
  return s;
}

const b64url = (buf) => Buffer.from(buf).toString('base64url');
const hmac = (data) => crypto.createHmac('sha256', secret()).update(data).digest('base64url');

function sign(employeeId, app) {
  const payload = b64url(JSON.stringify({
    typ: 'handoff',
    sub: String(employeeId),
    app: String(app).toUpperCase(),
    exp: Date.now() + TTL_MS,
    jti: crypto.randomBytes(12).toString('hex'),
  }));
  return `${payload}.${hmac(payload)}`;
}

// Returns the employee ID if the ticket is genuine, for this app, not expired
// and not used before — else null. A successful check uses the ticket up.
function verify(ticket, app) {
  if (!ticket || typeof ticket !== 'string' || !ticket.includes('.')) return null;
  const [payload, sig] = ticket.split('.');
  let expected;
  try { expected = hmac(payload); } catch { return null; }
  const a = Buffer.from(sig || ''), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let t;
  try { t = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); } catch { return null; }
  const now = Date.now();
  if (t.typ !== 'handoff' || t.app !== String(app).toUpperCase() || !t.sub || !(t.exp > now) || !t.jti) return null;
  for (const [k, exp] of used) if (exp <= now) used.delete(k);
  if (used.has(t.jti)) return null;
  used.set(t.jti, t.exp);
  return t.sub;
}

module.exports = { sign, verify };
