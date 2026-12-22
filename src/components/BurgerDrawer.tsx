import {
  BarChart3,
  CalendarDays,
  CloudUpload,
  Database,
  FileSpreadsheet,
  LogOut,
  Settings,
  Shield,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { DbAuthState, MainPage } from '../types';

interface BurgerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activePage: MainPage;
  pendingCount: number;
  dbAuth: DbAuthState;
  onNavigate: (page: MainPage) => void;
  onOpenSettings: () => void;
  onDownloadPersonForm: () => void;
  onOpenDbLogin: () => void;
  onOpenSyncUpload: () => void;
  onOpenPanicWipe: () => void;
  onExit: () => void;
}

export function BurgerDrawer({
  isOpen,
  onClose,
  activePage,
  pendingCount,
  dbAuth,
  onNavigate,
  onOpenSettings,
  onDownloadPersonForm,
  onOpenDbLogin,
  onOpenSyncUpload,
  onOpenPanicWipe,
  onExit,
}: BurgerDrawerProps) {
  if (!isOpen) return null;

  const itemClass = (active = false, danger = false) =>
    [
      'w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 rounded-xl text-left text-sm font-medium transition-colors whitespace-nowrap',
      danger
        ? 'text-[#C95046] hover:bg-[#C95046]/10'
        : active
          ? 'bg-[#D98A2B]/15 text-[#9A5708] dark:text-[#F0AE5B]'
          : 'text-[#171C19] dark:text-[#EDF1EE] hover:bg-black/5 dark:hover:bg-white/5',
    ].join(' ');

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Головне меню"
    >
      <button
        type="button"
        aria-label="Закрити меню"
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full max-w-[320px] flex-col bg-[#F4F5F2] dark:bg-[#171C19] border-l border-[#DCE0DA] dark:border-[#2B332E] shadow-2xl">
        <div className="flex items-center justify-between px-5 h-16 border-b border-[#DCE0DA] dark:border-[#2B332E]">
          <span className="text-base font-semibold tracking-tight text-[#171C19] dark:text-[#EDF1EE]">
            Меню
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити бічне меню"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#525C56] dark:text-[#A3AFA7] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Навігація додатку">
          <button
            type="button"
            className={itemClass(activePage === 'platoon')}
            onClick={() => {
              onNavigate('platoon');
              onClose();
            }}
          >
            <span className="flex items-center gap-3">
              <Shield className="w-4 h-4 shrink-0" />
              <span>Взвод</span>
            </span>
          </button>

          <button
            type="button"
            className={itemClass(activePage === 'personnel')}
            onClick={() => {
              onNavigate('personnel');
              onClose();
            }}
          >
            <span className="flex items-center gap-3">
              <Users className="w-4 h-4 shrink-0" />
              <span>О/С</span>
            </span>
          </button>

          <button
            type="button"
            className={itemClass(activePage === 'leaves')}
            onClick={() => {
              onNavigate('leaves');
              onClose();
            }}
          >
            <span className="flex items-center gap-3">
              <CalendarDays className="w-4 h-4 shrink-0" />
              <span>Контроль відпусток</span>
            </span>
          </button>

          <button
            type="button"
            className={itemClass(activePage === 'portal')}
            onClick={() => {
              onNavigate('portal');
              onClose();
            }}
          >
            <span className="flex items-center gap-3">
              <BarChart3 className="w-4 h-4 shrink-0" />
              <span>Портал звітності</span>
            </span>
          </button>

          <div className="my-3 border-t border-[#DCE0DA] dark:border-[#2B332E]" />

          <button
            type="button"
            className={itemClass()}
            onClick={() => {
              onClose();
              onDownloadPersonForm();
            }}
          >
            <span className="flex items-center gap-3">
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Скачати форму людини</span>
            </span>
          </button>

          <button
            type="button"
            className={itemClass()}
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
          >
            <span className="flex items-center gap-3">
              <Settings className="w-4 h-4 shrink-0" />
              <span>Налаштування додатку</span>
            </span>
          </button>

          <button
            type="button"
            className={itemClass()}
            onClick={() => {
              onClose();
              onOpenDbLogin();
            }}
          >
            <span className="flex items-center gap-3">
              <Database className="w-4 h-4 shrink-0" />
              <span>Логін до БД</span>
            </span>
            <span className="text-xs font-mono text-[#525C56] dark:text-[#A3AFA7]">
              {dbAuth.isLoggedIn ? 'Увійшли' : 'Немає'}
            </span>
          </button>

          <button
            type="button"
            className={itemClass()}
            onClick={() => {
              onClose();
              onOpenSyncUpload();
            }}
          >
            <span className="flex items-center gap-3">
              <CloudUpload className="w-4 h-4 shrink-0" />
              <span>Залити дані в БД</span>
            </span>
            <span
              className={`text-xs font-mono tabular-nums ${
                pendingCount > 0
                  ? 'text-[#B86B14] dark:text-[#F0AE5B] font-semibold'
                  : 'text-[#525C56] dark:text-[#A3AFA7]'
              }`}
            >
              {pendingCount}
            </span>
          </button>

          <div className="my-3 border-t border-[#DCE0DA] dark:border-[#2B332E]" />

          <button
            type="button"
            className={itemClass(false, true)}
            onClick={() => {
              onClose();
              onOpenPanicWipe();
            }}
          >
            <span className="flex items-center gap-3">
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>Видалити всі дані з телефону</span>
            </span>
          </button>

          <button
            type="button"
            className={itemClass()}
            onClick={() => {
              onClose();
              onExit();
            }}
          >
            <span className="flex items-center gap-3">
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Вихід</span>
            </span>
          </button>
        </nav>

        <div className="px-5 py-4 border-t border-[#DCE0DA] dark:border-[#2B332E] text-xs text-[#525C56] dark:text-[#A3AFA7] space-y-1">
          <div className="truncate font-medium text-[#171C19] dark:text-[#EDF1EE]">
            {dbAuth.isLoggedIn ? dbAuth.userName : 'Локальний офлайн-режим'}
          </div>
          <div className="truncate">Демо-прототип · синтетичні дані</div>
        </div>
      </aside>
    </div>
  );
}
