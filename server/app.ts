import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, statSync, createReadStream } from 'node:fs';
import { extname, isAbsolute, join, normalize, relative, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { LiveHub, MAX_PLAYERS, sanitizeContent, sanitizeRoster, sanitizeSettings, type LiveRoom } from '../src/live/engine';
import { hashRecovery, lockMs, newRecoveryCodes, newTotpSecret, otpauthUrl, verifyTotp } from './security';
import { OFF, OAuthError, accountEmail, authorizationUrl, displayNameOf, exchangeAppleCode, exchangeCode, hashState, markIosToken, publicProviders, randomUrlToken, revokeAppleToken, revokeTarget, verifyIdToken, type OAuthConfig } from './oauth';
import { RateLimiter, hashPassword, hashToken, newToken, passwordProblem, validateEmail, verifyPassword } from './auth';

export interface Config {
  db: DatabaseSync;
  /** directory with the built web app to serve (optional) */
  staticDir?: string;
  registration: 'open' | 'closed';
  sessionDays: number;
  /** extra allowed Origins for cross-origin dev setups */
  allowedOrigins: string[];
  secureCookies: 'auto' | boolean;
  /** sign-ups allowed per IP per hour (default 5) */
  registerLimitPerHour?: number;
  /** sign in with Google and other providers; absent or disabled means none of its routes exist (see server/oauth.ts) */
  oauth?: OAuthConfig;
}

/** Version of the sync wire format. Clients send theirs; a server that does not understand a newer one says so instead of guessing. */
const PROTOCOL = 1;
const MAX_BODY = 6 * 1024 * 1024;
const MAX_CHANGES = 1000;
const MAX_PAYLOAD = 256 * 1024;
const MAX_RECORDS_PER_USER = 200_000;
const MAX_BYTES_PER_USER = 100 * 1024 * 1024;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** What each synced table must look like. A deletion carries no body, so only a live record is checked. Unknown extra fields are allowed (newer clients). */
const SHAPES: Record<string, (p: Record<string, unknown>) => boolean> = {
  notes: (p) => typeof p.body === 'string' && (p.title === undefined || typeof p.title === 'string') && (p.tags === undefined || (Array.isArray(p.tags) && p.tags.every((t) => typeof t === 'string'))),
  highlights: (p) => typeof p.ref === 'string' && typeof p.color === 'string',
  bookmarks: (p) => typeof p.ref === 'string',
  journal: (p) => typeof p.date === 'string',
  userLinks: (p) => typeof p.url === 'string' && /^https?:\/\//i.test(p.url) && typeof p.ref === 'string',
  media: (p) => typeof p.url === 'string' && /^https?:\/\//i.test(p.url),
  settings: (p) => Object.values(p).every((v) => v === null || ['string', 'number', 'boolean', 'object'].includes(typeof v)),
};
function payloadOk(table: string, payload: unknown, deleted: boolean) {
  if (!isObj(payload)) return deleted && (payload === undefined || payload === null);
  if (deleted) return true;
  const check = SHAPES[table];
  return check ? check(payload) : true;
}
const SYNC_TABLES = new Set(['notes', 'highlights', 'bookmarks', 'folders', 'collections', 'userXrefs', 'journal', 'userPlans', 'saved', 'media', 'userLinks', 'planProgress', 'episodeProgress', 'libraryProgress', 'classes', 'classwork', 'queue', 'savedSearches', 'memory', 'settings']);


/** Is this address one a feed fetch must never reach (loopback, private ranges, link-local, metadata services)? */
export function privateAddress(ip: string): boolean {
  if (ip.includes(':')) { const l = ip.toLowerCase(); return l === '::1' || l === '::' || l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe8') || l.startsWith('fe9') || l.startsWith('fea') || l.startsWith('feb') || l.startsWith('::ffff:') && privateAddress(l.slice(7)); }
  const [a, b] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf', '.xml': 'application/xml', '.epub': 'application/epub+zip' };

/** compressed copies of static files, kept until the file changes, so each request does not compress again */
const gzCache = new Map<string, { mtime: number; body: Buffer }>();

/** How far ahead of the server's clock a client's edit time may be before it is capped. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "media-src https: blob:",
  "connect-src 'self' https://litcal.johnromanodorazio.com https://orthocal.info wss://broker.emqx.io:8084 wss://broker.hivemq.com:8884 wss://test.mosquitto.org:8081 wss://mqtt.eclipseprojects.io:443 https://itunes.apple.com https://api.rss2json.com",
  "frame-src https://fireside.fm https://www.youtube-nocookie.com https://open.spotify.com https://embed.podcasts.apple.com https://player.vimeo.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export function createApp(cfg: Config): Server {
  const { db } = cfg;
  const loginLimit = new RateLimiter(10, 10 * 60_000);
  const oauthLimit = new RateLimiter(30, 10 * 60_000);
  const registerLimit = new RateLimiter(cfg.registerLimitPerHour ?? 5, 60 * 60_000);
  // live classroom sessions (kept in memory; a session is meant to last one class)
  const hub = new LiveHub();
  const createLimit = new RateLimiter(20, 60 * 60_000);
  const joinLimit = new RateLimiter(80, 10 * 60_000);
  const feedLimit = new RateLimiter(60, 10 * 60_000);
  const streams = new Map<string, Set<{ res: ServerResponse; role: 'host' | 'player'; token?: string; seen: number }>>();
  const MAX_STREAMS_PER_ROOM = MAX_PLAYERS + 5;
  const pushRoom = (room: LiveRoom, force = false) => {
    for (const c of streams.get(room.code) ?? []) {
      if (!force && c.seen === room.version) continue;
      c.seen = room.version;
      c.res.write(`data: ${JSON.stringify(room.view(c.role, c.token))}\n\n`);
    }
  };
  const liveTimer = setInterval(() => {
    for (const room of hub.rooms.values()) { room.tick(); pushRoom(room); }
    for (const [code, set] of streams) { if (!hub.get(code)) { for (const c of set) c.res.end(); streams.delete(code); } }
    hub.sweep();
  }, 500);
  liveTimer.unref();
  const keepAlive = setInterval(() => { for (const set of streams.values()) for (const c of set) c.res.write(': keep\n\n'); }, 15_000);
  keepAlive.unref();

  const q = {
    userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    userById: db.prepare('SELECT id, email, display_name, created_at FROM users WHERE id = ?'),
    insertUser: db.prepare('INSERT INTO users (id, email, display_name, pass_hash, created_at) VALUES (?, ?, ?, ?, ?)'),
    insertSession: db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, user_agent, last_seen) VALUES (?, ?, ?, ?, ?, ?)'),
    session: db.prepare('SELECT s.user_id, s.expires_at, s.last_seen FROM sessions s WHERE s.token_hash = ?'),
    touchSession: db.prepare('UPDATE sessions SET last_seen = ? WHERE token_hash = ?'),
    listSessions: db.prepare('SELECT token_hash, created_at, expires_at, last_seen, user_agent FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY COALESCE(last_seen, created_at) DESC'),
    userCount: db.prepare('SELECT COUNT(*) AS n FROM users'),
    stats: db.prepare('SELECT tbl, COUNT(*) AS n, SUM(deleted) AS gone FROM records WHERE user_id = ? GROUP BY tbl'),
    delSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    delUserSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
    delUser: db.prepare('DELETE FROM users WHERE id = ?'),
    setPass: db.prepare('UPDATE users SET pass_hash = ? WHERE id = ?'),
    bump: db.prepare('UPDATE users SET seq = seq + 1 WHERE id = ? RETURNING seq'),
    getRec: db.prepare('SELECT updated_at, LENGTH(CAST(payload AS BLOB)) AS len FROM records WHERE user_id = ? AND tbl = ? AND uid = ?'),
    upsert: db.prepare(`INSERT INTO records (user_id, tbl, uid, updated_at, deleted, payload, seq) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, tbl, uid) DO UPDATE SET updated_at = excluded.updated_at, deleted = excluded.deleted, payload = excluded.payload, seq = excluded.seq`),
    since: db.prepare('SELECT tbl, uid, updated_at, deleted, payload, seq FROM records WHERE user_id = ? AND seq > ? ORDER BY seq LIMIT ?'),
    count: db.prepare('SELECT COUNT(*) AS n FROM records WHERE user_id = ?'),
    // sizes are counted in bytes, as the Supabase backend counts them (LENGTH of TEXT would count characters)
    bytes: db.prepare('SELECT COALESCE(SUM(LENGTH(CAST(payload AS BLOB))), 0) AS n FROM records WHERE user_id = ?'),
    all: db.prepare('SELECT tbl, uid, updated_at, deleted, payload FROM records WHERE user_id = ? AND deleted = 0'),
    expire: db.prepare('DELETE FROM sessions WHERE expires_at < ?'),
  };

  const isSecure = (req: IncomingMessage) => (cfg.secureCookies === 'auto' ? req.headers['x-forwarded-proto'] === 'https' : cfg.secureCookies);
  // X-Forwarded-For is only believed when the operator says a trusted proxy sets it (TRUST_PROXY=1); otherwise a client could invent addresses to dodge the rate limits
  const trustProxy = process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true';
  const clientIp = (req: IncomingMessage) => (trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',').pop()!.trim() : '') || req.socket.remoteAddress || '';
  // a hash made once, so a login for an account that does not exist costs the same single check as one that does
  const dummyHash = hashPassword('not-a-real-password');

  function json(res: ServerResponse, status: number, body: unknown, headers: Record<string, string | string[]> = {}) {
    const data = Buffer.from(JSON.stringify(body));
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': data.length, ...headers });
    res.end(data);
  }

  async function readJson(req: IncomingMessage): Promise<any> {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req) {
      size += (c as Buffer).length;
      if (size > MAX_BODY) throw new HttpError(413, 'Request too large.');
      chunks.push(c as Buffer);
    }
    if (!chunks.length) return {};
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw new HttpError(400, 'Invalid JSON.');
    }
  }

  function cookie(req: IncomingMessage, name: string): string | null {
    const h = req.headers.cookie;
    if (!h) return null;
    for (const part of h.split(';')) {
      const [k, ...v] = part.trim().split('=');
      if (k === name) return decodeURIComponent(v.join('='));
    }
    return null;
  }

  function sessionCookie(req: IncomingMessage, token: string, maxAgeSec: number) {
    return `sb_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}${isSecure(req) ? '; Secure' : ''}`;
  }

  function auth(req: IncomingMessage): { id: string } | null {
    const t = cookie(req, 'sb_session');
    if (!t) return null;
    const row = q.session.get(hashToken(t)) as any;
    if (!row || row.expires_at < Date.now()) return null;
    // record activity at most every five minutes, so a busy client does not write on every request
    if (!row.last_seen || Date.now() - row.last_seen > 300_000) q.touchSession.run(Date.now(), hashToken(t));
    return { id: row.user_id };
  }

  /** CSRF: state-changing requests must carry our header and, if an Origin is sent, come from this host or an allowed origin. */
  function csrfCheck(req: IncomingMessage) {
    // a provider that posts the result back from its own site (Apple) cannot carry our header; the one-time state in the request is what protects that route
    if (req.method === 'POST' && /^\/api\/auth\/oauth\/[a-z0-9-]+\/callback$/.test((req.url ?? '').split('?')[0])) return;
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return;
    if (req.headers['x-studybible'] !== '1') throw new HttpError(403, 'Missing X-StudyBible header.');
    const origin = req.headers.origin;
    if (origin) {
      const host = req.headers.host;
      const ok = origin === `http://${host}` || origin === `https://${host}` || cfg.allowedOrigins.includes(origin);
      if (!ok) throw new HttpError(403, 'Cross-origin request refused.');
    }
  }

  async function startSession(req: IncomingMessage, res: ServerResponse, userId: string, status = 200) {
    const token = newToken();
    const now = Date.now();
    const exp = now + cfg.sessionDays * 86400_000;
    q.insertSession.run(hashToken(token), userId, now, exp, String(req.headers['user-agent'] ?? '').slice(0, 200), now);
    const user = q.userById.get(userId) as any;
    json(res, status, { user: pub(user) }, { 'Set-Cookie': sessionCookie(req, token, cfg.sessionDays * 86400) });
  }

  /** Closed servers still let the very first account be created, so the owner can set up a private server. */
  const openForSignup = () => cfg.registration === 'open' || (q.userCount.get() as any).n === 0;
  const pub = (u: any) => ({ id: u.id, email: u.email, name: u.display_name ?? null, createdAt: u.created_at });

  /** a short record of security-relevant events on an account, shown to its owner (never passwords, codes or tokens) */
  const logEvent = (userId: string, event: string, detail?: string) => db.prepare('INSERT INTO security_log (user_id, at, event, detail) VALUES (?, ?, ?, ?)').run(userId, Date.now(), event, detail ? detail.slice(0, 200) : null);
  const BRAND = process.env.APP_NAME || 'Cathology';

  /** true when `code` is a valid authenticator code (once) or an unused recovery code for this user */
  function secondFactorOk(u: any, code: unknown): boolean {
    const c = String(code ?? '').trim();
    if (!c) return false;
    const step = verifyTotp(u.totp_secret, c, Date.now(), u.totp_last_step);
    if (step !== null) { db.prepare('UPDATE users SET totp_last_step = ? WHERE id = ?').run(step, u.id); return true; }
    const hashes: string[] = JSON.parse(u.recovery_hashes || '[]');
    const h = hashRecovery(c);
    if (hashes.includes(h)) { db.prepare('UPDATE users SET recovery_hashes = ? WHERE id = ?').run(JSON.stringify(hashes.filter((x) => x !== h)), u.id); logEvent(u.id, 'recovery-code-used', `${hashes.length - 1} left`); return true; }
    return false;
  }

  function deleteUserData(userId: string) {
    q.delUserSessions.run(userId);
    db.prepare('DELETE FROM records WHERE user_id = ?').run(userId);
    q.delUser.run(userId);
  }

  const oauth = cfg.oauth ?? OFF;
  const PASSWORDLESS = 'oauth$none';
  const hasPassword = (u: any) => typeof u.pass_hash === 'string' && !u.pass_hash.startsWith(PASSWORDLESS);

  /** Hands the person's stored Apple refresh token back to Apple before the account (or the Apple link) goes away, so the app disappears from their Apple ID. Best effort: a failure at Apple never blocks the removal, and the stored copy is deleted either way. */
  async function revokeAppleTokens(userId: string) {
    const row = db.prepare('SELECT token FROM apple_refresh_tokens WHERE user_id = ?').get(userId) as any;
    if (!row) return;
    db.prepare('DELETE FROM apple_refresh_tokens WHERE user_id = ?').run(userId);
    if (!oauth.enabled) return;
    const web = oauth.providers.find((p) => p.id === 'apple');
    const target = revokeTarget(String(row.token), web?.clientId ?? '', oauth.appleNative?.clientId ?? '');
    const p = oauth.appleNative && target === oauth.appleNative.clientId ? oauth.appleNative : web;
    if (p) { try { await revokeAppleToken(oauth, p, String(row.token)); } catch { /* Apple revocation is best effort */ } }
  }

  /** Sends the browser back to the app's account page (the app uses #/ routes) with a short result code. */
  function backToApp(res: ServerResponse, query: string, headers: Record<string, string> = {}) {
    res.writeHead(302, { Location: `${oauth.publicUrl.replace(/\/$/, '')}/#/account?${query}`, 'Cache-Control': 'no-store', ...headers });
    res.end();
  }

  /**
   * The native iOS sheet flow: the app collects an identity token and a one time code from Apple itself (no browser redirect), the server checks the token
   * against Apple's keys with the bundle id as the audience, finishes the same account logic the web callback runs, and swaps the code for a refresh token
   * (stored with the native marker) so the token can be handed back when the account is deleted.
   */
  async function appleNativeRoute(req: IncomingMessage, res: ServerResponse, method: string): Promise<boolean> {
    if (method !== 'POST') throw new HttpError(405, 'Use POST.');
    const native = oauth.enabled ? oauth.appleNative : undefined;
    if (!native) throw new HttpError(404, 'Not found.');
    if (!oauthLimit.take(clientIp(req))) throw new HttpError(429, 'Too many attempts. Wait a few minutes and try again.');
    const b = await readJson(req);
    const identityToken = String(b.identityToken ?? ''), nonce = String(b.nonce ?? ''), code = String(b.code ?? '');
    if (!identityToken || !nonce || !code) throw new HttpError(400, 'The sign in details from Apple are incomplete.');
    let claims;
    try { claims = await verifyIdToken(oauth, native, identityToken, nonce); }
    catch (e) { if (e instanceof OAuthError) throw new HttpError(401, 'Apple did not accept that sign in. Try again.'); throw e; }
    const subject = String(claims.sub);
    const mail = accountEmail(native, claims);
    // best effort: a failed swap never blocks the sign in itself; revocation on deletion is then skipped for this token
    const storeToken = async (userId: string) => {
      try {
        const { refreshToken } = await exchangeAppleCode(oauth, native, code);
        db.prepare('INSERT OR REPLACE INTO apple_refresh_tokens (user_id, subject, token, created_at) VALUES (?, ?, ?, ?)').run(userId, subject, markIosToken(refreshToken), Date.now());
      } catch { /* the sign in stands */ }
    };
    if (b.link === true) {
      const who = auth(req);
      if (!who) throw new HttpError(401, 'Not signed in.');
      const existing = db.prepare('SELECT user_id FROM identities WHERE provider = ? AND subject = ?').get('apple', subject) as any;
      if (existing && existing.user_id !== who.id) throw new HttpError(409, 'That Apple account is linked to a different account.');
      if (!existing) {
        db.prepare('INSERT INTO identities (provider, subject, user_id, email, created_at) VALUES (?, ?, ?, ?, ?)').run('apple', subject, who.id, mail.verified ? mail.email : null, Date.now());
        logEvent(who.id, 'sign-in-method-added', 'Apple');
      }
      await storeToken(who.id);
      return json(res, 200, { user: pub(q.userById.get(who.id)) }), true;
    }
    const existing = db.prepare('SELECT user_id FROM identities WHERE provider = ? AND subject = ?').get('apple', subject) as any;
    let userId: string;
    if (existing) {
      userId = existing.user_id;
    } else {
      if (mail.verified && q.userByEmail.get(mail.email)) throw new HttpError(409, 'An account with this email already exists. Sign in the usual way first, then add Apple from your account page.');
      if (!openForSignup()) throw new HttpError(403, 'New accounts are not being opened on this server right now.');
      if (!registerLimit.take(clientIp(req))) throw new HttpError(429, 'Too many attempts. Wait a few minutes and try again.');
      userId = randomUUID();
      q.insertUser.run(userId, mail.email, displayNameOf(claims), `${PASSWORDLESS}$${randomUrlToken(16)}`, Date.now());
      db.prepare('INSERT INTO identities (provider, subject, user_id, email, created_at) VALUES (?, ?, ?, ?, ?)').run('apple', subject, userId, mail.verified ? mail.email : null, Date.now());
      logEvent(userId, 'account-created', 'with Apple');
    }
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (u.totp_enabled) throw new HttpError(403, 'This account has a second step turned on, which the Apple sheet cannot ask for. Sign in with your password and code instead.');
    logEvent(userId, 'signed-in', 'with Apple');
    await storeToken(userId);
    await startSession(req, res, userId);
    return true;
  }

  /** Sign in with a provider: /start sends the person to the provider, /callback is where the provider sends them back. */
  async function oauthRoutes(req: IncomingMessage, res: ServerResponse, path: string, method: string): Promise<boolean> {
    if (path === '/api/auth/oauth/apple/native') return appleNativeRoute(req, res, method);
    const m = path.match(/^\/api\/auth\/oauth\/([a-z0-9-]+)\/(start|callback)$/);
    if (!m) return false;
    const provider = oauth.enabled ? oauth.providers.find((p) => p.id === m[1]) : undefined;
    if (!provider) throw new HttpError(404, 'Not found.');
    const url = new URL(req.url ?? '/', 'http://x');

    if (m[2] === 'start') {
      if (method !== 'GET') throw new HttpError(405, 'Use GET.');
      if (!oauthLimit.take(clientIp(req))) throw new HttpError(429, 'Too many attempts. Wait a few minutes and try again.');
      const link = url.searchParams.get('link') === '1';
      const who = link ? auth(req) : null;
      if (link && !who) return backToApp(res, 'sign_in_error=not_signed_in'), true;
      const state = randomUrlToken(), nonce = randomUrlToken(), verifier = randomUrlToken(48);
      db.prepare('DELETE FROM oauth_states WHERE expires_at < ?').run(Date.now());
      db.prepare('INSERT INTO oauth_states (state_hash, provider, verifier, nonce, link_user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(hashState(state), provider.id, verifier, nonce, who?.id ?? null, Date.now(), Date.now() + 10 * 60_000);
      res.writeHead(302, { Location: authorizationUrl(oauth, provider, { state, nonce, verifier }), 'Cache-Control': 'no-store' });
      res.end();
      return true;
    }

    // the callback: a GET with the result in the address, or (Apple) a form post
    let params = url.searchParams;
    if (method === 'POST') {
      const chunks: Buffer[] = []; let size = 0;
      for await (const c of req) { size += (c as Buffer).length; if (size > 64 * 1024) throw new HttpError(413, 'Request too large.'); chunks.push(c as Buffer); }
      params = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
    } else if (method !== 'GET') throw new HttpError(405, 'Use GET or POST.');
    const fail = (code: string) => (backToApp(res, `sign_in_error=${code}`), true);
    const state = params.get('state') ?? '';
    // the state is single-use: it is removed the moment it is looked up, so a replayed callback finds nothing
    const row = state ? (db.prepare('SELECT * FROM oauth_states WHERE state_hash = ?').get(hashState(state)) as any) : null;
    if (row) db.prepare('DELETE FROM oauth_states WHERE state_hash = ?').run(row.state_hash);
    if (!row || row.expires_at < Date.now() || row.provider !== provider.id) return fail('expired');
    if (params.get('error')) return fail(params.get('error') === 'access_denied' ? 'cancelled' : 'provider_error');
    const code = params.get('code');
    if (!code) return fail('provider_error');
    try {
      const { idToken, refreshToken } = await exchangeCode(oauth, provider, code, row.verifier);
      const claims = await verifyIdToken(oauth, provider, idToken, row.nonce);
      const subject = String(claims.sub);
      const existing = db.prepare('SELECT user_id FROM identities WHERE provider = ? AND subject = ?').get(provider.id, subject) as any;
      const mail = accountEmail(provider, claims);
      // Apple sends a refresh token with the web flow too: keep it (stored bare, which marks it as a web token) so it can be handed back if the account goes away
      const keepAppleToken = (userId: string) => { if (provider.id === 'apple' && refreshToken) db.prepare('INSERT OR REPLACE INTO apple_refresh_tokens (user_id, subject, token, created_at) VALUES (?, ?, ?, ?)').run(userId, subject, refreshToken, Date.now()); };

      // linking from an account that is already signed in
      if (row.link_user_id) {
        if (existing && existing.user_id !== row.link_user_id) return fail('already_linked_elsewhere');
        if (!existing) {
          db.prepare('INSERT INTO identities (provider, subject, user_id, email, created_at) VALUES (?, ?, ?, ?, ?)').run(provider.id, subject, row.link_user_id, mail.verified ? mail.email : null, Date.now());
          logEvent(row.link_user_id, 'sign-in-method-added', provider.name);
        }
        keepAppleToken(row.link_user_id);
        return backToApp(res, `linked=${provider.id}`), true;
      }

      let userId: string;
      if (existing) {
        userId = existing.user_id;
      } else {
        // An account that already uses this email is never joined to a provider by email alone (that would let anyone who controls a similar address take it over):
        // the owner signs in the usual way and adds the provider from their account page.
        if (mail.verified && q.userByEmail.get(mail.email)) return fail('email_in_use');
        if (!openForSignup()) return fail('registration_closed');
        if (!registerLimit.take(clientIp(req))) return fail('too_many');
        userId = randomUUID();
        // such an account has no password until its owner sets one; the stored value can never match a typed password
        q.insertUser.run(userId, mail.email, displayNameOf(claims), `${PASSWORDLESS}$${randomUrlToken(16)}`, Date.now());
        db.prepare('INSERT INTO identities (provider, subject, user_id, email, created_at) VALUES (?, ?, ?, ?, ?)').run(provider.id, subject, userId, mail.verified ? mail.email : null, Date.now());
        logEvent(userId, 'account-created', `with ${provider.name}`);
      }
      keepAppleToken(userId);
      const u = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
      // a person who turned on a second step keeps it: the provider alone does not replace it, until a sign-in flow that asks for the code exists
      if (u.totp_enabled) return fail('second_step_required');
      logEvent(userId, 'signed-in', `with ${provider.name}`);
      const token = newToken(), now = Date.now();
      q.insertSession.run(hashToken(token), userId, now, now + cfg.sessionDays * 86400_000, String(req.headers['user-agent'] ?? '').slice(0, 200), now);
      return backToApp(res, `signed_in=${provider.id}`, { 'Set-Cookie': sessionCookie(req, token, cfg.sessionDays * 86400) }), true;
    } catch (e) {
      if (e instanceof OAuthError) return fail(e.code);
      throw e;
    }
  }

  async function api(req: IncomingMessage, res: ServerResponse, path: string) {
    csrfCheck(req);
    const method = req.method ?? 'GET';

    if (path === '/api/health' && method === 'GET') {
      return json(res, 200, { ok: true, registration: openForSignup() ? 'open' : 'closed', name: 'studybible-sync', version: 1, protocol: PROTOCOL, oauth: publicProviders(oauth) });
    }



    // a podcast feed fetched for the browser, which cannot read most feeds itself (they send no cross-origin permission)
    if (path === '/api/feed' && method === 'GET') {
      if (!feedLimit.take(clientIp(req))) throw new HttpError(429, 'Too many feed requests. Try again in a few minutes.');
      let target: URL;
      try { target = new URL(new URL(req.url ?? '/', 'http://x').searchParams.get('url') ?? ''); } catch { throw new HttpError(400, 'A feed link is needed.'); }
      if (target.protocol !== 'https:' || target.username || target.password || (target.port && target.port !== '443')) throw new HttpError(400, 'Only plain https feed links are allowed.');
      const addrs = isIP(target.hostname) ? [{ address: target.hostname }] : await lookup(target.hostname, { all: true }).catch(() => []);
      if (!addrs.length || addrs.some((a) => privateAddress(a.address))) throw new HttpError(400, 'That address cannot be fetched.');
      let up: Response;
      try { up = await fetch(target, { redirect: 'manual', signal: AbortSignal.timeout(10_000), headers: { 'User-Agent': 'StudyBible-feed (+https://github.com/pathomnemonic/StudyBible)', Accept: 'application/rss+xml, application/xml, text/xml, */*' } }); } catch { throw new HttpError(502, 'The feed did not answer.'); }
      if (up.status >= 300 && up.status < 400) throw new HttpError(502, 'The feed moved. Use its new link.');
      if (!up.ok) throw new HttpError(502, `The feed answered ${up.status}.`);
      const buf = Buffer.from(await up.arrayBuffer());
      if (buf.length > 6 * 1024 * 1024) throw new HttpError(413, 'That feed is too large.');
      res.writeHead(200, { 'Content-Type': 'text/xml; charset=utf-8', 'Cache-Control': 'private, max-age=300', 'Content-Length': buf.length });
      return void res.end(buf);
    }

    // ---- live classroom sessions: no account needed to join or to host
    if (path.startsWith('/api/live/')) {
      const parts = path.split('/').filter(Boolean); // api, live, <code|create|join>, <what>
      const first = parts[2];
      if (first === 'create' && method === 'POST') {
        if (!createLimit.take(clientIp(req))) throw new HttpError(429, 'Too many sessions started from this address. Try again later.');
        const body = await readJson(req);
        const content = sanitizeContent(body.content);
        if (!content.questions.length && !content.slides.length) throw new HttpError(400, 'A session needs slides or questions.');
        let room: LiveRoom;
        try { room = hub.create(content, sanitizeSettings(body.settings), sanitizeRoster(body.roster)); } catch (e: any) { throw new HttpError(503, e.message); }
        return json(res, 201, { code: room.code, hostKey: room.hostKey, view: room.view('host') });
      }
      if (first === 'join' && method === 'POST') {
        if (!joinLimit.take(clientIp(req))) throw new HttpError(429, 'Too many tries. Wait a few minutes.');
        const body = await readJson(req);
        const room = hub.get(String(body.code ?? '').replace(/\D/g, ''));
        if (!room) throw new HttpError(404, 'No session with that code. Check the number on the teacher’s screen.');
        try { const j = room.join(String(body.name ?? ''), typeof body.token === 'string' ? body.token : undefined); pushRoom(room); return json(res, 200, { ...j, code: room.code, title: room.content.title }); }
        catch (e: any) { throw new HttpError(409, e.message); }
      }
      const room = first ? hub.get(first) : undefined;
      if (!room) throw new HttpError(404, 'That session has ended or does not exist.');
      const sub = parts[3];
      if (sub === 'peek' && method === 'GET') return json(res, 200, { title: room.content.title, phase: room.phase, locked: room.locked, mode: room.settings.mode, roster: room.rosterFree(), rosterOnly: room.roster.length > 0 && room.settings.rosterOnly });
      if (sub === 'events' && method === 'GET') {
        const url = new URL(req.url ?? '/', 'http://x');
        const key = url.searchParams.get('key'), token = url.searchParams.get('token');
        const role: 'host' | 'player' | null = key && key === room.hostKey ? 'host' : token && room.playerByToken(token) ? 'player' : null;
        if (!role) throw new HttpError(403, 'Not part of this session.');
        const set = streams.get(room.code) ?? new Set();
        if (set.size >= MAX_STREAMS_PER_ROOM) throw new HttpError(503, 'This session is full.');
        streams.set(room.code, set);
        res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
        const c = { res, role, token: token ?? undefined, seen: room.version };
        set.add(c);
        res.write(`retry: 2000\ndata: ${JSON.stringify(room.view(role, token ?? undefined))}\n\n`);
        if (token) room.ping(token);
        req.on('close', () => set.delete(c));
        return;
      }
      if (sub === 'answer' && method === 'POST') {
        const body = await readJson(req);
        const ok = room.settings.mode === 'exam' && body.submit ? room.submit(String(body.token ?? '')) : room.settings.mode === 'exam' ? room.examAnswer(String(body.token ?? ''), Number(body.q), body.value) : room.settings.mode === 'race' || room.settings.mode === 'build' ? room.runAnswer(String(body.token ?? ''), body.value) : room.answer(String(body.token ?? ''), body.value);
        pushRoom(room);
        return json(res, 200, { ok });
      }
      if (sub === 'host' && method === 'POST') {
        const body = await readJson(req);
        if (body.key !== room.hostKey) throw new HttpError(403, 'Only the teacher can do that.');
        room.host(String(body.action ?? ''), body.arg);
        pushRoom(room);
        return json(res, 200, { ok: true });
      }
      if (sub === 'export' && method === 'GET') {
        const key = new URL(req.url ?? '/', 'http://x').searchParams.get('key');
        if (key !== room.hostKey) throw new HttpError(403, 'Only the teacher can do that.');
        const data = Buffer.from(room.csv());
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="session-${room.code}.csv"`, 'Cache-Control': 'no-store', 'Content-Length': data.length });
        return void res.end(data);
      }
      throw new HttpError(404, 'Not found.');
    }

    if (path === '/api/auth/register' && method === 'POST') {
      const b = await readJson(req);
      // a closed server still takes the first account, and anyone holding an unused, unexpired invite code from the operator
      let inviteHash: string | null = null;
      if (!openForSignup()) {
        const code = typeof b.invite === 'string' ? b.invite.trim() : '';
        const inv = code ? (db.prepare('SELECT code_hash, expires_at, used_by FROM invites WHERE code_hash = ?').get(hashToken(code)) as any) : null;
        if (!inv || inv.used_by || inv.expires_at < Date.now()) throw new HttpError(403, code ? 'That invite code is not valid or has been used.' : 'Registration is closed on this server. Ask the person who runs it for an invite code.');
        inviteHash = inv.code_hash;
      }
      if (!registerLimit.take(clientIp(req))) throw new HttpError(429, 'Too many sign-ups from this address. Try again later.');
      const email = validateEmail(b.email);
      if (!email) throw new HttpError(400, 'Enter a valid email address.');
      const pp = passwordProblem(b.password, email);
      if (pp) throw new HttpError(400, pp);
      if (q.userByEmail.get(email)) throw new HttpError(409, 'An account with that email already exists. Try signing in.');
      const id = randomUUID();
      const name = typeof b.name === 'string' ? b.name.trim().slice(0, 80) || null : null;
      q.insertUser.run(id, email, name, await hashPassword(b.password), Date.now());
      if (inviteHash) db.prepare('UPDATE invites SET used_by = ? WHERE code_hash = ?').run(id, inviteHash);
      logEvent(id, 'account-created', inviteHash ? 'with an invite' : undefined);
      return startSession(req, res, id, 201);
    }

    if (path === '/api/auth/login' && method === 'POST') {
      const b = await readJson(req);
      const email = validateEmail(b.email);
      const key = `${clientIp(req)}|${email ?? ''}`;
      if (!loginLimit.take(key)) throw new HttpError(429, 'Too many attempts. Wait a few minutes and try again.');
      const u = email ? (q.userByEmail.get(email) as any) : null;
      if (u && u.locked_until > Date.now()) throw new HttpError(429, `This account is locked for a few minutes after repeated wrong passwords. Try again at ${new Date(u.locked_until).toISOString().slice(11, 16)} UTC, or ask the person who runs the server to reset it.`);
      // Always spend the hashing time so response timing does not reveal whether the account exists.
      const ok = u ? await verifyPassword(String(b.password ?? ''), u.pass_hash) : (await verifyPassword('not-the-password', await dummyHash), false);
      if (!u || !ok) {
        if (u) {
          const n = u.failed_logins + 1;
          db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').run(n, lockMs(n) ? Date.now() + lockMs(n) : 0, u.id);
          logEvent(u.id, 'wrong-password', `${n} in a row`);
        }
        throw new HttpError(401, 'Email or password is incorrect.');
      }
      if (u.totp_enabled) {
        if (!b.code) throw new HttpError(401, 'Enter the six-digit code from your authenticator app (or a recovery code).', );
        if (!secondFactorOk(u, b.code)) {
          const n = u.failed_logins + 1;
          db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').run(n, lockMs(n) ? Date.now() + lockMs(n) : 0, u.id);
          logEvent(u.id, 'wrong-code', `${n} in a row`);
          throw new HttpError(401, 'That code is not right. Check the time on your phone, or use a recovery code.');
        }
      }
      loginLimit.reset(key);
      db.prepare('UPDATE users SET failed_logins = 0, locked_until = 0 WHERE id = ?').run(u.id);
      logEvent(u.id, 'signed-in', String(req.headers['user-agent'] ?? '').slice(0, 80));
      return startSession(req, res, u.id);
    }

    // a one-time reset code made by the operator (npm run admin -- reset-code <email>); no email is sent
    if (path === '/api/auth/reset' && method === 'POST') {
      const b = await readJson(req);
      if (!loginLimit.take(`reset|${clientIp(req)}`)) throw new HttpError(429, 'Too many attempts. Wait a few minutes and try again.');
      const row = typeof b.code === 'string' ? (db.prepare('SELECT user_id, expires_at FROM reset_tokens WHERE token_hash = ?').get(hashToken(b.code.trim())) as any) : null;
      if (!row || row.expires_at < Date.now()) throw new HttpError(400, 'That reset code is not valid or has expired.');
      const u = q.userById.get(row.user_id) as any;
      const pp = passwordProblem(b.password, u.email);
      if (pp) throw new HttpError(400, pp);
      q.setPass.run(await hashPassword(b.password), u.id);
      db.prepare('DELETE FROM reset_tokens WHERE user_id = ?').run(u.id);
      q.delUserSessions.run(u.id);
      db.prepare('UPDATE users SET failed_logins = 0, locked_until = 0 WHERE id = ?').run(u.id);
      logEvent(u.id, 'password-reset', 'with an operator reset code; all devices signed out');
      return json(res, 200, { ok: true });
    }

    if (path === '/api/auth/logout' && method === 'POST') {
      const t = cookie(req, 'sb_session');
      if (t) q.delSession.run(hashToken(t));
      return json(res, 200, { ok: true }, { 'Set-Cookie': `sb_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${isSecure(req) ? '; Secure' : ''}` });
    }

    if (await oauthRoutes(req, res, path, method)) return;

    const me = auth(req);
    if (!me) throw new HttpError(401, 'Not signed in.');

    if (path === '/api/auth/me' && method === 'GET') return json(res, 200, { user: pub(q.userById.get(me.id)) });

    const full = () => db.prepare('SELECT * FROM users WHERE id = ?').get(me.id) as any;
    const needPassword = async (b: any) => { if (!(await verifyPassword(String(b.password ?? ''), full().pass_hash))) throw new HttpError(401, 'Password is incorrect.'); };

    // sign-in methods linked to this account, and removing one (never the last way in)
    if (path === '/api/account/identities' && method === 'GET') {
      const rows = db.prepare('SELECT provider, email, created_at FROM identities WHERE user_id = ? ORDER BY created_at').all(me.id) as any[];
      return json(res, 200, { identities: rows.map((r) => ({ provider: r.provider, name: oauth.providers.find((p) => p.id === r.provider)?.name ?? r.provider, email: r.email, createdAt: r.created_at })), hasPassword: hasPassword(full()), available: publicProviders(oauth) });
    }
    const idMatch = path.match(/^\/api\/account\/identities\/([a-z0-9-]+)$/);
    if (idMatch && method === 'DELETE') {
      const n = (db.prepare('SELECT COUNT(*) AS n FROM identities WHERE user_id = ?').get(me.id) as any).n;
      if (!hasPassword(full()) && n <= 1) throw new HttpError(409, 'This is your only way to sign in. Set a password first, or add another sign-in method.');
      const r = db.prepare('DELETE FROM identities WHERE user_id = ? AND provider = ?').run(me.id, idMatch[1]);
      if (!r.changes) throw new HttpError(404, 'That sign-in method is not linked.');
      if (idMatch[1] === 'apple') await revokeAppleTokens(me.id);
      logEvent(me.id, 'sign-in-method-removed', idMatch[1]);
      return json(res, 200, { ok: true });
    }
    // the iOS app hands over a one time code from the Apple sheet so the server can keep a revocable refresh token for this account
    if (path === '/api/account/apple-code' && method === 'POST') {
      const native = oauth.enabled ? oauth.appleNative : undefined;
      if (!native) throw new HttpError(404, 'Not found.');
      const ident = db.prepare('SELECT subject FROM identities WHERE user_id = ? AND provider = ?').get(me.id, 'apple') as any;
      if (!ident) throw new HttpError(409, 'Apple is not linked to this account.');
      const b = await readJson(req);
      const code = String(b.code ?? '');
      if (!code) throw new HttpError(400, 'A code from Apple is needed.');
      try {
        const { refreshToken } = await exchangeAppleCode(oauth, native, code);
        db.prepare('INSERT OR REPLACE INTO apple_refresh_tokens (user_id, subject, token, created_at) VALUES (?, ?, ?, ?)').run(me.id, ident.subject, markIosToken(refreshToken), Date.now());
      } catch (e) { if (e instanceof OAuthError) throw new HttpError(502, 'Apple did not accept the code.'); throw e; }
      return json(res, 200, { ok: true });
    }
    // an account made with a provider has no password; this lets its owner (already signed in) set one
    if (path === '/api/account/password/set' && method === 'POST') {
      const b = await readJson(req);
      const u = full();
      if (hasPassword(u)) throw new HttpError(409, 'This account already has a password. Use change password.');
      const pp = passwordProblem(b.password, u.email);
      if (pp) throw new HttpError(400, pp);
      q.setPass.run(await hashPassword(b.password), u.id);
      logEvent(u.id, 'password-set', 'on an account made with a sign-in provider');
      return json(res, 200, { ok: true });
    }

    if (path === '/api/account/profile' && method === 'PATCH') {
      const b = await readJson(req);
      const name = typeof b.name === 'string' ? b.name.trim().slice(0, 80) || null : null;
      db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(name, me.id);
      return json(res, 200, { user: pub(q.userById.get(me.id)) });
    }

    if (path === '/api/account/email' && method === 'POST') {
      const b = await readJson(req);
      await needPassword(b);
      const email = validateEmail(b.email);
      if (!email) throw new HttpError(400, 'Enter a valid email address.');
      const taken = q.userByEmail.get(email) as any;
      if (taken && taken.id !== me.id) throw new HttpError(409, 'An account with that email already exists.');
      const old = full().email;
      db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, me.id);
      const keep = hashToken(cookie(req, 'sb_session')!);
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(me.id, keep);
      logEvent(me.id, 'email-changed', `${old} -> ${email}`);
      return json(res, 200, { user: pub(q.userById.get(me.id)) });
    }

    if (path === '/api/account/2fa' && method === 'GET') {
      const u = full();
      return json(res, 200, { enabled: !!u.totp_enabled, recoveryCodesLeft: u.totp_enabled ? (JSON.parse(u.recovery_hashes || '[]') as string[]).length : 0 });
    }

    if (path === '/api/account/2fa/start' && method === 'POST') {
      const b = await readJson(req);
      await needPassword(b);
      const u = full();
      if (u.totp_enabled) throw new HttpError(409, 'Two-factor sign-in is already on.');
      const secret = newTotpSecret();
      db.prepare('UPDATE users SET totp_pending = ? WHERE id = ?').run(secret, me.id);
      return json(res, 200, { secret, otpauth: otpauthUrl(u.email, secret, BRAND) });
    }

    if (path === '/api/account/2fa/confirm' && method === 'POST') {
      const b = await readJson(req);
      const u = full();
      if (!u.totp_pending) throw new HttpError(400, 'Start setting up two-factor sign-in first.');
      const step = verifyTotp(u.totp_pending, String(b.code ?? ''), Date.now());
      if (step === null) throw new HttpError(400, 'That code is not right. Check the time on your phone and try the next code.');
      const { codes, hashes } = newRecoveryCodes();
      db.prepare('UPDATE users SET totp_secret = totp_pending, totp_pending = NULL, totp_enabled = 1, totp_last_step = ?, recovery_hashes = ? WHERE id = ?').run(step, JSON.stringify(hashes), me.id);
      logEvent(me.id, '2fa-enabled');
      return json(res, 200, { ok: true, recoveryCodes: codes });
    }

    if (path === '/api/account/2fa/recovery' && method === 'POST') {
      const b = await readJson(req);
      await needPassword(b);
      if (!full().totp_enabled) throw new HttpError(400, 'Two-factor sign-in is not on.');
      const { codes, hashes } = newRecoveryCodes();
      db.prepare('UPDATE users SET recovery_hashes = ? WHERE id = ?').run(JSON.stringify(hashes), me.id);
      logEvent(me.id, 'recovery-codes-renewed');
      return json(res, 200, { recoveryCodes: codes });
    }

    if (path === '/api/account/2fa/disable' && method === 'POST') {
      const b = await readJson(req);
      await needPassword(b);
      const u = full();
      if (!u.totp_enabled) throw new HttpError(400, 'Two-factor sign-in is not on.');
      if (!secondFactorOk(u, b.code)) throw new HttpError(401, 'Enter a current code or a recovery code to turn it off.');
      db.prepare('UPDATE users SET totp_enabled = 0, totp_secret = NULL, totp_pending = NULL, recovery_hashes = NULL, totp_last_step = -1 WHERE id = ?').run(me.id);
      logEvent(me.id, '2fa-disabled');
      return json(res, 200, { ok: true });
    }

    if (path === '/api/account/security-log' && method === 'GET') {
      const rows = db.prepare('SELECT at, event, detail FROM security_log WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(me.id) as any[];
      return json(res, 200, { events: rows });
    }

    if (path === '/api/auth/sessions' && method === 'GET') {
      const mine = hashToken(cookie(req, 'sb_session')!);
      const rows = (q.listSessions.all(me.id, Date.now()) as any[]).map((r) => ({ id: r.token_hash.slice(0, 16), current: r.token_hash === mine, createdAt: r.created_at, lastSeen: r.last_seen ?? r.created_at, expiresAt: r.expires_at, device: String(r.user_agent ?? '').slice(0, 120) }));
      return json(res, 200, { sessions: rows });
    }

    const revoke = /^\/api\/auth\/sessions\/([0-9a-f]{16})$/.exec(path);
    if (revoke && method === 'DELETE') {
      const r = db.prepare('DELETE FROM sessions WHERE user_id = ? AND substr(token_hash, 1, 16) = ?').run(me.id, revoke[1]);
      return json(res, 200, { ok: true, revoked: Number(r.changes) });
    }

    if (path === '/api/auth/sessions/revoke-others' && method === 'POST') {
      const keep = hashToken(cookie(req, 'sb_session')!);
      const r = db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(me.id, keep);
      return json(res, 200, { ok: true, revoked: Number(r.changes) });
    }

    if (path === '/api/account/stats' && method === 'GET') {
      const rows = (q.stats.all(me.id) as any[]).map((r) => ({ table: r.tbl, records: r.n - (r.gone ?? 0), deleted: r.gone ?? 0 }));
      return json(res, 200, { tables: rows, bytes: (q.bytes.get(me.id) as any).n, limits: { records: MAX_RECORDS_PER_USER, bytes: MAX_BYTES_PER_USER } });
    }

    if (path === '/api/auth/password' && method === 'POST') {
      const b = await readJson(req);
      const u = q.userByEmail.get((q.userById.get(me.id) as any).email) as any;
      if (!(await verifyPassword(String(b.current ?? ''), u.pass_hash))) throw new HttpError(401, 'Current password is incorrect.');
      const pp = passwordProblem(b.next, u.email);
      if (pp) throw new HttpError(400, pp);
      q.setPass.run(await hashPassword(b.next), me.id);
      // sign out other devices, keep this one
      const keep = hashToken(cookie(req, 'sb_session')!);
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(me.id, keep);
      logEvent(me.id, 'password-changed', 'other devices signed out');
      return json(res, 200, { ok: true });
    }

    if (path === '/api/account' && method === 'DELETE') {
      const b = await readJson(req);
      const u = q.userByEmail.get((q.userById.get(me.id) as any).email) as any;
      if (!(await verifyPassword(String(b.password ?? ''), u.pass_hash))) throw new HttpError(401, 'Password is incorrect.');
      await revokeAppleTokens(me.id);
      deleteUserData(me.id);
      return json(res, 200, { ok: true, deleted: true }, { 'Set-Cookie': `sb_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${isSecure(req) ? '; Secure' : ''}` });
    }

    if (path === '/api/account/export' && method === 'GET') {
      const rows = (q.all.all(me.id) as any[]).map((r) => ({ table: r.tbl, uid: r.uid, updatedAt: r.updated_at, data: JSON.parse(r.payload) }));
      return json(res, 200, { format: 'studybible-server-export', exportedAt: new Date().toISOString(), user: pub(q.userById.get(me.id)), records: rows }, { 'Content-Disposition': 'attachment; filename="studybible-account-export.json"' });
    }

    if (path === '/api/sync' && method === 'POST') {
      const b = await readJson(req);
      if (b.protocol !== undefined && (!Number.isFinite(b.protocol) || b.protocol > PROTOCOL)) throw new HttpError(426, 'This app is newer than the sync server. Ask the server owner to update it.');
      const cursor = Number.isFinite(b.cursor) ? Math.max(0, Math.floor(b.cursor)) : 0;
      const changes: any[] = Array.isArray(b.changes) ? b.changes : [];
      if (changes.length > MAX_CHANGES) throw new HttpError(413, `Send at most ${MAX_CHANGES} changes per request.`);
      let rejected = 0;
      const mine = new Set<string>();
      db.exec('BEGIN IMMEDIATE');
      try {
        const total = (q.count.get(me.id) as any).n as number;
        let used = (q.bytes.get(me.id) as any).n as number;
        let added = 0;
        for (const c of changes) {
          if (!c || typeof c.table !== 'string' || !SYNC_TABLES.has(c.table) || typeof c.uid !== 'string' || c.uid.length > 200 || !Number.isFinite(c.updatedAt)) {
            rejected++;
            continue;
          }
          if (!payloadOk(c.table, c.payload, !!c.deleted)) {
            rejected++;
            continue;
          }
          const payload = JSON.stringify(c.payload ?? {});
          const size = Buffer.byteLength(payload, 'utf8'); // bytes, not characters: an accented note is twice its length in bytes
          if (size > MAX_PAYLOAD) {
            rejected++;
            continue;
          }
          // A device with a clock set far ahead must not win every later conflict: cap client timestamps at server time plus a small allowance.
          const stamp = Math.min(Math.floor(c.updatedAt), Date.now() + CLOCK_SKEW_MS);
          const ex = q.getRec.get(me.id, c.table, c.uid) as any;
          if (ex && ex.updated_at > stamp) continue; // server copy is newer: client will receive it below
          // Deleting a record this server never held: there is nothing to store, and a stream of made-up deletions must not use up
          // the account's record or byte allowance (the same rule as the Supabase backend, migration 20261123000000).
          if (!ex && c.deleted) continue;
          // an update replaces the old copy, so only the difference counts against the allowance
          if (used - (ex ? Number(ex.len) : 0) + size > MAX_BYTES_PER_USER) {
            rejected++;
            continue;
          }
          if (!ex && total + added >= MAX_RECORDS_PER_USER) {
            rejected++;
            continue;
          }
          const seq = (q.bump.get(me.id) as any).seq as number;
          q.upsert.run(me.id, c.table, c.uid, stamp, c.deleted ? 1 : 0, payload, seq);
          mine.add(`${c.table}|${c.uid}`);
          used += size - (ex ? Number(ex.len) : 0);
          if (!ex) added++;
        }
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      const page = q.since.all(me.id, cursor, 2000) as any[];
      const rows = page.filter((r) => !mine.has(`${r.tbl}|${r.uid}`));
      const last = page.length ? page[page.length - 1].seq : cursor;
      const more = page.length >= 2000;
      return json(res, 200, {
        cursor: last,
        more,
        rejected,
        protocol: PROTOCOL,
        changes: rows.map((r) => ({ table: r.tbl, uid: r.uid, updatedAt: r.updated_at, deleted: !!r.deleted, payload: JSON.parse(r.payload) })),
      });
    }

    throw new HttpError(404, 'Not found.');
  }

  function serveStatic(req: IncomingMessage, res: ServerResponse, urlPath: string) {
    const root = resolve(cfg.staticDir!);
    let decoded: string;
    try {
      decoded = decodeURIComponent(urlPath);
    } catch {
      res.writeHead(400).end(); // malformed percent-escape
      return;
    }
    if (decoded.includes('\0')) {
      res.writeHead(400).end();
      return;
    }
    let rel = normalize(decoded).replace(/^([/\\])+/, '');
    let file = resolve(join(root, rel));
    const inside = relative(root, file);
    if (inside.startsWith('..') || isAbsolute(inside)) {
      res.writeHead(403).end();
      return;
    }
    if (!existsSync(file) || statSync(file).isDirectory()) {
      // the app shell answers page navigations only; a missing script, style or data file is a real 404, not HTML that would break a JSON parse
      if (extname(rel) && extname(rel) !== '.html') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end('Not found');
        return;
      }
      file = join(root, 'index.html');
    }
    const ext = extname(file);
    const headers: Record<string, string> = {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Security-Policy': CSP,
      'Cache-Control': /\/assets\//.test(file) ? 'public, max-age=31536000, immutable' : file.endsWith('index.html') || file.endsWith('sw.js') ? 'no-cache' : 'public, max-age=3600',
    };
    const compressible = ['.html', '.js', '.css', '.json', '.svg', '.webmanifest', '.txt', '.xml'].includes(ext);
    const st = statSync(file);
    if (compressible && String(req.headers['accept-encoding'] ?? '').includes('gzip')) {
      let hit = gzCache.get(file);
      if (!hit || hit.mtime !== st.mtimeMs) {
        hit = { mtime: st.mtimeMs, body: gzipSync(readFileSync(file)) };
        if (gzCache.size > 300) gzCache.delete(gzCache.keys().next().value!);
        gzCache.set(file, hit);
      }
      res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': hit.body.length, Vary: 'Accept-Encoding' });
      res.end(hit.body);
      return;
    }
    // byte ranges, so audio and large files can be seeked and resumed
    const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ''));
    if (range && (range[1] || range[2])) {
      let start = range[1] ? +range[1] : Math.max(0, st.size - +range[2]);
      let end = range[1] && range[2] ? Math.min(+range[2], st.size - 1) : st.size - 1;
      if (start > end || start >= st.size) {
        res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }).end();
        return;
      }
      res.writeHead(206, { ...headers, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
      createReadStream(file, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, { ...headers, 'Accept-Ranges': 'bytes', 'Content-Length': st.size });
    createReadStream(file).pipe(res);
  }

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://x');
      if (url.pathname.startsWith('/api/')) {
        if (req.method === 'OPTIONS') {
          const origin = req.headers.origin;
          if (origin && cfg.allowedOrigins.includes(origin)) {
            res.writeHead(204, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Content-Type, X-StudyBible', 'Access-Control-Allow-Methods': 'GET, POST, DELETE', Vary: 'Origin' });
          } else res.writeHead(204);
          return res.end();
        }
        const origin = req.headers.origin;
        if (origin && cfg.allowedOrigins.includes(origin)) {
          res.setHeader('Access-Control-Allow-Origin', origin);
          res.setHeader('Access-Control-Allow-Credentials', 'true');
          res.setHeader('Vary', 'Origin');
        }
        q.expire.run(Date.now());
        return await api(req, res, url.pathname);
      }
      if (cfg.staticDir) return serveStatic(req, res, url.pathname);
      res.writeHead(404).end();
    } catch (e: any) {
      if (e instanceof HttpError) return json(res, e.status, { error: e.message });
      console.error('server error', (e as Error)?.name, (e as Error)?.message); // never the request body or headers
      json(res, 500, { error: 'Something went wrong on the server.' });
    }
  });
  // bound what one client can tie up: slow or stalled requests are cut off
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
  server.keepAliveTimeout = 5_000;
  server.maxConnections = 1500;
  return server;
}
