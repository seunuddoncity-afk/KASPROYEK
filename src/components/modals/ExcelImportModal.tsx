import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Minus, Plus } from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import type { Transaction, WorkbookSheetInfo } from '../../types/kasproyek';
import { parseSheetWithHeader } from '../../lib/excel';
import { formatRp } from '../../lib/format';

interface ExcelImportModalProps {
  fileName: string;
  sheets: WorkbookSheetInfo[];
  activeProject: string;
  projects: string[];
  existingTransactions: Transaction[];
  onClose: () => void;
  onConfirmImport: (transactions: Transaction[], targetProject: string) => void;
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  fileName,
  sheets,
  activeProject,
  projects,
  existingTransactions,
  onClose,
  onConfirmImport,
}) => {
  const [selectedSheetNames, setSelectedSheetNames] = useState<string[]>(() =>
    sheets.map((s) => s.name),
  );
  const [inspectedSheetName, setInspectedSheetName] = useState<string>(
    sheets[0]?.name || '',
  );
  const [targetProject, setTargetProject] = useState(activeProject);
  const [headerOverrides, setHeaderOverrides] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    sheets.forEach((s) => {
      map[s.name] = s.detectedHeaderRow;
    });
    return map;
  });

  const parsedBySheet = useMemo(() => {
    const map: Record<string, ReturnType<typeof parseSheetWithHeader>> = {};
    sheets.forEach((s) => {
      const headerRowIdx = headerOverrides[s.name] ?? s.detectedHeaderRow;
      map[s.name] = parseSheetWithHeader(
        s,
        headerRowIdx,
        targetProject,
        existingTransactions,
      );
    });
    return map;
  }, [sheets, headerOverrides, targetProject, existingTransactions]);

  const inspectedSheet = sheets.find((s) => s.name === inspectedSheetName) || sheets[0];
  const inspectedRows = inspectedSheet ? parsedBySheet[inspectedSheet.name] || [] : [];
  const inspectedHeaderRowIdx = inspectedSheet
    ? headerOverrides[inspectedSheet.name] ?? inspectedSheet.detectedHeaderRow
    : 0;
  const rawHeaderPreview =
    inspectedSheet?.matrix[inspectedHeaderRowIdx]?.map((v) => String(v ?? '').trim()).filter(Boolean) || [];

  const summary = useMemo(() => {
    let totalRead = 0;
    let totalNew = 0;
    let totalDup = 0;
    let sumIn = 0;
    let sumOut = 0;
    const validToImport: Transaction[] = [];

    selectedSheetNames.forEach((name) => {
      const rows = parsedBySheet[name] || [];
      totalRead += rows.length;
      rows.forEach((r) => {
        if (r.isDuplicate) {
          totalDup++;
        } else {
          totalNew++;
          validToImport.push(r.tx);
          if (r.tx.type === 'income') sumIn += r.tx.amount;
          else sumOut += r.tx.amount;
        }
      });
    });

    return { totalRead, totalNew, totalDup, sumIn, sumOut, validToImport };
  }, [selectedSheetNames, parsedBySheet]);

  const toggleSheetSelection = (name: string) => {
    setSelectedSheetNames((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
    );
  };

  const adjustHeaderRow = (sheetName: string, delta: number, maxRows: number) => {
    setHeaderOverrides((prev) => {
      const current = prev[sheetName] ?? 0;
      const next = Math.max(0, Math.min(Math.max(0, maxRows - 1), current + delta));
      return { ...prev, [sheetName]: next };
    });
  };

  return (
    <ModalFrame
      title="Pratinjau Impor Excel"
      subtitle={`File: ${fileName}`}
      maxWidthClass="max-w-4xl"
      onClose={onClose}
    >
      <div className="p-5 space-y-5">
        {/* Target Project & Sheet Selection */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-4 space-y-2">
            <label htmlFor="importTargetProject" className="block text-xs font-semibold text-slate-600">
              Proyek tujuan impor
            </label>
            <select
              id="importTargetProject"
              value={targetProject}
              onChange={(e) => setTargetProject(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 outline-none focus:border-amber-500"
            >
              {projects.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-8 space-y-2">
            <div className="text-xs font-semibold text-slate-600">
              Pilih sheet yang akan diimpor ({selectedSheetNames.length}/{sheets.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {sheets.map((s) => {
                const checked = selectedSheetNames.includes(s.name);
                const active = inspectedSheet?.name === s.name;
                const rowCount = parsedBySheet[s.name]?.filter((r) => !r.isDuplicate).length ?? 0;
                return (
                  <div
                    key={s.name}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                      active
                        ? 'border-amber-500 bg-amber-50 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSheetSelection(s.name)}
                      className="rounded accent-amber-600 cursor-pointer"
                      aria-label={`Pilih sheet ${s.name}`}
                    />
                    <button
                      type="button"
                      onClick={() => setInspectedSheetName(s.name)}
                      className="inline-flex items-center gap-1.5 font-semibold cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
                      <span>{s.name}</span>
                      <span className="font-mono text-[11px] text-slate-500">({rowCount})</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Header Row Adjuster */}
        {inspectedSheet && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-800">
                Sheet sedang ditinjau: {inspectedSheet.name}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                Kolom terdeteksi:{' '}
                {rawHeaderPreview.length > 0
                  ? rawHeaderPreview.slice(0, 8).join(' · ') +
                    (rawHeaderPreview.length > 8 ? ' · …' : '')
                  : 'Tidak ada teks header di baris ini'}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold text-slate-600">Baris header</span>
              <div className="inline-flex items-center border border-slate-300 bg-white rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    adjustHeaderRow(inspectedSheet.name, -1, inspectedSheet.matrix.length)
                  }
                  className="p-1.5 hover:bg-slate-100 text-slate-700 cursor-pointer"
                  aria-label="Kurangi nomor baris header"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-3 py-1 font-mono text-xs font-bold tabular-nums text-slate-900">
                  {inspectedHeaderRowIdx + 1}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    adjustHeaderRow(inspectedSheet.name, 1, inspectedSheet.matrix.length)
                  }
                  className="p-1.5 hover:bg-slate-100 text-slate-700 cursor-pointer"
                  aria-label="Tambah nomor baris header"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Summary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-white">
          <div className="p-3">
            <div className="text-[11px] font-medium text-slate-500">Data baru valid</div>
            <div className="font-mono text-base font-bold text-slate-900 tabular-nums mt-0.5">
              {summary.totalNew}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] font-medium text-slate-500">Duplikat (dilewati)</div>
            <div className="font-mono text-base font-bold text-amber-700 tabular-nums mt-0.5">
              {summary.totalDup}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] font-medium text-slate-500">Total masuk</div>
            <div className="font-mono text-sm font-bold text-emerald-700 tabular-nums mt-0.5">
              {formatRp(summary.sumIn)}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] font-medium text-slate-500">Total keluar</div>
            <div className="font-mono text-sm font-bold text-rose-700 tabular-nums mt-0.5">
              {formatRp(summary.sumOut)}
            </div>
          </div>
        </div>

        {/* Preview Table */}
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <div className="max-h-72 overflow-auto">
            {inspectedRows.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Tidak ada baris transaksi terbaca pada sheet ini. Coba geser nomor baris header di atas.
              </div>
            ) : (
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="py-2 px-3 whitespace-nowrap">Baris</th>
                    <th className="py-2 px-3 whitespace-nowrap">Tanggal</th>
                    <th className="py-2 px-3">Kategori &amp; Rincian</th>
                    <th className="py-2 px-3 whitespace-nowrap">Pihak</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Nominal</th>
                    <th className="py-2 px-3 text-center whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inspectedRows.slice(0, 100).map((row) => (
                    <tr
                      key={`${inspectedSheet?.name}-${row.rowIndex}`}
                      className={row.isDuplicate ? 'bg-slate-50/80 text-slate-400' : ''}
                    >
                      <td className="py-2 px-3 font-mono tabular-nums">{row.rowIndex}</td>
                      <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                        {row.tx.date}
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-800">
                          {row.tx.category}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[260px]">
                          {row.tx.note}
                        </div>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">{row.tx.party}</td>
                      <td
                        className={`py-2 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                          row.isDuplicate
                            ? 'text-slate-400'
                            : row.tx.type === 'income'
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                        }`}
                      >
                        {row.tx.type === 'income' ? '+' : '-'} {formatRp(row.tx.amount)}
                      </td>
                      <td className="py-2 px-3 text-center whitespace-nowrap text-[11px] font-semibold">
                        {row.isDuplicate ? (
                          <span className="text-amber-700">Duplikat</span>
                        ) : (
                          <span className="text-emerald-700">Baru</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          {inspectedRows.length > 100 && (
            <div className="bg-slate-50 border-t border-slate-200 px-3 py-1.5 text-[11px] text-slate-500">
              Menampilkan 100 dari {inspectedRows.length} baris pada pratinjau. Seluruh baris valid tetap akan diimpor.
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={summary.validToImport.length === 0}
            onClick={() => onConfirmImport(summary.validToImport, targetProject)}
            className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Impor {summary.totalNew} Transaksi Baru
          </button>
        </div>
      </div>
    </ModalFrame>
  );
};
