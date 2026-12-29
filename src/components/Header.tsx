import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  Lock,
  Sheet,
  Shield,
  ShieldCheck,
  Smartphone,
  Upload,
  UserCircle2,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface HeaderProps {
  isAdmin: boolean;
  isSignedIn: boolean;
  settingsLocked: boolean;
  importLocked: boolean;
  onOpenAdmin: () => void;
  onOpenSheets: () => void;
  onOpenRecap: () => void;
  onImportFile: (file: File) => void;
  onExportExcel: () => void;
  onExportCSV: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  isAdmin,
  isSignedIn,
  settingsLocked,
  importLocked,
  onOpenAdmin,
  onOpenSheets,
  onOpenRecap,
  onImportFile,
  onExportExcel,
  onExportCSV,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowInstallGuide(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onImportFile(file);
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Clean Brand Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center shrink-0">
              <svg
                className="w-5 h-5 text-slate-950"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 11l9-7 9 7" />
                <path d="M5 10v10h14V10" />
                <path d="M12 13v5" />
                <path d="M10 15h4" />
              </svg>
            </div>
            <span className="text-base sm:text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0">
              KASPROYEK
            </span>
          </div>

          {/* Zone 2: Concise single-line utility navigation */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={onOpenSheets}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {settingsLocked ? (
                <Lock className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Sheet className="w-4 h-4 text-slate-400" />
              )}
              <span>Google Sheets</span>
            </button>
            <button
              type="button"
              onClick={onOpenRecap}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-slate-400" />
              <span>Rekap</span>
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setExportOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4 text-slate-400" />
                <span>Ekspor</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>
              {exportOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setExportOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-2 w-48 rounded-lg bg-white text-slate-800 border border-slate-200 shadow-lg py-1 z-20">
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        onExportExcel();
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                    >
                      <span>Ekspor Excel</span>
                      <span className="font-mono text-[11px] text-slate-400">.xlsx</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        onExportCSV();
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                    >
                      <span>Ekspor CSV</span>
                      <span className="font-mono text-[11px] text-slate-400">.csv</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAdmin}
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isAdmin
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-500/30'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
              }`}
            >
              {isAdmin ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : isSignedIn ? (
                <UserCircle2 className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <Shield className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span>{isAdmin ? 'Admin' : 'Login Admin'}</span>
            </button>
            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Instal App</span>
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={() => {
                if (importLocked) {
                  onOpenAdmin();
                  return;
                }
                fileInputRef.current?.click();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {importLocked ? (
                <Lock className="w-3.5 h-3.5" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>Impor Excel</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile secondary action strip (not sticky so mobile sticky stays < 15% height) */}
      <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-2 overflow-x-auto no-print">
        <button
          type="button"
          onClick={onOpenAdmin}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
            isAdmin
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : 'border-slate-300 bg-slate-900 text-white'
          }`}
        >
          {isAdmin ? (
            <ShieldCheck className="w-3.5 h-3.5" />
          ) : isSignedIn ? (
            <UserCircle2 className="w-3.5 h-3.5 text-amber-300" />
          ) : (
            <Shield className="w-3.5 h-3.5 text-amber-400" />
          )}
          <span>{isAdmin ? 'Admin' : 'Login Admin'}</span>
        </button>
        <button
          type="button"
          onClick={onOpenSheets}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {settingsLocked ? (
            <Lock className="w-3.5 h-3.5 text-amber-600" />
          ) : (
            <Sheet className="w-3.5 h-3.5 text-slate-500" />
          )}
          <span>Sheets</span>
        </button>
        <button
          type="button"
          onClick={onOpenRecap}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
          <span>Rekap</span>
        </button>
        <button
          type="button"
          onClick={onExportExcel}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-slate-500" />
          <span>Excel</span>
        </button>
        <button
          type="button"
          onClick={onExportCSV}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-slate-500" />
          <span>CSV</span>
        </button>
        {!isInstalled && (
          <button
            type="button"
            onClick={handleInstallClick}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Instal App</span>
          </button>
        )}
      </div>

      {showInstallGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 no-print"
          onClick={() => setShowInstallGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-white p-6 border border-slate-200 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-bold text-slate-900">
              {isIOS ? 'Instal KASPROYEK di iPhone / iPad' : 'Instal Aplikasi KASPROYEK'}
            </h3>
            {isIOS ? (
              <ol className="mt-3 space-y-2 text-xs text-slate-600 leading-relaxed list-decimal list-inside">
                <li>Buka tautan aplikasi yang sudah dipublikasikan di <strong>Safari</strong>.</li>
                <li>Ketuk tombol <strong>Bagikan (Share)</strong> di toolbar Safari.</li>
                <li>Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama</strong>.</li>
              </ol>
            ) : (
              <div className="mt-3 space-y-3 text-xs text-slate-600 leading-relaxed">
                <p>
                  Buka tautan aplikasi yang sudah dipublikasikan di luar jendela pratinjau, lalu ikuti langkah sesuai perangkat:
                </p>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2">
                  <div>
                    <p className="font-semibold text-slate-900">Android (Chrome)</p>
                    <p>Ketuk menu <strong>⋮</strong> di kanan atas, lalu pilih <strong>Instal aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong>.</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">iPhone / iPad (Safari)</p>
                    <p>Ketuk tombol <strong>Bagikan</strong>, lalu pilih <strong>Tambah ke Layar Utama</strong>.</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">Komputer (Chrome / Edge)</p>
                    <p>Klik ikon <strong>Instal</strong> di sisi kanan bilah alamat browser.</p>
                  </div>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowInstallGuide(false)}
              className="mt-4 w-full py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </>
  );
};
