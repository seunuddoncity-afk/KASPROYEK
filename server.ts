import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_DECODED_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_INBOX_ITEMS = 100;
const IMAGE_FETCH_TIMEOUT_MS = 10_000;

const VALID_CATEGORIES = new Set([
  'TERMIN / DP PROYEK',
  'BON MATERIAL / TOKO BANGUNAN',
  'UPAH TUKANG',
  'SEWA ALAT BERAT',
  'BBM & MOBILISASI',
  'MAKAN & MINUM',
  'LAINNYA',
]);

const RECEIPT_SCHEMA = {
  type: 'object',
  properties: {
    type: {
      type: 'string',
      enum: ['income', 'expense'],
      description:
        'Gunakan "income" hanya jika bukti jelas menunjukkan uang masuk (termin/DP/pelunasan/transfer masuk). Selain itu gunakan "expense".',
    },
    amount: {
      type: 'integer',
      description:
        'Total nominal akhir yang dibayar dalam Rupiah (bilangan bulat tanpa titik/koma pemisah ribuan). 0 jika tidak terbaca.',
    },
    category: {
      type: 'string',
      enum: [
        'TERMIN / DP PROYEK',
        'BON MATERIAL / TOKO BANGUNAN',
        'UPAH TUKANG',
        'SEWA ALAT BERAT',
        'BBM & MOBILISASI',
        'MAKAN & MINUM',
        'LAINNYA',
      ],
      description: 'Kategori transaksi proyek yang paling sesuai.',
    },
    date: {
      type: 'string',
      description: 'Tanggal pada struk dalam format YYYY-MM-DD. String kosong jika tidak terbaca.',
    },
    party: {
      type: 'string',
      description: 'Nama toko, vendor, mandor, SPBU, atau pengirim/penerima. String kosong jika tidak terbaca.',
    },
    code: {
      type: 'string',
      description: 'Nomor nota/struk/referensi singkat (maks 24 karakter). String kosong jika tidak ada.',
    },
    note: {
      type: 'string',
      description: 'Ringkasan singkat barang/keperluan yang dibeli atau dibayar (huruf kapital).',
    },
  },
  required: ['type', 'amount', 'category', 'date', 'party', 'code', 'note'],
};

const SYSTEM_INSTRUCTION = `Anda adalah pembaca nota, struk, kuitansi, bon material toko bangunan, pesan teks WhatsApp, dan bukti transfer berbahasa Indonesia untuk aplikasi pembukuan kas proyek konstruksi (KASPROYEK).

Aturan ekstraksi:
- Baca foto/gambar maupun pesan teks secara teliti (termasuk tulisan tangan, struk kasir thermal, faktur toko bangunan, nota SPBU, tangkapan layar bukti transfer m-banking, atau catatan kiriman WhatsApp).
- "amount": ambil TOTAL AKHIR yang dibayarkan dalam Rupiah sebagai bilangan bulat murni (misal "Rp 1.250.000" -> 1250000, "1,4 jt" -> 1400000, "250rb" -> 250000). Jangan jumlahkan ulang dengan kembalian/PPN jika total sudah tertulis jelas.
- "type": "income" hanya bila jelas dana masuk (termin/DP/transfer masuk/penerimaan), selain itu "expense".
- "category": pilih SATU kategori paling tepat dari daftar yang disediakan.
- "date": ubah format tanggal Indonesia menjadi YYYY-MM-DD (misal "29 Des 2026" -> "2026-12-29"). Jika tidak ada tahun, gunakan tahun berjalan. Jika tidak terbaca, kembalikan "".
- "party": nama toko/vendor/bank/pihak terkait secara singkat dalam huruf kapital.
- "code": nomor nota/struk/invoice singkat jika terlihat, tanpa spasi panjang.
- "note": ringkasan barang/jasa yang dibayar secara ringkas dan jelas (maks ~120 karakter, huruf kapital).`;

interface ScannedReceiptPayload {
  type: 'income' | 'expense';
  amount: number;
  category: string;
  date: string;
  party: string;
  code: string;
  note: string;
}

interface WaInboxRecord {
  id: string;
  senderPhone: string;
  senderName: string;
  receivedAt: string;
  caption: string;
  source: 'webhook' | 'manual';
  parsed: ScannedReceiptPayload;
}

const waInbox: WaInboxRecord[] = [];

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen).toUpperCase();
}

function sanitizePhone(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value).replace(/[^0-9]/g, '').slice(0, 20);
}

function sanitizeDate(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return '';
  const parsed = new Date(`${trimmed}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return '';
  return trimmed;
}

function sanitizeReceiptResult(raw: unknown): ScannedReceiptPayload {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const type = obj.type === 'income' ? 'income' : 'expense';
  const numericAmount = Number(obj.amount);
  const amount =
    Number.isFinite(numericAmount) && numericAmount > 0
      ? Math.round(Math.min(numericAmount, 999_999_999_999))
      : 0;
  const rawCategory = sanitizeText(obj.category, 60);
  const category = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'LAINNYA';
  const date = sanitizeDate(obj.date);
  const party = sanitizeText(obj.party, 80);
  const code = sanitizeText(obj.code, 24);
  const note = sanitizeText(obj.note, 160);

  return { type, amount, category, date, party, code, note };
}

function estimateBase64Bytes(b64: string): number {
  const len = b64.length;
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((len * 3) / 4) - padding;
}

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrBlockedIp(lower.slice(7));
    }
    return false;
  }
  return true;
}

async function fetchSafeImageAsBase64(
  rawUrl: string,
): Promise<{ imageBase64: string; mimeType: string }> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    throw new Error('URL gambar tidak valid.');
  }
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    throw new Error('URL gambar harus menggunakan http atau https.');
  }
  const hostname = parsedUrl.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Host URL gambar tidak diizinkan.');
  }

  const resolved = await dns.lookup(hostname, { all: true });
  if (!resolved.length || resolved.some((entry) => isPrivateOrBlockedIp(entry.address))) {
    throw new Error('Alamat URL gambar mengarah ke jaringan lokal yang diblokir.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), IMAGE_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(parsedUrl.toString(), {
      method: 'GET',
      redirect: 'error',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error('Gagal mengunduh foto struk dari URL WhatsApp.');
    }
    const rawType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(rawType)) {
      throw new Error('Lampiran URL bukan gambar JPG, PNG, atau WebP.');
    }
    const declaredLen = Number(res.headers.get('content-length') || 0);
    if (declaredLen > MAX_DECODED_BYTES) {
      throw new Error('Ukuran gambar dari WhatsApp melebihi batas 5 MB.');
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_DECODED_BYTES) {
      throw new Error('Ukuran gambar dari WhatsApp tidak valid atau melebihi 5 MB.');
    }
    return { imageBase64: buffer.toString('base64'), mimeType: rawType };
  } finally {
    clearTimeout(timeout);
  }
}

function verifyWebhookSecret(req: express.Request): boolean {
  const configured = process.env.WA_WEBHOOK_SECRET?.trim();
  if (!configured) return true;
  const provided = String(req.headers['x-wa-webhook-secret'] || '').trim();
  if (!provided) return false;
  const a = Buffer.from(configured, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err || '');
  const upper = msg.toUpperCase();

  if (upper.includes('API_KEY_INVALID') || upper.includes('PERMISSION_DENIED') || upper.includes('403')) {
    return {
      status: 403,
      message: 'Kunci API Gemini belum aktif atau tidak valid. Periksa pengaturan di Settings > Secrets.',
    };
  }
  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
    return {
      status: 429,
      message: 'Batas kuota pemindaian struk sedang penuh. Coba lagi beberapa saat lagi.',
    };
  }
  return {
    status: 500,
    message: 'Gagal membaca struk. Pastikan foto atau teks cukup jelas lalu coba kembali.',
  };
}

async function extractReceiptWithGemini(input: {
  imageBase64?: string;
  mimeType?: string;
  caption?: string;
}): Promise<{ data?: ScannedReceiptPayload; error?: string; status?: number }> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      status: 503,
      error: 'Layanan pembaca struk belum terkonfigurasi. Periksa kunci API di Settings > Secrets.',
    };
  }

  const blocks: Array<
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];

  if (input.imageBase64 && input.mimeType) {
    blocks.push({
      type: 'image',
      mime_type: input.mimeType,
      data: input.imageBase64,
    });
  }

  const promptParts = [
    'Ekstrak data transaksi dari bukti struk/nota/kuitansi/pesan WhatsApp berikut sesuai skema JSON.',
  ];
  if (input.caption?.trim()) {
    promptParts.push(`Pesan/keterangan pengirim: "${input.caption.trim().slice(0, 600)}"`);
  }
  blocks.push({ type: 'text', text: promptParts.join('\n') });

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: SYSTEM_INSTRUCTION,
    input: blocks,
    generation_config: {
      thinking_level: 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: RECEIPT_SCHEMA,
    },
    store: false,
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    return {
      status: 422,
      error: 'Teks pada struk tidak terbaca. Coba kirim ulang foto atau keterangan lebih jelas.',
    };
  }

  const jsonText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    return { data: sanitizeReceiptResult(parsed) };
  } catch {
    return {
      status: 422,
      error: 'Hasil pembacaan struk tidak dapat diproses. Silakan coba kembali.',
    };
  }
}

async function startServer(): Promise<void> {
  const app = express();

  app.use(express.json({ limit: '8mb' }));

  app.post('/api/scan-receipt', async (req, res) => {
    try {
      const body = req.body as { imageBase64?: unknown; mimeType?: unknown } | undefined;
      const mimeType = typeof body?.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
      const rawBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';

      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        res.status(400).json({
          error: 'Format gambar tidak didukung. Gunakan foto JPG, PNG, atau WebP.',
        });
        return;
      }

      const cleanedBase64 = rawBase64.replace(/\s+/g, '');
      if (!cleanedBase64 || !/^[A-Za-z0-9+/=]+$/.test(cleanedBase64)) {
        res.status(400).json({ error: 'Data gambar tidak valid.' });
        return;
      }

      if (estimateBase64Bytes(cleanedBase64) > MAX_DECODED_BYTES) {
        res.status(413).json({
          error: 'Ukuran foto terlalu besar. Maksimal 5 MB setelah kompresi.',
        });
        return;
      }

      const result = await extractReceiptWithGemini({
        imageBase64: cleanedBase64,
        mimeType,
      });
      if (!result.data) {
        res.status(result.status || 422).json({ error: result.error });
        return;
      }
      res.json({ data: result.data });
    } catch (err) {
      console.error('scan-receipt error:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Incoming WhatsApp receipt inbox endpoints
  app.get('/api/wa-incoming', (_req, res) => {
    res.json({ items: waInbox });
  });

  app.post('/api/wa-incoming', async (req, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const isManual = body.source === 'manual';

      // Verify webhook secret on external webhook calls when configured
      if (!isManual && !verifyWebhookSecret(req)) {
        res.status(401).json({ error: 'Webhook secret tidak valid.' });
        return;
      }

      // Support standard payload + common Indonesian WA gateway keys (Fonnte/Wablas/n8n)
      const senderPhone = sanitizePhone(
        body.senderPhone ?? body.sender ?? body.from ?? body.phone ?? body.pengirim,
      );
      const senderName = String(
        body.senderName ?? body.name ?? body.pushName ?? '',
      )
        .trim()
        .slice(0, 60);
      const caption = String(
        body.caption ?? body.message ?? body.text ?? body.pesan ?? '',
      )
        .trim()
        .slice(0, 600);
      const imageUrl = typeof (body.imageUrl ?? body.url ?? body.mediaUrl) === 'string'
        ? String(body.imageUrl ?? body.url ?? body.mediaUrl).trim()
        : '';
      const rawBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';

      let imageBase64: string | undefined;
      let mimeType: string | undefined;

      if (rawBase64) {
        if (!ALLOWED_MIME_TYPES.has(rawMime)) {
          res.status(400).json({ error: 'Format gambar tidak didukung (JPG, PNG, WebP).' });
          return;
        }
        const cleaned = rawBase64.replace(/\s+/g, '');
        if (!/^[A-Za-z0-9+/=]+$/.test(cleaned) || estimateBase64Bytes(cleaned) > MAX_DECODED_BYTES) {
          res.status(400).json({ error: 'Data gambar tidak valid atau melebihi 5 MB.' });
          return;
        }
        imageBase64 = cleaned;
        mimeType = rawMime;
      } else if (imageUrl) {
        try {
          const downloaded = await fetchSafeImageAsBase64(imageUrl);
          imageBase64 = downloaded.imageBase64;
          mimeType = downloaded.mimeType;
        } catch (fetchErr) {
          res.status(400).json({
            error: fetchErr instanceof Error ? fetchErr.message : 'Gagal mengambil gambar dari URL.',
          });
          return;
        }
      }

      if (!imageBase64 && !caption) {
        res.status(400).json({
          error: 'Sertakan foto struk atau teks rincian kiriman WhatsApp.',
        });
        return;
      }

      const result = await extractReceiptWithGemini({
        imageBase64,
        mimeType,
        caption,
      });

      if (!result.data) {
        res.status(result.status || 422).json({ error: result.error });
        return;
      }

      const record: WaInboxRecord = {
        id: `wa-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        senderPhone: senderPhone || '-',
        senderName: senderName || (senderPhone ? `WA ${senderPhone}` : 'Pengirim WhatsApp'),
        receivedAt: new Date().toISOString(),
        caption,
        source: isManual ? 'manual' : 'webhook',
        parsed: result.data,
      };

      waInbox.unshift(record);
      if (waInbox.length > MAX_INBOX_ITEMS) {
        waInbox.length = MAX_INBOX_ITEMS;
      }

      res.status(201).json({ item: record });
    } catch (err) {
      console.error('wa-incoming error:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/wa-incoming/:id/dismiss', (req, res) => {
    const targetId = String(req.params.id || '').trim();
    const idx = waInbox.findIndex((item) => item.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Item tidak ditemukan.' });
      return;
    }
    waInbox.splice(idx, 1);
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((req, res, next) => {
        if (req.method === 'GET' && !req.path.startsWith('/api/')) {
          res.sendFile(path.join(distDir, 'index.html'));
          return;
        }
        next();
      });
    }
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KASPROYEK server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
