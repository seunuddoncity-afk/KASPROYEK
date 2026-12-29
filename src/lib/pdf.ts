import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Transaction } from '../types/kasproyek';
import { formatRp, getTodayIso, terbilang } from './format';

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function sanitizeFilePart(value: string): string {
  return String(value || 'PROYEK')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || 'PROYEK';
}

export async function downloadReceiptPdf(
  tx: Transaction,
  projectName: string,
  options?: { autoPrint?: boolean },
): Promise<boolean> {
  try {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 14;
    const boxX = margin;
    const boxY = margin;
    const boxW = pageWidth - margin * 2;
    const innerX = boxX + 8;
    const innerW = boxW - 16;

    // Header band inside box
    let y = boxY + 12;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(15, 23, 42); // slate-900
    doc.text('KUITANSI', innerX, y);

    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139); // slate-500
    doc.text(`PROYEK: ${String(projectName || '-').toUpperCase()}`, innerX, y + 6);

    // Right metadata block
    const rightX = boxX + boxW - 8;
    doc.setFont('courier', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`NO: ${String(tx.receiptNo || '-').toUpperCase()}`, rightX, y - 2, {
      align: 'right',
    });
    doc.setFont('courier', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(`TGL: ${String(tx.date || '-')}`, rightX, y + 3.5, { align: 'right' });
    if (tx.code) {
      doc.setFont('courier', 'bold');
      doc.setTextColor(180, 83, 9); // amber-700
      doc.text(`KODE: ${tx.code.toUpperCase()}`, rightX, y + 8.5, { align: 'right' });
    }

    y += 14;
    doc.setDrawColor(30, 41, 59); // slate-800
    doc.setLineWidth(0.7);
    doc.line(innerX, y, innerX + innerW, y);
    y += 10;

    // Detail rows
    const labelW = 42;
    const valueX = innerX + labelW;
    const valueW = innerW - labelW;

    const drawRow = (label: string, value: string, highlight = false) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(label, innerX, y + (highlight ? 5.2 : 0));

      if (highlight) {
        doc.setFont('helvetica', 'bolditalic');
        doc.setFontSize(9.5);
        const lines = doc.splitTextToSize(value.toUpperCase(), valueW - 8);
        const boxH = Math.max(9, lines.length * 5 + 4.5);
        doc.setFillColor(241, 245, 249); // slate-100
        doc.roundedRect(valueX, y - 0.5, valueW, boxH, 2, 2, 'F');
        doc.setTextColor(15, 23, 42);
        doc.text(lines, valueX + 4, y + 5.2);
        y += boxH + 6.5;
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42);
        const lines = doc.splitTextToSize(`: ${value.toUpperCase()}`, valueW);
        doc.text(lines, valueX, y);
        y += Math.max(6, lines.length * 5) + 4;
      }
    };

    drawRow('PIHAK TERKAIT', tx.party || '-');
    drawRow('UANG SEJUMLAH', `${terbilang(tx.amount)} RUPIAH`, true);
    drawRow('UNTUK KEPERLUAN', tx.note || '-');
    drawRow('KATEGORI', tx.category || '-');

    y += 4;
    doc.setDrawColor(203, 213, 225); // slate-300
    doc.setLineWidth(0.35);
    doc.line(innerX, y, innerX + innerW, y);
    y += 9;

    // Total badge (left)
    const badgeW = 76;
    const badgeH = 20;
    doc.setFillColor(15, 23, 42); // slate-900
    doc.roundedRect(innerX, y, badgeW, badgeH, 2.5, 2.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    const typeLabel = tx.type === 'income' ? 'DANA MASUK' : 'PENGELUARAN';
    doc.text(`JUMLAH (${typeLabel})`, innerX + 6, y + 6.5);

    doc.setFont('courier', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.text(formatRp(tx.amount).toUpperCase(), innerX + 6, y + 14.5);

    // Signature block (right)
    const sigW = 58;
    const sigX = innerX + innerW - sigW;
    const sigCenter = sigX + sigW / 2;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text('PENERIMA', sigCenter, y + 3, { align: 'center' });

    const lineY = y + 26;
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.4);
    doc.line(sigX, lineY, sigX + sigW, lineY);

    const partyName =
      tx.party && tx.party !== '-'
        ? `( ${tx.party.toUpperCase()} )`
        : '( .............................. )';
    const partyLines = doc.splitTextToSize(partyName, sigW + 8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(partyLines, sigCenter, lineY + 4.5, { align: 'center' });

    // Outer receipt frame
    const totalBoxH = lineY + 4.5 + partyLines.length * 4 + 8 - boxY;
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.8);
    doc.roundedRect(boxX, boxY, boxW, totalBoxH, 3.5, 3.5, 'S');

    // Subtle footer timestamp
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `KASPROYEK · Dicetak ${getTodayIso()}`,
      boxX + boxW / 2,
      boxY + totalBoxH + 6,
      { align: 'center' },
    );

    if (options?.autoPrint) {
      doc.autoPrint();
    }
    const filename = `KUITANSI_${sanitizeFilePart(projectName)}_${sanitizeFilePart(tx.receiptNo || getTodayIso())}.pdf`;
    const blob = doc.output('blob');
    triggerBlobDownload(blob, filename);
    return true;
  } catch (err) {
    console.error('Gagal membuat PDF kuitansi:', err);
    return false;
  }
}

export interface RecapPdfParams {
  projectName: string;
  periodLabel: string;
  transactions: Transaction[];
  filename: string;
  autoPrint?: boolean;
}

export async function downloadRecapPdf({
  projectName,
  periodLabel,
  transactions,
  filename,
  autoPrint = false,
}: RecapPdfParams): Promise<boolean> {
  try {
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const contentW = pageWidth - margin * 2;

    const sorted = [...transactions].sort((a, b) =>
      String(a.date || '').localeCompare(String(b.date || '')),
    );

    let totalIncome = 0;
    let totalExpense = 0;
    sorted.forEach((tx) => {
      if (tx.type === 'income') totalIncome += Number(tx.amount || 0);
      else totalExpense += Number(tx.amount || 0);
    });
    const balance = totalIncome - totalExpense;

    // Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    doc.text(`Rekap Kas — ${projectName}`, margin, 18);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(`Periode: ${periodLabel} · Dicetak ${getTodayIso()}`, margin, 24);

    doc.setFont('courier', 'normal');
    doc.setFontSize(9);
    doc.text(`${sorted.length} transaksi`, pageWidth - margin, 20, { align: 'right' });

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.4);
    doc.line(margin, 27.5, pageWidth - margin, 27.5);

    // 3-column KPI summary strip
    const kpiY = 32;
    const kpiH = 18;
    const colW = contentW / 3;

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, kpiY, contentW, kpiH, 2, 2, 'S');
    doc.line(margin + colW, kpiY, margin + colW, kpiY + kpiH);
    doc.line(margin + colW * 2, kpiY, margin + colW * 2, kpiY + kpiH);

    const kpis = [
      {
        label: 'Dana Masuk',
        value: formatRp(totalIncome),
        labelColor: [4, 120, 87] as [number, number, number],
        valueColor: [15, 23, 42] as [number, number, number],
      },
      {
        label: 'Pengeluaran',
        value: formatRp(totalExpense),
        labelColor: [190, 18, 60] as [number, number, number],
        valueColor: [15, 23, 42] as [number, number, number],
      },
      {
        label: 'Saldo Proyek',
        value: formatRp(balance),
        labelColor: [100, 116, 139] as [number, number, number],
        valueColor:
          balance < 0
            ? ([190, 18, 60] as [number, number, number])
            : ([15, 23, 42] as [number, number, number]),
      },
    ];

    kpis.forEach((item, idx) => {
      const x = margin + colW * idx + 5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...item.labelColor);
      doc.text(item.label, x, kpiY + 6.5);

      doc.setFont('courier', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(...item.valueColor);
      doc.text(item.value, x, kpiY + 13.5);
    });

    // Transactions table
    const tableBody =
      sorted.length === 0
        ? [['-', '-', '-', 'Belum ada transaksi pada periode ini', '-', '-']]
        : sorted.map((tx) => [
            tx.date || '-',
            tx.receiptNo || '-',
            tx.category || '-',
            tx.note || '-',
            tx.party || '-',
            `${tx.type === 'income' ? '+' : '-'} ${formatRp(tx.amount)}`,
          ]);

    autoTable(doc, {
      startY: kpiY + kpiH + 7,
      margin: { left: margin, right: margin, bottom: 16 },
      head: [['Tanggal', 'No. Kuitansi', 'Kategori', 'Keterangan', 'Pihak Terkait', 'Nominal']],
      body: tableBody,
      foot:
        sorted.length > 0
          ? [
              [
                { content: 'TOTAL BERSIH', colSpan: 5, styles: { halign: 'right' } },
                { content: formatRp(balance), styles: { halign: 'right' } },
              ],
            ]
          : undefined,
      styles: {
        font: 'helvetica',
        fontSize: 8.2,
        cellPadding: 3,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
        valign: 'top',
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: balance < 0 ? [190, 18, 60] : [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 8.5,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 24, font: 'courier' },
        1: { cellWidth: 34, font: 'courier', textColor: [100, 116, 139] },
        2: { cellWidth: 44, fontStyle: 'bold' },
        3: { cellWidth: 'auto' },
        4: { cellWidth: 42 },
        5: { cellWidth: 36, halign: 'right', font: 'courier', fontStyle: 'bold' },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.column.index === 5 && sorted.length > 0) {
          const tx = sorted[hookData.row.index];
          if (tx) {
            hookData.cell.styles.textColor =
              tx.type === 'income' ? [4, 120, 87] : [190, 18, 60];
          }
        }
      },
      didDrawPage: () => {
        const pageNum = doc.getNumberOfPages();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(148, 163, 184);
        doc.text('KASPROYEK — Keuangan Pekerjaan Proyek', margin, pageHeight - 8);
        doc.text(`Halaman ${pageNum}`, pageWidth - margin, pageHeight - 8, {
          align: 'right',
        });
      },
    });

    if (autoPrint) {
      doc.autoPrint();
    }
    const blob = doc.output('blob');
    triggerBlobDownload(blob, filename);
    return true;
  } catch (err) {
    console.error('Gagal membuat PDF rekap:', err);
    return false;
  }
}
