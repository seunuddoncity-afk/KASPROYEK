import React from 'react';
import { CalendarRange, FolderKanban, Inbox, Lock, MessageSquare, RotateCcw } from 'lucide-react';
import type { CustomDateRange, PeriodFilter } from '../types/kasproyek';

interface ProjectToolbarProps {
  projects: string[];
  activeProject: string;
  manageProjectsLocked: boolean;
  waSettingsLocked: boolean;
  waInboxCount: number;
  onSwitchProject: (name: string) => void;
  onOpenManageProjects: () => void;
  onOpenWaSettings: () => void;
  onOpenWaInbox: () => void;
  periodFilter: PeriodFilter;
  onChangePeriod: (period: PeriodFilter) => void;
  customDateRange: CustomDateRange;
  onChangeCustomDateRange: (next: CustomDateRange) => void;
}

const PERIOD_OPTIONS: { value: PeriodFilter; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'thisMonth', label: 'Bulan Ini' },
  { value: 'last30', label: '30 Hari' },
  { value: 'last7', label: '7 Hari' },
  { value: 'custom', label: 'Kustom' },
];

export const ProjectToolbar: React.FC<ProjectToolbarProps> = ({
  projects,
  activeProject,
  manageProjectsLocked,
  waSettingsLocked,
  waInboxCount,
  onSwitchProject,
  onOpenManageProjects,
  onOpenWaSettings,
  onOpenWaInbox,
  periodFilter,
  onChangePeriod,
  customDateRange,
  onChangeCustomDateRange,
}) => {
  const isInvalidRange =
    Boolean(customDateRange.startDate) &&
    Boolean(customDateRange.endDate) &&
    customDateRange.startDate > customDateRange.endDate;

  const hasRangeValues = Boolean(customDateRange.startDate || customDateRange.endDate);

  return (
    <section className="bg-white border border-slate-200 rounded-xl px-4 py-3 space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <label
            htmlFor="projectSelect"
            className="text-xs font-semibold text-slate-500 whitespace-nowrap"
          >
            Proyek aktif
          </label>
          <select
            id="projectSelect"
            value={activeProject}
            onChange={(e) => onSwitchProject(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 max-w-[240px] truncate"
          >
            {projects.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onOpenManageProjects}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {manageProjectsLocked ? (
              <Lock className="w-3.5 h-3.5 text-amber-600" />
            ) : (
              <FolderKanban className="w-3.5 h-3.5 text-amber-600" />
            )}
            <span>Kelola Proyek</span>
          </button>
          <button
            type="button"
            onClick={onOpenWaInbox}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Inbox className="w-3.5 h-3.5 text-emerald-600" />
            <span>Struk WA</span>
            {waInboxCount > 0 && (
              <span className="font-mono text-[11px] font-bold text-emerald-700">
                ({waInboxCount})
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenWaSettings}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {waSettingsLocked ? (
              <Lock className="w-3.5 h-3.5 text-amber-600" />
            ) : (
              <MessageSquare className="w-3.5 h-3.5 text-slate-500" />
            )}
            <span>WA Bot</span>
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Filter periode transaksi"
          className="inline-flex items-center bg-slate-100 p-1 rounded-lg gap-0.5 self-start lg:self-auto flex-wrap"
        >
          {PERIOD_OPTIONS.map((opt) => {
            const active = periodFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangePeriod(opt.value)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                {opt.value === 'custom' && <CalendarRange className="w-3.5 h-3.5" />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {periodFilter === 'custom' && (
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
              Rentang tanggal
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="date"
                aria-label="Tanggal mulai"
                value={customDateRange.startDate}
                max={customDateRange.endDate || undefined}
                onChange={(e) =>
                  onChangeCustomDateRange({
                    ...customDateRange,
                    startDate: e.target.value,
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white font-mono text-xs font-semibold text-slate-900 tabular-nums outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              />
              <span className="text-xs text-slate-400 font-medium">s.d.</span>
              <input
                type="date"
                aria-label="Tanggal selesai"
                value={customDateRange.endDate}
                min={customDateRange.startDate || undefined}
                onChange={(e) =>
                  onChangeCustomDateRange({
                    ...customDateRange,
                    endDate: e.target.value,
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white font-mono text-xs font-semibold text-slate-900 tabular-nums outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
            {hasRangeValues && (
              <button
                type="button"
                onClick={() => onChangeCustomDateRange({ startDate: '', endDate: '' })}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Kosongkan</span>
              </button>
            )}
          </div>

          {isInvalidRange && (
            <p className="text-xs font-medium text-rose-700">
              Tanggal mulai tidak boleh melebihi tanggal selesai.
            </p>
          )}
        </div>
      )}
    </section>
  );
};
