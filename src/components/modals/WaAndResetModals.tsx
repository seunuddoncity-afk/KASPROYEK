import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import type { WaConfig } from '../../types/kasproyek';

interface WaConfigModalProps {
  config: WaConfig;
  onSave: (next: WaConfig) => void;
  onClose: () => void;
}

export const WaConfigModal: React.FC<WaConfigModalProps> = ({
  config,
  onSave,
  onClose,
}) => {
  const [phone, setPhone] = useState(config.phone || '');
  const [webhook, setWebhook] = useState(config.webhook || '');
  const [auto, setAuto] = useState(Boolean(config.auto));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      phone: phone.replace(/[^0-9]/g, ''),
      webhook: webhook.trim(),
      auto,
    });
  };

  return (
    <ModalFrame
      title="Pengaturan WA Bot & Webhook"
      subtitle="Nomor tujuan default kuitansi/rekap & webhook otomatis"
      maxWidthClass="max-w-md"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <div>
          <label htmlFor="waPhone" className="block text-xs font-semibold text-slate-600 mb-1">
            Nomor WhatsApp tujuan
          </label>
          <input
            id="waPhone"
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="6281234567890"
            className="w-full px-3 py-2.5 rounded-lg border border-slate-300 font-mono text-xs text-slate-900 outline-none focus:border-amber-500"
          />
        </div>
        <div>
          <label htmlFor="waWebhook" className="block text-xs font-semibold text-slate-600 mb-1">
            URL Webhook / API WA Bot (opsional)
          </label>
          <input
            id="waWebhook"
            type="url"
            value={webhook}
            onChange={(e) => setWebhook(e.target.value)}
            placeholder="https://api.fonnte.com/send atau webhook n8n"
            className="w-full px-3 py-2.5 rounded-lg border border-slate-300 font-mono text-xs text-slate-900 outline-none focus:border-amber-500"
          />
        </div>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => setAuto(e.target.checked)}
            className="rounded accent-amber-600"
          />
          <span>Kirim otomatis ke webhook saat transaksi disimpan</span>
        </label>
        <button
          type="submit"
          className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
        >
          Simpan Pengaturan WA
        </button>
      </form>
    </ModalFrame>
  );
};

interface ReceiptImageModalProps {
  imageUrl: string;
  onClose: () => void;
}

export const ReceiptImageModal: React.FC<ReceiptImageModalProps> = ({
  imageUrl,
  onClose,
}) => {
  const [failed, setFailed] = useState(false);

  return (
    <ModalFrame
      title="Foto Struk / Bon"
      subtitle="Pratinjau lampiran bukti transaksi"
      maxWidthClass="max-w-xl"
      onClose={onClose}
    >
      <div className="p-5 space-y-4 text-center">
        {failed ? (
          <div className="py-12 px-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-500">
            Gambar tidak dapat dimuat langsung (periksa izin berbagi Google Drive atau tautan file).
          </div>
        ) : (
          <img
            src={imageUrl}
            alt="Foto struk atau bon transaksi"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="max-h-[60vh] mx-auto rounded-lg border border-slate-200 object-contain"
          />
        )}
        <a
          href={imageUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Buka File Asli</span>
        </a>
      </div>
    </ModalFrame>
  );
};
