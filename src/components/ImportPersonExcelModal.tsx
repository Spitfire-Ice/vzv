import { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import type { Person } from '../types';
import {
  downloadPersonFormExcel,
  parsePersonFormArrayBuffer,
  type PersonExcelParseResult,
} from '../utils/personExcelForm';
import { formatDateUa, formatFullName, getLocationMeta, getStatusMeta } from '../utils/rnokpp';

interface ImportPersonExcelModalProps {
  existingPersons: Person[];
  onClose: () => void;
  onImport: (person: Person) => void;
  onOpenExisting: (personKey: string) => void;
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function ImportPersonExcelModal({
  existingPersons,
  onClose,
  onImport,
  onOpenExisting,
}: ImportPersonExcelModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [result, setResult] = useState<PersonExcelParseResult | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = async (file: File) => {
    setFileName(file.name);
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setResult({
        person: null,
        errors: ['Файл завеликий (максимум 5 МБ).'],
        warnings: [],
        recognizedFieldsCount: 0,
      });
      return;
    }

    const buffer = await file.arrayBuffer();
    const parsed = parsePersonFormArrayBuffer(buffer, existingPersons);
    setResult(parsed);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const previewPerson = result?.person ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Додати людину по формі Excel"
    >
      <button
        type="button"
        aria-label="Закрити вікно"
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#F4F5F2] dark:bg-[#171C19] border border-[#DCE0DA] dark:border-[#2B332E] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 h-14 border-b border-[#DCE0DA] dark:border-[#2B332E] shrink-0">
          <h2 className="text-base font-semibold text-[#171C19] dark:text-[#EDF1EE] flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#9E5A0E] dark:text-[#D98A2B]" />
            <span>Додати людину по формі Excel</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити імпорт Excel"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#525C56] dark:text-[#A3AFA7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <p className="text-xs text-[#525C56] dark:text-[#A3AFA7] leading-relaxed">
            Завантажте заповнений файл <strong className="font-mono">.xlsx</strong>,{' '}
            <strong className="font-mono">.xls</strong> або <strong className="font-mono">.csv</strong> зі
            структурою «Назва поля — Значення». Обробка відбувається локально на пристрої.
          </p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-[#D98A2B] bg-[#D98A2B]/10'
                : 'border-[#CBD1C8] dark:border-[#343E38] bg-white/70 dark:bg-[#1E2420]'
            }`}
          >
            <input
              ref={inputRef}
              id="excel-person-input"
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleInputChange}
            />
            <Upload className="w-7 h-7 mx-auto mb-2 text-[#9E5A0E] dark:text-[#D98A2B]" />
            <div className="text-sm font-medium text-[#171C19] dark:text-[#EDF1EE]">
              {fileName ? fileName : 'Оберіть або перетягніть файл форми'}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="min-h-[42px] px-4 rounded-xl bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-xs font-semibold"
              >
                {fileName ? 'Обрати інший файл' : 'Обрати файл'}
              </button>
              <button
                type="button"
                onClick={() => downloadPersonFormExcel()}
                className="min-h-[42px] px-3.5 rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] text-xs font-medium text-[#171C19] dark:text-[#EDF1EE] flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Скачати шаблон</span>
              </button>
            </div>
          </div>

          {result && result.errors.length > 0 && (
            <div
              role="alert"
              className="rounded-xl bg-[#C95046]/10 border border-[#C95046]/30 p-3.5 space-y-2"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#C95046]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Не вдалося імпортувати форму</span>
              </div>
              <ul className="space-y-1 text-xs text-[#C95046] list-disc pl-5">
                {result.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
              {result.duplicate && (
                <button
                  type="button"
                  onClick={() => onOpenExisting(result.duplicate!.personKey)}
                  className="mt-1 min-h-[36px] px-3 rounded-lg bg-[#C95046] text-white text-xs font-semibold"
                >
                  Відкрити існуючу картку
                </button>
              )}
            </div>
          )}

          {result && result.warnings.length > 0 && (
            <div className="rounded-xl bg-[#D98A2B]/12 border border-[#D98A2B]/35 p-3 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#9A5708] dark:text-[#F0AE5B]">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Зауваження</span>
              </div>
              <ul className="space-y-1 text-xs text-[#9A5708] dark:text-[#F0AE5B] list-disc pl-5">
                {result.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {previewPerson && (
            <div className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#3C7350] dark:text-[#7EC196]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Форму перевірено — готово до додавання ({result?.recognizedFieldsCount} полів)</span>
              </div>

              <div className="text-base font-bold text-[#171C19] dark:text-[#EDF1EE]">
                {formatFullName(previewPerson)}
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div>
                  <dt className="text-[#525C56] dark:text-[#A3AFA7]">Ідентифікатор</dt>
                  <dd className="font-mono text-[#171C19] dark:text-[#EDF1EE]">{previewPerson.idValue}</dd>
                </div>
                <div>
                  <dt className="text-[#525C56] dark:text-[#A3AFA7]">Дата народження</dt>
                  <dd className="font-mono text-[#171C19] dark:text-[#EDF1EE]">
                    {previewPerson.birthDate ? formatDateUa(previewPerson.birthDate) : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#525C56] dark:text-[#A3AFA7]">Звання</dt>
                  <dd className="text-[#171C19] dark:text-[#EDF1EE]">{previewPerson.rank}</dd>
                </div>
                <div>
                  <dt className="text-[#525C56] dark:text-[#A3AFA7]">Позивний</dt>
                  <dd className="text-[#171C19] dark:text-[#EDF1EE]">{previewPerson.callsign || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[#525C56] dark:text-[#A3AFA7]">Статус</dt>
                  <dd className="text-[#171C19] dark:text-[#EDF1EE]">
                    {getStatusMeta(previewPerson.currentStatus).shortLabel}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#525C56] dark:text-[#A3AFA7]">Місце перебування</dt>
                  <dd className="text-[#171C19] dark:text-[#EDF1EE]">
                    {getLocationMeta(previewPerson.currentLocation)?.label ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#525C56] dark:text-[#A3AFA7]">Телефон</dt>
                  <dd className="font-mono text-[#171C19] dark:text-[#EDF1EE]">
                    {previewPerson.phone || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#525C56] dark:text-[#A3AFA7]">Група крові</dt>
                  <dd className="text-[#171C19] dark:text-[#EDF1EE]">
                    {previewPerson.bloodType
                      ? `${previewPerson.bloodType}${previewPerson.rhFactor ? ` (${previewPerson.rhFactor})` : ''}`
                      : '—'}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#DCE0DA] dark:border-[#2B332E] flex gap-2 shrink-0">
          <button
            type="button"
            disabled={!previewPerson}
            onClick={() => previewPerson && onImport(previewPerson)}
            className="flex-1 min-h-[48px] rounded-xl bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Додати людину
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-4 rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] text-sm text-[#525C56] dark:text-[#A3AFA7]"
          >
            Скасувати
          </button>
        </div>
      </div>
    </div>
  );
}
