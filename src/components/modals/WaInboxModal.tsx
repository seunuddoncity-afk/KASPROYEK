import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Inbox,
  Loader2,
  MessageSquarePlus,
  PencilLine,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import type { WaInboxItem } from '../../types/kasproyek';
import { formatRp } from '../../lib/format';
import { compressReceiptImage } from '../../lib/scanReceipt';

interface WaInboxModalProps {
  items: WaInboxItem[];
  loading: boolean;
  activeProject: string;
  approvalLocked?: boolean;
  initialTab?: TabKey;
  onRefresh: () => Promise<void>;
  onItemCreated: (item: WaInboxItem) => void;
  onImportItem: (item: WaInboxItem) => Promise<void>;
  onReviewInForm: (item: WaInboxItem) => Promise<void>;
  onDismissItem: (itemId: string) => Promise<void>;
  onRequireAdmin?: () => void;
  onClose: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

type TabKey = 'inbox' | 'submit';

export const WaInboxModal: React.FC<WaInboxModalProps> = ({
  items,
  loading,
  activeProject,
  approvalLocked = false,
  initialTab,
  onRefresh,
  onItemCreated,
  onImportItem,
  onReviewInForm,
  onDismissItem,
  onRequireAdmin,
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<TabKey>(
    () => initialTab ?? (items.length > 0 && !approvalLocked ? 'inbox' : 'submit'),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  // Manual WA receipt intake form
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [senderPhone, setSenderPhone] = useState('');
  const [senderName, setSenderName] = useState('');
  const [caption, setCaption] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const webhookUrl = `${window.location.origin}/api/wa-incoming`;
  const shareSendUrl = `${window.location.origin}/?kirim=struk`;

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedUrl(true);
      onNotify('URL Webhook berhasil disalin.');
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      onNotify('Tidak dapat menyalin otomatis, silakan blok dan salin URL.', true);
    }
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareSendUrl);
      setCopiedShareLink(true);
      onNotify('Link kirim struk berhasil disalin — bagikan ke siapa saja.');
      window.setTimeout(() => setCopiedShareLink(false), 2000);
    } catch {
      onNotify('Tidak dapat menyalin otomatis, silakan blok dan salin link.', true);
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Pilih file gambar JPG, PNG, atau WebP.');
      return;
    }
    setFormError(null);
    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = () => setPreviewUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSubmitManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!selectedFile && !caption.trim()) {
      setFormError('Sertakan foto struk atau tempel pesan rincian dari WhatsApp.');
      return;
    }

    setSubmitting(true);
    try {
      let imageBase64: string | undefined;
      let mimeType: string | undefined;
      if (selectedFile) {
        const compressed = await compressReceiptImage(selectedFile);
        imageBase64 = compressed.imageBase64;
        mimeType = compressed.mimeType;
      }

      const res = await fetch('/api/wa-incoming', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'manual',
          senderPhone: senderPhone.replace(/[^0-9]/g, ''),
          senderName: senderName.trim(),
          caption: caption.trim(),
          imageBase64,
          mimeType,
        }),
      });

      const payload = (await res.json().catch(() => null)) as
        | { item?: WaInboxItem; error?: string }
        | null;

      if (!res.ok || !payload?.item) {
        throw new Error(payload?.error || 'Gagal memproses kiriman struk WhatsApp.');
      }

      onItemCreated(payload.item);
      setCaption('');
      setSelectedFile(null);
      setPreviewUrl(null);
      setTab('inbox');
      onNotify('Struk dari WhatsApp berhasil dibaca dan masuk ke kotak masuk.');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal membaca kiriman struk WhatsApp.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalFrame
      title="Struk Kiriman WhatsApp"
      subtitle={`Terima, baca otomatis, lalu masukkan ke kas ${activeProject}`}
      maxWidthClass="max-w-2xl"
      onClose={onClose}
      headerActions={
        <button
          type="button"
          onClick={() => void onRefresh()}
          disabled={loading}
          title="Muat ulang kotak masuk"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Muat Ulang</span>
        </button>
      }
    >
      <div className="p-5 space-y-4">
        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('inbox')}
            className={`py-2 px-3 rounded-md text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'inbox'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            <span>Kotak Masuk ({items.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('submit')}
            className={`py-2 px-3 rounded-md text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'submit'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Kirim &amp; Webhook</span>
          </button>
        </div>

        {tab === 'inbox' ? (
          items.length === 0 ? (
            <div className="py-12 px-6 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 space-y-2.5">
              <Inbox className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-700">
                Belum ada struk masuk dari WhatsApp
              </p>
              <p className="text-[11px] text-slate-500 max-w-sm mx-auto leading-relaxed">
                Hubungkan gateway WhatsApp Anda ke URL webhook atau gunakan tab Kirim &amp; Webhook untuk langsung membaca foto/pesan dari nomor WA pengirim.
              </p>
              <button
                type="button"
                onClick={() => setTab('submit')}
                className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>Input Kiriman WA / Lihat Webhook</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const isBusy = busyId === item.id;
                const timeStr = new Date(item.receivedAt).toLocaleString('id-ID', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {item.senderName}
                          {item.senderPhone && item.senderPhone !== '-' && (
                            <span className="ml-1.5 font-mono font-semibold text-slate-500">
                              +{item.senderPhone}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {timeStr} · {item.source === 'webhook' ? 'Webhook WA' : 'Input Kiriman WA'}
                        </div>
                      </div>
                      <div
                        className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                          item.parsed.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {item.parsed.type === 'income' ? '+' : '-'} {formatRp(item.parsed.amount)}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs bg-slate-50 rounded-lg p-3 border border-slate-100">
                      <div>
                        <span className="text-slate-400">Kategori: </span>
                        <span className="font-semibold text-slate-800">{item.parsed.category}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Tanggal: </span>
                        <span className="font-mono font-semibold text-slate-800">
                          {item.parsed.date || '-'}
                        </span>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-slate-400">Pihak: </span>
                        <span className="font-semibold text-slate-800">
                          {item.parsed.party || '-'}
                        </span>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-slate-400">Ket: </span>
                        <span className="text-slate-700">{item.parsed.note || '-'}</span>
                      </div>
                    </div>

                    {item.caption && (
                      <p className="text-[11px] text-slate-500 italic line-clamp-2">
                        &ldquo;{item.caption}&rdquo;
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      {approvalLocked ? (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onRequireAdmin?.();
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          <span>Login Admin untuk Setujui</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyId(item.id);
                              await onDismissItem(item.id);
                              setBusyId(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-semibold text-slate-600 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyId(item.id);
                              await onReviewInForm(item);
                              setBusyId(null);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer disabled:opacity-50"
                          >
                            <PencilLine className="w-3.5 h-3.5" />
                            <span>Tinjau di Form</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || item.parsed.amount <= 0}
                            onClick={async () => {
                              setBusyId(item.id);
                              await onImportItem(item);
                              setBusyId(null);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Masukkan ke Kas</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="space-y-5">
            {/* Manual Intake Form */}
            <form onSubmit={(e) => void handleSubmitManual(e)} className="space-y-3">
              <div>
                <h4 className="text-xs font-bold text-slate-900">
                  Proses Foto / Pesan Struk dari Nomor WA
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Tempel pesan atau unggah foto nota kiriman WhatsApp; data akan dibaca otomatis dan disimpan ke kotak masuk.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="waSenderPhone"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Nomor WA Pengirim
                  </label>
                  <input
                    id="waSenderPhone"
                    type="tel"
                    value={senderPhone}
                    onChange={(e) => setSenderPhone(e.target.value)}
                    placeholder="6281234567890"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-xs text-slate-900 outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="waSenderName"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Nama Pengirim (opsional)
                  </label>
                  <input
                    id="waSenderName"
                    type="text"
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value.toUpperCase())}
                    placeholder="CONTOH: MANDOR UDIN"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs uppercase text-slate-900 outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="waCaptionInput"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Pesan / Keterangan dari WA (opsional jika ada foto)
                </label>
                <textarea
                  id="waCaptionInput"
                  rows={2}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value.toUpperCase())}
                  placeholder="CONTOH: BELI SEMEN 20 SAK RP 1.400.000 DI TOKO BESI MAJU HARI INI"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs uppercase text-slate-900 outline-none focus:border-amber-500 resize-none"
                />
              </div>

              <div className="space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/*"
                  className="hidden"
                  onChange={handleFilePick}
                />
                {previewUrl && selectedFile ? (
                  <div className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <img
                      src={previewUrl}
                      alt="Pratinjau foto WA"
                      className="w-12 h-12 rounded object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-800 truncate">
                        {selectedFile.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Siap dibaca otomatis
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        setPreviewUrl(null);
                      }}
                      className="p-1 rounded text-slate-400 hover:bg-slate-200 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-2.5 px-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-amber-600" />
                    <span>Pilih Foto Struk dari WA</span>
                  </button>
                )}
              </div>

              {formError && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {formError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Membaca kiriman WA...</span>
                  </>
                ) : (
                  <>
                    <MessageSquarePlus className="w-4 h-4" />
                    <span>Baca &amp; Simpan ke Kotak Masuk</span>
                  </>
                )}
              </button>
            </form>

            {/* Shareable Direct Link for Anyone */}
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <h4 className="text-xs font-bold text-slate-900">
                Link Kirim Struk untuk Siapa Saja
              </h4>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Bagikan tautan ini ke mandor, tukang, atau rekan lapangan agar siapa pun bisa mengirim foto/pesan struk tanpa perlu login Admin.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareSendUrl}
                  aria-label="Link Kirim Struk Publik"
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-800 outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyShareLink()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  {copiedShareLink ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedShareLink ? 'Disalin' : 'Salin Link'}</span>
                </button>
              </div>
            </div>

            {/* Webhook Integration Info */}
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <h4 className="text-xs font-bold text-slate-900">
                Hubungkan Gateway WA Otomatis (Fonnte / Wablas / n8n)
              </h4>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Arahkan webhook pesan masuk dari layanan WhatsApp Gateway Anda dengan metode <strong>POST</strong> ke alamat berikut:
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={webhookUrl}
                  aria-label="URL Webhook WA Masuk"
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-800 outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyWebhook()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0 cursor-pointer"
                >
                  {copiedUrl ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedUrl ? 'Disalin' : 'Salin'}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Kolom JSON yang didukung: <code className="font-mono text-slate-700">senderPhone</code> / <code className="font-mono text-slate-700">sender</code>, <code className="font-mono text-slate-700">senderName</code>, <code className="font-mono text-slate-700">caption</code> / <code className="font-mono text-slate-700">message</code>, <code className="font-mono text-slate-700">imageUrl</code> / <code className="font-mono text-slate-700">url</code>, atau <code className="font-mono text-slate-700">imageBase64</code> + <code className="font-mono text-slate-700">mimeType</code>. Tambahkan header <code className="font-mono text-slate-700">x-wa-webhook-secret</code> jika Anda mengaktifkan <code className="font-mono text-slate-700">WA_WEBHOOK_SECRET</code> di Settings &gt; Secrets.
              </p>
            </div>
          </div>
        )}
      </div>
    </ModalFrame>
  );
};
