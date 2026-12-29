import React from 'react';
import { formatRp } from '../lib/format';

interface KpiStripProps {
  income: number;
  expense: number;
  incomeCount: number;
  expenseCount: number;
  totalCount: number;
}

export const KpiStrip: React.FC<KpiStripProps> = ({
  income,
  expense,
  incomeCount,
  expenseCount,
  totalCount,
}) => {
  const balance = income - expense;
  const statusLabel =
    totalCount === 0 ? 'Belum ada transaksi' : balance >= 0 ? 'Surplus' : 'Defisit';
  const statusClass =
    totalCount === 0
      ? 'text-slate-500'
      : balance >= 0
        ? 'text-emerald-700'
        : 'text-rose-700';

  return (
    <section
      aria-label="Ringkasan keuangan proyek"
      className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-xl overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
    >
      <div className="p-5">
        <div className="text-xs font-semibold text-slate-500">Saldo Proyek</div>
        <div
          className={`mt-1.5 font-mono text-xl sm:text-2xl font-bold tabular-nums tracking-tight ${
            balance < 0 ? 'text-rose-700' : 'text-slate-900'
          }`}
        >
          {formatRp(balance)}
        </div>
        <div className={`mt-1 text-xs font-medium ${statusClass}`}>
          {statusLabel}
          {totalCount > 0 ? ` · ${totalCount} transaksi` : ''}
        </div>
      </div>

      <div className="p-5">
        <div className="text-xs font-semibold text-emerald-700">Dana Masuk</div>
        <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold tabular-nums tracking-tight text-slate-900">
          {formatRp(income)}
        </div>
        <div className="mt-1 text-xs font-medium text-slate-500">
          {incomeCount} transaksi masuk
        </div>
      </div>

      <div className="p-5">
        <div className="text-xs font-semibold text-rose-700">Pengeluaran</div>
        <div className="mt-1.5 font-mono text-xl sm:text-2xl font-bold tabular-nums tracking-tight text-slate-900">
          {formatRp(expense)}
        </div>
        <div className="mt-1 text-xs font-medium text-slate-500">
          {expenseCount} transaksi keluar
        </div>
      </div>
    </section>
  );
};
