import React from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-center overflow-y-auto bg-white px-4 py-6 md:items-center md:bg-slate-900/50 md:p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full md:max-w-sm md:rounded-2xl md:bg-white md:p-6 md:shadow-xl"
      >
        <h3 className="text-[22px] md:text-xl font-bold text-slate-900">{title}</h3>
        <p className="mt-2 text-[17px] md:text-base leading-relaxed text-slate-600">
          {description}
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2.5 md:flex-row md:gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl px-4 py-3 text-[17px] md:text-base font-semibold text-white disabled:opacity-50 ${
              destructive
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-[#00C896] hover:bg-[#00b386]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
