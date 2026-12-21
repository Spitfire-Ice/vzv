import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BACKGROUND_WIPE_MINUTES,
  DEFAULT_IDLE_TIMEOUT_MS,
  buildLogoutPromptModel,
  evaluateAutoWipe,
  formatRemainingMmSs,
  getWipeReasonMessage,
  isBlockedScreenshotKey,
  minutesToTimeoutMs,
} from './security.ts';

test('minutesToTimeoutMs defaults to 12 minutes for invalid inputs', () => {
  assert.equal(DEFAULT_BACKGROUND_WIPE_MINUTES, 12);
  assert.equal(DEFAULT_IDLE_TIMEOUT_MS, 720_000);
  assert.equal(minutesToTimeoutMs(12), 720_000);
  assert.equal(minutesToTimeoutMs(0), 720_000);
  assert.equal(minutesToTimeoutMs(-5), 720_000);
  assert.equal(minutesToTimeoutMs(5), 300_000);
});

test('formatRemainingMmSs formats countdown cleanly and clamps below zero', () => {
  assert.equal(formatRemainingMmSs(720_000), '12:00');
  assert.equal(formatRemainingMmSs(275_000), '04:35');
  assert.equal(formatRemainingMmSs(500), '00:01');
  assert.equal(formatRemainingMmSs(0), '00:00');
  assert.equal(formatRemainingMmSs(-3000), '00:00');
});

test('evaluateAutoWipe detects 12-minute boundary for backgrounded app', () => {
  const start = 1_000_000;
  const justBefore = evaluateAutoWipe(
    { backgroundedAt: start, lastActiveAt: start },
    start + DEFAULT_IDLE_TIMEOUT_MS - 1,
    DEFAULT_IDLE_TIMEOUT_MS,
  );
  assert.equal(justBefore.shouldWipe, false);
  assert.equal(justBefore.reason, null);
  assert.equal(justBefore.remainingMs, 1);

  const exact = evaluateAutoWipe(
    { backgroundedAt: start, lastActiveAt: start },
    start + DEFAULT_IDLE_TIMEOUT_MS,
    DEFAULT_IDLE_TIMEOUT_MS,
  );
  assert.equal(exact.shouldWipe, true);
  assert.equal(exact.reason, 'background');
  assert.equal(exact.remainingMs, 0);
});

test('evaluateAutoWipe detects idle timeout when app is foreground', () => {
  const start = 2_000_000;
  const active = evaluateAutoWipe(
    { backgroundedAt: null, lastActiveAt: start },
    start + 100_000,
    DEFAULT_IDLE_TIMEOUT_MS,
  );
  assert.equal(active.shouldWipe, false);
  assert.equal(active.remainingMs, DEFAULT_IDLE_TIMEOUT_MS - 100_000);

  const expired = evaluateAutoWipe(
    { backgroundedAt: null, lastActiveAt: start },
    start + DEFAULT_IDLE_TIMEOUT_MS + 10_000,
    DEFAULT_IDLE_TIMEOUT_MS,
  );
  assert.equal(expired.shouldWipe, true);
  assert.equal(expired.reason, 'idle');
});

test('isBlockedScreenshotKey catches PrintScreen, Ctrl/Cmd+P, and capture chords', () => {
  assert.equal(isBlockedScreenshotKey({ key: 'PrintScreen', ctrlKey: false, metaKey: false, shiftKey: false }), true);
  assert.equal(isBlockedScreenshotKey({ key: 'p', ctrlKey: true, metaKey: false, shiftKey: false }), true);
  assert.equal(isBlockedScreenshotKey({ key: 'S', ctrlKey: false, metaKey: true, shiftKey: true }), true);
  assert.equal(isBlockedScreenshotKey({ key: 's', ctrlKey: true, metaKey: false, shiftKey: false }), false);
  assert.equal(isBlockedScreenshotKey({ key: 'Escape', ctrlKey: false, metaKey: false, shiftKey: false }), false);
});

test('buildLogoutPromptModel differentiates pending/synced and db login states', () => {
  const synced = buildLogoutPromptModel(0, true);
  assert.equal(synced.hasPending, false);
  assert.equal(synced.canSyncAndExit, false);
  assert.equal(synced.requiresDbLogin, false);

  const pendingOne = buildLogoutPromptModel(1, false);
  assert.match(pendingOne.warningText, /1 несинхронізована зміна/);

  const pendingLoggedIn = buildLogoutPromptModel(3, true);
  assert.equal(pendingLoggedIn.hasPending, true);
  assert.equal(pendingLoggedIn.canSyncAndExit, true);
  assert.equal(pendingLoggedIn.requiresDbLogin, false);
  assert.match(pendingLoggedIn.warningText, /3 несинхронізовані зміни/);

  const pendingFive = buildLogoutPromptModel(5, true);
  assert.match(pendingFive.warningText, /5 несинхронізованих змін/);

  const pendingLoggedOut = buildLogoutPromptModel(2, false);
  assert.equal(pendingLoggedOut.hasPending, true);
  assert.equal(pendingLoggedOut.canSyncAndExit, false);
  assert.equal(pendingLoggedOut.requiresDbLogin, true);
});

test('getWipeReasonMessage returns clear Ukrainian copy for each reason', () => {
  assert.match(getWipeReasonMessage('background', 12).description, /12 хв/);
  assert.match(getWipeReasonMessage('idle', 12).description, /12 хв/);
  assert.match(getWipeReasonMessage('exit', 12).title, /Вихід/);
  assert.match(getWipeReasonMessage('panic', 12).title, /видалено/);
});
