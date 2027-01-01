import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 modal-safe"
      style={{ background: 'rgba(8, 9, 7, 0.62)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <div
        className={`rb-glass relative w-full ${maxWidth} max-h-[92vh] overflow-y-auto rb-scroll rounded-t-[28px] sm:rounded-[28px]`}
        style={{ background: 'var(--glass-strong)' }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="sticky top-0 z-10 flex items-start justify-between gap-3 px-6 py-4"
          style={{
            borderBottom: '1px solid var(--line)',
            background: 'var(--glass-strong)',
            backdropFilter: 'blur(18px)',
          }}
        >
          <div>
            <h3 className="text-lg font-bold tracking-tight" style={{ color: 'var(--ink)' }}>
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs mt-0.5" style={{ color: 'var(--ink3)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center transition-colors shrink-0"
            style={{ background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ink2)' }}
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
};
