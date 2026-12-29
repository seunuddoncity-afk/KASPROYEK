import type { CustomDateRange, PeriodFilter, Transaction, WaConfig } from '../types/kasproyek';

export function formatRp(num: number): string {
  return 'Rp ' + Number(num || 0).toLocaleString('en-US');
}

export function formatDigitsInput(value: string): string {
  const raw = String(value || '').replace(/[^0-9]/g, '');
  return raw ? Number(raw).toLocaleString('en-US') : '';
}

export function parseDigits(value: string): number {
  const raw = String(value || '').replace(/[^0-9]/g, '');
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

export function isSafeUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(String(url).trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function terbilang(n: number): string {
  const val = Math.floor(Math.abs(Number(n) || 0));
  const satuan = [
    '',
    'SATU',
    'DUA',
    'TIGA',
    'EMPAT',
    'LIMA',
    'ENAM',
    'TUJUH',
    'DELAPAN',
    'SEMBILAN',
    'SEPULUH',
    'SEBELAS',
  ];
  if (val < 12) return satuan[val];
  if (val < 20) return `${terbilang(val - 10)} BELAS`;
  if (val < 100) return `${terbilang(Math.floor(val / 10))} PULUH ${terbilang(val % 10)}`.trim();
  if (val < 200) return `SERATUS ${terbilang(val - 100)}`.trim();
  if (val < 1000) return `${terbilang(Math.floor(val / 100))} RATUS ${terbilang(val % 100)}`.trim();
  if (val < 2000) return `SERIBU ${terbilang(val - 1000)}`.trim();
  if (val < 1000000)
    return `${terbilang(Math.floor(val / 1000))} RIBU ${terbilang(val % 1000)}`.trim();
  if (val < 1000000000)
    return `${terbilang(Math.floor(val / 1000000))} JUTA ${terbilang(val % 1000000)}`.trim();
  if (val < 1000000000000)
    return `${terbilang(Math.floor(val / 1000000000))} MILIAR ${terbilang(val % 1000000000)}`.trim();
  return `${terbilang(Math.floor(val / 1000000000000))} TRILIUN ${terbilang(val % 1000000000000)}`.trim();
}

export function buildTxFingerprint(tx: Partial<Transaction>, fallbackProject: string): string {
  return [
    String(tx.project || fallbackProject).trim().toUpperCase(),
    String(tx.date || '').slice(0, 10),
    String(tx.type || 'expense').toLowerCase(),
    Number(tx.amount || 0),
    String(tx.category || '').trim().toUpperCase(),
    String(tx.party || '-').trim().toUpperCase(),
    String(tx.note || '-').trim().toUpperCase(),
    String(tx.code || '').trim().toUpperCase(),
  ].join('|');
}

export function isDuplicateTx(
  existing: Transaction[],
  candidate: Partial<Transaction> & { _isManualSubmit?: boolean },
  options?: { excludeId?: string | null; windowMs?: number },
): boolean {
  const now = Date.now();
  const windowMs = options?.windowMs ?? 60000;
  const excludeId = options?.excludeId ?? null;

  const cAmt = Number(candidate.amount || 0);
  const cDate = String(candidate.date || '').slice(0, 10);
  const cType = String(candidate.type || 'expense');
  const cCat = String(candidate.category || '').trim().toUpperCase();
  const cParty = String(candidate.party || '-').trim().toUpperCase();
  const cNote = String(candidate.note || '-').trim().toUpperCase();
  const cCode = String(candidate.code || '').trim().toUpperCase();

  return existing.some((tx) => {
    if (excludeId && tx.id === excludeId) return false;
    if (candidate.id && tx.id === candidate.id) return true;
    if (candidate.receiptNo && tx.receiptNo && tx.receiptNo === candidate.receiptNo) return true;
    if (candidate.fingerprint && tx.fingerprint && tx.fingerprint === candidate.fingerprint) {
      return true;
    }

    const sameCore =
      String(tx.date || '').slice(0, 10) === cDate &&
      String(tx.type || 'expense') === cType &&
      Number(tx.amount || 0) === cAmt &&
      String(tx.category || '').trim().toUpperCase() === cCat &&
      String(tx.party || '-').trim().toUpperCase() === cParty &&
      String(tx.note || '-').trim().toUpperCase() === cNote &&
      String(tx.code || '').trim().toUpperCase() === cCode;

    if (!sameCore) return false;
    if (!candidate._isManualSubmit) return true;

    const txTs = Number(String(tx.id || '').replace(/^tx-/, ''));
    if (!Number.isFinite(txTs) || txTs <= 0) return true;
    return now - txTs <= windowMs;
  });
}

export function filterTransactionsByPeriod(
  list: Transaction[],
  project: string,
  period: PeriodFilter,
  customRange?: CustomDateRange,
): Transaction[] {
  const today = new Date();
  today.setHours(23, 59, 59, 999);

  return list.filter((tx) => {
    if ((tx.project || 'PROYEK UTAMA') !== project) return false;
    if (period === 'all') return true;
    const txDateStr = String(tx.date || '').slice(0, 10);
    if (period === 'custom') {
      const start = customRange?.startDate?.trim() || '';
      const end = customRange?.endDate?.trim() || '';
      if (start && end && start > end) return false;
      if (!txDateStr) return !start && !end;
      if (start && txDateStr < start) return false;
      if (end && txDateStr > end) return false;
      return true;
    }
    const txDate = new Date(`${txDateStr}T00:00:00`);
    if (Number.isNaN(txDate.getTime())) return true;
    if (period === 'thisMonth') {
      return txDate.getMonth() === today.getMonth() && txDate.getFullYear() === today.getFullYear();
    }
    const diffDays = (today.getTime() - txDate.getTime()) / (1000 * 60 * 60 * 24);
    if (period === 'last30') return diffDays >= 0 && diffDays <= 30;
    if (period === 'last7') return diffDays >= 0 && diffDays <= 7;
    return true;
  });
}

export function getPeriodLabel(period: PeriodFilter, customRange?: CustomDateRange): string {
  switch (period) {
    case 'thisMonth':
      return 'Bulan Ini';
    case 'last30':
      return '30 Hari Terakhir';
    case 'last7':
      return '7 Hari Terakhir';
    case 'custom': {
      const start = customRange?.startDate?.trim() || '';
      const end = customRange?.endDate?.trim() || '';
      if (start && end) {
        return start === end ? start : `${start} s.d. ${end}`;
      }
      if (start) return `Mulai ${start}`;
      if (end) return `Sampai ${end}`;
      return 'Rentang Kustom';
    }
    default:
      return 'Semua Periode';
  }
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const cleanPhone = String(phone || '').replace(/[^0-9]/g, '');
  const encoded = encodeURIComponent(text);
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export async function exportElementToPdf(
  element: HTMLElement,
  filename: string,
  orientation: 'portrait' | 'landscape',
): Promise<boolean> {
  try {
    const html2pdfModule = await import('html2pdf.js');
    const html2pdf = html2pdfModule.default;
    const blob = await html2pdf()
      .set({
        margin: 10,
        filename,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
        jsPDF: { unit: 'mm', format: 'a4', orientation },
      })
      .from(element)
      .outputPdf('blob');

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return true;
  } catch {
    return false;
  }
}

export async function sendWebhookWA(config: WaConfig, tx: Transaction): Promise<void> {
  if (!config.webhook || !isSafeUrl(config.webhook)) return;
  const message = [
    `*KASPROYEK - ${tx.project}*`,
    `NO: ${tx.receiptNo}`,
    `TANGGAL: ${tx.date}`,
    `JENIS: ${tx.type === 'income' ? 'DANA MASUK' : 'PENGELUARAN'}`,
    `KATEGORI: ${tx.category}`,
    `NOMINAL: ${formatRp(tx.amount)}`,
    `PIHAK: ${tx.party}`,
    `KET: ${tx.note}`,
  ].join('\n');

  try {
    await fetch(config.webhook, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: config.phone, message, tx }),
    });
  } catch {
    // Silent best-effort webhook dispatch
  }
}
