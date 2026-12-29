import React, { useState } from 'react';
import { Download, MessageSquare, Printer } from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import type { Transaction, WaConfig } from '../../types/kasproyek';
import {
  buildWhatsAppUrl,
  formatRp,
  terbilang,
} from '../../lib/format';
import { smartPrint } from '../../lib/print';

interface ReceiptModalProps {
  tx: Transaction;
  activeProject: string;
  waConfig: WaConfig;
  onClose: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  tx,
  activeProject,
  waConfig,
  onClose,
  onNotify,
}) => {
  const [exporting, setExporting] = useState(false);
  const [printing, setPrinting] = useState(false);

  const projectName = tx.project || activeProject;
  const waText = [
    `*KUITANSI PROYEK - ${projectName}*`,
    `NO: ${tx.receiptNo || '-'}`,
    `TANGGAL: ${tx.date || '-'}`,
    `JENIS: ${tx.type === 'income' ? 'DANA MASUK' : 'PENGELUARAN'}`,
    `KATEGORI: ${tx.category || '-'}`,
    `PIHAK: ${tx.party || '-'}`,
    `KETERANGAN: ${tx.note || '-'}`,
    `JUMLAH: ${formatRp(tx.amount).toUpperCase()}`,
  ].join('\n');

  const waUrl = buildWhatsAppUrl(waConfig.phone, waText);

  const handleDownloadPdf = async () => {
    setExporting(true);
    try {
      const { downloadReceiptPdf } = await import('../../lib/pdf');
      const ok = await downloadReceiptPdf(tx, projectName);
      if (ok) {
        onNotify('File PDF kuitansi berhasil diunduh.');
      } else {
        onNotify('Gagal membuat PDF. Silakan coba lagi.', true);
      }
    } catch {
      onNotify('Gagal memuat modul PDF. Silakan coba lagi.', true);
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = async () => {
    setPrinting(true);
    try {
      await smartPrint({
        orientation: 'portrait',
        onFallback: async () => {
          const { downloadReceiptPdf } = await import('../../lib/pdf');
          return downloadReceiptPdf(tx, projectName, { autoPrint: true });
        },
        onResult: onNotify,
      });
    } finally {
      setPrinting(false);
    }
  };

  return (
    <ModalFrame
      title="Kuitansi Proyek"
      subtitle={`No. ${tx.receiptNo || '-'} · ${projectName}`}
      maxWidthClass="max-w-2xl"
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
            <span className="hidden sm:inline">Kirim WA</span>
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
            title="Cetak kuitansi"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{printing ? 'Menyiapkan...' : 'Cetak'}</span>
          </button>
        </div>
      }
    >
      <div className="p-6">
        <div className="border-2 border-slate-800 rounded-xl p-6 space-y-5 bg-white uppercase">
          <div className="flex justify-between items-start gap-4 border-b-2 border-slate-800 pb-4">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                KUITANSI
              </h2>
              <p className="text-[11px] font-bold text-slate-500 mt-1">
                PROYEK: {projectName}
              </p>
            </div>
            <div className="text-right font-mono text-xs font-bold text-slate-900">
              <div>NO: {tx.receiptNo || '-'}</div>
              <div className="text-slate-500 mt-1">TGL: {tx.date || '-'}</div>
              {tx.code && <div className="text-amber-700 mt-0.5">KODE: {tx.code}</div>}
            </div>
          </div>

          <div className="space-y-3 text-xs font-semibold text-slate-800">
            <div className="grid grid-cols-3 gap-2">
              <div className="text-slate-500">PIHAK TERKAIT</div>
              <div className="col-span-2 font-bold">: {tx.party || '-'}</div>
            </div>
            <div className="grid grid-cols-3 gap-2 items-center">
              <div className="text-slate-500">UANG SEJUMLAH</div>
              <div className="col-span-2 font-bold italic bg-slate-100 px-3 py-2 rounded-lg text-slate-900">
                {terbilang(tx.amount)} RUPIAH
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="text-slate-500">UNTUK KEPERLUAN</div>
              <div className="col-span-2 font-bold">: {tx.note || '-'}</div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="text-slate-500">KATEGORI</div>
              <div className="col-span-2 font-bold">: {tx.category || '-'}</div>
            </div>
          </div>

          <div className="pt-5 flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-t border-slate-300">
            <div className="bg-slate-900 text-white px-5 py-3 rounded-lg">
              <div className="text-[10px] text-slate-300 font-bold">
                JUMLAH ({tx.type === 'income' ? 'DANA MASUK' : 'PENGELUARAN'})
              </div>
              <div className="font-mono text-xl font-extrabold tabular-nums mt-0.5">
                {formatRp(tx.amount).toUpperCase()}
              </div>
            </div>
            <div className="text-center min-w-[180px]">
              <p className="text-xs font-bold text-slate-700 mb-14">PENERIMA</p>
              <div className="border-b border-slate-800 w-full" />
              <p className="text-[11px] font-bold text-slate-600 mt-1">
                {tx.party && tx.party !== '-'
                  ? `( ${tx.party} )`
                  : '( .............................. )'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </ModalFrame>
  );
};
