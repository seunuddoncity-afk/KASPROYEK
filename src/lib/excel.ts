import * as XLSX from 'xlsx';
import type {
  CustomDateRange,
  ParsedSheetPreviewRow,
  PeriodFilter,
  Transaction,
  WorkbookSheetInfo,
} from '../types/kasproyek';
import { buildTxFingerprint, getPeriodLabel, getTodayIso, isDuplicateTx } from './format';

const HEADER_KEYWORDS = [
  'TANGGAL',
  'TGL',
  'DATE',
  'URAIAN',
  'KETERANGAN',
  'RINCIAN',
  'DESKRIPSI',
  'ITEM',
  'KATEGORI',
  'PEMASUKAN',
  'PENGELUARAN',
  'MASUK',
  'KELUAR',
  'DEBET',
  'DEBIT',
  'KREDIT',
  'NOMINAL',
  'JUMLAH',
  'TOTAL',
  'HARGA',
];

export function normalizeExcelDate(val: unknown): string {
  if (!val) return getTodayIso();
  if (typeof val === 'number' && val > 20000) {
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? getTodayIso() : parsed.toISOString().slice(0, 10);
}

export function parseExcelNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const raw = String(val ?? '').trim();
  if (!raw) return 0;

  // Handle both Indonesian (1.250.000,50) and English (1,250,000.50) formats cleanly
  const cleanedRaw = raw.replace(/[^0-9,.-]/g, '');
  if (!cleanedRaw) return 0;

  const hasDot = cleanedRaw.includes('.');
  const hasComma = cleanedRaw.includes(',');
  let normalized = cleanedRaw;

  if (hasDot && hasComma) {
    if (cleanedRaw.lastIndexOf(',') > cleanedRaw.lastIndexOf('.')) {
      normalized = cleanedRaw.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleanedRaw.replace(/,/g, '');
    }
  } else if (hasDot && !hasComma) {
    const dotParts = cleanedRaw.split('.');
    if (dotParts.length > 2 || (dotParts.length === 2 && dotParts[1].length === 3)) {
      normalized = cleanedRaw.replace(/\./g, '');
    }
  } else if (hasComma && !hasDot) {
    const commaParts = cleanedRaw.split(',');
    if (commaParts.length > 2 || (commaParts.length === 2 && commaParts[1].length === 3)) {
      normalized = cleanedRaw.replace(/,/g, '');
    } else {
      normalized = cleanedRaw.replace(',', '.');
    }
  }

  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

function pickCol(obj: Record<string, unknown>, keys: string[]): unknown {
  const entries = Object.entries(obj);
  for (const key of keys) {
    const found = entries.find(([k]) => k.trim().toUpperCase().includes(key));
    if (found && found[1] !== '' && found[1] != null) return found[1];
  }
  return '';
}

export function detectHeaderRow(matrix: unknown[][]): { rowIndex: number; score: number } {
  let headerRowIdx = -1;
  let bestScore = 0;

  for (let r = 0; r < Math.min(matrix.length, 30); r++) {
    const rowArr = matrix[r] || [];
    let score = 0;
    rowArr.forEach((cell) => {
      const txt = String(cell ?? '').trim().toUpperCase();
      if (txt && HEADER_KEYWORDS.some((k) => txt.includes(k))) score++;
    });
    if (score > bestScore && score >= 2) {
      bestScore = score;
      headerRowIdx = r;
    }
  }

  return { rowIndex: headerRowIdx === -1 ? 0 : headerRowIdx, score: bestScore };
}

export async function readWorkbookSheets(file: File): Promise<WorkbookSheetInfo[]> {
  const buffer = await file.arrayBuffer();
  const data = new Uint8Array(buffer);
  const wb = XLSX.read(data, { type: 'array' });

  return wb.SheetNames.map((name) => {
    const sheet = wb.Sheets[name];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
    const detected = detectHeaderRow(matrix);
    return {
      name,
      matrix,
      detectedHeaderRow: detected.rowIndex,
      detectedScore: detected.score,
    };
  });
}

export function parseSheetWithHeader(
  sheet: WorkbookSheetInfo,
  headerRowIndex: number,
  activeProject: string,
  existingTransactions: Transaction[],
): ParsedSheetPreviewRow[] {
  const matrix = sheet.matrix;
  if (!matrix.length || headerRowIndex < 0 || headerRowIndex >= matrix.length) return [];

  const headers = (matrix[headerRowIndex] || []).map((h, i) => String(h || `COL_${i}`).trim());
  const seenBatch: Transaction[] = [];
  const results: ParsedSheetPreviewRow[] = [];

  for (let r = headerRowIndex + 1; r < matrix.length; r++) {
    const arr = matrix[r];
    if (!arr || !arr.some((v) => String(v ?? '').trim() !== '')) continue;

    const row: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      row[h] = arr[i] ?? '';
    });

    const incomeVal = parseExcelNumber(
      pickCol(row, ['PEMASUKAN', 'DANA MASUK', 'MASUK', 'DEBET', 'DEBIT']),
    );
    const expenseVal = parseExcelNumber(
      pickCol(row, ['PENGELUARAN', 'KELUAR', 'KREDIT', 'BIAYA']),
    );
    const nominalVal = parseExcelNumber(pickCol(row, ['NOMINAL', 'JUMLAH', 'TOTAL', 'HARGA']));

    let type: 'income' | 'expense' = 'expense';
    let amount = 0;

    if (incomeVal > 0) {
      type = 'income';
      amount = incomeVal;
    } else if (expenseVal > 0) {
      type = 'expense';
      amount = expenseVal;
    } else if (nominalVal > 0) {
      const jenisRaw = String(pickCol(row, ['JENIS', 'TIPE', 'TYPE'])).toUpperCase();
      type =
        jenisRaw.includes('MASUK') || jenisRaw.includes('IN') || jenisRaw.includes('DEBET')
          ? 'income'
          : 'expense';
      amount = nominalVal;
    }

    if (!amount) continue;

    const date = normalizeExcelDate(pickCol(row, ['TANGGAL', 'TGL', 'DATE']));
    const category = String(pickCol(row, ['KATEGORI', 'CATEGORY']) || 'LAINNYA')
      .trim()
      .toUpperCase();
    const note = String(
      pickCol(row, ['URAIAN', 'KETERANGAN', 'RINCIAN', 'DESKRIPSI', 'ITEM', 'NOTE', 'NAMA']) || '-',
    )
      .trim()
      .toUpperCase();
    const party = String(
      pickCol(row, ['PENERIMA', 'REKANAN', 'TOKO', 'KLIEN', 'PIHAK', 'SUPPLIER']) || '-',
    )
      .trim()
      .toUpperCase();
    const code = String(pickCol(row, ['KODE', 'CODE']) || '')
      .trim()
      .toUpperCase();
    const receiptNo = String(
      pickCol(row, ['KUITANSI', 'RECEIPT', 'NO. BON', 'NO BON', 'STRUK', 'BUKTI']) ||
        `IMP-${date.replace(/-/g, '')}-${r}`,
    ).trim();
    const volume = parseExcelNumber(pickCol(row, ['VOLUME', 'VOL', 'QTY'])) || 1;
    const unit = String(pickCol(row, ['SATUAN', 'UNIT']) || 'LS')
      .trim()
      .toUpperCase();
    const unitPrice =
      parseExcelNumber(pickCol(row, ['HARGA SAT', 'UNIT PRICE'])) || Math.round(amount / volume);

    const tx: Transaction = {
      id: `imp-${Date.now()}-${r}-${Math.random().toString(36).slice(2, 6)}`,
      receiptNo,
      code,
      project: activeProject,
      type,
      amount: Math.round(amount),
      volume,
      unit,
      unitPrice: Math.round(unitPrice),
      category,
      date,
      party,
      note,
      fingerprint: '',
    };
    tx.fingerprint = buildTxFingerprint(tx, activeProject);

    const duplicate =
      isDuplicateTx(existingTransactions, tx) || isDuplicateTx(seenBatch, tx);
    if (!duplicate) {
      seenBatch.push(tx);
    }

    results.push({
      rowIndex: r + 1, // 1-indexed spreadsheet row number
      tx,
      isDuplicate: duplicate,
    });
  }

  return results;
}

export function exportTransactionsToCSV(
  data: Transaction[],
  project: string,
  customRange?: CustomDateRange,
  period?: PeriodFilter,
): boolean {
  if (!data.length) return false;
  const headers = [
    'TANGGAL',
    'NO_KUITANSI',
    'KODE',
    'PROYEK',
    'JENIS',
    'KATEGORI',
    'VOLUME',
    'SATUAN',
    'HARGA_SATUAN',
    'NOMINAL',
    'PIHAK_TERKAIT',
    'KETERANGAN',
  ];
  const rows = data.map((tx) =>
    [
      tx.date || '',
      tx.receiptNo || '',
      tx.code || '',
      tx.project || project,
      tx.type === 'income' ? 'MASUK' : 'KELUAR',
      tx.category || '',
      tx.volume || 1,
      tx.unit || 'LS',
      tx.unitPrice || tx.amount || 0,
      tx.amount || 0,
      tx.party || '-',
      tx.note || '-',
    ]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`)
      .join(','),
  );
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const rangeSuffix =
    period === 'custom' && (customRange?.startDate || customRange?.endDate)
      ? `${customRange.startDate || 'awal'}_sd_${customRange.endDate || 'akhir'}`
      : getTodayIso();
  a.href = url;
  a.download = `KASPROYEK_${project.replace(/[^a-zA-Z0-9_-]/g, '_')}_${rangeSuffix}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}

export function exportTransactionsToExcel(
  data: Transaction[],
  project: string,
  period: PeriodFilter,
  customRange?: CustomDateRange,
): boolean {
  if (!data.length) return false;

  const sorted = [...data].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  let totalIncome = 0;
  let totalExpense = 0;
  sorted.forEach((tx) => {
    if (tx.type === 'income') totalIncome += Number(tx.amount || 0);
    else totalExpense += Number(tx.amount || 0);
  });
  const balance = totalIncome - totalExpense;

  const summaryRows = [
    ['LAPORAN KEUANGAN PROYEK — KASPROYEK'],
    ['Proyek', project],
    ['Periode', getPeriodLabel(period, customRange)],
    ['Tanggal Ekspor', getTodayIso()],
    [],
    ['RINGKASAN KAS', 'NILAI (RP)'],
    ['Total Dana Masuk', totalIncome],
    ['Total Pengeluaran', totalExpense],
    ['Saldo Akhir Proyek', balance],
    ['Jumlah Transaksi', sorted.length],
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 26 }, { wch: 28 }];

  let runningBalance = 0;
  const ledgerRows: (string | number)[][] = [
    [
      'No.',
      'Tanggal',
      'No. Kuitansi',
      'Kode',
      'Jenis',
      'Kategori',
      'Uraian / Keterangan',
      'Volume',
      'Satuan',
      'Harga Satuan (Rp)',
      'Pemasukan (Rp)',
      'Pengeluaran (Rp)',
      'Saldo Berjalan (Rp)',
      'Pihak Terkait',
    ],
  ];

  sorted.forEach((tx, idx) => {
    const isIncome = tx.type === 'income';
    const amt = Number(tx.amount || 0);
    runningBalance += isIncome ? amt : -amt;
    ledgerRows.push([
      idx + 1,
      tx.date || '',
      tx.receiptNo || '',
      tx.code || '',
      isIncome ? 'Pemasukan' : 'Pengeluaran',
      tx.category || '',
      tx.note || '-',
      tx.volume || 1,
      tx.unit || 'LS',
      tx.unitPrice || amt,
      isIncome ? amt : 0,
      isIncome ? 0 : amt,
      runningBalance,
      tx.party || '-',
    ]);
  });

  ledgerRows.push([
    '',
    '',
    '',
    '',
    '',
    '',
    'TOTAL',
    '',
    '',
    '',
    totalIncome,
    totalExpense,
    balance,
    '',
  ]);

  const txSheet = XLSX.utils.aoa_to_sheet(ledgerRows);
  txSheet['!cols'] = [
    { wch: 6 },
    { wch: 12 },
    { wch: 18 },
    { wch: 12 },
    { wch: 13 },
    { wch: 26 },
    { wch: 34 },
    { wch: 9 },
    { wch: 9 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 22 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Ringkasan');
  XLSX.utils.book_append_sheet(wb, txSheet, 'Transaksi');

  const rangeSuffix =
    period === 'custom' && (customRange?.startDate || customRange?.endDate)
      ? `${customRange.startDate || 'awal'}_sd_${customRange.endDate || 'akhir'}`
      : getTodayIso();

  XLSX.writeFile(
    wb,
    `KASPROYEK_${project.replace(/[^a-zA-Z0-9_-]/g, '_')}_${rangeSuffix}.xlsx`,
  );
  return true;
}
