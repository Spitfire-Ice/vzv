export const DEFAULT_BACKGROUND_WIPE_MINUTES = 12;
export const DEFAULT_IDLE_TIMEOUT_MS = DEFAULT_BACKGROUND_WIPE_MINUTES * 60 * 1000;
export const SECURITY_TIMESTAMPS_KEY = 'platoon_security_timestamps_v1';

export type WipeReason = 'background' | 'idle' | 'exit' | 'panic';

export interface SecurityTimestamps {
  backgroundedAt: number | null;
  lastActiveAt: number;
}

export interface AutoWipeEvaluation {
  shouldWipe: boolean;
  reason: 'background' | 'idle' | null;
  elapsedMs: number;
  remainingMs: number;
}

export function minutesToTimeoutMs(minutes: number): number {
  const safe = Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_BACKGROUND_WIPE_MINUTES;
  return Math.round(safe * 60 * 1000);
}

export function formatRemainingMmSs(remainingMs: number): string {
  const clampedSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(clampedSec / 60);
  const secs = clampedSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function evaluateAutoWipe(
  timestamps: SecurityTimestamps,
  now: number,
  timeoutMs: number = DEFAULT_IDLE_TIMEOUT_MS,
): AutoWipeEvaluation {
  const safeTimeout = Math.max(1000, timeoutMs);

  if (timestamps.backgroundedAt !== null) {
    const bgElapsed = Math.max(0, now - timestamps.backgroundedAt);
    if (bgElapsed >= safeTimeout) {
      return {
        shouldWipe: true,
        reason: 'background',
        elapsedMs: bgElapsed,
        remainingMs: 0,
      };
    }
    return {
      shouldWipe: false,
      reason: null,
      elapsedMs: bgElapsed,
      remainingMs: Math.max(0, safeTimeout - bgElapsed),
    };
  }

  const idleElapsed = Math.max(0, now - timestamps.lastActiveAt);
  if (idleElapsed >= safeTimeout) {
    return {
      shouldWipe: true,
      reason: 'idle',
      elapsedMs: idleElapsed,
      remainingMs: 0,
    };
  }

  return {
    shouldWipe: false,
    reason: null,
    elapsedMs: idleElapsed,
    remainingMs: Math.max(0, safeTimeout - idleElapsed),
  };
}

export function isBlockedScreenshotKey(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}): boolean {
  const key = e.key.toLowerCase();
  if (key === 'printscreen' || key === 'snapshot') return true;
  if ((e.ctrlKey || e.metaKey) && key === 'p') return true;
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && (key === 's' || key === '3' || key === '4' || key === '5')) {
    return true;
  }
  return false;
}

export interface LogoutPromptModel {
  hasPending: boolean;
  requiresDbLogin: boolean;
  canSyncAndExit: boolean;
  warningText: string;
}

export function buildLogoutPromptModel(pendingCount: number, isDbLoggedIn: boolean): LogoutPromptModel {
  const hasPending = pendingCount > 0;
  const requiresDbLogin = hasPending && !isDbLoggedIn;
  const canSyncAndExit = hasPending && isDbLoggedIn;

  if (!hasPending) {
    return {
      hasPending: false,
      requiresDbLogin: false,
      canSyncAndExit: false,
      warningText:
        'Усі зміни вже синхронізовано. Після виходу з додатку локальні дані буде видалено з телефону, а підключення до БД розірвано.',
    };
  }

  const mod10 = pendingCount % 10;
  const mod100 = pendingCount % 100;
  const changesLabel =
    mod10 === 1 && mod100 !== 11
      ? 'несинхронізована зміна'
      : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
        ? 'несинхронізовані зміни'
        : 'несинхронізованих змін';

  return {
    hasPending: true,
    requiresDbLogin,
    canSyncAndExit,
    warningText: `У вас є ${pendingCount} ${changesLabel}. Спочатку залийте оновлення в базу, адже при виході з додатку всі локальні дані буде видалено з телефону.`,
  };
}

export function getWipeReasonMessage(reason: WipeReason, timeoutMinutes: number): {
  title: string;
  description: string;
} {
  switch (reason) {
    case 'background':
      return {
        title: 'Сесію завершено, дані видалено',
        description: `Додаток був згорнутий понад ${timeoutMinutes} хв. Підключення до БД розірвано, локальні дані видалено з телефону.`,
      };
    case 'idle':
      return {
        title: 'Час активності вичерпано',
        description: `Понад ${timeoutMinutes} хв без активності. Підключення до БД розірвано, локальні дані видалено з телефону.`,
      };
    case 'exit':
      return {
        title: 'Вихід виконано',
        description: 'Підключення до БД розірвано, локальні дані видалено з телефону.',
      };
    case 'panic':
    default:
      return {
        title: 'Усі дані видалено',
        description: 'Підключення до БД розірвано, локальне сховище очищено (імітація Crypto-shredding).',
      };
  }
}
