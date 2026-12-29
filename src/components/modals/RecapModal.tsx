import React, { useState } from 'react';
import { Download, MessageSquare, Printer } from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import type {
  CustomDateRange,
  PeriodFilter,
  Transaction,
  WaConfig,
} from '../../types/kasproyek';
import {
  buildWhatsAppUrl,
  formatRp,
  getPeriodLabel,
  getTodayIso,
} from '../../lib/format';
import { smartPrint } from '../../lib/print';

interface RecapModalProps {
  activeProject: string;
  periodFilter: PeriodFilter;
  customDateRange?: CustomDateRange;
  transactions: Transaction[];
  waConfig: WaConfig;
  onClose: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const RecapModal: React.FC<RecapModalProps> = ({
  activeProject,
  periodFilter,
  customDateRange,
  transactions,
  waConfig,
  onClose,
  onNotify,
}) => {
  const [exporting, setExporting] = useState(false);
  const [printing, setPrinting] = useState(false);

  let totalIncome = 0;
  let totalExpense = 0;
  transactions.forEach((tx) => {
    if (tx.type === 'income') totalIncome += Number(tx.amount || 0);
    else totalExpense += Number(tx.amount || 0);
  });
  const balance = totalIncome - totalExpense;

  const periodLabel = getPeriodLabel(periodFilter, customDateRange);

  const waText = [
    '*REKAP KEUANGAN PROYEK*',
    `PROYEK: ${activeProject}`,
    `PERIODE: ${periodLabel.toUpperCase()}`,
    `DANA MASUK: ${formatRp(totalIncome).toUpperCase()}`,
    `PENGELUARAN: ${formatRp(totalExpense).toUpperCase()}`,
    `SALDO: ${formatRp(balance).toUpperCase()}`,
    `TOTAL TRANSAKSI: ${transactions.length}`,
  ].join('\n');

  const waUrl = buildWhatsAppUrl(waConfig.phone, waText);

  const handleDownloadPdf = async () => {
    setExporting(true);
    try {
      const rangeSuffix =
        periodFilter === 'custom' && (customDateRange?.startDate || customDateRange?.endDate)
          ? `${customDateRange.startDate || 'awal'}_sd_${customDateRange.endDate || 'akhir'}`
          : getTodayIso();
      const safeProject = activeProject.replace(/[^a-zA-Z0-9_-]+/g, '_');
      const filename = `REKAP_${safeProject}_${rangeSuffix}.pdf`;
      const { downloadRecapPdf } = await import('../../lib/pdf');
      const ok = await downloadRecapPdf({
        projectName: activeProject,
        periodLabel,
        transactions,
        filename,
      });
      if (ok) {
        onNotify('File PDF rekap berhasil diunduh.');
      } else {
        onNotify('Gagal membuat PDF. Silakan coba lagi.', true);
      }
    } catch {
      onNotify('Gagal memuat modul PDF. Silakan coba lagi.', true);
    } finally {
      setExporting(false);
    }
  };

  const getRecapFilename = () => {
    const rangeSuffix =
      periodFilter === 'custom' && (customDateRange?.startDate || customDateRange?.endDate)
        ? `${customDateRange.startDate || 'awal'}_sd_${customDateRange.endDate || 'akhir'}`
        : getTodayIso();
    const safeProject = activeProject.replace(/[^a-zA-Z0-9_-]+/g, '_');
    return `REKAP_${safeProject}_${rangeSuffix}.pdf`;
  };

  const handlePrint = async () => {
    setPrinting(true);
    try {
      await smartPrint({
        orientation: 'landscape',
        onFallback: async () => {
          const { downloadRecapPdf } = await import('../../lib/pdf');
          return downloadRecapPdf({
            projectName: activeProject,
            periodLabel,
            transactions,
            filename: getRecapFilename(),
            autoPrint: true,
          });
        },
        onResult: onNotify,
      });
    } finally {
      setPrinting(false);
    }
  };

  const sorted = [...transactions].sort((a, b) =>
    String(a.date || '').localeCompare(String(b.date || '')),
  );

  return (
    <ModalFrame
      title="Rekap Keuangan Proyek"
      subtitle={`${activeProject} · ${periodLabel}`}
      maxWidthClass="max-w-4xl"
      printable
      onClose={onClose}
      headerActions={
        <div className="flex items-center gap-1.5">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Kirim Rekap WA</span>
          </a>
          <button
            type="button"
            disabled={exporting}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? 'Membuat...' : 'PDF'}</span>
          </button>
          <button
            type="button"
            disabled={printing}
            onClick={() => void handlePrint()}
            title="Cetak rekap"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{printing ? 'Menyiapkan...' : 'Cetak'}</span>
          </button>
        </div>
      }
    >
      <div className="p-6 space-y-5 bg-white">
        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Rekap Kas — {activeProject}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Periode: {periodLabel} · Dicetak {getTodayIso()}
            </p>
          </div>
          <div className="text-right text-xs text-slate-500 font-mono">
            {sorted.length} transaksi
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4">
            <div className="text-xs font-semibold text-emerald-700">Dana Masuk</div>
            <div className="font-mono text-lg font-bold text-slate-900 tabular-nums mt-1">
              {formatRp(totalIncome)}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs font-semibold text-rose-700">Pengeluaran</div>
            <div className="font-mono text-lg font-bold text-slate-900 tabular-nums mt-1">
              {formatRp(totalExpense)}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs font-semibold text-slate-500">Saldo Proyek</div>
            <div
              className={`font-mono text-lg font-bold tabular-nums mt-1 ${
                balance < 0 ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {formatRp(balance)}
            </div>
          </div>
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="py-2.5 px-3">Tanggal</th>
                <th className="py-2.5 px-3">No. Kuitansi</th>
                <th className="py-2.5 px-3">Kategori</th>
                <th className="py-2.5 px-3">Keterangan</th>
                <th className="py-2.5 px-3">Pihak</th>
                <th className="py-2.5 px-3 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sorted.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Belum ada transaksi pada periode ini
                  </td>
                </tr>
              ) : (
                sorted.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                      {tx.date}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">
                      {tx.receiptNo}
                    </td>
                    <td className="py-2 px-3 font-semibold text-slate-800">{tx.category}</td>
                    <td className="py-2 px-3 text-slate-600">{tx.note}</td>
                    <td className="py-2 px-3 text-slate-600">{tx.party}</td>
                    <td
                      className={`py-2 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                        tx.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'} {formatRp(tx.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </ModalFrame>
  );
};
