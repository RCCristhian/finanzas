import React, { useState } from 'react';
import { Lock, Delete, ShieldCheck } from 'lucide-react';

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

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    setError(false);
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-slate-950 text-white px-6">
      <div className="w-full max-w-xs flex flex-col items-center">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mb-4">
          <Lock className="w-8 h-8 text-emerald-400" />
        </div>
        <h1 className="text-xl font-bold tracking-tight">Control Finanzas</h1>
        <p className="text-sm text-slate-400 mt-1 mb-6">
          Ingresa tu PIN para acceder, {userName}
        </p>

        <div className="flex gap-4 mb-3">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`w-4 h-4 rounded-full transition-all duration-150 ${
                error
                  ? 'bg-rose-500 scale-110'
                  : idx < pin.length
                    ? 'bg-emerald-400 scale-110'
                    : 'bg-slate-800 border border-slate-700'
              }`}
            />
          ))}
        </div>
        <p className="h-5 text-xs text-rose-400 mb-6">
          {error ? 'PIN incorrecto, intenta de nuevo' : ''}
        </p>

        <div className="grid grid-cols-3 gap-3 w-full">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              onClick={() => handleDigit(d)}
              className="h-14 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-95 border border-slate-800 text-xl font-semibold transition-all"
            >
              {d}
            </button>
          ))}
          <div className="h-14 flex items-center justify-center text-slate-600">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <button
            onClick={() => handleDigit('0')}
            className="h-14 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-95 border border-slate-800 text-xl font-semibold transition-all"
          >
            0
          </button>
          <button
            onClick={handleBackspace}
            className="h-14 rounded-2xl bg-slate-900/60 hover:bg-slate-800 active:scale-95 border border-slate-800 flex items-center justify-center text-slate-300 transition-all"
            aria-label="Borrar"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
