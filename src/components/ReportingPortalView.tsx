import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import type { ConflictItem, OutboxEvent, Person, PlatoonMeta, UnitSlot } from '../types';
import {
  LOCATION_CATALOG,
  STATUS_CATALOG,
  buildOrder687Csv,
  calculateStrengthSummary,
} from '../utils/rnokpp';
import { downloadPersonFormExcel } from '../utils/personExcelForm';

interface ReportingPortalViewProps {
  platoon: PlatoonMeta;
  persons: Person[];
  slots: UnitSlot[];
  outbox: OutboxEvent[];
  conflicts: ConflictItem[];
  onResolveConflict: (conflictId: string, comment: string, chosenValue: string) => void;
  onExportSuccess: (message: string) => void;
  onOpenPerson: (personKey: string) => void;
}

export function ReportingPortalView({
  platoon,
  persons,
  slots,
  outbox,
  conflicts,
  onResolveConflict,
  onExportSuccess,
  onOpenPerson,
}: ReportingPortalViewProps) {
  const [comments, setComments] = useState<Record<string, string>>({});

  const summary = useMemo(() => calculateStrengthSummary(persons, slots), [persons, slots]);

  const statusBreakdown = useMemo(() => {
    const active = persons.filter((p) => p.isActive);
    return STATUS_CATALOG.map((meta) => ({
      meta,
      count: active.filter((p) => p.currentStatus === meta.code).length,
    })).filter((item) => item.count > 0);
  }, [persons]);

  const locationBreakdown = useMemo(() => {
    const active = persons.filter((p) => p.isActive);
    const items = LOCATION_CATALOG.map((loc) => ({
      label: loc.label,
      count: active.filter((p) => p.currentLocation === loc.code).length,
    }));
    const unsetCount = active.filter((p) => !p.currentLocation).length;
    if (unsetCount > 0) {
      items.push({ label: 'Не вказано', count: unsetCount });
    }
    return items;
  }, [persons]);

  const openConflicts = useMemo(
    () => conflicts.filter((c) => c.status === 'OPEN'),
    [conflicts],
  );
  const resolvedConflicts = useMemo(
    () => conflicts.filter((c) => c.status === 'RESOLVED'),
    [conflicts],
  );

  const handleDownloadCsv = () => {
    const csv = buildOrder687Csv(persons, slots);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zvedennya_687_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onExportSuccess('Звіт CSV (Наказ № 687) завантажено');
  };

  return (
    <div className="space-y-6">
      {/* Header + Export controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-[#525C56] dark:text-[#A3AFA7]">
            {platoon.parentUnitTitle} · {platoon.unitCode} · Read-only проєкція
          </div>
          <h2 className="text-lg font-bold text-[#171C19] dark:text-[#EDF1EE]">
            Портал звітності (Штаб)
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="min-h-[44px] px-4 rounded-xl bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Експорт CSV (687)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              downloadPersonFormExcel();
              onExportSuccess('Форму людини (.xlsx) завантажено');
            }}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] bg-white dark:bg-[#1A1F1C] text-[#171C19] dark:text-[#EDF1EE] text-sm font-medium flex items-center gap-2 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0 text-[#9E5A0E] dark:text-[#D98A2B]" />
            <span>Шаблон Excel</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'За штатом', value: summary.slotsTotal },
          { label: 'У списках', value: summary.listedTotal },
          { label: 'В строю', value: summary.presentCount, accent: 'green' },
          { label: 'Відсутні', value: summary.absentCount, accent: 'amber' },
          { label: 'На проді', value: summary.onRationsCount },
          { label: 'Вакансії', value: summary.slotsVacant },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4"
          >
            <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">{kpi.label}</div>
            <div
              className={`mt-1 text-2xl font-bold tabular-nums ${
                kpi.accent === 'green'
                  ? 'text-[#3C7350] dark:text-[#7EC196]'
                  : kpi.accent === 'amber'
                    ? 'text-[#9E5A0E] dark:text-[#F0AE5B]'
                    : 'text-[#171C19] dark:text-[#EDF1EE]'
              }`}
            >
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Status + Location Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#171C19] dark:text-[#EDF1EE]">
            <ShieldCheck className="w-4 h-4 text-[#9E5A0E] dark:text-[#D98A2B]" />
            <span>Розподіл за поточним статусом</span>
          </div>
          <div className="space-y-2">
            {statusBreakdown.map(({ meta, count }) => (
              <div key={meta.code} className="flex items-center justify-between text-sm">
                <span className="text-[#171C19] dark:text-[#EDF1EE]">
                  {meta.shortLabel}{' '}
                  <span className="text-xs font-mono text-[#78827B]">({meta.code})</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-[#171C19] dark:text-[#EDF1EE]">
                  {count}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#171C19] dark:text-[#EDF1EE]">
            <MapPin className="w-4 h-4 text-[#9E5A0E] dark:text-[#D98A2B]" />
            <span>Розподіл за місцем перебування</span>
          </div>
          <div className="space-y-2">
            {locationBreakdown.map((item) => (
              <div key={item.label} className="flex items-center justify-between text-sm">
                <span className="text-[#171C19] dark:text-[#EDF1EE]">{item.label}</span>
                <span className="font-mono font-semibold tabular-nums text-[#171C19] dark:text-[#EDF1EE]">
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Conflict Queue */}
      <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#171C19] dark:text-[#EDF1EE]">
            <AlertTriangle className="w-4 h-4 text-[#9E5A0E] dark:text-[#F0AE5B]" />
            <span>Черга звірки конфліктів</span>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#525C56] dark:text-[#A3AFA7]">
            Відкрито: {openConflicts.length}
          </span>
        </div>

        {openConflicts.length === 0 ? (
          <div className="rounded-xl bg-[#3C7350]/10 border border-[#3C7350]/25 p-3.5 text-xs text-[#3C7350] dark:text-[#7EC196] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Відкритих конфліктів немає. Усі події синхронізовано.</span>
          </div>
        ) : (
          <div className="space-y-3">
            {openConflicts.map((conflict) => {
              const comment = comments[conflict.conflictId] ?? '';
              return (
                <div
                  key={conflict.conflictId}
                  className="rounded-xl border border-[#D98A2B]/40 bg-[#D98A2B]/8 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-[#171C19] dark:text-[#EDF1EE]">
                        {conflict.entityLabel} — {conflict.fieldLabel}
                      </div>
                      <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                        {conflict.reason === 'STAFF_APPROVAL_REQUIRED'
                          ? 'Потрібне підтвердження штабу'
                          : 'Одночасна зміна з двох пристроїв'}
                      </div>
                    </div>
                    {conflict.personKey && (
                      <button
                        type="button"
                        onClick={() => onOpenPerson(conflict.personKey!)}
                        className="text-xs font-medium text-[#9E5A0E] dark:text-[#F0AE5B] underline"
                      >
                        Відкрити картку
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-2.5">
                      <div className="text-[#525C56] dark:text-[#A3AFA7]">{conflict.sourceA}</div>
                      <div className="mt-0.5 font-semibold text-[#171C19] dark:text-[#EDF1EE]">
                        {conflict.valueA}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-2.5">
                      <div className="text-[#525C56] dark:text-[#A3AFA7]">{conflict.sourceB}</div>
                      <div className="mt-0.5 font-semibold text-[#171C19] dark:text-[#EDF1EE]">
                        {conflict.valueB}
                      </div>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={comment}
                    onChange={(e) =>
                      setComments((prev) => ({ ...prev, [conflict.conflictId]: e.target.value }))
                    }
                    placeholder="Коментар / підстава рішення (необов’язково)"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] text-xs text-[#171C19] dark:text-[#EDF1EE]"
                  />

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onResolveConflict(
                          conflict.conflictId,
                          comment.trim() || `Прийнято значення: ${conflict.valueA}`,
                          conflict.valueA,
                        )
                      }
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-xs font-semibold"
                    >
                      Затвердити: {conflict.valueA}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onResolveConflict(
                          conflict.conflictId,
                          comment.trim() || `Прийнято значення: ${conflict.valueB}`,
                          conflict.valueB,
                        )
                      }
                      className="min-h-[40px] px-3.5 rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] bg-white dark:bg-[#1A1F1C] text-[#171C19] dark:text-[#EDF1EE] text-xs font-semibold"
                    >
                      Затвердити: {conflict.valueB}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {resolvedConflicts.length > 0 && (
          <div className="pt-2 border-t border-[#DCE0DA] dark:border-[#2B332E] space-y-1.5">
            <div className="text-xs font-medium text-[#525C56] dark:text-[#A3AFA7]">
              Вирішені (записані в append-only журнал):
            </div>
            {resolvedConflicts.map((c) => (
              <div key={c.conflictId} className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                <strong className="text-[#171C19] dark:text-[#EDF1EE]">{c.entityLabel}</strong> —{' '}
                {c.resolutionComment}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Append-only Event Log */}
      <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#171C19] dark:text-[#EDF1EE]">
            <History className="w-4 h-4 text-[#9E5A0E] dark:text-[#D98A2B]" />
            <span>Журнал подій (append-only)</span>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#525C56] dark:text-[#A3AFA7]">
            {outbox.length} подій
          </span>
        </div>

        <div className="divide-y divide-[#DCE0DA] dark:divide-[#2B332E]">
          {[...outbox]
            .sort((a, b) => b.seqNo - a.seqNo)
            .slice(0, 12)
            .map((ev) => (
              <div
                key={ev.eventId}
                className="py-2.5 flex items-start justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-[#171C19] dark:text-[#EDF1EE] truncate">
                    #{ev.seqNo} · {ev.summary}
                  </div>
                  <div className="font-mono text-[11px] text-[#78827B]">
                    {ev.eventType} · {ev.timestampClient.slice(0, 19).replace('T', ' ')}
                  </div>
                </div>
                <span
                  className={`shrink-0 font-mono font-semibold ${
                    ev.status === 'SYNCED'
                      ? 'text-[#3C7350] dark:text-[#7EC196]'
                      : 'text-[#9E5A0E] dark:text-[#F0AE5B]'
                  }`}
                >
                  {ev.status === 'SYNCED' ? `SYNCED #${ev.serverSeq ?? ''}` : 'PENDING'}
                </span>
              </div>
            ))}
        </div>
      </section>
    </div>
  );
}
