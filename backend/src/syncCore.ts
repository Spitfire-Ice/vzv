import crypto from 'node:crypto';

export type SyncEntityType =
  | 'PLATOON'
  | 'UNIT_GROUP'
  | 'UNIT_SLOT'
  | 'POSITION_CATALOG'
  | 'PERSON'
  | 'IDENTITY_DOC'
  | 'SERVICE_EVENT'
  | 'EDUCATION'
  | 'FAMILY'
  | 'MONTHLY_CHECK'
  | 'MEDICAL_RECORD'
  | 'PROFILE_NOTE'
  | 'MOVEMENT'
  | 'ATTENDANCE'
  | 'LOSS'
  | 'LEAVE'
  | 'ATTACHMENT'
  | 'MERGE'
  | 'CONFLICT';

export type SyncEventType =
  | 'PLATOON_RENAMED'
  | 'UNIT_GROUP_CREATED'
  | 'UNIT_GROUP_UPDATED'
  | 'UNIT_GROUP_REORDERED'
  | 'UNIT_GROUP_ARCHIVED'
  | 'UNIT_SLOT_CREATED'
  | 'UNIT_SLOT_UPDATED'
  | 'UNIT_SLOT_REORDERED'
  | 'UNIT_SLOT_ARCHIVED'
  | 'SLOT_ASSIGNED'
  | 'SLOT_RELEASED'
  | 'POSITION_CATALOG_UPSERTED'
  | 'PERSON_CREATED'
  | 'PERSON_PROFILE_UPDATED'
  | 'PERSON_EXCLUDED'
  | 'PERSON_MERGED'
  | 'IDENTITY_DOC_ADDED'
  | 'SERVICE_EVENT_RECORDED'
  | 'EDUCATION_ADDED'
  | 'FAMILY_MEMBER_UPSERTED'
  | 'MONTHLY_CHECK_RECORDED'
  | 'MEDICAL_RECORD_ADDED'
  | 'PROFILE_NOTE_ADDED'
  | 'MOVEMENT_RECORDED'
  | 'MOVEMENT_RETURNED'
  | 'ATTENDANCE_RECORDED'
  | 'LOCATION_UPDATED'
  | 'LEAVE_PLANNED'
  | 'LEAVE_STATUS_CHANGED'
  | 'LOSS_RECORDED'
  | 'ATTACHMENT_LINKED'
  | 'CONFLICT_RESOLVED';

export interface SyncEncryptionEnvelope {
  alg: 'AES-256-GCM';
  key_id: string;
  nonce_b64: string;
  payload_enc_b64: string;
  aad_hash: string;
}

export interface SyncEventEnvelope {
  event_id: string;
  device_id: string;
  device_seq: number;
  actor_key: string;
  platoon_id: string;
  person_key?: string | null;
  entity_type: SyncEntityType;
  entity_id: string;
  event_type: SyncEventType;
  schema_version: 1;
  encryption: SyncEncryptionEnvelope;
  timestamp_client: string;
  prev_hash: string;
  event_hash: string;
  signature_ed25519_b64: string;
}

export interface RegisteredDevice {
  device_id: string;
  platoon_id: string;
  actor_key: string;
  role: 'PLATOON_COMMANDER' | 'COMPANY_COMMANDER' | 'BATTALION_STAFF';
  public_key_ed25519_pem: string;
  is_revoked: boolean;
  registered_at: string;
}

export interface StoredEvent extends SyncEventEnvelope {
  server_seq: number;
  received_at: string;
}

export interface ConflictRecord {
  conflict_id: string;
  platoon_id: string;
  entity_type: SyncEntityType;
  entity_id: string;
  person_key: string | null;
  reason: 'CONCURRENT_ENTITY_UPDATE' | 'STAFF_APPROVAL_REQUIRED';
  event_ids: string[];
  status: 'OPEN' | 'RESOLVED';
  created_at: string;
  resolved_at?: string;
  resolution_event_id?: string;
  resolution_comment?: string;
}

export interface EventIngestResult {
  event_id: string;
  status: 'ACCEPTED' | 'DUPLICATE' | 'CONFLICT' | 'REJECTED';
  server_seq?: number;
  conflict_id?: string;
  error?: string;
}

export const GENESIS_HASH = '0'.repeat(64);
export const MAX_SYNC_BATCH_SIZE = 100;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX64_RE = /^[0-9a-f]{64}$/;
const PERSON_KEY_RE = /^([0-9a-f]{64}|tmp:[0-9a-f-]{36})$/;

const VALID_ENTITY_TYPES = new Set<string>([
  'PLATOON',
  'UNIT_GROUP',
  'UNIT_SLOT',
  'POSITION_CATALOG',
  'PERSON',
  'IDENTITY_DOC',
  'SERVICE_EVENT',
  'EDUCATION',
  'FAMILY',
  'MONTHLY_CHECK',
  'MEDICAL_RECORD',
  'PROFILE_NOTE',
  'MOVEMENT',
  'ATTENDANCE',
  'LOSS',
  'LEAVE',
  'ATTACHMENT',
  'MERGE',
  'CONFLICT',
]);

const VALID_EVENT_TYPES = new Set<string>([
  'PLATOON_RENAMED',
  'UNIT_GROUP_CREATED',
  'UNIT_GROUP_UPDATED',
  'UNIT_GROUP_REORDERED',
  'UNIT_GROUP_ARCHIVED',
  'UNIT_SLOT_CREATED',
  'UNIT_SLOT_UPDATED',
  'UNIT_SLOT_REORDERED',
  'UNIT_SLOT_ARCHIVED',
  'SLOT_ASSIGNED',
  'SLOT_RELEASED',
  'POSITION_CATALOG_UPSERTED',
  'PERSON_CREATED',
  'PERSON_PROFILE_UPDATED',
  'PERSON_EXCLUDED',
  'PERSON_MERGED',
  'IDENTITY_DOC_ADDED',
  'SERVICE_EVENT_RECORDED',
  'EDUCATION_ADDED',
  'FAMILY_MEMBER_UPSERTED',
  'MONTHLY_CHECK_RECORDED',
  'MEDICAL_RECORD_ADDED',
  'PROFILE_NOTE_ADDED',
  'MOVEMENT_RECORDED',
  'MOVEMENT_RETURNED',
  'ATTENDANCE_RECORDED',
  'LOCATION_UPDATED',
  'LEAVE_PLANNED',
  'LEAVE_STATUS_CHANGED',
  'LOSS_RECORDED',
  'ATTACHMENT_LINKED',
  'CONFLICT_RESOLVED',
]);

/**
 * Computes canonical SHA-256 hash matching docs/08-sql-and-sync-contract.md.
 */
export function computeEventHash(
  ev: Omit<SyncEventEnvelope, 'event_hash' | 'signature_ed25519_b64'>,
): string {
  const canonical = [
    ev.event_id,
    ev.device_id,
    String(ev.device_seq),
    ev.actor_key,
    ev.platoon_id,
    ev.person_key ?? '',
    ev.entity_type,
    ev.entity_id,
    ev.event_type,
    String(ev.schema_version),
    ev.encryption.key_id,
    ev.encryption.nonce_b64,
    ev.encryption.payload_enc_b64,
    ev.timestamp_client,
    ev.prev_hash,
  ].join('|');

  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export function verifyEd25519Signature(
  eventHashHex: string,
  signatureB64: string,
  publicKeyPem: string,
): boolean {
  try {
    const pubKey = crypto.createPublicKey(publicKeyPem);
    const sig = Buffer.from(signatureB64, 'base64');
    return crypto.verify(null, Buffer.from(eventHashHex, 'utf8'), pubKey, sig);
  } catch {
    return false;
  }
}

export function validateEventEnvelope(input: unknown): { ok: true; value: SyncEventEnvelope } | { ok: false; error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'INVALID_ENVELOPE' };
  }
  const ev = input as Record<string, unknown>;
  const str = (k: string) => (typeof ev[k] === 'string' ? (ev[k] as string) : '');

  if (!UUID_RE.test(str('event_id'))) return { ok: false, error: 'INVALID_EVENT_ID' };
  if (!UUID_RE.test(str('device_id'))) return { ok: false, error: 'INVALID_DEVICE_ID' };
  if (!Number.isInteger(ev.device_seq) || (ev.device_seq as number) < 1) {
    return { ok: false, error: 'INVALID_DEVICE_SEQ' };
  }
  if (!HEX64_RE.test(str('actor_key'))) return { ok: false, error: 'INVALID_ACTOR_KEY' };
  if (!UUID_RE.test(str('platoon_id'))) return { ok: false, error: 'INVALID_PLATOON_ID' };
  if (ev.person_key !== undefined && ev.person_key !== null) {
    if (typeof ev.person_key !== 'string' || !PERSON_KEY_RE.test(ev.person_key)) {
      return { ok: false, error: 'INVALID_PERSON_KEY' };
    }
  }
  if (!VALID_ENTITY_TYPES.has(str('entity_type'))) return { ok: false, error: 'INVALID_ENTITY_TYPE' };
  if (!str('entity_id') || str('entity_id').length > 128) return { ok: false, error: 'INVALID_ENTITY_ID' };
  if (!VALID_EVENT_TYPES.has(str('event_type'))) return { ok: false, error: 'INVALID_EVENT_TYPE' };
  if (ev.schema_version !== 1) return { ok: false, error: 'UNSUPPORTED_SCHEMA_VERSION' };
  if (!HEX64_RE.test(str('prev_hash'))) return { ok: false, error: 'INVALID_PREV_HASH' };
  if (!HEX64_RE.test(str('event_hash'))) return { ok: false, error: 'INVALID_EVENT_HASH' };

  const sig = str('signature_ed25519_b64');
  if (sig.length < 80 || sig.length > 120) return { ok: false, error: 'INVALID_SIGNATURE_FORMAT' };

  const ts = str('timestamp_client');
  if (!ts || Number.isNaN(Date.parse(ts))) return { ok: false, error: 'INVALID_TIMESTAMP' };

  const enc = ev.encryption;
  if (!enc || typeof enc !== 'object' || Array.isArray(enc)) {
    return { ok: false, error: 'INVALID_ENCRYPTION' };
  }
  const e = enc as Record<string, unknown>;
  if (e.alg !== 'AES-256-GCM') return { ok: false, error: 'UNSUPPORTED_CIPHER' };
  if (typeof e.key_id !== 'string' || e.key_id.length === 0) return { ok: false, error: 'INVALID_KEY_ID' };
  if (typeof e.nonce_b64 !== 'string' || e.nonce_b64.length < 16 || e.nonce_b64.length > 24) {
    return { ok: false, error: 'INVALID_NONCE' };
  }
  if (typeof e.payload_enc_b64 !== 'string' || e.payload_enc_b64.length === 0) {
    return { ok: false, error: 'INVALID_PAYLOAD' };
  }
  if (typeof e.aad_hash !== 'string' || !HEX64_RE.test(e.aad_hash)) {
    return { ok: false, error: 'INVALID_AAD_HASH' };
  }

  return { ok: true, value: ev as unknown as SyncEventEnvelope };
}

/**
 * In-memory append-only event store implementing the Stage 4 contract.
 * Replace storage adapters with RDS PostgreSQL (`db/postgres_aws_schema.sql`) on ECS Fargate.
 */
export class AppendOnlySyncStore {
  private readonly devices = new Map<string, RegisteredDevice>();
  private readonly eventsById = new Map<string, StoredEvent>();
  private readonly eventLog: StoredEvent[] = [];
  private readonly lastHashByDevice = new Map<string, string>();
  private readonly latestEventByEntity = new Map<string, StoredEvent>();
  private readonly conflicts = new Map<string, ConflictRecord>();
  private nextSeq = 1;

  registerDevice(device: RegisteredDevice): void {
    this.devices.set(device.device_id, { ...device });
  }

  revokeDevice(deviceId: string): boolean {
    const dev = this.devices.get(deviceId);
    if (!dev) return false;
    this.devices.set(deviceId, { ...dev, is_revoked: true });
    return true;
  }

  getDevice(deviceId: string): RegisteredDevice | undefined {
    return this.devices.get(deviceId);
  }

  ingestBatch(rawEvents: unknown[]): EventIngestResult[] {
    if (rawEvents.length > MAX_SYNC_BATCH_SIZE) {
      throw new Error(`BATCH_TOO_LARGE_MAX_${MAX_SYNC_BATCH_SIZE}`);
    }
    return rawEvents.map((raw) => this.ingestSingle(raw));
  }

  ingestSingle(raw: unknown): EventIngestResult {
    const validated = validateEventEnvelope(raw);
    if (!validated.ok) {
      const eventId =
        raw && typeof raw === 'object' && typeof (raw as Record<string, unknown>).event_id === 'string'
          ? ((raw as Record<string, unknown>).event_id as string)
          : 'unknown';
      return { event_id: eventId, status: 'REJECTED', error: validated.error };
    }

    const ev = validated.value;

    const existing = this.eventsById.get(ev.event_id);
    if (existing) {
      return { event_id: ev.event_id, status: 'DUPLICATE', server_seq: existing.server_seq };
    }

    const device = this.devices.get(ev.device_id);
    if (!device) {
      return { event_id: ev.event_id, status: 'REJECTED', error: 'UNKNOWN_DEVICE' };
    }
    if (device.is_revoked) {
      return { event_id: ev.event_id, status: 'REJECTED', error: 'DEVICE_REVOKED' };
    }
    if (device.platoon_id !== ev.platoon_id) {
      return { event_id: ev.event_id, status: 'REJECTED', error: 'PLATOON_SCOPE_MISMATCH' };
    }

    const expectedHash = computeEventHash(ev);
    if (ev.event_hash !== expectedHash) {
      return { event_id: ev.event_id, status: 'REJECTED', error: 'HASH_MISMATCH' };
    }

    if (!verifyEd25519Signature(ev.event_hash, ev.signature_ed25519_b64, device.public_key_ed25519_pem)) {
      return { event_id: ev.event_id, status: 'REJECTED', error: 'INVALID_SIGNATURE' };
    }

    const expectedPrev = this.lastHashByDevice.get(ev.device_id) ?? GENESIS_HASH;
    if (ev.prev_hash !== expectedPrev) {
      return { event_id: ev.event_id, status: 'REJECTED', error: 'BROKEN_HASH_CHAIN' };
    }

    const stored: StoredEvent = {
      ...ev,
      server_seq: this.nextSeq++,
      received_at: new Date().toISOString(),
    };

    // Append-only write
    this.eventsById.set(stored.event_id, stored);
    this.eventLog.push(stored);
    this.lastHashByDevice.set(stored.device_id, stored.event_hash);

    // Conflict detection rules (docs/08-sql-and-sync-contract.md §7)
    const entityKey = `${stored.platoon_id}|${stored.entity_type}|${stored.entity_id}`;
    const prevEntityEvent = this.latestEventByEntity.get(entityKey);
    this.latestEventByEntity.set(entityKey, stored);

    const requiresStaffApproval =
      (stored.event_type === 'PERSON_EXCLUDED' || stored.event_type === 'LOSS_RECORDED') &&
      device.role !== 'BATTALION_STAFF';

    const concurrentUpdate =
      prevEntityEvent &&
      prevEntityEvent.device_id !== stored.device_id &&
      stored.event_type !== 'CONFLICT_RESOLVED' &&
      Math.abs(Date.parse(stored.timestamp_client) - Date.parse(prevEntityEvent.timestamp_client)) <
        60 * 60 * 1000;

    if (requiresStaffApproval || concurrentUpdate) {
      const conflictId = crypto.randomUUID();
      const conflict: ConflictRecord = {
        conflict_id: conflictId,
        platoon_id: stored.platoon_id,
        entity_type: stored.entity_type,
        entity_id: stored.entity_id,
        person_key: stored.person_key ?? null,
        reason: requiresStaffApproval ? 'STAFF_APPROVAL_REQUIRED' : 'CONCURRENT_ENTITY_UPDATE',
        event_ids: prevEntityEvent && concurrentUpdate
          ? [prevEntityEvent.event_id, stored.event_id]
          : [stored.event_id],
        status: 'OPEN',
        created_at: stored.received_at,
      };
      this.conflicts.set(conflictId, conflict);
      return {
        event_id: stored.event_id,
        status: 'CONFLICT',
        server_seq: stored.server_seq,
        conflict_id: conflictId,
      };
    }

    return {
      event_id: stored.event_id,
      status: 'ACCEPTED',
      server_seq: stored.server_seq,
    };
  }

  getDeltasAfterSeq(afterSeq: number, platoonId?: string): StoredEvent[] {
    return this.eventLog.filter(
      (ev) => ev.server_seq > afterSeq && (!platoonId || ev.platoon_id === platoonId),
    );
  }

  listConflicts(status?: 'OPEN' | 'RESOLVED', platoonId?: string): ConflictRecord[] {
    return Array.from(this.conflicts.values()).filter(
      (c) => (!status || c.status === status) && (!platoonId || c.platoon_id === platoonId),
    );
  }

  resolveConflict(
    conflictId: string,
    staffActorKey: string,
    comment: string,
  ): ConflictRecord | null {
    const conflict = this.conflicts.get(conflictId);
    if (!conflict || conflict.status === 'RESOLVED') return null;

    const now = new Date().toISOString();
    const resolutionEventId = crypto.randomUUID();
    const prevHash = this.eventLog.at(-1)?.event_hash ?? GENESIS_HASH;
    const baseEvent: Omit<SyncEventEnvelope, 'event_hash' | 'signature_ed25519_b64'> = {
      event_id: resolutionEventId,
      device_id: conflict.platoon_id,
      device_seq: this.nextSeq,
      actor_key: staffActorKey,
      platoon_id: conflict.platoon_id,
      person_key: conflict.person_key,
      entity_type: 'CONFLICT',
      entity_id: conflict.conflict_id,
      event_type: 'CONFLICT_RESOLVED',
      schema_version: 1,
      encryption: {
        alg: 'AES-256-GCM',
        key_id: 'server-kms-v1',
        nonce_b64: 'c2VydmVyLW5vbmNlLTAx',
        payload_enc_b64: Buffer.from(JSON.stringify({ comment }), 'utf8').toString('base64'),
        aad_hash: crypto.createHash('sha256').update(conflict.conflict_id).digest('hex'),
      },
      timestamp_client: now,
      prev_hash: prevHash,
    };
    const stored: StoredEvent = {
      ...baseEvent,
      event_hash: computeEventHash(baseEvent),
      signature_ed25519_b64: Buffer.alloc(64).toString('base64'),
      server_seq: this.nextSeq++,
      received_at: now,
    };
    this.eventsById.set(stored.event_id, stored);
    this.eventLog.push(stored);

    const updated: ConflictRecord = {
      ...conflict,
      status: 'RESOLVED',
      resolved_at: now,
      resolution_event_id: resolutionEventId,
      resolution_comment: comment,
    };
    this.conflicts.set(conflictId, updated);
    return updated;
  }

  getStrengthReport(platoonId: string, asOfDate: string) {
    const events = this.eventLog.filter(
      (ev) => ev.platoon_id === platoonId && ev.timestamp_client.slice(0, 10) <= asOfDate,
    );
    const createdPersons = new Set(
      events.filter((e) => e.event_type === 'PERSON_CREATED' && e.person_key).map((e) => e.person_key!),
    );
    const excludedPersons = new Set(
      events.filter((e) => e.event_type === 'PERSON_EXCLUDED' && e.person_key).map((e) => e.person_key!),
    );
    const openConflicts = this.listConflicts('OPEN', platoonId).length;
    return {
      platoon_id: platoonId,
      as_of_date: asOfDate,
      events_total: events.length,
      persons_created: createdPersons.size,
      persons_excluded: excludedPersons.size,
      active_tracked: Math.max(0, createdPersons.size - excludedPersons.size),
      open_conflicts: openConflicts,
      last_server_seq: events.at(-1)?.server_seq ?? 0,
    };
  }
}
