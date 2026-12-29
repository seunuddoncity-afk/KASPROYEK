import type { TransactionType } from '../types/kasproyek';

export interface ScannedReceiptData {
  type: TransactionType;
  amount: number;
  category: string;
  date: string;
  party: string;
  code: string;
  note: string;
}

const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.85;
const MAX_UPLOAD_BYTES = 4.5 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Format gambar tidak dapat dimuat.'));
    img.src = src;
  });
}

export async function compressReceiptImage(
  file: File,
): Promise<{ imageBase64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; previewUrl: string }> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  const dataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(dataUrl);

  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) {
    throw new Error('Dimensi gambar tidak valid.');
  }

  let targetW = naturalW;
  let targetH = naturalH;
  if (Math.max(naturalW, naturalH) > MAX_DIMENSION) {
    const ratio = MAX_DIMENSION / Math.max(naturalW, naturalH);
    targetW = Math.max(1, Math.round(naturalW * ratio));
    targetH = Math.max(1, Math.round(naturalH * ratio));
  }

  // Always normalize to compressed JPEG when resizing or converting non-standard image types
  const keepOriginal =
    allowed.includes(file.type) &&
    targetW === naturalW &&
    targetH === naturalH &&
    file.size <= 1.2 * 1024 * 1024;

  let finalDataUrl = dataUrl;
  let mimeType: 'image/jpeg' | 'image/png' | 'image/webp' = 'image/jpeg';

  if (keepOriginal) {
    mimeType = file.type as 'image/jpeg' | 'image/png' | 'image/webp';
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Gagal memproses gambar di browser.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    finalDataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    mimeType = 'image/jpeg';
  }

  const base64Part = finalDataUrl.split(',')[1] || '';
  const estimatedBytes = Math.floor((base64Part.length * 3) / 4);
  if (!base64Part || estimatedBytes > MAX_UPLOAD_BYTES) {
    throw new Error('Ukuran gambar terlalu besar. Pilih foto dengan resolusi lebih kecil.');
  }

  return {
    imageBase64: base64Part,
    mimeType,
    previewUrl: finalDataUrl,
  };
}

export async function scanReceiptFile(
  file: File,
): Promise<{ data: ScannedReceiptData; previewUrl: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Pilih file gambar struk/nota (JPG, PNG, atau WebP).');
  }

  const { imageBase64, mimeType, previewUrl } = await compressReceiptImage(file);

  const response = await fetch('/api/scan-receipt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64, mimeType }),
  });

  const payload = (await response.json().catch(() => null)) as
    | { data?: ScannedReceiptData; error?: string }
    | null;

  if (!response.ok || !payload?.data) {
    throw new Error(
      payload?.error || 'Gagal membaca struk. Pastikan koneksi stabil lalu coba lagi.',
    );
  }

  return { data: payload.data, previewUrl };
}
