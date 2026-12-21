import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Database,
  Download,
  Lock,
  LogOut,
  Moon,
  RotateCcw,
  ShieldAlert,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { AppSettings, AppState, DbAuthState, OutboxEvent } from '../types';
import { buildOrder687Csv, formatDateUa } from '../utils/rnokpp';
import { buildLogoutPromptModel, formatRemainingMmSs } from '../utils/security';

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Закрити вікно" className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#F4F5F2] dark:bg-[#171C19] border border-[#DCE0DA] dark:border-[#2B332E] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 h-14 border-b border-[#DCE0DA] dark:border-[#2B332E] shrink-0">
          <h2 className="text-base font-semibold text-[#171C19] dark:text-[#EDF1EE]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Закрити "${title}"`}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#525C56] dark:text-[#A3AFA7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function SettingsModal({
  state,
  idleRemainingMs,
  onClose,
  onUpdateSettings,
  onRestoreDemo,
}: {
  state: AppState;
  idleRemainingMs: number;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRestoreDemo: () => void;
}) {
  const [exportMsg, setExportMsg] = useState('');

  const triggerDownload = (content: string, fileName: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    setExportMsg(`Збережено файл ${fileName}`);
  };

  return (
    <ModalShell title="Налаштування додатку" onClose={onClose}>
      <div className="space-y-5">
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">Зовнішній вигляд</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'dark' })}
              className={`min-h-[44px] rounded-xl border text-sm font-medium flex items-center justify-center gap-2 ${
                state.settings.theme === 'dark'
                  ? 'border-[#D98A2B] bg-[#D98A2B]/15 text-[#F0AE5B]'
                  : 'border-[#DCE0DA] dark:border-[#2B332E] text-[#525C56] dark:text-[#A3AFA7]'
              }`}
            >
              <Moon className="w-4 h-4" />
              <span>Темна</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'light' })}
              className={`min-h-[44px] rounded-xl border text-sm font-medium flex items-center justify-center gap-2 ${
                state.settings.theme === 'light'
                  ? 'border-[#B86B14] bg-[#B86B14]/15 text-[#9A5708]'
                  : 'border-[#DCE0DA] dark:border-[#2B332E] text-[#525C56] dark:text-[#A3AFA7]'
              }`}
            >
              <Sun className="w-4 h-4" />
              <span>Світла</span>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">Конфіденційність</div>
          <label className="flex items-center justify-between gap-3 py-2 text-sm text-[#171C19] dark:text-[#EDF1EE] cursor-pointer">
            <span>Маскувати РНОКПП у списках</span>
            <input
              type="checkbox"
              checked={state.settings.maskRnokppByDefault}
              onChange={(e) => onUpdateSettings({ maskRnokppByDefault: e.target.checked })}
              className="w-5 h-5 accent-[#D98A2B]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 py-2 text-sm text-[#171C19] dark:text-[#EDF1EE] cursor-pointer">
            <span>Показувати статус на «Взвод»</span>
            <input
              type="checkbox"
              checked={state.settings.showStatusDotOnPlatoon}
              onChange={(e) => onUpdateSettings({ showStatusDotOnPlatoon: e.target.checked })}
              className="w-5 h-5 accent-[#D98A2B]"
            />
          </label>
          <div className="flex items-center justify-between gap-3 py-2">
            <label htmlFor="bg-wipe-select" className="text-sm text-[#171C19] dark:text-[#EDF1EE]">
              Очищення у фоні / бездіяльності
            </label>
            <select
              id="bg-wipe-select"
              value={state.settings.backgroundWipeMinutes}
              onChange={(e) => onUpdateSettings({ backgroundWipeMinutes: Number(e.target.value) })}
              className="min-h-[40px] rounded-lg bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 pr-7 text-sm font-mono tabular-nums"
            >
              <option value={1}>1 хв</option>
              <option value={5}>5 хв</option>
              <option value={12}>12 хв</option>
              <option value={30}>30 хв</option>
            </select>
          </div>
          <div className="text-xs text-[#525C56] dark:text-[#A3AFA7] flex items-center justify-between gap-2 pb-1">
            <span>До автоочищення даних та виходу з БД:</span>
            <span className="font-mono font-semibold tabular-nums text-[#171C19] dark:text-[#EDF1EE]">
              {formatRemainingMmSs(idleRemainingMs)}
            </span>
          </div>
          <div className="pt-2 border-t border-[#DCE0DA] dark:border-[#2B332E] space-y-1.5">
            <label className="flex items-center justify-between gap-3 py-1 text-sm text-[#171C19] dark:text-[#EDF1EE] cursor-pointer">
              <span>Заборона скріншотів (FLAG_SECURE)</span>
              <input
                type="checkbox"
                checked={state.settings.blockScreenshots}
                onChange={(e) => onUpdateSettings({ blockScreenshots: e.target.checked })}
                className="w-5 h-5 accent-[#D98A2B]"
              />
            </label>
            <p className="text-xs leading-relaxed text-[#525C56] dark:text-[#A3AFA7]">
              У веб-прототипі блокує друк, копіювання, PrintScreen і приховує вміст при згортанні. Апаратна заборона скріншотів на телефоні працює в нативному Android-додатку через <span className="font-mono">FLAG_SECURE</span>.
            </p>
          </div>
        </div>

        <div className="space-y-2 pt-3 border-t border-[#DCE0DA] dark:border-[#2B332E]">
          <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">Локальний експорт даних</div>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  buildOrder687Csv(state.persons, state.slots),
                  'platoon-687-export.csv',
                  'text/csv;charset=utf-8',
                )
              }
              className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] text-sm font-medium flex items-center justify-center gap-2 text-[#171C19] dark:text-[#EDF1EE]"
            >
              <Download className="w-4 h-4" />
              <span>Експорт CSV (поля 687)</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  JSON.stringify(state, null, 2),
                  'platoon-backup-demo.json',
                  'application/json',
                )
              }
              className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] text-sm font-medium flex items-center justify-center gap-2 text-[#171C19] dark:text-[#EDF1EE]"
            >
              <Download className="w-4 h-4" />
              <span>Експорт JSON (резервна копія)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onRestoreDemo();
                setExportMsg('Синтетичні тестові дані відновлено');
              }}
              className="min-h-[44px] px-4 rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] text-sm font-medium flex items-center justify-center gap-2 text-[#525C56] dark:text-[#A3AFA7]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Відновити демо-дані</span>
            </button>
          </div>
          {exportMsg && <div className="text-xs text-[#3C7350] dark:text-[#7EC196]">{exportMsg}</div>}
        </div>
      </div>
    </ModalShell>
  );
}

export function DbLoginModal({
  dbAuth,
  onClose,
  onLogin,
  onLogout,
}: {
  dbAuth: DbAuthState;
  onClose: () => void;
  onLogin: (userName: string, roleLabel: string) => void;
  onLogout: () => void;
}) {
  const [login, setLogin] = useState(dbAuth.userName || 'commander_demo');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState(dbAuth.roleLabel || 'Командир взводу');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!login.trim() || password.length < 4) {
      setError('Введіть логін та пароль (мінімум 4 символи для демо-входу)');
      return;
    }
    setError('');
    onLogin(login.trim(), role);
    onClose();
  };

  return (
    <ModalShell title="Логін до БД" onClose={onClose}>
      <div className="space-y-4">
        <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
          Сервер: <span className="font-mono">{dbAuth.endpointLabel}</span>. У прототипі підключення симулюється локально без передачі даних у мережу.
        </div>

        {dbAuth.isLoggedIn ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#4E8A63]/15 border border-[#4E8A63]/30 p-3 text-sm space-y-1">
              <div className="font-semibold text-[#171C19] dark:text-[#EDF1EE] flex items-center gap-2">
                <Database className="w-4 h-4 text-[#4E8A63]" />
                <span>Активна сесія: {dbAuth.userName}</span>
              </div>
              <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                Роль: {dbAuth.roleLabel}
                {dbAuth.lastSyncAt ? ` · Остання синхр.: ${formatDateUa(dbAuth.lastSyncAt)}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onLogout();
                onClose();
              }}
              className="w-full min-h-[44px] rounded-xl border border-[#C95046]/40 text-sm font-semibold text-[#C95046]"
            >
              Завершити сесію БД
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label htmlFor="db-login" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Логін
              </label>
              <input
                id="db-login"
                type="text"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
              />
            </div>
            <div>
              <label htmlFor="db-password" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Пароль (демо: будь-які 4+ символи)
              </label>
              <input
                id="db-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
              />
            </div>
            <div>
              <label htmlFor="db-role" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Роль
              </label>
              <select
                id="db-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
              >
                <option value="Командир взводу">Командир взводу</option>
                <option value="Командир роти">Командир роти</option>
                <option value="Служба персоналу (штаб)">Служба персоналу (штаб)</option>
              </select>
            </div>
            {error && <div className="text-xs text-[#C95046]">{error}</div>}
            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold"
            >
              Підключитися (демо)
            </button>
          </form>
        )}
      </div>
    </ModalShell>
  );
}

export function SyncUploadModal({
  outbox,
  dbAuth,
  onClose,
  onUpload,
  onOpenLogin,
}: {
  outbox: OutboxEvent[];
  dbAuth: DbAuthState;
  onClose: () => void;
  onUpload: () => void;
  onOpenLogin: () => void;
}) {
  const pending = outbox.filter((e) => e.status === 'PENDING');

  return (
    <ModalShell title="Залити дані в БД" onClose={onClose}>
      <div className="space-y-4">
        <div className="text-sm text-[#171C19] dark:text-[#EDF1EE] tabular-nums">
          У черзі на відправку (append-only): <strong>{pending.length}</strong> подій
        </div>

        {!dbAuth.isLoggedIn && (
          <div className="rounded-xl bg-[#B86B14]/15 border border-[#B86B14]/30 p-3 space-y-2 text-xs text-[#9A5708] dark:text-[#F0AE5B]">
            <div>Щоб залити зміни в центральну БД, спочатку виконайте «Логін до БД».</div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLogin();
              }}
              className="min-h-[38px] px-3 rounded-lg bg-[#B86B14] dark:bg-[#D98A2B] text-white dark:text-[#111412] font-semibold"
            >
              Відкрити Логін до БД
            </button>
          </div>
        )}

        <button
          type="button"
          disabled={pending.length === 0 || !dbAuth.isLoggedIn}
          onClick={onUpload}
          className="w-full min-h-[48px] rounded-xl bg-[#B86B14] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
        >
          <CloudUpload className="w-4 h-4" />
          <span>{pending.length === 0 ? 'Усі зміни синхронізовані' : `Залити (${pending.length})`}</span>
        </button>

        <div className="space-y-2 pt-2 border-t border-[#DCE0DA] dark:border-[#2B332E]">
          <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">Журнал останніх подій</div>
          <div className="divide-y divide-[#DCE0DA] dark:divide-[#2B332E] max-h-60 overflow-y-auto">
            {[...outbox].reverse().slice(0, 15).map((ev) => (
              <div key={ev.eventId} className="py-2 text-xs flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-[#171C19] dark:text-[#EDF1EE]">{ev.summary}</div>
                  <div className="text-[#525C56] dark:text-[#A3AFA7] font-mono">
                    {ev.eventType}
                    {ev.serverSeq ? ` · #${ev.serverSeq}` : ''}
                  </div>
                </div>
                <span
                  className={`shrink-0 font-semibold ${
                    ev.status === 'SYNCED' ? 'text-[#3C7350] dark:text-[#7EC196]' : 'text-[#B86B14] dark:text-[#F0AE5B]'
                  }`}
                >
                  {ev.status === 'SYNCED' ? (
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      OK
                    </span>
                  ) : (
                    'Очікує'
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

export function PanicWipeModal({
  pendingCount,
  onClose,
  onConfirmWipe,
}: {
  pendingCount: number;
  onClose: () => void;
  onConfirmWipe: () => void;
}) {
  const [confirmWord, setConfirmWord] = useState('');
  const canWipe = confirmWord.trim().toUpperCase() === 'ВИДАЛИТИ';

  return (
    <ModalShell title="Видалити всі дані з телефону" onClose={onClose}>
      <div className="space-y-4">
        <div className="rounded-xl bg-[#C95046]/10 border border-[#C95046]/30 p-3 text-sm text-[#C95046] space-y-1">
          <div className="font-semibold">Екстрене очищення (Crypto-shredding)</div>
          <p className="text-xs">
            У реальному Android-додатку ця дія миттєво знищить ключі Keystore та зробить SQLCipher-базу невідновлюваною.
          </p>
          {pendingCount > 0 && (
            <p className="text-xs font-semibold">
              Увага: {pendingCount} змін ще НЕ залито в центральну БД!
            </p>
          )}
        </div>

        <div>
          <label htmlFor="wipe-confirm-input" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
            Для підтвердження введіть слово <strong>ВИДАЛИТИ</strong>
          </label>
          <input
            id="wipe-confirm-input"
            type="text"
            value={confirmWord}
            onChange={(e) => setConfirmWord(e.target.value)}
            placeholder="ВИДАЛИТИ"
            className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm"
          />
        </div>

        <button
          type="button"
          disabled={!canWipe}
          onClick={onConfirmWipe}
          className="w-full min-h-[48px] rounded-xl bg-[#C95046] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
        >
          <Trash2 className="w-4 h-4" />
          <span>Видалити всі дані</span>
        </button>
      </div>
    </ModalShell>
  );
}

export function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin === '1234') {
      setError('');
      onUnlock();
    } else {
      setError('Невірний PIN (для демо використовуйте 1234)');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-[#F4F5F2] dark:bg-[#111412]">
      <form
        onSubmit={handleUnlock}
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#D98A2B]/15 text-[#B86B14] dark:text-[#F0AE5B] flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#171C19] dark:text-[#EDF1EE]">Додаток заблоковано</h1>
            <p className="text-xs text-[#525C56] dark:text-[#A3AFA7]">Сесію очищено з пам’яті</p>
          </div>
        </div>

        <div>
          <label htmlFor="unlock-pin" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
            Введіть PIN-код (демо: <span className="font-mono">1234</span>)
          </label>
          <input
            id="unlock-pin"
            type="password"
            inputMode="numeric"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="••••"
            className="w-full min-h-[48px] rounded-xl bg-[#F4F5F2] dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-4 text-center text-lg font-mono tracking-widest"
            autoFocus
          />
        </div>
        {error && <div className="text-xs text-[#C95046]">{error}</div>}
        <button
          type="submit"
          className="w-full min-h-[48px] rounded-xl bg-[#B86B14] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold"
        >
          Розблокувати
        </button>
      </form>
    </div>
  );
}

export function ExitConfirmModal({
  pendingCount,
  dbAuth,
  onClose,
  onOpenLogin,
  onSyncAndExit,
  onExitWithoutSync,
}: {
  pendingCount: number;
  dbAuth: DbAuthState;
  onClose: () => void;
  onOpenLogin: () => void;
  onSyncAndExit: () => void;
  onExitWithoutSync: () => void;
}) {
  const model = buildLogoutPromptModel(pendingCount, dbAuth.isLoggedIn);

  return (
    <ModalShell title="Вихід із додатку" onClose={onClose}>
      <div className="space-y-4">
        <div
          className={`rounded-xl border p-3.5 text-sm space-y-1.5 ${
            model.hasPending
              ? 'bg-[#B86B14]/12 border-[#B86B14]/35 text-[#7A4409] dark:text-[#F2B86B]'
              : 'bg-[#C95046]/10 border-[#C95046]/30 text-[#A8372E] dark:text-[#F09A93]'
          }`}
        >
          <div className="font-semibold flex items-center gap-2">
            {model.hasPending ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>
              {model.hasPending
                ? 'Потрібно залити оновлення в базу'
                : 'Локальні дані буде видалено'}
            </span>
          </div>
          <p className="text-xs leading-relaxed">{model.warningText}</p>
        </div>

        {model.canSyncAndExit && (
          <button
            type="button"
            onClick={onSyncAndExit}
            className="w-full min-h-[48px] rounded-xl bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold flex items-center justify-center gap-2"
          >
            <CloudUpload className="w-4 h-4" />
            <span>Залити оновлення ({pendingCount}) і вийти</span>
          </button>
        )}

        {model.requiresDbLogin && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenLogin();
            }}
            className="w-full min-h-[48px] rounded-xl bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold flex items-center justify-center gap-2"
          >
            <Database className="w-4 h-4" />
            <span>Увійти в БД, щоб залити ({pendingCount})</span>
          </button>
        )}

        <button
          type="button"
          onClick={onExitWithoutSync}
          className="w-full min-h-[48px] rounded-xl bg-[#C95046] text-white text-sm font-semibold flex items-center justify-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          <span>
            {model.hasPending
              ? 'Вийти без збереження (видалити дані)'
              : 'Вийти та видалити дані'}
          </span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] text-sm text-[#525C56] dark:text-[#A3AFA7]"
        >
          Скасувати
        </button>
      </div>
    </ModalShell>
  );
}
