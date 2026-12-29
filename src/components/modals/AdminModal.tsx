import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  FileSpreadsheet,
  FolderKanban,
  Lock,
  LogOut,
  MessageSquare,
  Sheet,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import { GoogleSignInButton } from '../GoogleSignInButton';
import {
  OWNER_ADMIN_EMAIL,
  type AdminAccessConfig,
} from '../../types/kasproyek';
import { adminGoogleSignIn, logoutGoogle } from '../../lib/googleAuth';
import { isSafeUrl } from '../../lib/format';

interface AdminModalProps {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  isOwner: boolean;
  adminConfig: AdminAccessConfig;
  projectCount: number;
  transactionCount: number;
  onUpdateConfig: (next: AdminAccessConfig) => void;
  onOpenManageProjects: () => void;
  onOpenSheets: () => void;
  onOpenWaSettings: () => void;
  onOpenRecap: () => void;
  onClose: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface AccessToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const AccessToggleRow: React.FC<AccessToggleRowProps> = ({
  id,
  label,
  description,
  checked,
  onChange,
}) => (
  <label
    htmlFor={id}
    className="flex items-start justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50/70 transition-colors cursor-pointer"
  >
    <div className="min-w-0">
      <div className="text-xs font-semibold text-slate-900">{label}</div>
      <div className="text-[11px] text-slate-500 leading-snug mt-0.5">{description}</div>
    </div>
    <input
      id={id}
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-slate-900 accent-slate-900 cursor-pointer"
    />
  </label>
);

export const AdminModal: React.FC<AdminModalProps> = ({
  authReady,
  user,
  isAdmin,
  isOwner,
  adminConfig,
  projectCount,
  transactionCount,
  onUpdateConfig,
  onOpenManageProjects,
  onOpenSheets,
  onOpenWaSettings,
  onOpenRecap,
  onClose,
  onNotify,
}) => {
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const activeLockCount =
    Number(adminConfig.lockTransactions) +
    Number(adminConfig.lockProjectsAndImport) +
    Number(adminConfig.lockSettings);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    setAvatarFailed(false);
    try {
      const { user: signedIn } = await adminGoogleSignIn();
      const email = signedIn.email?.trim().toLowerCase() || '';
      const allowed =
        Boolean(signedIn.emailVerified) &&
        (email === OWNER_ADMIN_EMAIL.toLowerCase() ||
          adminConfig.extraAdminEmails.some((item) => item.trim().toLowerCase() === email));
      if (allowed) {
        onNotify(`Masuk sebagai Admin (${signedIn.email}).`);
      } else {
        onNotify('Akun Google terhubung sebagai Tamu (bukan Admin).', true);
      }
    } catch {
      setAuthError(
        'Gagal masuk dengan Google. Pastikan pop-up diizinkan lalu coba kembali.',
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logoutGoogle();
    setAvatarFailed(false);
    onNotify('Anda telah keluar dari sesi Admin.');
  };

  const handleAddAdminEmail = (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    const cleaned = newAdminEmail.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(cleaned)) {
      setEmailError('Masukkan alamat email yang valid.');
      return;
    }
    if (cleaned === OWNER_ADMIN_EMAIL.toLowerCase()) {
      setEmailError('Email ini sudah terdaftar sebagai Admin Utama.');
      return;
    }
    if (adminConfig.extraAdminEmails.some((item) => item.toLowerCase() === cleaned)) {
      setEmailError('Email tersebut sudah ada di daftar Admin.');
      return;
    }
    onUpdateConfig({
      ...adminConfig,
      extraAdminEmails: [...adminConfig.extraAdminEmails, cleaned],
    });
    setNewAdminEmail('');
    onNotify(`${cleaned} ditambahkan sebagai Admin.`);
  };

  const handleRemoveAdminEmail = (targetEmail: string) => {
    onUpdateConfig({
      ...adminConfig,
      extraAdminEmails: adminConfig.extraAdminEmails.filter(
        (item) => item.toLowerCase() !== targetEmail.toLowerCase(),
      ),
    });
    onNotify(`${targetEmail} dihapus dari daftar Admin.`);
  };

  const safePhotoUrl =
    user?.photoURL && isSafeUrl(user.photoURL) && !avatarFailed
      ? user.photoURL
      : null;
  const initials = (user?.displayName || user?.email || 'A')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <ModalFrame
      title={isAdmin ? 'Panel Admin' : 'Login Admin'}
      subtitle={
        isAdmin
          ? 'Kelola akses, daftar admin, dan pintasan administrasi'
          : 'Masuk dengan akun Google terdaftar untuk mengelola akses admin'
      }
      maxWidthClass="max-w-lg"
      onClose={onClose}
    >
      <div className="p-5 space-y-5">
        {!authReady ? (
          <div className="py-10 text-center space-y-2">
            <div className="w-6 h-6 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-500">Memeriksa sesi login...</p>
          </div>
        ) : !user ? (
          <div className="py-5 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center mx-auto">
              <Shield className="w-6 h-6" />
            </div>
            <div className="space-y-1.5 max-w-sm mx-auto">
              <h4 className="text-sm font-bold text-slate-900">
                Autentikasi Admin KASPROYEK
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Gunakan akun Google Admin yang terdaftar untuk membuka panel admin, mengatur proteksi menu, serta terhubung otomatis ke Google Sheets.
              </p>
            </div>
            {authError && (
              <div className="mx-auto max-w-sm px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {authError}
              </div>
            )}
            <div className="pt-1">
              <GoogleSignInButton
                onClick={() => void handleLogin()}
                disabled={isLoggingIn}
                label={isLoggingIn ? 'Memproses login...' : 'Masuk dengan Google'}
              />
            </div>
            <p className="text-[11px] text-slate-400 max-w-xs mx-auto leading-relaxed">
              Akses lihat laporan tetap terbuka. Login Admin diperlukan untuk mengelola pengaturan yang dikunci.
            </p>
          </div>
        ) : !isAdmin ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200">
              {safePhotoUrl ? (
                <img
                  src={safePhotoUrl}
                  alt={user.displayName || 'Pengguna'}
                  onError={() => setAvatarFailed(true)}
                  className="w-11 h-11 rounded-full object-cover shrink-0 border border-amber-300"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-amber-200 text-amber-900 font-bold text-sm flex items-center justify-center shrink-0">
                  {initials}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 truncate">
                  {user.displayName || 'Akun Google'}
                </div>
                <div className="text-[11px] text-slate-600 truncate">
                  {user.email || '-'}
                </div>
                <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Tamu (Bukan Admin)</span>
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Akun ini belum terdaftar dalam daftar Admin KASPROYEK. Silakan ganti ke akun Google Admin untuk mengakses pengaturan proteksi dan panel admin.
            </p>

            {authError && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {authError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={isLoggingIn}
                onClick={() => void handleLogin()}
                className="flex-1 py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                {isLoggingIn ? 'Memproses...' : 'Ganti Akun Google'}
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Admin Profile Strip */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3 min-w-0">
                {safePhotoUrl ? (
                  <img
                    src={safePhotoUrl}
                    alt={user.displayName || 'Admin'}
                    onError={() => setAvatarFailed(true)}
                    className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-200"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-slate-900 text-amber-400 font-bold text-sm flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                    <span className="truncate">{user.displayName || 'Admin'}</span>
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {user.email} · {isOwner ? 'Admin Utama' : 'Admin'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>

            {/* Compact System Summary */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div className="text-[11px] text-slate-500 font-medium">Proyek</div>
                <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {projectCount}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div className="text-[11px] text-slate-500 font-medium">Transaksi</div>
                <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {transactionCount}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div className="text-[11px] text-slate-500 font-medium">Menu Dikunci</div>
                <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {activeLockCount}/3
                </div>
              </div>
            </div>

            {/* Quick Admin Shortcuts */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-900">Pintasan Administrasi</h4>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenManageProjects();
                  }}
                  className="inline-flex items-center gap-2 px-3 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <FolderKanban className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="truncate">Kelola Proyek</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSheets();
                  }}
                  className="inline-flex items-center gap-2 px-3 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <Sheet className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="truncate">Google Sheets</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWaSettings();
                  }}
                  className="inline-flex items-center gap-2 px-3 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4 text-sky-600 shrink-0" />
                  <span className="truncate">WA Bot</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRecap();
                  }}
                  className="inline-flex items-center gap-2 px-3 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-slate-600 shrink-0" />
                  <span className="truncate">Rekap Laporan</span>
                </button>
              </div>
            </div>

            {/* Access Lock Controls */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                <h4 className="text-xs font-bold text-slate-900">Proteksi Akses Perangkat</h4>
              </div>
              <div className="space-y-2">
                <AccessToggleRow
                  id="lockTxToggle"
                  label="Kunci Catat, Edit & Hapus Transaksi"
                  description="Pengguna yang belum login sebagai Admin hanya dapat melihat laporan transaksi."
                  checked={adminConfig.lockTransactions}
                  onChange={(checked) =>
                    onUpdateConfig({ ...adminConfig, lockTransactions: checked })
                  }
                />
                <AccessToggleRow
                  id="lockProjectToggle"
                  label="Kunci Kelola Proyek & Impor Excel"
                  description="Membatasi tambah, ubah, hapus proyek dan impor file Excel hanya untuk Admin."
                  checked={adminConfig.lockProjectsAndImport}
                  onChange={(checked) =>
                    onUpdateConfig({ ...adminConfig, lockProjectsAndImport: checked })
                  }
                />
                <AccessToggleRow
                  id="lockSettingsToggle"
                  label="Kunci Google Sheets & WA Bot"
                  description="Hanya Admin yang dapat membuka pengaturan integrasi Google Sheets dan WA Bot."
                  checked={adminConfig.lockSettings}
                  onChange={(checked) =>
                    onUpdateConfig({ ...adminConfig, lockSettings: checked })
                  }
                />
              </div>
            </div>

            {/* Admin Email List */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <h4 className="text-xs font-bold text-slate-900">Daftar Email Admin</h4>
              <ul className="space-y-1.5">
                <li className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                  <span className="font-mono text-slate-900 truncate">{OWNER_ADMIN_EMAIL}</span>
                  <span className="text-[11px] font-semibold text-amber-700 shrink-0">
                    Admin Utama
                  </span>
                </li>
                {adminConfig.extraAdminEmails.map((email) => (
                  <li
                    key={email}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs"
                  >
                    <span className="font-mono text-slate-800 truncate">{email}</span>
                    {isOwner ? (
                      <button
                        type="button"
                        onClick={() => handleRemoveAdminEmail(email)}
                        title="Hapus admin"
                        className="p-1 rounded text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span className="text-[11px] font-medium text-slate-500 shrink-0">
                        Admin
                      </span>
                    )}
                  </li>
                ))}
              </ul>

              {isOwner ? (
                <form onSubmit={handleAddAdminEmail} className="space-y-1.5">
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={newAdminEmail}
                      onChange={(e) => {
                        setNewAdminEmail(e.target.value);
                        setEmailError(null);
                      }}
                      placeholder="email-admin@gmail.com"
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 outline-none focus:border-amber-500"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Tambah</span>
                    </button>
                  </div>
                  {emailError && (
                    <p className="text-[11px] font-medium text-rose-700">{emailError}</p>
                  )}
                </form>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Hanya Admin Utama yang dapat menambah atau menghapus daftar email Admin.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </ModalFrame>
  );
};
