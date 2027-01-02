import { useEffect, useState } from 'react';
import { getTodayISO } from './format';

/** La fecha de hoy, que avanza sola aunque la página quede abierta al cambiar el día, el mes o el año. */
export function useToday(): string {
  const [today, setToday] = useState(getTodayISO);
  useEffect(() => {
    const check = () => setToday(getTodayISO());
    const timer = window.setInterval(check, 30000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, []);
  return today;
}
