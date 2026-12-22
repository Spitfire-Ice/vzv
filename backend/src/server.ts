import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { AppendOnlySyncStore, MAX_SYNC_BATCH_SIZE } from './syncCore.js';

const PORT = Number(process.env.PORT ?? 8080);
const SYNC_BOOTSTRAP_TOKEN = process.env.SYNC_BOOTSTRAP_TOKEN ?? '';
const TOKEN_SIGNING_SECRET =
  process.env.TOKEN_SIGNING_SECRET && process.env.TOKEN_SIGNING_SECRET.length >= 16
    ? process.env.TOKEN_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN ?? '';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX64_RE = /^[0-9a-f]{64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface TokenClaims {
  device_id: string;
  platoon_id: string;
  actor_key: string;
  role: 'PLATOON_COMMANDER' | 'COMPANY_COMMANDER' | 'BATTALION_STAFF';
  exp: number;
}

interface AuthedRequest extends Request {
  claims?: TokenClaims;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signToken(claims: TokenClaims): string {
  const body = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', TOKEN_SIGNING_SECRET)
    .update(body, 'utf8')
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): TokenClaims | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto
    .createHmac('sha256', TOKEN_SIGNING_SECRET)
    .update(body, 'utf8')
    .digest('base64url');
  if (!safeEqual(sig, expected)) return null;
  try {
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenClaims;
    if (typeof claims.exp !== 'number' || claims.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

export function createSyncApp(store: AppendOnlySyncStore = new AppendOnlySyncStore()) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Strict origin allowlist — never emit wildcard CORS on authenticated API endpoints
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (ALLOWED_ORIGIN && origin === ALLOWED_ORIGIN) {
      res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'UNAUTHORIZED' });
      return;
    }
    const claims = verifyToken(header.slice(7).trim());
    if (!claims) {
      res.status(401).json({ error: 'INVALID_OR_EXPIRED_TOKEN' });
      return;
    }
    const device = store.getDevice(claims.device_id);
    if (!device || device.is_revoked) {
      res.status(403).json({ error: 'DEVICE_REVOKED' });
      return;
    }
    req.claims = claims;
    next();
  };

  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok', service: 'platoon687-sync-backend' });
  });

  app.post('/v1/auth/device-bind', (req, res) => {
    if (!SYNC_BOOTSTRAP_TOKEN) {
      res.status(503).json({ error: 'BOOTSTRAP_TOKEN_NOT_CONFIGURED' });
      return;
    }

    const { bootstrap_token, device_id, platoon_id, actor_key, role, public_key_ed25519_pem } =
      (req.body ?? {}) as Record<string, unknown>;

    if (typeof bootstrap_token !== 'string' || !safeEqual(bootstrap_token, SYNC_BOOTSTRAP_TOKEN)) {
      res.status(403).json({ error: 'INVALID_BOOTSTRAP_TOKEN' });
      return;
    }
    if (typeof device_id !== 'string' || !UUID_RE.test(device_id)) {
      res.status(400).json({ error: 'INVALID_DEVICE_ID' });
      return;
    }
    if (typeof platoon_id !== 'string' || !UUID_RE.test(platoon_id)) {
      res.status(400).json({ error: 'INVALID_PLATOON_ID' });
      return;
    }
    if (typeof actor_key !== 'string' || !HEX64_RE.test(actor_key)) {
      res.status(400).json({ error: 'INVALID_ACTOR_KEY' });
      return;
    }
    const allowedRoles = ['PLATOON_COMMANDER', 'COMPANY_COMMANDER', 'BATTALION_STAFF'] as const;
    if (typeof role !== 'string' || !(allowedRoles as readonly string[]).includes(role)) {
      res.status(400).json({ error: 'INVALID_ROLE' });
      return;
    }
    if (typeof public_key_ed25519_pem !== 'string' || !public_key_ed25519_pem.includes('BEGIN PUBLIC KEY')) {
      res.status(400).json({ error: 'INVALID_PUBLIC_KEY' });
      return;
    }

    try {
      crypto.createPublicKey(public_key_ed25519_pem);
    } catch {
      res.status(400).json({ error: 'INVALID_PUBLIC_KEY' });
      return;
    }

    const typedRole = role as TokenClaims['role'];
    store.registerDevice({
      device_id,
      platoon_id,
      actor_key,
      role: typedRole,
      public_key_ed25519_pem,
      is_revoked: false,
      registered_at: new Date().toISOString(),
    });

    const exp = Math.floor(Date.now() / 1000) + 12 * 60; // Matches 12-minute session policy
    const token = signToken({ device_id, platoon_id, actor_key, role: typedRole, exp });
    res.status(201).json({ access_token: token, token_type: 'Bearer', expires_at: exp });
  });

  app.post('/v1/sync/events', requireAuth, (req: AuthedRequest, res) => {
    const events = (req.body as Record<string, unknown> | undefined)?.events;
    if (!Array.isArray(events)) {
      res.status(400).json({ error: 'EVENTS_ARRAY_REQUIRED' });
      return;
    }
    if (events.length > MAX_SYNC_BATCH_SIZE) {
      res.status(413).json({ error: `MAX_BATCH_SIZE_${MAX_SYNC_BATCH_SIZE}` });
      return;
    }

    const results = store.ingestBatch(events);
    res.json({ results });
  });

  app.get('/v1/sync/deltas', requireAuth, (req: AuthedRequest, res) => {
    const afterRaw = Number(req.query.after_seq ?? 0);
    const afterSeq = Number.isInteger(afterRaw) && afterRaw >= 0 ? afterRaw : 0;
    const requestedPlatoon = typeof req.query.platoon_id === 'string' ? req.query.platoon_id : undefined;
    const platoonId = req.claims!.role === 'BATTALION_STAFF' ? requestedPlatoon : req.claims!.platoon_id;

    const deltas = store.getDeltasAfterSeq(afterSeq, platoonId);
    res.json({ deltas, last_server_seq: deltas.at(-1)?.server_seq ?? afterSeq });
  });

  app.get('/v1/reports/strength', requireAuth, (req: AuthedRequest, res) => {
    const requestedPlatoon = typeof req.query.platoon_id === 'string' ? req.query.platoon_id : req.claims!.platoon_id;
    const platoonId = req.claims!.role === 'BATTALION_STAFF' ? requestedPlatoon : req.claims!.platoon_id;
    const dateRaw = typeof req.query.date === 'string' ? req.query.date : new Date().toISOString().slice(0, 10);
    if (!DATE_RE.test(dateRaw)) {
      res.status(400).json({ error: 'INVALID_DATE_FORMAT' });
      return;
    }
    res.json(store.getStrengthReport(platoonId, dateRaw));
  });

  app.get('/v1/conflicts', requireAuth, (req: AuthedRequest, res) => {
    const statusParam = req.query.status;
    const status = statusParam === 'OPEN' || statusParam === 'RESOLVED' ? statusParam : undefined;
    const platoonId = req.claims!.role === 'BATTALION_STAFF' ? undefined : req.claims!.platoon_id;
    res.json({ conflicts: store.listConflicts(status, platoonId) });
  });

  app.post('/v1/conflicts/:id/resolve', requireAuth, (req: AuthedRequest, res) => {
    if (req.claims!.role !== 'BATTALION_STAFF' && req.claims!.role !== 'COMPANY_COMMANDER') {
      res.status(403).json({ error: 'INSUFFICIENT_ROLE' });
      return;
    }
    const comment = typeof (req.body as Record<string, unknown> | undefined)?.comment === 'string'
      ? ((req.body as Record<string, unknown>).comment as string).trim().slice(0, 500)
      : '';
    if (!comment) {
      res.status(400).json({ error: 'COMMENT_REQUIRED' });
      return;
    }
    const resolved = store.resolveConflict(String(req.params.id), req.claims!.actor_key, comment);
    if (!resolved) {
      res.status(404).json({ error: 'CONFLICT_NOT_FOUND_OR_RESOLVED' });
      return;
    }
    res.json({ conflict: resolved });
  });

  app.post('/v1/sync/airgap-import', requireAuth, (req: AuthedRequest, res) => {
    if (req.claims!.role !== 'BATTALION_STAFF') {
      res.status(403).json({ error: 'STAFF_ROLE_REQUIRED' });
      return;
    }
    const events = (req.body as Record<string, unknown> | undefined)?.events;
    if (!Array.isArray(events) || events.length > MAX_SYNC_BATCH_SIZE) {
      res.status(400).json({ error: 'INVALID_AIRGAP_BATCH' });
      return;
    }
    res.json({ results: store.ingestBatch(events), mode: 'airgap' });
  });

  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = createSyncApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Platoon Sync Backend listening on port ${PORT}`);
  });
}
