import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Pencil, PlusCircle, RotateCcw, Save, X } from 'lucide-react';
import {
  DEFAULT_CATEGORIES,
  type Transaction,
  type TransactionType,
} from '../types/kasproyek';
import { formatDigitsInput, getTodayIso, parseDigits } from '../lib/format';

export interface TransactionFormPayload {
  type: TransactionType;
  amount: number;
  category: string;
  date: string;
  code: string;
  party: string;
  note: string;
  receiptUrl: string;
}

interface TransactionFormProps {
  activeProject: string;
  editingTx: Transaction | null;
  isSubmitting: boolean;
  isLocked: boolean;
  onRequireAdmin: () => void;
  onSubmit: (payload: TransactionFormPayload, editingId: string | null) => void;
  onCancelEdit: () => void;
}

export const TransactionForm: React.FC<TransactionFormProps> = ({
  activeProject,
  editingTx,
  isSubmitting,
  isLocked,
  onRequireAdmin,
  onSubmit,
  onCancelEdit,
}) => {
  const [type, setType] = useState<TransactionType>('income');
  const [amountStr, setAmountStr] = useState('');
  const [category, setCategory] = useState<string>(DEFAULT_CATEGORIES[0]);
  const [date, setDate] = useState(getTodayIso());
  const [code, setCode] = useState('');
  const [party, setParty] = useState('');
  const [note, setNote] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [showReceiptField, setShowReceiptField] = useState(false);

  useEffect(() => {
    if (editingTx) {
      setType(editingTx.type);
      setAmountStr(formatDigitsInput(String(editingTx.amount || '')));
      setCategory(editingTx.category || DEFAULT_CATEGORIES[0]);
      setDate(editingTx.date || getTodayIso());
      setCode(editingTx.code || '');
      setParty(editingTx.party && editingTx.party !== '-' ? editingTx.party : '');
      setNote(editingTx.note && editingTx.note !== '-' ? editingTx.note : '');
      setReceiptUrl(editingTx.receiptUrl || '');
      setShowReceiptField(Boolean(editingTx.receiptUrl));
    } else {
      setAmountStr('');
      setCode('');
      setParty('');
      setNote('');
      setReceiptUrl('');
      setShowReceiptField(false);
    }
  }, [editingTx]);

  const categoryOptions = useMemo(() => {
    const base = [...DEFAULT_CATEGORIES] as string[];
    if (category && !base.includes(category)) {
      return [category, ...base];
    }
    return base;
  }, [category]);

  const handleResetFields = () => {
    if (editingTx) {
      onCancelEdit();
      return;
    }
    setAmountStr('');
    setCode('');
    setParty('');
    setNote('');
    setReceiptUrl('');
    setDate(getTodayIso());
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseDigits(amountStr);

    onSubmit(
      {
        type,
        amount,
        category: category.trim().toUpperCase() || 'LAINNYA',
        date: date || getTodayIso(),
        code: code.trim().toUpperCase(),
        party: party.trim().toUpperCase() || '-',
        note: note.trim().toUpperCase() || '-',
        receiptUrl: receiptUrl.trim(),
      },
      editingTx?.id ?? null,
    );
  };

  const isEditing = Boolean(editingTx);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 lg:sticky lg:top-20">
      <div className="flex items-start justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            {isEditing ? (
              <Pencil className="w-4 h-4 text-amber-600" />
            ) : (
              <PlusCircle className="w-4 h-4 text-amber-600" />
            )}
            <span>{isEditing ? 'Edit Transaksi' : 'Catat Transaksi'}</span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {isEditing && editingTx
              ? `No. ${editingTx.receiptNo} · ${editingTx.project}`
              : `Proyek: ${activeProject}`}
          </p>
        </div>
        {isEditing ? (
          <button
            type="button"
            onClick={onCancelEdit}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Batal</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleResetFields}
            title="Bersihkan form"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isLocked ? (
        <div className="mt-5 py-6 text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-900">
              Pencatatan Dikunci oleh Admin
            </p>
            <p className="text-[11px] text-slate-500 leading-relaxed max-w-xs mx-auto">
              Masuk sebagai Admin untuk menambah, mengubah, atau menghapus transaksi kas proyek.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequireAdmin}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Login Admin</span>
          </button>
        </div>
      ) : (
      <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
        {/* Type Segmented Toggle */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setType('income')}
            className={`py-2 rounded-md text-xs font-bold transition-colors cursor-pointer ${
              type === 'income'
                ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-emerald-200'
                : 'text-slate-600 hover:text-emerald-700'
            }`}
          >
            Dana Masuk
          </button>
          <button
            type="button"
            onClick={() => setType('expense')}
            className={`py-2 rounded-md text-xs font-bold transition-colors cursor-pointer ${
              type === 'expense'
                ? 'bg-white text-rose-700 shadow-xs ring-1 ring-rose-200'
                : 'text-slate-600 hover:text-rose-700'
            }`}
          >
            Pengeluaran
          </button>
        </div>

        {/* Nominal */}
        <div>
          <label htmlFor="txAmount" className="block text-xs font-semibold text-slate-600 mb-1">
            Nominal (Rp)
          </label>
          <input
            id="txAmount"
            type="text"
            inputMode="numeric"
            required
            value={amountStr}
            onChange={(e) => setAmountStr(formatDigitsInput(e.target.value))}
            placeholder="Contoh: 2,500,000"
            className="w-full px-3 py-2.5 rounded-lg border border-slate-300 font-mono text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
          />
        </div>

        {/* Category */}
        <div>
          <label htmlFor="txCategory" className="block text-xs font-semibold text-slate-600 mb-1">
            Kategori
          </label>
          <select
            id="txCategory"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            required
            className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 outline-none focus:border-amber-500"
          >
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        {/* Date & Code */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="txDate" className="block text-xs font-semibold text-slate-600 mb-1">
              Tanggal
            </label>
            <input
              id="txDate"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full px-2.5 py-2.5 rounded-lg border border-slate-300 font-mono text-xs font-semibold text-slate-900 outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label htmlFor="txCode" className="block text-xs font-semibold text-slate-600 mb-1">
              Kode
            </label>
            <input
              id="txCode"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="MAT-01"
              className="w-full px-2.5 py-2.5 rounded-lg border border-slate-300 font-mono text-xs font-semibold uppercase text-slate-900 outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Party */}
        <div>
          <label htmlFor="txParty" className="block text-xs font-semibold text-slate-600 mb-1">
            Penerima / Toko / Klien
          </label>
          <input
            id="txParty"
            type="text"
            value={party}
            onChange={(e) => setParty(e.target.value)}
            placeholder="Contoh: Toko Besi Maju / Mandor Udin"
            className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-900 outline-none focus:border-amber-500"
          />
        </div>

        {/* Note */}
        <div>
          <label htmlFor="txNote" className="block text-xs font-semibold text-slate-600 mb-1">
            Keterangan / Rincian
          </label>
          <textarea
            id="txNote"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Contoh: Semen 25 sak & besi 10mm"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-900 outline-none focus:border-amber-500 resize-none"
          />
        </div>

        {/* Optional receipt URL */}
        {showReceiptField ? (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="txReceiptUrl"
                className="text-xs font-semibold text-slate-600"
              >
                Link Foto Struk / Drive
              </label>
              <button
                type="button"
                onClick={() => {
                  setReceiptUrl('');
                  setShowReceiptField(false);
                }}
                className="text-[11px] font-medium text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Hapus
              </button>
            </div>
            <input
              id="txReceiptUrl"
              type="url"
              value={receiptUrl}
              onChange={(e) => setReceiptUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 outline-none focus:border-amber-500"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowReceiptField(true)}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 underline underline-offset-2 cursor-pointer"
          >
            + Lampirkan link foto struk (opsional)
          </button>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className={`w-full py-2.5 px-4 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
            isEditing
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              : 'bg-slate-900 hover:bg-slate-800 text-white'
          }`}
        >
          <Save className="w-4 h-4" />
          <span>{isEditing ? 'Simpan Perubahan' : 'Simpan Transaksi'}</span>
        </button>
      </form>
      )}
    </div>
  );
};
