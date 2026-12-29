export interface SmartPrintOptions {
  orientation: 'portrait' | 'landscape';
  onFallback: () => Promise<boolean>;
  onResult: (msg: string, isError?: boolean) => void;
}

function setPrintOrientation(orientation: 'portrait' | 'landscape'): () => void {
  const styleId = 'kasproyek-print-page-style';
  const existing = document.getElementById(styleId);
  if (existing) existing.remove();

  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = `@media print { @page { size: A4 ${orientation}; margin: ${
    orientation === 'landscape' ? '10mm' : '12mm'
  }; } }`;
  document.head.appendChild(style);

  return () => {
    const el = document.getElementById(styleId);
    if (el) el.remove();
  };
}

/**
 * Triggers native browser printing with the requested A4 orientation.
 * Inside sandboxed preview iframes or browsers that silently suppress
 * window.print(), automatically falls back to downloading a ready-to-print PDF.
 */
export async function smartPrint({
  orientation,
  onFallback,
  onResult,
}: SmartPrintOptions): Promise<void> {
  const cleanupOrientation = setPrintOrientation(orientation);
  let printStarted = false;
  let handled = false;

  const isInIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  const handleBeforePrint = () => {
    printStarted = true;
  };

  const handleAfterPrint = () => {
    window.removeEventListener('beforeprint', handleBeforePrint);
    window.removeEventListener('afterprint', handleAfterPrint);
    cleanupOrientation();
  };

  window.addEventListener('beforeprint', handleBeforePrint);
  window.addEventListener('afterprint', handleAfterPrint);

  const runFallback = async () => {
    if (handled) return;
    handled = true;
    window.removeEventListener('beforeprint', handleBeforePrint);
    window.removeEventListener('afterprint', handleAfterPrint);
    cleanupOrientation();

    const ok = await onFallback();
    if (ok) {
      onResult(
        'Cetak langsung dibatasi di jendela pratinjau — file PDF siap cetak otomatis diunduh.',
      );
    } else {
      onResult('Gagal menyiapkan dokumen cetak. Silakan gunakan tombol PDF.', true);
    }
  };

  // Many sandboxed iframes ignore window.print() completely with no error.
  if (isInIframe) {
    try {
      window.print();
    } catch {
      await runFallback();
      return;
    }
    window.setTimeout(() => {
      if (!printStarted) {
        void runFallback();
      }
    }, 550);
    return;
  }

  try {
    window.print();
    // Safety fallback for mobile WebViews that silently drop window.print()
    window.setTimeout(() => {
      if (!printStarted && !document.hidden) {
        void runFallback();
      }
    }, 900);
  } catch {
    await runFallback();
  }
}
