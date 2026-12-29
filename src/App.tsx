import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { WifiOff } from 'lucide-react';
import {
  DEFAULT_ADMIN_CONFIG,
  DEFAULT_PROJECT,
  DEFAULT_WA_CONFIG,
  KEY_ADMIN,
  KEY_CAT,
  KEY_PRJ,
  KEY_TX,
  KEY_WA,
  type AdminAccessConfig,
  type CustomDateRange,
  type PeriodFilter,
  type TableTypeFilter,
  type Transaction,
  type WaConfig,
  type WaInboxItem,
  type WorkbookSheetInfo,
} from './types/kasproyek';
import {
  buildTxFingerprint,
  filterTransactionsByPeriod,
  getTodayIso,
  isDuplicateTx,
  sendWebhookWA,
} from './lib/format';
import {
  exportTransactionsToCSV,
  exportTransactionsToExcel,
  readWorkbookSheets,
} from './lib/excel';
import {
  clearAccessToken,
  getAccessToken,
  initAdminAuth,
  isAdminUser,
  isOwnerEmail,
} from './lib/googleAuth';
import {
  loadSavedSheetsMeta,
  persistSavedSheetsMeta,
  saveTransactionsToSheet,
  SheetsAuthError,
  type SavedSheetsMeta,
} from './lib/googleSheets';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { Header } from './components/Header';
import { ProjectToolbar } from './components/ProjectToolbar';
import { KpiStrip } from './components/KpiStrip';
import {
  TransactionForm,
  type FormPrefillPayload,
  type TransactionFormPayload,
} from './components/TransactionForm';
import { TransactionTable } from './components/TransactionTable';
import { ManageProjectsModal } from './components/modals/ManageProjectsModal';
import { ExcelImportModal } from './components/modals/ExcelImportModal';
import { ReceiptModal } from './components/modals/ReceiptModal';
import { RecapModal } from './components/modals/RecapModal';
import { GoogleSheetsModal } from './components/modals/GoogleSheetsModal';
import { AdminModal } from './components/modals/AdminModal';
import { WaInboxModal } from './components/modals/WaInboxModal';
import {
  ReceiptImageModal,
  WaConfigModal,
} from './components/modals/WaAndResetModals';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface ToastState {
  message: string;
  isError: boolean;
  undoTx?: Transaction;
}

interface ImportPreviewState {
  fileName: string;
  sheets: WorkbookSheetInfo[];
}

export default function App() {
  const [projects, setProjects] = useState<string[]>(() => {
    const loaded = loadJson<string[]>(KEY_PRJ, [DEFAULT_PROJECT]);
    if (!Array.isArray(loaded) || loaded.length === 0) return [DEFAULT_PROJECT];
    return loaded.map((p) => String(p).trim().toUpperCase()).filter(Boolean);
  });

  const [activeProject, setActiveProject] = useState<string>(() => {
    const loaded = loadJson<string[]>(KEY_PRJ, [DEFAULT_PROJECT]);
    if (Array.isArray(loaded) && loaded.length > 0) {
      return String(loaded[0]).trim().toUpperCase() || DEFAULT_PROJECT;
    }
    return DEFAULT_PROJECT;
  });

  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    const loaded = loadJson<Transaction[]>(KEY_TX, []);
    return Array.isArray(loaded) ? loaded : [];
  });

  const [waConfig, setWaConfig] = useState<WaConfig>(() => ({
    ...DEFAULT_WA_CONFIG,
    ...loadJson<Partial<WaConfig>>(KEY_WA, {}),
  }));

  const [customCategories, setCustomCategories] = useState<string[]>(() => {
    const loaded = loadJson<string[]>(KEY_CAT, []);
    if (!Array.isArray(loaded)) return [];
    return [
      ...new Set(
        loaded.map((c) => String(c).trim().toUpperCase()).filter(Boolean),
      ),
    ];
  });

  const [adminConfig, setAdminConfig] = useState<AdminAccessConfig>(() => {
    const loaded = loadJson<Partial<AdminAccessConfig>>(KEY_ADMIN, {});
    return {
      ...DEFAULT_ADMIN_CONFIG,
      extraAdminEmails: Array.isArray(loaded.extraAdminEmails)
        ? loaded.extraAdminEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean)
        : DEFAULT_ADMIN_CONFIG.extraAdminEmails,
      lockTransactions: Boolean(loaded.lockTransactions),
      lockProjectsAndImport: Boolean(loaded.lockProjectsAndImport),
      lockSettings: Boolean(loaded.lockSettings),
    };
  });

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [sheetsMeta, setSheetsMeta] = useState<SavedSheetsMeta>(() => loadSavedSheetsMeta());

  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all');
  const [customDateRange, setCustomDateRange] = useState<CustomDateRange>({
    startDate: '',
    endDate: '',
  });
  const [tableTypeFilter, setTableTypeFilter] = useState<TableTypeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modals
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showManageProjects, setShowManageProjects] = useState(false);
  const [showGoogleSheets, setShowGoogleSheets] = useState(false);
  const [showRecapModal, setShowRecapModal] = useState(false);
  const [showWaModal, setShowWaModal] = useState(false);
  const [showWaInbox, setShowWaInbox] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('kirim') === 'struk';
    } catch {
      return false;
    }
  });
  const [waInboxInitialTab, setWaInboxInitialTab] = useState<'inbox' | 'submit' | undefined>(() => {
    try {
      return new URLSearchParams(window.location.search).get('kirim') === 'struk'
        ? 'submit'
        : undefined;
    } catch {
      return undefined;
    }
  });
  const [waInboxItems, setWaInboxItems] = useState<WaInboxItem[]>([]);
  const [waInboxLoading, setWaInboxLoading] = useState(false);
  const [formPrefill, setFormPrefill] = useState<FormPrefillPayload | null>(null);
  const [activeReceiptTx, setActiveReceiptTx] = useState<Transaction | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreviewState | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const formWrapperRef = useRef<HTMLDivElement | null>(null);
  const emptyImportInputRef = useRef<HTMLInputElement | null>(null);
  const hasMountedTxRef = useRef(false);
  const skipNextAutoSyncRef = useRef(false);
  const autoSyncTimerRef = useRef<number | null>(null);
  const autoSyncRunningRef = useRef(false);
  const autoSyncPendingRef = useRef(false);
  const autoSyncNoticeShownRef = useRef(false);

  const isOnline = useOnlineStatus();

  const notify = useCallback(
    (message: string, isError = false, undoTx?: Transaction) => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ message, isError, undoTx });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, undoTx ? 5500 : 3200);
    },
    [],
  );

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(KEY_PRJ, JSON.stringify(projects));
    } catch {
      // Ignore quota errors
    }
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem(KEY_TX, JSON.stringify(transactions));
    } catch {
      // Ignore quota errors
    }
  }, [transactions]);

  useEffect(() => {
    try {
      localStorage.setItem(KEY_WA, JSON.stringify(waConfig));
    } catch {
      // Ignore quota errors
    }
  }, [waConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(KEY_ADMIN, JSON.stringify(adminConfig));
    } catch {
      // Ignore quota errors
    }
  }, [adminConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(KEY_CAT, JSON.stringify(customCategories));
    } catch {
      // Ignore quota errors
    }
  }, [customCategories]);

  // Subscribe to Firebase Auth state for Admin Login
  useEffect(() => {
    const unsubscribe = initAdminAuth((user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const isAdmin = useMemo(() => isAdminUser(authUser, adminConfig), [authUser, adminConfig]);
  const isOwner = useMemo(
    () => isOwnerEmail(authUser?.email, Boolean(authUser?.emailVerified)),
    [authUser],
  );
  const txLocked = adminConfig.lockTransactions && !isAdmin;
  const projectImportLocked = adminConfig.lockProjectsAndImport && !isAdmin;
  const settingsLocked = adminConfig.lockSettings && !isAdmin;

  const requireAdminPrompt = useCallback(
    (actionLabel: string) => {
      notify(`Masuk sebagai Admin untuk ${actionLabel}.`, true);
      setShowAdminModal(true);
    },
    [notify],
  );

  // Keep activeProject valid
  useEffect(() => {
    if (!projects.includes(activeProject)) {
      setActiveProject(projects[0] || DEFAULT_PROJECT);
    }
  }, [projects, activeProject]);

  // Filtered datasets
  const periodTransactions = useMemo(
    () =>
      filterTransactionsByPeriod(
        transactions,
        activeProject,
        periodFilter,
        customDateRange,
      ),
    [transactions, activeProject, periodFilter, customDateRange],
  );

  const kpis = useMemo(() => {
    let income = 0;
    let expense = 0;
    let incomeCount = 0;
    let expenseCount = 0;
    periodTransactions.forEach((tx) => {
      if (tx.type === 'income') {
        income += Number(tx.amount || 0);
        incomeCount++;
      } else {
        expense += Number(tx.amount || 0);
        expenseCount++;
      }
    });
    return {
      income,
      expense,
      incomeCount,
      expenseCount,
      totalCount: periodTransactions.length,
    };
  }, [periodTransactions]);

  const availableCategories = customCategories;

  const projectCategories = useMemo(() => {
    const projectTx = transactions.filter(
      (tx) => (tx.project || DEFAULT_PROJECT) === activeProject,
    );
    return [...new Set(projectTx.map((tx) => tx.category).filter(Boolean))].sort();
  }, [transactions, activeProject]);

  useEffect(() => {
    if (categoryFilter !== 'all' && !projectCategories.includes(categoryFilter)) {
      setCategoryFilter('all');
    }
  }, [projectCategories, categoryFilter]);

  const tableTransactions = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return periodTransactions
      .filter((tx) => {
        if (tableTypeFilter !== 'all' && tx.type !== tableTypeFilter) return false;
        if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
        if (q) {
          const hay = `${tx.category} ${tx.note} ${tx.party} ${tx.receiptNo} ${tx.code || ''} ${tx.date}`.toUpperCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
        if (dateCmp !== 0) return dateCmp;
        return String(b.id || '').localeCompare(String(a.id || ''));
      });
  }, [periodTransactions, tableTypeFilter, categoryFilter, searchQuery]);

  const activeProjectAllTransactions = useMemo(
    () =>
      transactions.filter((tx) => (tx.project || DEFAULT_PROJECT) === activeProject),
    [transactions, activeProject],
  );

  // Refs so auto-sync always reads fresh state without re-triggering on lastSavedAt updates
  const transactionsRef = useRef(transactions);
  const activeProjectRef = useRef(activeProject);
  const isOnlineRef = useRef(isOnline);
  const sheetsMetaRef = useRef(sheetsMeta);

  useEffect(() => {
    transactionsRef.current = transactions;
  }, [transactions]);
  useEffect(() => {
    activeProjectRef.current = activeProject;
  }, [activeProject]);
  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);
  useEffect(() => {
    sheetsMetaRef.current = sheetsMeta;
  }, [sheetsMeta]);

  // Auto-save transactions to Google Sheets when enabled & session token is active
  const runAutoSyncToSheets = useCallback(async () => {
    const meta = sheetsMetaRef.current;
    if (!meta.autoSync || !meta.spreadsheetId || !meta.selectedTab) {
      return;
    }
    if (!isOnlineRef.current) {
      if (!autoSyncNoticeShownRef.current) {
        autoSyncNoticeShownRef.current = true;
        notify('Mode offline — perubahan akan tersimpan lokal.', true);
      }
      return;
    }
    const token = getAccessToken();
    if (!token) {
      if (!autoSyncNoticeShownRef.current) {
        autoSyncNoticeShownRef.current = true;
        notify('Data tersimpan lokal. Masuk di menu Google Sheets untuk lanjut simpan otomatis.', true);
      }
      return;
    }
    if (autoSyncRunningRef.current) {
      autoSyncPendingRef.current = true;
      return;
    }
    autoSyncRunningRef.current = true;
    autoSyncNoticeShownRef.current = false;
    try {
      const currentTx = transactionsRef.current;
      const currentProject = activeProjectRef.current;
      const targetRows =
        meta.autoSyncScope === 'active'
          ? currentTx.filter((tx) => (tx.project || DEFAULT_PROJECT) === currentProject)
          : currentTx;
      await saveTransactionsToSheet(
        token,
        meta.spreadsheetId,
        meta.selectedTab,
        targetRows,
        'replace',
      );
      const updatedMeta: SavedSheetsMeta = {
        ...sheetsMetaRef.current,
        lastSavedAt: new Date().toLocaleString('id-ID'),
      };
      sheetsMetaRef.current = updatedMeta;
      setSheetsMeta(updatedMeta);
      persistSavedSheetsMeta(updatedMeta);
      notify(`Tersimpan otomatis ke Google Sheets (${meta.selectedTab}).`);
    } catch (err) {
      if (err instanceof SheetsAuthError) {
        clearAccessToken();
        autoSyncNoticeShownRef.current = true;
        notify('Sesi Google Sheets berakhir. Masuk kembali di menu Google Sheets.', true);
      } else {
        notify('Gagal simpan otomatis ke Google Sheets.', true);
      }
    } finally {
      autoSyncRunningRef.current = false;
      if (autoSyncPendingRef.current) {
        autoSyncPendingRef.current = false;
        void runAutoSyncToSheets();
      }
    }
  }, [notify]);

  useEffect(() => {
    if (!hasMountedTxRef.current) {
      hasMountedTxRef.current = true;
      return;
    }
    if (skipNextAutoSyncRef.current) {
      skipNextAutoSyncRef.current = false;
      return;
    }
    const meta = sheetsMetaRef.current;
    if (!meta.autoSync || !meta.spreadsheetId || !meta.selectedTab) {
      return;
    }
    if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
    autoSyncTimerRef.current = window.setTimeout(() => {
      void runAutoSyncToSheets();
    }, 1200);
    return () => {
      if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
    };
  }, [transactions, runAutoSyncToSheets]);

  // Handlers: Transactions
  const handleFormSubmit = async (
    payload: TransactionFormPayload,
    editingId: string | null,
  ) => {
    if (txLocked) {
      requireAdminPrompt('mencatat atau mengubah transaksi');
      return;
    }
    if (!payload.amount || payload.amount <= 0) {
      notify('Nominal harus lebih dari Rp 0.', true);
      return;
    }

    if (editingId) {
      const target = transactions.find((t) => t.id === editingId);
      if (!target) return;

      const updated: Transaction = {
        ...target,
        type: payload.type,
        amount: payload.amount,
        volume: target.volume || 1,
        unit: target.unit || 'LS',
        unitPrice: target.volume > 1 ? Math.round(payload.amount / target.volume) : payload.amount,
        category: payload.category,
        date: payload.date,
        code: payload.code,
        party: payload.party,
        note: payload.note,
        receiptUrl: payload.receiptUrl || undefined,
        fingerprint: '',
      };
      updated.fingerprint = buildTxFingerprint(updated, activeProject);

      if (isDuplicateTx(transactions, updated, { excludeId: editingId })) {
        notify('Perubahan ini identik dengan transaksi lain yang sudah ada.', true);
        return;
      }

      setIsSubmitting(true);
      setTransactions((prev) => prev.map((t) => (t.id === editingId ? updated : t)));
      setEditingTx(null);
      notify('Transaksi berhasil diperbarui.');
      setIsSubmitting(false);
      return;
    }

    const ts = Date.now();
    const newTx: Transaction = {
      id: `tx-${ts}`,
      receiptNo: `KWT-${payload.date.replace(/-/g, '')}-${String(ts).slice(-3)}`,
      code: payload.code,
      project: activeProject,
      type: payload.type,
      amount: payload.amount,
      volume: 1,
      unit: 'LS',
      unitPrice: payload.amount,
      category: payload.category,
      date: payload.date,
      party: payload.party,
      note: payload.note,
      receiptUrl: payload.receiptUrl || undefined,
      fingerprint: '',
    };
    newTx.fingerprint = buildTxFingerprint(newTx, activeProject);

    if (isDuplicateTx(transactions, { ...newTx, _isManualSubmit: true })) {
      notify('Transaksi identik baru saja disimpan (pencegahan ganda).', true);
      return;
    }

    setIsSubmitting(true);
    setTransactions((prev) => [newTx, ...prev]);
    notify('Transaksi tersimpan.');

    if (waConfig.auto && waConfig.webhook) {
      void sendWebhookWA(waConfig, newTx);
    }

    setIsSubmitting(false);
  };

  const handleEditTx = (tx: Transaction) => {
    if (txLocked) {
      requireAdminPrompt('mengedit transaksi');
      return;
    }
    setEditingTx(tx);
    formWrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDeleteTx = (tx: Transaction) => {
    if (txLocked) {
      requireAdminPrompt('menghapus transaksi');
      return;
    }
    setTransactions((prev) => prev.filter((item) => item.id !== tx.id));
    if (editingTx?.id === tx.id) setEditingTx(null);
    notify('Transaksi dihapus.', false, tx);
  };

  const handleUndoDelete = (tx: Transaction) => {
    if (txLocked) {
      requireAdminPrompt('memulihkan transaksi');
      return;
    }
    setTransactions((prev) => [tx, ...prev]);
    setToast(null);
    notify('Transaksi dipulihkan.');
  };

  // Handlers: Custom Categories
  const handleAddCategory = useCallback(
    (rawName: string): string => {
      const normalized = rawName.trim().toUpperCase();
      if (!normalized) {
        notify('Nama kategori tidak boleh kosong.', true);
        return '';
      }
      if (customCategories.includes(normalized)) {
        notify(`Kategori "${normalized}" sudah ada dan dipilih.`);
        return normalized;
      }
      setCustomCategories((prev) => [...prev, normalized]);
      notify(`Kategori "${normalized}" ditambahkan.`);
      return normalized;
    },
    [customCategories, notify],
  );

  const handleDeleteCategory = useCallback(
    (name: string) => {
      const normalized = name.trim().toUpperCase();
      setCustomCategories((prev) => prev.filter((c) => c !== normalized));
      notify(`Kategori "${normalized}" dihapus.`);
    },
    [notify],
  );

  // Handlers: Projects
  const handleSwitchProject = (name: string) => {
    setActiveProject(name);
    setEditingTx(null);
    notify(`Proyek aktif: ${name}`);
  };

  const handleAddProject = (name: string) => {
    if (projectImportLocked) {
      requireAdminPrompt('menambah proyek');
      return;
    }
    setProjects((prev) => (prev.includes(name) ? prev : [...prev, name]));
    setActiveProject(name);
    setEditingTx(null);
    notify(`Proyek "${name}" ditambahkan.`);
  };

  const handleRenameProject = (oldName: string, newName: string) => {
    if (projectImportLocked) {
      requireAdminPrompt('mengubah nama proyek');
      return;
    }
    setProjects((prev) => prev.map((p) => (p === oldName ? newName : p)));
    setTransactions((prev) =>
      prev.map((tx) =>
        (tx.project || DEFAULT_PROJECT) === oldName ? { ...tx, project: newName } : tx,
      ),
    );
    if (activeProject === oldName) setActiveProject(newName);
    notify(`Proyek diubah menjadi "${newName}".`);
  };

  const handleDeleteProject = (name: string) => {
    if (projectImportLocked) {
      requireAdminPrompt('menghapus proyek');
      return;
    }
    if (projects.length <= 1) return;
    const remaining = projects.filter((p) => p !== name);
    setProjects(remaining);
    setTransactions((prev) =>
      prev.filter((tx) => (tx.project || DEFAULT_PROJECT) !== name),
    );
    if (activeProject === name) {
      setActiveProject(remaining[0] || DEFAULT_PROJECT);
    }
    setEditingTx(null);
    notify(`Proyek "${name}" telah dihapus.`);
  };

  // Handlers: Excel Import / Export
  const handleImportFile = async (file: File) => {
    if (projectImportLocked) {
      requireAdminPrompt('mengimpor file Excel');
      return;
    }
    try {
      const sheets = await readWorkbookSheets(file);
      if (!sheets.length) {
        notify('File Excel kosong atau tidak memiliki worksheet.', true);
        return;
      }
      setImportPreview({ fileName: file.name, sheets });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Format tidak dikenali.';
      notify(`Gagal membaca file Excel: ${msg}`, true);
    }
  };

  const handleConfirmImport = (imported: Transaction[], targetProject: string) => {
    if (projectImportLocked) {
      requireAdminPrompt('mengimpor data ke proyek');
      return;
    }
    setTransactions((prev) => [...prev, ...imported]);
    setImportPreview(null);
    if (targetProject !== activeProject) {
      setActiveProject(targetProject);
    }
    notify(`Berhasil mengimpor ${imported.length} transaksi ke ${targetProject}.`);
  };

  const handleOpenManageProjects = () => {
    if (projectImportLocked) {
      requireAdminPrompt('mengelola proyek');
      return;
    }
    setShowManageProjects(true);
  };

  const handleOpenGoogleSheets = () => {
    if (settingsLocked) {
      requireAdminPrompt('mengakses Google Sheets');
      return;
    }
    setShowGoogleSheets(true);
  };

  const handleOpenWaSettings = () => {
    if (settingsLocked) {
      requireAdminPrompt('mengatur WA Bot');
      return;
    }
    setShowWaModal(true);
  };

  const handleChangePeriod = (next: PeriodFilter) => {
    setPeriodFilter(next);
    if (next === 'custom' && !customDateRange.startDate && !customDateRange.endDate) {
      const today = getTodayIso();
      setCustomDateRange({
        startDate: `${today.slice(0, 7)}-01`,
        endDate: today,
      });
    }
  };

  const handleExportExcel = () => {
    const ok = exportTransactionsToExcel(
      periodTransactions,
      activeProject,
      periodFilter,
      customDateRange,
    );
    if (ok) notify('Laporan Excel (.xlsx) berhasil diunduh.');
    else notify('Tidak ada data transaksi untuk diekspor.', true);
  };

  const handleExportCSV = () => {
    const ok = exportTransactionsToCSV(
      periodTransactions,
      activeProject,
      customDateRange,
      periodFilter,
    );
    if (ok) notify('File CSV berhasil diunduh.');
    else notify('Tidak ada data transaksi untuk diekspor.', true);
  };

  const handleImportFromGoogleSheet = (incoming: Transaction[]): number => {
    if (!incoming.length) return 0;
    skipNextAutoSyncRef.current = true;
    const nextProjects = [...projects];
    incoming.forEach((tx) => {
      const pName = (tx.project || activeProject || DEFAULT_PROJECT).toUpperCase();
      if (!nextProjects.includes(pName)) nextProjects.push(pName);
    });
    setProjects(nextProjects);
    setTransactions((prev) => [...prev, ...incoming]);
    return incoming.length;
  };

  // Handlers: Incoming WhatsApp receipts
  const refreshWaInbox = useCallback(async () => {
    setWaInboxLoading(true);
    try {
      const res = await fetch('/api/wa-incoming');
      if (!res.ok) return;
      const data = (await res.json()) as { items?: WaInboxItem[] };
      if (Array.isArray(data.items)) {
        setWaInboxItems(data.items);
      }
    } catch {
      // Ignore transient offline error
    } finally {
      setWaInboxLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshWaInbox();
  }, [refreshWaInbox]);

  const handleDismissWaItem = async (itemId: string) => {
    if (txLocked) {
      setShowWaInbox(false);
      requireAdminPrompt('menghapus struk WhatsApp dari kotak masuk');
      return;
    }
    try {
      await fetch(`/api/wa-incoming/${encodeURIComponent(itemId)}/dismiss`, {
        method: 'POST',
      });
    } catch {
      // Remove locally even if server call fails
    }
    setWaInboxItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleImportWaItem = async (item: WaInboxItem) => {
    if (txLocked) {
      setShowWaInbox(false);
      requireAdminPrompt('memasukkan struk WhatsApp ke kas');
      return;
    }
    const ts = Date.now();
    const txDate = item.parsed.date || getTodayIso();
    const newTx: Transaction = {
      id: `tx-${ts}`,
      receiptNo: `KWT-${txDate.replace(/-/g, '')}-${String(ts).slice(-3)}`,
      code: item.parsed.code || '',
      project: activeProject,
      type: item.parsed.type,
      amount: item.parsed.amount,
      volume: 1,
      unit: 'LS',
      unitPrice: item.parsed.amount,
      category: item.parsed.category || 'LAINNYA',
      date: txDate,
      party: item.parsed.party || item.senderName || '-',
      note: item.parsed.note || item.caption.toUpperCase() || '-',
      fingerprint: '',
    };
    newTx.fingerprint = buildTxFingerprint(newTx, activeProject);

    if (isDuplicateTx(transactions, newTx)) {
      notify('Transaksi dari struk WhatsApp ini sudah ada di daftar.', true);
      await handleDismissWaItem(item.id);
      return;
    }

    setTransactions((prev) => [newTx, ...prev]);
    await handleDismissWaItem(item.id);
    notify(`Struk dari ${item.senderName} ditambahkan ke ${activeProject}.`);
  };

  const handleReviewWaItem = async (item: WaInboxItem) => {
    if (txLocked) {
      setShowWaInbox(false);
      requireAdminPrompt('meninjau dan mencatat struk WhatsApp');
      return;
    }
    setEditingTx(null);
    setFormPrefill({
      key: Date.now(),
      label: `Dari WA ${item.senderName}${item.senderPhone && item.senderPhone !== '-' ? ` (+${item.senderPhone})` : ''} — periksa lalu klik Simpan.`,
      data: {
        ...item.parsed,
        party: item.parsed.party || item.senderName || '',
      },
    });
    await handleDismissWaItem(item.id);
    setShowWaInbox(false);
    formWrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <Header
        isAdmin={isAdmin}
        isSignedIn={Boolean(authUser)}
        settingsLocked={settingsLocked}
        importLocked={projectImportLocked}
        onOpenAdmin={() => setShowAdminModal(true)}
        onOpenSheets={handleOpenGoogleSheets}
        onOpenRecap={() => setShowRecapModal(true)}
        onImportFile={handleImportFile}
        onExportExcel={handleExportExcel}
        onExportCSV={handleExportCSV}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-5 no-print">
        <ProjectToolbar
          projects={projects}
          activeProject={activeProject}
          manageProjectsLocked={projectImportLocked}
          waSettingsLocked={settingsLocked}
          waInboxCount={waInboxItems.length}
          onSwitchProject={handleSwitchProject}
          onOpenManageProjects={handleOpenManageProjects}
          onOpenWaSettings={handleOpenWaSettings}
          onOpenWaInbox={() => {
            setWaInboxInitialTab(undefined);
            setShowWaInbox(true);
            void refreshWaInbox();
          }}
          periodFilter={periodFilter}
          onChangePeriod={handleChangePeriod}
          customDateRange={customDateRange}
          onChangeCustomDateRange={setCustomDateRange}
        />

        {/* Two-column modernized workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div ref={formWrapperRef} className="lg:col-span-4 scroll-mt-20">
            <TransactionForm
              activeProject={activeProject}
              editingTx={editingTx}
              prefillData={formPrefill}
              categories={availableCategories}
              customCategories={customCategories}
              isSubmitting={isSubmitting}
              isLocked={txLocked}
              onAddCategory={handleAddCategory}
              onDeleteCategory={handleDeleteCategory}
              onRequireAdmin={() => setShowAdminModal(true)}
              onOpenWaInbox={() => {
                setWaInboxInitialTab('submit');
                setShowWaInbox(true);
                void refreshWaInbox();
              }}
              onSubmit={handleFormSubmit}
              onCancelEdit={() => setEditingTx(null)}
              onNotify={notify}
            />
          </div>

          <div className="lg:col-span-8 space-y-5 min-w-0">
            <KpiStrip
              income={kpis.income}
              expense={kpis.expense}
              incomeCount={kpis.incomeCount}
              expenseCount={kpis.expenseCount}
              totalCount={kpis.totalCount}
            />

            <input
              ref={emptyImportInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void handleImportFile(file);
              }}
            />

            <TransactionTable
              transactions={tableTransactions}
              categories={projectCategories}
              typeFilter={tableTypeFilter}
              onChangeTypeFilter={setTableTypeFilter}
              categoryFilter={categoryFilter}
              onChangeCategoryFilter={setCategoryFilter}
              searchQuery={searchQuery}
              onChangeSearchQuery={setSearchQuery}
              editingTxId={editingTx?.id ?? null}
              actionsLocked={txLocked}
              onEdit={handleEditTx}
              onOpenReceipt={(tx) => setActiveReceiptTx(tx)}
              onOpenReceiptImage={(url) => setPreviewImageUrl(url)}
              onDelete={handleDeleteTx}
              onTriggerImport={() => {
                if (projectImportLocked) {
                  requireAdminPrompt('mengimpor file Excel');
                  return;
                }
                emptyImportInputRef.current?.click();
              }}
            />
          </div>
        </div>
      </main>

      {/* Modals */}
      {showAdminModal && (
        <AdminModal
          authReady={authReady}
          user={authUser}
          isAdmin={isAdmin}
          isOwner={isOwner}
          adminConfig={adminConfig}
          projectCount={projects.length}
          transactionCount={transactions.length}
          onUpdateConfig={setAdminConfig}
          onOpenManageProjects={() => setShowManageProjects(true)}
          onOpenSheets={() => setShowGoogleSheets(true)}
          onOpenWaSettings={() => setShowWaModal(true)}
          onOpenRecap={() => setShowRecapModal(true)}
          onClose={() => setShowAdminModal(false)}
          onNotify={notify}
        />
      )}

      {showManageProjects && (
        <ManageProjectsModal
          projects={projects}
          activeProject={activeProject}
          transactions={transactions}
          onClose={() => setShowManageProjects(false)}
          onAddProject={handleAddProject}
          onRenameProject={handleRenameProject}
          onDeleteProject={handleDeleteProject}
          onSelectProject={handleSwitchProject}
        />
      )}

      {importPreview && (
        <ExcelImportModal
          fileName={importPreview.fileName}
          sheets={importPreview.sheets}
          activeProject={activeProject}
          projects={projects}
          existingTransactions={transactions}
          onClose={() => setImportPreview(null)}
          onConfirmImport={handleConfirmImport}
        />
      )}

      {activeReceiptTx && (
        <ReceiptModal
          tx={activeReceiptTx}
          activeProject={activeProject}
          waConfig={waConfig}
          onClose={() => setActiveReceiptTx(null)}
          onNotify={notify}
        />
      )}

      {showRecapModal && (
        <RecapModal
          activeProject={activeProject}
          periodFilter={periodFilter}
          customDateRange={customDateRange}
          transactions={periodTransactions}
          waConfig={waConfig}
          onClose={() => setShowRecapModal(false)}
          onNotify={notify}
        />
      )}

      {showGoogleSheets && (
        <GoogleSheetsModal
          activeProject={activeProject}
          allTransactions={transactions}
          activeProjectTransactions={activeProjectAllTransactions}
          onImportFromSheet={handleImportFromGoogleSheet}
          onSheetsMetaChange={(nextMeta) => {
            autoSyncNoticeShownRef.current = false;
            setSheetsMeta(nextMeta);
          }}
          onClose={() => setShowGoogleSheets(false)}
          onNotify={notify}
        />
      )}

      {showWaInbox && (
        <WaInboxModal
          items={waInboxItems}
          loading={waInboxLoading}
          activeProject={activeProject}
          approvalLocked={txLocked}
          initialTab={waInboxInitialTab}
          onRefresh={refreshWaInbox}
          onItemCreated={(item) => setWaInboxItems((prev) => [item, ...prev])}
          onImportItem={handleImportWaItem}
          onReviewInForm={handleReviewWaItem}
          onDismissItem={handleDismissWaItem}
          onRequireAdmin={() => setShowAdminModal(true)}
          onClose={() => setShowWaInbox(false)}
          onNotify={notify}
        />
      )}

      {showWaModal && (
        <WaConfigModal
          config={waConfig}
          onSave={(next) => {
            if (settingsLocked) {
              setShowWaModal(false);
              requireAdminPrompt('menyimpan pengaturan WA Bot');
              return;
            }
            setWaConfig(next);
            setShowWaModal(false);
            notify('Pengaturan WA Bot tersimpan.');
          }}
          onClose={() => setShowWaModal(false)}
        />
      )}

      {previewImageUrl && (
        <ReceiptImageModal
          imageUrl={previewImageUrl}
          onClose={() => setPreviewImageUrl(null)}
        />
      )}

      {/* Offline Banner */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold shadow-lg no-print">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Mode offline — data tetap tersimpan lokal.</span>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-4 right-4 z-50 flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg text-xs font-semibold text-white no-print ${
            toast.isError ? 'bg-rose-600' : 'bg-slate-900'
          }`}
        >
          <span>{toast.message}</span>
          {toast.undoTx && (
            <button
              type="button"
              onClick={() => handleUndoDelete(toast.undoTx!)}
              className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-amber-300 font-bold cursor-pointer"
            >
              Urungkan
            </button>
          )}
        </div>
      )}
    </div>
  );
}
