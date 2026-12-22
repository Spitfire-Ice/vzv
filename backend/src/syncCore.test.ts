import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  AppendOnlySyncStore,
  GENESIS_HASH,
  computeEventHash,
  type SyncEventEnvelope,
} from './syncCore.js';

function makeSignedEvent(
  privateKey: crypto.KeyObject,
  overrides: Partial<Omit<SyncEventEnvelope, 'event_hash' | 'signature_ed25519_b64'>>,
): SyncEventEnvelope {
  const base: Omit<SyncEventEnvelope, 'event_hash' | 'signature_ed25519_b64'> = {
    event_id: crypto.randomUUID(),
    device_id: overrides.device_id ?? crypto.randomUUID(),
    device_seq: overrides.device_seq ?? 1,
    actor_key: overrides.actor_key ?? 'a'.repeat(64),
    platoon_id: overrides.platoon_id ?? '01950000-0000-7000-8000-000000000001',
    person_key: overrides.person_key ?? 'b'.repeat(64),
    entity_type: overrides.entity_type ?? 'PERSON',
    entity_id: overrides.entity_id ?? 'person-1',
    event_type: overrides.event_type ?? 'PERSON_CREATED',
    schema_version: 1,
    encryption: overrides.encryption ?? {
      alg: 'AES-256-GCM',
      key_id: 'device-kek-v1',
      nonce_b64: Buffer.alloc(12, 1).toString('base64'),
      payload_enc_b64: Buffer.from('ciphertext-demo', 'utf8').toString('base64'),
      aad_hash: 'c'.repeat(64),
    },
    timestamp_client: overrides.timestamp_client ?? '2026-12-22T10:00:00.000Z',
    prev_hash: overrides.prev_hash ?? GENESIS_HASH,
    ...(overrides.event_id ? { event_id: overrides.event_id } : {}),
  };

  const event_hash = computeEventHash(base);
  const sig = crypto.sign(null, Buffer.from(event_hash, 'utf8'), privateKey).toString('base64');
  return { ...base, event_hash, signature_ed25519_b64: sig };
}

test('accepts valid signed hash-chain, deduplicates retries, and rejects broken chain or revoked device', () => {
  const store = new AppendOnlySyncStore();
  const platoonId = '01950000-0000-7000-8000-000000000001';
  const deviceId = '01950000-0000-7000-8000-000000000010';
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');

  store.registerDevice({
    device_id: deviceId,
    platoon_id: platoonId,
    actor_key: 'a'.repeat(64),
    role: 'PLATOON_COMMANDER',
    public_key_ed25519_pem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    is_revoked: false,
    registered_at: '2026-12-22T09:00:00.000Z',
  });

  const ev1 = makeSignedEvent(privateKey, { device_id: deviceId, platoon_id: platoonId, device_seq: 1 });
  const res1 = store.ingestSingle(ev1);
  assert.equal(res1.status, 'ACCEPTED');
  assert.equal(res1.server_seq, 1);

  const dup = store.ingestSingle(ev1);
  assert.equal(dup.status, 'DUPLICATE');
  assert.equal(dup.server_seq, 1);

  const broken = makeSignedEvent(privateKey, {
    device_id: deviceId,
    platoon_id: platoonId,
    device_seq: 2,
    prev_hash: GENESIS_HASH, // wrong: should be ev1.event_hash
  });
  const resBroken = store.ingestSingle(broken);
  assert.equal(resBroken.status, 'REJECTED');
  assert.equal(resBroken.error, 'BROKEN_HASH_CHAIN');

  store.revokeDevice(deviceId);
  const ev2 = makeSignedEvent(privateKey, {
    device_id: deviceId,
    platoon_id: platoonId,
    device_seq: 2,
    prev_hash: ev1.event_hash,
  });
  const resRevoked = store.ingestSingle(ev2);
  assert.equal(resRevoked.status, 'REJECTED');
  assert.equal(resRevoked.error, 'DEVICE_REVOKED');
});

test('detects concurrent updates as conflicts and resolves via append-only CONFLICT_RESOLVED event', () => {
  const store = new AppendOnlySyncStore();
  const platoonId = '01950000-0000-7000-8000-000000000001';
  const d1 = crypto.generateKeyPairSync('ed25519');
  const d2 = crypto.generateKeyPairSync('ed25519');
  const dev1 = '01950000-0000-7000-8000-000000000011';
  const dev2 = '01950000-0000-7000-8000-000000000012';

  store.registerDevice({
    device_id: dev1,
    platoon_id: platoonId,
    actor_key: 'a'.repeat(64),
    role: 'PLATOON_COMMANDER',
    public_key_ed25519_pem: d1.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    is_revoked: false,
    registered_at: '2026-12-22T09:00:00.000Z',
  });
  store.registerDevice({
    device_id: dev2,
    platoon_id: platoonId,
    actor_key: 'd'.repeat(64),
    role: 'COMPANY_COMMANDER',
    public_key_ed25519_pem: d2.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    is_revoked: false,
    registered_at: '2026-12-22T09:00:00.000Z',
  });

  const e1 = makeSignedEvent(d1.privateKey, {
    device_id: dev1,
    platoon_id: platoonId,
    entity_type: 'PERSON',
    entity_id: 'p-100',
    event_type: 'LOCATION_UPDATED',
    timestamp_client: '2026-12-22T10:00:00.000Z',
  });
  assert.equal(store.ingestSingle(e1).status, 'ACCEPTED');

  const e2 = makeSignedEvent(d2.privateKey, {
    device_id: dev2,
    platoon_id: platoonId,
    entity_type: 'PERSON',
    entity_id: 'p-100',
    event_type: 'LOCATION_UPDATED',
    timestamp_client: '2026-12-22T10:05:00.000Z',
  });
  const conflictRes = store.ingestSingle(e2);
  assert.equal(conflictRes.status, 'CONFLICT');
  assert.ok(conflictRes.conflict_id);

  assert.equal(store.listConflicts('OPEN', platoonId).length, 1);
  const resolved = store.resolveConflict(
    conflictRes.conflict_id!,
    'f'.repeat(64),
    'Підтверджено за наказом № 100-ТЕСТ',
  );
  assert.equal(resolved?.status, 'RESOLVED');
  assert.equal(store.listConflicts('OPEN', platoonId).length, 0);
  assert.equal(store.getDeltasAfterSeq(0, platoonId).length, 3);
});

test('flags PERSON_EXCLUDED from non-staff role for approval and computes strength summary', () => {
  const store = new AppendOnlySyncStore();
  const platoonId = '01950000-0000-7000-8000-000000000001';
  const devId = '01950000-0000-7000-8000-000000000013';
  const kp = crypto.generateKeyPairSync('ed25519');

  store.registerDevice({
    device_id: devId,
    platoon_id: platoonId,
    actor_key: 'a'.repeat(64),
    role: 'PLATOON_COMMANDER',
    public_key_ed25519_pem: kp.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    is_revoked: false,
    registered_at: '2026-12-22T09:00:00.000Z',
  });

  const create = makeSignedEvent(kp.privateKey, {
    device_id: devId,
    platoon_id: platoonId,
    person_key: 'b'.repeat(64),
    entity_id: 'p-1',
    event_type: 'PERSON_CREATED',
    device_seq: 1,
    timestamp_client: '2026-12-22T10:00:00.000Z',
  });
  assert.equal(store.ingestSingle(create).status, 'ACCEPTED');

  const exclude = makeSignedEvent(kp.privateKey, {
    device_id: devId,
    platoon_id: platoonId,
    person_key: 'b'.repeat(64),
    entity_id: 'p-1',
    event_type: 'PERSON_EXCLUDED',
    device_seq: 2,
    prev_hash: create.event_hash,
    timestamp_client: '2026-12-22T12:00:00.000Z',
  });
  const exRes = store.ingestSingle(exclude);
  assert.equal(exRes.status, 'CONFLICT');

  const report = store.getStrengthReport(platoonId, '2026-12-22');
  assert.equal(report.persons_created, 1);
  assert.equal(report.persons_excluded, 1);
  assert.equal(report.active_tracked, 0);
  assert.equal(report.open_conflicts, 1);
});
