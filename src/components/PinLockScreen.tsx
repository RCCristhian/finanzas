import React, { useState } from 'react';
import { Delete, ShieldCheck } from 'lucide-react';

interface PinLockScreenProps {
  expectedPin: string;
  userName: string;
  onUnlock: () => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  expectedPin,
  userName,
  onUnlock,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  const handleDigit = (digit: string) => {
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError(false);

    if (next.length === 4) {
      if (next === expectedPin) {
        onUnlock();
      } else {
        setError(true);
        window.setTimeout(() => {
          setPin('');
          setError(false);
        }, 550);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-6">
      <div className="rb-bg" />
      <div className="rb-glass relative z-10 w-full max-w-xs rounded-[30px] p-7 flex flex-col items-center">
        <div className="rb-seal mb-4">
          財<br />務
        </div>
        <h1 className="text-xl font-extrabold tracking-tight">FINANZAS</h1>
        <p className="text-xs mt-1 mb-6" style={{ color: 'var(--ink3)' }}>
          Ingresa tu PIN, {userName}
        </p>

        <div className="flex gap-4 mb-3">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="w-3.5 h-3.5 rounded-full transition-all duration-150"
              style={{
                background: error
                  ? 'var(--bad)'
                  : idx < pin.length
                    ? 'var(--hanko-hi)'
                    : 'var(--glass2)',
                border: '1px solid var(--edge)',
                transform: idx < pin.length ? 'scale(1.15)' : 'scale(1)',
              }}
            />
          ))}
        </div>
        <p className="h-5 text-xs mb-5" style={{ color: 'var(--bad)' }}>
          {error ? 'PIN incorrecto' : ''}
        </p>

        <div className="grid grid-cols-3 gap-2.5 w-full">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              onClick={() => handleDigit(d)}
              className="h-13 rounded-2xl text-lg font-bold transition-all active:scale-95"
              style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
            >
              {d}
            </button>
          ))}
          <div className="h-13 flex items-center justify-center" style={{ color: 'var(--ink3)' }}>
            <ShieldCheck className="w-5 h-5" />
          </div>
          <button
            onClick={() => handleDigit('0')}
            className="h-13 rounded-2xl text-lg font-bold transition-all active:scale-95"
            style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
          >
            0
          </button>
          <button
            onClick={() => {
              setPin((p) => p.slice(0, -1));
              setError(false);
            }}
            className="h-13 rounded-2xl flex items-center justify-center transition-all active:scale-95"
            style={{ background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ink2)' }}
            aria-label="Borrar"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
