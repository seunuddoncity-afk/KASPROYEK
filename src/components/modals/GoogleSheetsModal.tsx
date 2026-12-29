import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  FilePlus2,
  FolderOpen,
  LogOut,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import { GoogleSignInButton } from '../GoogleSignInButton';
import type { Transaction, WorkbookSheetInfo } from '../../types/kasproyek';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logoutGoogle,
} from '../../lib/googleAuth';
import {
  createKasproyekSpreadsheet,
  extractSpreadsheetId,
  fetchSpreadsheetMeta,
  loadSavedSheetsMeta,
  persistSavedSheetsMeta,
  readSheetValues,
  saveTransactionsToSheet,
  SheetsAuthError,
  type SavedSheetsMeta,
  type SpreadsheetMeta,
} from '../../lib/googleSheets';
import { detectHeaderRow, parseSheetWithHeader } from '../../lib/excel';

interface GoogleSheetsModalProps {
  activeProject: string;
  allTransactions: Transaction[];
  activeProjectTransactions: Transaction[];
  onImportFromSheet: (transactions: Transaction[]) => number;
  onSheetsMetaChange: (meta: SavedSheetsMeta) => void;
  onClose: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

type SaveScope = 'active' | 'all';
type SaveMode = 'replace' | 'append';

export const GoogleSheetsModal: React.FC<GoogleSheetsModalProps> = ({
  activeProject,
  allTransactions,
  activeProjectTransactions,
  onImportFromSheet,
  onSheetsMetaChange,
  onClose,
  onNotify,
}) => {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [savedMeta, setSavedMeta] = useState<SavedSheetsMeta>(() => loadSavedSheetsMeta());
  const [sheetUrlInput, setSheetUrlInput] = useState(() => loadSavedSheetsMeta().spreadsheetId);
  const [newSheetTitle, setNewSheetTitle] = useState(`KASPROYEK - ${activeProject}`);
  const [meta, setMeta] = useState<SpreadsheetMeta | null>(null);
  const [selectedTab, setSelectedTab] = useState('');

  const [saveScope, setSaveScope] = useState<SaveScope>(
    () => loadSavedSheetsMeta().autoSyncScope || 'all',
  );
  const [saveMode, setSaveMode] = useState<SaveMode>('replace');
  const [pendingConfirm, setPendingConfirm] = useState<'save' | 'create' | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const persistMeta = (next: SavedSheetsMeta) => {
    setSavedMeta(next);
    persistSavedSheetsMeta(next);
    onSheetsMetaChange(next);
  };

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      },
    );
    return unsubscribe;
  }, []);

  const handleLoadMeta = async (rawInput: string, activeToken?: string) => {
    const authToken = activeToken || token || getAccessToken();
    if (!authToken) {
      setNeedsAuth(true);
      return;
    }
    const id = extractSpreadsheetId(rawInput);
    if (!id) {
      setErrorMsg('URL atau ID Google Sheets tidak valid.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const loaded = await fetchSpreadsheetMeta(authToken, id);
      setMeta(loaded);
      const preferredTab =
        loaded.tabs.find((t) => t.title === savedMeta.selectedTab)?.title ||
        loaded.tabs[0]?.title ||
        '';
      setSelectedTab(preferredTab);
      persistMeta({
        ...savedMeta,
        spreadsheetId: loaded.spreadsheetId,
        spreadsheetTitle: loaded.title,
        selectedTab: preferredTab,
      });
    } catch (err) {
      if (err instanceof SheetsAuthError) {
        clearAccessToken();
        setToken(null);
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat spreadsheet.');
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!needsAuth && token && savedMeta.spreadsheetId && !meta && !busy) {
      void handleLoadMeta(savedMeta.spreadsheetId, token);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsAuth, token]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    setErrorMsg(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
      if (savedMeta.spreadsheetId) {
        void handleLoadMeta(savedMeta.spreadsheetId, result.accessToken);
      }
    } catch {
      setAuthNotice(
        'Proses masuk dibatalkan atau pop-up diblokir. Izinkan pop-up lalu coba kembali.',
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logoutGoogle();
    setUser(null);
    setToken(null);
    setMeta(null);
    setNeedsAuth(true);
    setPendingConfirm(null);
  };

  const rowsToSave = useMemo(
    () => (saveScope === 'active' ? activeProjectTransactions : allTransactions),
    [saveScope, activeProjectTransactions, allTransactions],
  );

  const handleConfirmSave = async () => {
    const authToken = token || getAccessToken();
    if (!authToken || !meta || !selectedTab) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const { writtenRows } = await saveTransactionsToSheet(
        authToken,
        meta.spreadsheetId,
        selectedTab,
        rowsToSave,
        saveMode,
      );
      const nowStr = new Date().toLocaleString('id-ID');
      persistMeta({
        ...savedMeta,
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        selectedTab,
        autoSyncScope: saveScope,
        lastSavedAt: nowStr,
      });
      setPendingConfirm(null);
      onNotify(
        `Berhasil menyimpan ${writtenRows} transaksi ke "${meta.title}" (${selectedTab}).`,
      );
    } catch (err) {
      if (err instanceof SheetsAuthError) {
        clearAccessToken();
        setToken(null);
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data.');
      }
      setPendingConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCreate = async () => {
    const authToken = token || getAccessToken();
    if (!authToken) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const created = await createKasproyekSpreadsheet(authToken, newSheetTitle);
      const firstTab = created.tabs[0]?.title || 'Kas Proyek';
      setMeta(created);
      setSheetUrlInput(created.spreadsheetId);
      setSelectedTab(firstTab);

      let writtenRows = 0;
      if (rowsToSave.length > 0) {
        const res = await saveTransactionsToSheet(
          authToken,
          created.spreadsheetId,
          firstTab,
          rowsToSave,
          'replace',
        );
        writtenRows = res.writtenRows;
      }

      const nowStr = new Date().toLocaleString('id-ID');
      persistMeta({
        spreadsheetId: created.spreadsheetId,
        spreadsheetTitle: created.title,
        selectedTab: firstTab,
        autoSync: true,
        autoSyncScope: saveScope,
        lastSavedAt: nowStr,
      });
      setPendingConfirm(null);
      onNotify(
        writtenRows > 0
          ? `Spreadsheet "${created.title}" dibuat & ${writtenRows} transaksi disimpan.`
          : `Spreadsheet "${created.title}" berhasil dibuat.`,
      );
    } catch (err) {
      if (err instanceof SheetsAuthError) {
        clearAccessToken();
        setToken(null);
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat spreadsheet.');
      }
      setPendingConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  const handlePullFromSheet = async () => {
    const authToken = token || getAccessToken();
    if (!authToken || !meta || !selectedTab) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const matrix = await readSheetValues(authToken, meta.spreadsheetId, selectedTab);
      if (!matrix.length) {
        onNotify('Tab yang dipilih masih kosong.', true);
        return;
      }
      const detected = detectHeaderRow(matrix);
      const sheetInfo: WorkbookSheetInfo = {
        name: selectedTab,
        matrix,
        detectedHeaderRow: detected.rowIndex,
        detectedScore: detected.score,
      };
      const parsed = parseSheetWithHeader(
        sheetInfo,
        detected.rowIndex,
        activeProject,
        allTransactions,
      );
      const fresh = parsed.filter((r) => !r.isDuplicate).map((r) => r.tx);
      const added = onImportFromSheet(fresh);
      onNotify(
        added > 0
          ? `Berhasil menarik ${added} transaksi baru dari Google Sheets.`
          : 'Semua data pada tab ini sudah ada di aplikasi.',
      );
    } catch (err) {
      if (err instanceof SheetsAuthError) {
        clearAccessToken();
        setToken(null);
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca Google Sheets.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame
      title="Penyimpanan Google Sheets"
      subtitle="Simpan & tarik catatan kas langsung dari akun Google Anda"
      maxWidthClass="max-w-xl"
      onClose={onClose}
    >
      <div className="p-5 space-y-5">
        {isCheckingAuth ? (
          <div className="py-10 text-center space-y-2">
            <div className="w-6 h-6 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-500">Memeriksa sesi Google...</p>
          </div>
        ) : needsAuth ? (
          <div className="py-6 text-center space-y-4">
            <div className="space-y-1.5 max-w-sm mx-auto">
              <h4 className="text-sm font-bold text-slate-900">
                Hubungkan Akun Google Anda
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Masuk dengan Google untuk membuat spreadsheet baru, menyimpan transaksi kas proyek, dan menarik data dari Google Sheets milik Anda.
              </p>
            </div>
            {authNotice && (
              <div className="mx-auto max-w-sm px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                {authNotice}
              </div>
            )}
            <GoogleSignInButton
              onClick={handleLogin}
              disabled={isLoggingIn}
              label={isLoggingIn ? 'Menghubungkan...' : 'Sign in with Google'}
            />
          </div>
        ) : (
          <>
            {/* Connected Account Strip */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">
                  {user?.displayName || 'Akun Google Terhubung'}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {user?.email || '-'}
                  {savedMeta.lastSavedAt ? ` · Simpan terakhir: ${savedMeta.lastSavedAt}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>

            {errorMsg && (
              <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
                {errorMsg}
              </div>
            )}

            {/* Open Existing Spreadsheet */}
            <div className="space-y-2">
              <label
                htmlFor="googleSheetInput"
                className="block text-xs font-semibold text-slate-700"
              >
                Buka spreadsheet yang sudah ada (URL atau ID)
              </label>
              <div className="flex gap-2">
                <input
                  id="googleSheetInput"
                  type="text"
                  value={sheetUrlInput}
                  onChange={(e) => setSheetUrlInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 font-mono text-xs text-slate-900 outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  disabled={busy || !sheetUrlInput.trim()}
                  onClick={() => void handleLoadMeta(sheetUrlInput)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>{busy ? 'Memuat...' : 'Muat'}</span>
                </button>
              </div>
            </div>

            {/* Loaded Spreadsheet Actions */}
            {meta && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {meta.title}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                      ID: {meta.spreadsheetId}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleLoadMeta(meta.spreadsheetId)}
                      title="Muat ulang daftar tab"
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <a
                      href={meta.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                    >
                      <span>Buka</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label
                      htmlFor="sheetTabSelect"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      Tab tujuan
                    </label>
                    <select
                      id="sheetTabSelect"
                      value={selectedTab}
                      onChange={(e) => {
                        setSelectedTab(e.target.value);
                        persistMeta({
                          ...savedMeta,
                          spreadsheetId: meta.spreadsheetId,
                          selectedTab: e.target.value,
                        });
                      }}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 outline-none focus:border-amber-500"
                    >
                      {meta.tabs.map((tab) => (
                        <option key={tab.sheetId} value={tab.title}>
                          {tab.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="sheetSaveScope"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      Data disimpan
                    </label>
                    <select
                      id="sheetSaveScope"
                      value={saveScope}
                      onChange={(e) => {
                        const nextScope = e.target.value as SaveScope;
                        setSaveScope(nextScope);
                        persistMeta({
                          ...savedMeta,
                          spreadsheetId: meta.spreadsheetId,
                          spreadsheetTitle: meta.title,
                          selectedTab,
                          autoSyncScope: nextScope,
                        });
                      }}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 outline-none focus:border-amber-500"
                    >
                      <option value="active">
                        Proyek aktif ({activeProjectTransactions.length})
                      </option>
                      <option value="all">
                        Semua proyek ({allTransactions.length})
                      </option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="sheetSaveMode"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      Mode tulis
                    </label>
                    <select
                      id="sheetSaveMode"
                      value={saveMode}
                      onChange={(e) => setSaveMode(e.target.value as SaveMode)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 outline-none focus:border-amber-500"
                    >
                      <option value="replace">Timpa isi tab</option>
                      <option value="append">Tambah di bawah</option>
                    </select>
                  </div>
                </div>

                {pendingConfirm === 'save' ? (
                  <div className="bg-amber-50 border border-amber-300 rounded-lg p-3.5 space-y-3">
                    <div className="flex items-start gap-2 text-xs text-amber-900">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                      <div>
                        <div className="font-bold">Konfirmasi penyimpanan</div>
                        <p className="mt-0.5 leading-relaxed">
                          {saveMode === 'replace'
                            ? `Isi tab "${selectedTab}" pada "${meta.title}" akan diganti dengan ${rowsToSave.length} transaksi.`
                            : `${rowsToSave.length} transaksi akan ditambahkan ke baris bawah tab "${selectedTab}" pada "${meta.title}".`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setPendingConfirm(null)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleConfirmSave()}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {busy ? 'Menyimpan...' : 'Konfirmasi Simpan'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy || !selectedTab || rowsToSave.length === 0}
                      onClick={() => setPendingConfirm('save')}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Simpan ke Sheet ({rowsToSave.length})</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || !selectedTab}
                      onClick={() => void handlePullFromSheet()}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-45"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Tarik dari Sheet</span>
                    </button>
                  </div>
                )}

                {/* Auto-Sync Toggle */}
                <label
                  htmlFor="sheetsAutoSyncToggle"
                  className="flex items-start justify-between gap-3 p-3 rounded-lg bg-white border border-slate-200 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">
                      Simpan otomatis setiap ada perubahan
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                      Otomatis memperbarui isi tab &ldquo;{selectedTab || '-'}&rdquo; ({saveScope === 'active' ? 'proyek aktif' : 'semua proyek'}) setiap kali transaksi ditambah, diubah, dihapus, atau diimpor selama sesi Google aktif.
                    </p>
                  </div>
                  <input
                    id="sheetsAutoSyncToggle"
                    type="checkbox"
                    checked={Boolean(savedMeta.autoSync)}
                    onChange={(e) => {
                      const enabled = e.target.checked;
                      persistMeta({
                        ...savedMeta,
                        spreadsheetId: meta.spreadsheetId,
                        spreadsheetTitle: meta.title,
                        selectedTab,
                        autoSync: enabled,
                        autoSyncScope: saveScope,
                      });
                      onNotify(
                        enabled
                          ? `Simpan otomatis aktif ke "${meta.title}" (${selectedTab}).`
                          : 'Simpan otomatis dinonaktifkan.',
                      );
                    }}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded accent-emerald-600 cursor-pointer"
                  />
                </label>
              </div>
            )}

            {/* Create New Spreadsheet */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <label
                htmlFor="newSheetTitleInput"
                className="block text-xs font-semibold text-slate-700"
              >
                Atau buat spreadsheet Google Sheets baru
              </label>
              <div className="flex gap-2">
                <input
                  id="newSheetTitleInput"
                  type="text"
                  value={newSheetTitle}
                  onChange={(e) => setNewSheetTitle(e.target.value)}
                  placeholder="Nama spreadsheet baru"
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  disabled={busy || !newSheetTitle.trim()}
                  onClick={() => setPendingConfirm('create')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Buat Baru</span>
                </button>
              </div>

              {pendingConfirm === 'create' && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3.5 space-y-3">
                  <p className="text-xs text-emerald-900 leading-relaxed">
                    Buat spreadsheet baru berjudul <strong>&ldquo;{newSheetTitle.trim()}&rdquo;</strong>
                    {rowsToSave.length > 0
                      ? ` dan langsung simpan ${rowsToSave.length} transaksi?`
                      : ' di akun Google Anda?'}
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPendingConfirm(null)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleConfirmCreate()}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {busy ? 'Membuat...' : 'Konfirmasi Buat & Simpan'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </ModalFrame>
  );
};
