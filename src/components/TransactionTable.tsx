import React from 'react';
import { Image as ImageIcon, Lock, Pencil, Receipt, Search, Trash2, Upload } from 'lucide-react';
import type { TableTypeFilter, Transaction } from '../types/kasproyek';
import { formatRp, isSafeUrl } from '../lib/format';

interface TransactionTableProps {
  transactions: Transaction[];
  categories: string[];
  typeFilter: TableTypeFilter;
  onChangeTypeFilter: (type: TableTypeFilter) => void;
  categoryFilter: string;
  onChangeCategoryFilter: (cat: string) => void;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  editingTxId: string | null;
  actionsLocked: boolean;
  onEdit: (tx: Transaction) => void;
  onOpenReceipt: (tx: Transaction) => void;
  onOpenReceiptImage: (url: string) => void;
  onDelete: (tx: Transaction) => void;
  onTriggerImport: () => void;
}

const TYPE_OPTIONS: { value: TableTypeFilter; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'income', label: 'Masuk' },
  { value: 'expense', label: 'Keluar' },
];

export const TransactionTable: React.FC<TransactionTableProps> = ({
  transactions,
  categories,
  typeFilter,
  onChangeTypeFilter,
  categoryFilter,
  onChangeCategoryFilter,
  searchQuery,
  onChangeSearchQuery,
  editingTxId,
  actionsLocked,
  onEdit,
  onOpenReceipt,
  onOpenReceiptImage,
  onDelete,
  onTriggerImport,
}) => {
  let totalIn = 0;
  let totalOut = 0;
  transactions.forEach((tx) => {
    const amt = Number(tx.amount || 0);
    if (tx.type === 'income') totalIn += amt;
    else totalOut += amt;
  });
  const net = totalIn - totalOut;

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-200 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Riwayat Transaksi</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Menampilkan {transactions.length} catatan sesuai filter
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-slate-100 p-0.5 rounded-lg">
              {TYPE_OPTIONS.map((opt) => {
                const active = typeFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeTypeFilter(opt.value)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <select
              aria-label="Filter kategori"
              value={categoryFilter}
              onChange={(e) => onChangeCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 outline-none focus:border-amber-500 max-w-[200px]"
            >
              <option value="all">Semua Kategori</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value.toUpperCase())}
            placeholder="CARI KETERANGAN, PIHAK TERKAIT, KATEGORI, KODE, ATAU NOMOR KUITANSI..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-xs uppercase text-slate-900 placeholder:text-slate-400 outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        {transactions.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Belum ada transaksi yang sesuai
            </p>
            <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
              Catat transaksi pertama melalui formulir di samping, atau impor laporan kas proyek dari file Excel.
            </p>
            <button
              type="button"
              onClick={onTriggerImport}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Impor File Excel</span>
            </button>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="py-2.5 px-4 whitespace-nowrap">Tanggal &amp; No.</th>
                <th className="py-2.5 px-4">Kategori &amp; Rincian</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Pihak Terkait</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Nominal</th>
                <th className="py-2.5 px-4 text-center whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {transactions.map((tx) => {
                const isEditing = editingTxId === tx.id;
                const hasReceiptImg = Boolean(tx.receiptUrl && isSafeUrl(tx.receiptUrl));
                return (
                  <tr
                    key={tx.id}
                    className={`transition-colors ${
                      isEditing ? 'bg-amber-50/70' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {tx.date || '-'}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] uppercase text-slate-400">
                        {tx.receiptNo || '-'}
                        {tx.code ? ` · ${tx.code}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top min-w-[200px] uppercase">
                      <div className="font-semibold text-slate-900 leading-snug">
                        {tx.category || '-'}
                      </div>
                      <div className="mt-0.5 text-slate-500 leading-snug">
                        {tx.note || '-'}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top text-slate-700 font-medium uppercase whitespace-nowrap">
                      {tx.party || '-'}
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <div
                        className={`font-mono font-bold tabular-nums ${
                          tx.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'} {formatRp(tx.amount)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {tx.type === 'income' ? 'Masuk' : 'Keluar'}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {hasReceiptImg && (
                          <button
                            type="button"
                            onClick={() => onOpenReceiptImage(tx.receiptUrl!)}
                            title="Lihat foto struk"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-sky-700 hover:bg-sky-50 transition-colors cursor-pointer"
                          >
                            <ImageIcon className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(tx)}
                          title="Cetak kuitansi"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          <Receipt className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          title={actionsLocked ? 'Login Admin untuk edit' : 'Edit transaksi'}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition-colors cursor-pointer"
                        >
                          {actionsLocked ? (
                            <Lock className="w-4 h-4 text-slate-400" />
                          ) : (
                            <Pencil className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(tx)}
                          title={actionsLocked ? 'Login Admin untuk hapus' : 'Hapus transaksi'}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          {actionsLocked ? (
                            <Lock className="w-4 h-4 text-slate-400" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-slate-50 border-t border-slate-200 text-xs">
              <tr>
                <td colSpan={3} className="py-3 px-4 text-right text-slate-500 font-medium">
                  Masuk <span className="font-mono font-semibold text-emerald-700 tabular-nums">{formatRp(totalIn)}</span>
                  {' · '}
                  Keluar <span className="font-mono font-semibold text-rose-700 tabular-nums">{formatRp(totalOut)}</span>
                  {' · '}
                  <span className="font-bold text-slate-800">Total Bersih:</span>
                </td>
                <td
                  className={`py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                    net >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {formatRp(net)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </section>
  );
};
