import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalFrameProps {
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  printable?: boolean;
  onClose: () => void;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export const ModalFrame: React.FC<ModalFrameProps> = ({
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  printable = false,
  onClose,
  headerActions,
  children,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 ${
        printable ? 'print:static print:bg-white print:p-0 print:block' : 'no-print'
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`bg-white rounded-xl border border-slate-200 shadow-2xl w-full ${maxWidthClass} max-h-[90vh] flex flex-col overflow-hidden ${
          printable ? 'print:max-w-none print:max-h-none print:border-0 print:shadow-none print:rounded-none print:overflow-visible' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-slate-50 border-b border-slate-200 shrink-0 no-print">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 truncate">{title}</h3>
            {subtitle && (
              <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className={`overflow-y-auto flex-1 ${printable ? 'print:overflow-visible' : ''}`}>
          {children}
        </div>
      </div>
    </div>
  );
};
