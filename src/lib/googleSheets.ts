import type { Transaction } from '../types/kasproyek';

export const SHEETS_STORAGE_KEY = 'kasproyek_gsheets_meta_v1';

export interface SheetTabInfo {
  sheetId: number;
  title: string;
}

export interface SpreadsheetMeta {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  tabs: SheetTabInfo[];
}

export interface SavedSheetsMeta {
  spreadsheetId: string;
  selectedTab: string;
  lastSavedAt?: string;
  spreadsheetTitle?: string;
  autoSync?: boolean;
  autoSyncScope?: 'active' | 'all';
}

export function loadSavedSheetsMeta(): SavedSheetsMeta {
  try {
    const raw = localStorage.getItem(SHEETS_STORAGE_KEY);
    if (!raw) {
      return {
        spreadsheetId: '',
        selectedTab: '',
        autoSync: false,
        autoSyncScope: 'all',
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedSheetsMeta>;
    return {
      spreadsheetId: String(parsed.spreadsheetId || ''),
      selectedTab: String(parsed.selectedTab || ''),
      lastSavedAt: parsed.lastSavedAt || '',
      spreadsheetTitle: parsed.spreadsheetTitle || '',
      autoSync: Boolean(parsed.autoSync),
      autoSyncScope: parsed.autoSyncScope === 'active' ? 'active' : 'all',
    };
  } catch {
    return {
      spreadsheetId: '',
      selectedTab: '',
      autoSync: false,
      autoSyncScope: 'all',
    };
  }
}

export function persistSavedSheetsMeta(meta: SavedSheetsMeta): void {
  try {
    localStorage.setItem(SHEETS_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore quota errors
  }
}

export class SheetsAuthError extends Error {
  constructor(message = 'Sesi Google telah berakhir. Silakan masuk kembali.') {
    super(message);
    this.name = 'SheetsAuthError';
  }
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = String(input || '').trim();
  if (!trimmed) return '';
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return '';
}

function encodeTabRange(tabTitle: string, range: string): string {
  const escaped = tabTitle.replace(/'/g, "''");
  return encodeURIComponent(`'${escaped}'!${range}`);
}

async function handleApiError(res: Response, fallbackMsg: string): Promise<never> {
  if (res.status === 401) {
    throw new SheetsAuthError();
  }
  let detail = '';
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    detail = body?.error?.message || '';
  } catch {
    // Ignore JSON parse error
  }
  throw new Error(detail ? `${fallbackMsg}: ${detail}` : fallbackMsg);
}

export async function fetchSpreadsheetMeta(
  accessToken: string,
  spreadsheetId: string,
): Promise<SpreadsheetMeta> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    await handleApiError(res, 'Gagal memuat spreadsheet');
  }
  const data = (await res.json()) as {
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: { properties?: { sheetId?: number; title?: string } }[];
  };

  const tabs: SheetTabInfo[] = (data.sheets || [])
    .map((s) => ({
      sheetId: Number(s.properties?.sheetId ?? 0),
      title: String(s.properties?.title || '').trim(),
    }))
    .filter((t) => t.title.length > 0);

  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl:
      data.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    title: data.properties?.title || 'Spreadsheet Tanpa Judul',
    tabs,
  };
}

export async function createKasproyekSpreadsheet(
  accessToken: string,
  title: string,
): Promise<SpreadsheetMeta> {
  const cleanTitle = title.trim() || 'KASPROYEK - Pembukuan Kas';
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title: cleanTitle },
      sheets: [
        {
          properties: {
            title: 'Kas Proyek',
            gridProperties: { frozenRowCount: 1, columnCount: 10 },
          },
        },
      ],
    }),
  });

  if (!createRes.ok) {
    await handleApiError(createRes, 'Gagal membuat spreadsheet baru');
  }

  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: { properties?: { sheetId?: number; title?: string } }[];
  };

  const tabId = Number(created.sheets?.[0]?.properties?.sheetId ?? 0);
  const tabTitle = String(created.sheets?.[0]?.properties?.title || 'Kas Proyek');

  // Best-effort styling of header row
  try {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        created.spreadsheetId,
      )}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: [
            {
              repeatCell: {
                range: {
                  sheetId: tabId,
                  startRowIndex: 0,
                  endRowIndex: 1,
                  startColumnIndex: 0,
                  endColumnIndex: 10,
                },
                cell: {
                  userEnteredFormat: {
                    backgroundColor: { red: 0.06, green: 0.09, blue: 0.16 },
                    textFormat: {
                      bold: true,
                      foregroundColor: { red: 1, green: 1, blue: 1 },
                    },
                    horizontalAlignment: 'CENTER',
                  },
                },
                fields:
                  'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
              },
            },
          ],
        }),
      },
    );
  } catch {
    // Non-fatal formatting failure
  }

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    title: created.properties?.title || cleanTitle,
    tabs: [{ sheetId: tabId, title: tabTitle }],
  };
}

const SHEET_HEADERS = [
  'No.',
  'Tanggal',
  'No. Kuitansi',
  'Kode',
  'Jenis',
  'Kategori',
  'Keterangan',
  'Pihak Terkait',
  'Nominal (Rp)',
  'Proyek',
];

function transactionsToRows(transactions: Transaction[]): (string | number)[][] {
  const sorted = [...transactions].sort((a, b) =>
    String(a.date || '').localeCompare(String(b.date || '')),
  );
  return sorted.map((tx, idx) => [
    idx + 1,
    tx.date || '',
    tx.receiptNo || '',
    tx.code || '',
    tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
    tx.category || '',
    tx.note || '-',
    tx.party || '-',
    Number(tx.amount || 0),
    tx.project || 'PROYEK UTAMA',
  ]);
}

export async function saveTransactionsToSheet(
  accessToken: string,
  spreadsheetId: string,
  tabTitle: string,
  transactions: Transaction[],
  mode: 'replace' | 'append',
): Promise<{ writtenRows: number }> {
  const rows = transactionsToRows(transactions);

  if (mode === 'replace') {
    const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId,
    )}/values/${encodeTabRange(tabTitle, 'A1:Z5000')}:clear`;
    const clearRes = await fetch(clearUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!clearRes.ok) {
      await handleApiError(clearRes, 'Gagal membersihkan isi tab sebelum menulis ulang');
    }

    const values: (string | number)[][] = [SHEET_HEADERS, ...rows];
    const updateUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId,
    )}/values/${encodeTabRange(tabTitle, 'A1')}?valueInputOption=USER_ENTERED`;

    const updateRes = await fetch(updateUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values }),
    });
    if (!updateRes.ok) {
      await handleApiError(updateRes, 'Gagal menyimpan transaksi ke Google Sheets');
    }
    return { writtenRows: rows.length };
  }

  // Append mode: write header first only if tab is completely empty
  const existing = await readSheetValues(accessToken, spreadsheetId, tabTitle, 'A1:J2');
  const valuesToAppend: (string | number)[][] =
    existing.length === 0 ? [SHEET_HEADERS, ...rows] : rows;

  if (valuesToAppend.length === 0) {
    return { writtenRows: 0 };
  }

  const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}/values/${encodeTabRange(tabTitle, 'A1')}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const appendRes = await fetch(appendUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: valuesToAppend }),
  });
  if (!appendRes.ok) {
    await handleApiError(appendRes, 'Gagal menambahkan baris ke Google Sheets');
  }
  return { writtenRows: rows.length };
}

export async function readSheetValues(
  accessToken: string,
  spreadsheetId: string,
  tabTitle: string,
  range = 'A1:Z1000',
): Promise<unknown[][]> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}/values/${encodeTabRange(tabTitle, range)}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    await handleApiError(res, 'Gagal membaca data dari Google Sheets');
  }
  const data = (await res.json()) as { values?: unknown[][] };
  return Array.isArray(data.values) ? data.values : [];
}
