import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  Lock,
  Pencil,
  Plus,
  PlusCircle,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import {
  type Transaction,
  type TransactionType,
} from '../types/kasproyek';
import { formatDigitsInput, getTodayIso, parseDigits } from '../lib/format';
import { scanReceiptFile, type ScannedReceiptData } from '../lib/scanReceipt';

export interface FormPrefillPayload {
  key: number;
  label: string;
  data: ScannedReceiptData;
}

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
  prefillData?: FormPrefillPayload | null;
  categories: string[];
  customCategories: string[];
  isSubmitting: boolean;
  isLocked: boolean;
  onAddCategory: (rawName: string) => string;
  onDeleteCategory: (name: string) => void;
  onRequireAdmin: () => void;
  onOpenWaInbox?: () => void;
  onSubmit: (payload: TransactionFormPayload, editingId: string | null) => void;
  onCancelEdit: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const TransactionForm: React.FC<TransactionFormProps> = ({
  activeProject,
  editingTx,
  prefillData,
  categories,
  customCategories,
  isSubmitting,
  isLocked,
  onAddCategory,
  onDeleteCategory,
  onRequireAdmin,
  onOpenWaInbox,
  onSubmit,
  onCancelEdit,
  onNotify,
}) => {
  const scanInputRef = useRef<HTMLInputElement | null>(null);
  const addCategoryInputRef = useRef<HTMLInputElement | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string | null>(null);
  const [scanStatus, setScanStatus] = useState<{ text: string; isError: boolean } | null>(null);

  const [type, setType] = useState<TransactionType>('income');
  const [amountStr, setAmountStr] = useState('');
  const [category, setCategory] = useState<string>(() => categories[0] || '');
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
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
      setCategory((editingTx.category || '').toUpperCase());
      setDate(editingTx.date || getTodayIso());
      setCode((editingTx.code || '').toUpperCase());
      setParty(editingTx.party && editingTx.party !== '-' ? editingTx.party.toUpperCase() : '');
      setNote(editingTx.note && editingTx.note !== '-' ? editingTx.note.toUpperCase() : '');
      setReceiptUrl(editingTx.receiptUrl || '');
      setShowReceiptField(Boolean(editingTx.receiptUrl));
    } else {
      setAmountStr('');
      setCategory((prev) => prev || categories[0] || '');
      setCode('');
      setParty('');
      setNote('');
      setReceiptUrl('');
      setShowReceiptField(false);
    }
    setScanPreviewUrl(null);
    setScanStatus(null);
    setShowAddCategory(false);
    setNewCategoryName('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingTx]);

  useEffect(() => {
    if (!prefillData) return;
    const { data, label } = prefillData;
    setType(data.type);
    setAmountStr(data.amount > 0 ? formatDigitsInput(String(data.amount)) : '');
    if (data.category) setCategory(data.category.toUpperCase());
    if (data.date) setDate(data.date);
    setCode((data.code || '').toUpperCase());
    setParty((data.party || '').toUpperCase());
    setNote((data.note || '').toUpperCase());
    setReceiptUrl('');
    setShowReceiptField(false);
    setScanPreviewUrl(null);
    setScanStatus({ text: label, isError: false });
  }, [prefillData]);

  useEffect(() => {
    if (showAddCategory) {
      addCategoryInputRef.current?.focus();
    }
  }, [showAddCategory]);

  const categoryOptions = useMemo(() => {
    const merged = [...categories];
    const current = category.trim().toUpperCase();
    if (current && !merged.includes(current)) {
      return [current, ...merged];
    }
    return merged;
  }, [categories, category]);

  const handleSaveNewCategory = () => {
    const added = onAddCategory(newCategoryName);
    if (!added) return;
    setCategory(added);
    setNewCategoryName('');
    setShowAddCategory(false);
  };

  const handleRemoveCustomCategory = (catName: string) => {
    onDeleteCategory(catName);
    if (category.trim().toUpperCase() === catName) {
      const fallback = categories.find((c) => c !== catName) || '';
      setCategory(fallback);
    }
  };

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
    setScanPreviewUrl(null);
    setScanStatus(null);
    setShowAddCategory(false);
    setNewCategoryName('');
  };

  const handleScanFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsScanning(true);
    setScanStatus(null);
    try {
      const { data, previewUrl } = await scanReceiptFile(file);
      setScanPreviewUrl(previewUrl);
      setType(data.type);
      if (data.amount > 0) {
        setAmountStr(formatDigitsInput(String(data.amount)));
      }
      if (data.category) {
        setCategory(data.category.toUpperCase());
      }
      if (data.date) {
        setDate(data.date);
      }
      if (data.code) {
        setCode(data.code.toUpperCase());
      }
      if (data.party) {
        setParty(data.party.toUpperCase());
      }
      if (data.note) {
        setNote(data.note.toUpperCase());
      }
      const msg =
        data.amount > 0
          ? 'Struk terbaca — periksa data lalu klik Simpan.'
          : 'Sebagian data terbaca — lengkapi nominal lalu Simpan.';
      setScanStatus({ text: msg, isError: false });
      onNotify(
        data.amount > 0
          ? 'Struk berhasil dibaca otomatis.'
          : 'Struk terbaca sebagian — silakan lengkapi nominal.',
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal membaca gambar struk.';
      setScanStatus({ text: message, isError: true });
      onNotify(message, true);
    } finally {
      setIsScanning(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseDigits(amountStr);

    let resolvedCategory = category.trim().toUpperCase();
    if (showAddCategory && newCategoryName.trim()) {
      const added = onAddCategory(newCategoryName);
      if (added) {
        resolvedCategory = added;
        setCategory(added);
        setNewCategoryName('');
        setShowAddCategory(false);
      }
    }

    if (!resolvedCategory) {
      setShowAddCategory(true);
      onNotify('Tambahkan atau pilih kategori terlebih dahulu.', true);
      return;
    }

    onSubmit(
      {
        type,
        amount,
        category: resolvedCategory,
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
          <div className="flex flex-col gap-2 max-w-[220px] mx-auto pt-1">
            {onOpenWaInbox && (
              <button
                type="button"
                onClick={onOpenWaInbox}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Kirim Struk (Tanpa Login)</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRequireAdmin}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Login Admin</span>
            </button>
          </div>
        </div>
      ) : (
      <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
        {/* Receipt Scanner */}
        <div className="space-y-2">
          <input
            ref={scanInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            className="hidden"
            onChange={(e) => void handleScanFileChange(e)}
          />
          <button
            type="button"
            disabled={isScanning}
            onClick={() => scanInputRef.current?.click()}
            className="w-full py-2.5 px-3 rounded-lg border border-dashed border-amber-400 bg-amber-50/70 hover:bg-amber-50 text-amber-900 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
          >
            {isScanning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-amber-700" />
                <span>Membaca foto struk...</span>
              </>
            ) : (
              <>
                <Camera className="w-4 h-4 text-amber-700" />
                <span>Foto / Kirim Struk (Baca Otomatis)</span>
              </>
            )}
          </button>

          {(scanPreviewUrl || scanStatus) && (
            <div
              className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-[11px] leading-snug ${
                scanStatus?.isError
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              {scanPreviewUrl && (
                <img
                  src={scanPreviewUrl}
                  alt="Pratinjau struk"
                  className="w-10 h-10 rounded object-cover border border-black/10 shrink-0"
                />
              )}
              <div className="flex-1 min-w-0 pt-0.5">
                {scanStatus && (
                  <div className="flex items-start gap-1 font-medium">
                    {!scanStatus.isError && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    <span>{scanStatus.text}</span>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setScanPreviewUrl(null);
                  setScanStatus(null);
                }}
                aria-label="Tutup pratinjau struk"
                className="p-0.5 rounded text-slate-500 hover:bg-black/5 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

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
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="txCategory" className="block text-xs font-semibold text-slate-600">
              Kategori
            </label>
            <button
              type="button"
              onClick={() => {
                setShowAddCategory((prev) => !prev);
                setNewCategoryName('');
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
            >
              {showAddCategory ? (
                <>
                  <X className="w-3 h-3" />
                  <span>Tutup</span>
                </>
              ) : (
                <>
                  <Plus className="w-3 h-3" />
                  <span>Tambah Manual</span>
                </>
              )}
            </button>
          </div>
          <select
            id="txCategory"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 outline-none focus:border-amber-500"
          >
            {categoryOptions.length === 0 ? (
              <option value="">Belum ada kategori — klik + Tambah Manual</option>
            ) : (
              !category && <option value="">Pilih kategori...</option>
            )}
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          {showAddCategory && (
            <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
              <div className="flex items-center gap-1.5">
                <input
                  ref={addCategoryInputRef}
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveNewCategory();
                    } else if (e.key === 'Escape') {
                      setShowAddCategory(false);
                      setNewCategoryName('');
                    }
                  }}
                  placeholder="Nama kategori baru..."
                  maxLength={60}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium uppercase text-slate-900 outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={handleSaveNewCategory}
                  className="px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  Pakai
                </button>
              </div>

              {customCategories.length > 0 && (
                <div className="pt-1 border-t border-slate-200/80 space-y-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Kategori Tersimpan
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {customCategories.map((cat) => (
                      <span
                        key={cat}
                        className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-medium text-slate-700"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setCategory(cat);
                            setShowAddCategory(false);
                          }}
                          className="hover:text-slate-950 cursor-pointer"
                        >
                          {cat}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomCategory(cat)}
                          title={`Hapus kategori ${cat}`}
                          aria-label={`Hapus kategori ${cat}`}
                          className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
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
            onChange={(e) => setParty(e.target.value.toUpperCase())}
            placeholder="CONTOH: TOKO BESI MAJU / MANDOR UDIN"
            className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-xs font-medium uppercase text-slate-900 outline-none focus:border-amber-500"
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
            onChange={(e) => setNote(e.target.value.toUpperCase())}
            placeholder="CONTOH: SEMEN 25 SAK & BESI 10MM"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium uppercase text-slate-900 outline-none focus:border-amber-500 resize-none"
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
