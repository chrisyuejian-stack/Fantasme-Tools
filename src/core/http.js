export const ID_RE = /^[A-Za-z0-9_\-.~:@+]{1,200}$/;
export const LOGIN_RE = /^[a-z0-9@._+\-]{2,64}$/;
export const ROLES = new Set(['admin', 'editor', 'viewer']);
export const MAX_DOC = 256 * 1024;
export const COOKIE = 'fq_session';
export const SESSION_MS = 30 * 864e5;
export const RENEW_MS = 7 * 864e5;
export const PBKDF2_ITER = 6000;
export const FAIL_WINDOW = 15 * 60000;
export const FAIL_LIMIT = 8;
export const FAIL_LIMIT_IP = 40;

export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function json(data, status = 200, extraHeaders) {
  const h = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  };
  return new Response(JSON.stringify(data), {
    status,
    headers: Object.assign(h, extraHeaders || {}),
  });
}

export function rawResponse(text, extraHeaders) {
  const h = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  };
  return new Response(text, { status: 200, headers: Object.assign(h, extraHeaders || {}) });
}

const enc = new TextEncoder();

export function toB64(buf) {
  const u = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s);
}

export function fromB64(s) {
  const b = atob(s);
  const u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}

export function toHex(buf) {
  return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function randomBytes(n) {
  return crypto.getRandomValues(new Uint8Array(n));
}

export async function sha256hex(s) {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}

export function sameString(a, b) {
  a = String(a);
  b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export async function hashPassword(password, saltB64, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(saltB64), iterations: iter },
    key,
    256
  );
  return toB64(bits);
}

export async function newPasswordRecord(password) {
  const salt = toB64(randomBytes(16));
  return { salt, iter: PBKDF2_ITER, hash: await hashPassword(password, salt, PBKDF2_ITER) };
}

export function generatePassword() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const r = randomBytes(10);
  let s = '';
  for (let i = 0; i < 10; i++) s += alphabet[r[i] % alphabet.length];
  return s.slice(0, 5) + '-' + s.slice(5);
}

export function checkNewPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) {
    throw new HttpError(400, 'weak_password', '密码至少 8 位。');
  }
  if (pw.length > 128) {
    throw new HttpError(400, 'bad_request', '密码太长。');
  }
}

export function normLogin(s) {
  return String(s || '').trim().toLowerCase();
}

export function cookieValue(request, name) {
  const c = request.headers.get('cookie') || '';
  const m = c.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : null;
}

export async function body(request) {
  const text = await request.text();
  if (text.length > MAX_DOC) {
    throw new HttpError(413, 'too_large', '内容太长，单条不能超过 256 KB。');
  }
  try {
    return text ? JSON.parse(text) : {};
  } catch (_) {
    throw new HttpError(400, 'bad_request', '内容不是有效的 JSON。');
  }
}

export async function readJsonBody(request, max) {
  const text = await request.text();
  if (text.length > max) {
    throw new HttpError(413, 'too_large', '内容太大，请精简后重试。');
  }
  try {
    return text ? JSON.parse(text) : {};
  } catch (_) {
    throw new HttpError(400, 'bad_request', '内容不是有效的 JSON。');
  }
}

export function guardWrite(request, url) {
  if (request.headers.get('x-fq') !== '1') {
    throw new HttpError(403, 'csrf', '请求来源不对，请刷新页面重试。');
  }
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) {
    throw new HttpError(403, 'csrf', '请求来源不对，请刷新页面重试。');
  }
}
