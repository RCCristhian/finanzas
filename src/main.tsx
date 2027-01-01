import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { acceso, openGate } from './services/acceso';
import './index.css';

// Register lightweight service worker for PWA / mobile install
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore SW registration failure
    });
  });
}

const root = ReactDOM.createRoot(document.getElementById('root')!);

openGate().then(
  () => {
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
    window.setTimeout(() => acceso?.offerFace(), 1200);
  },
  () => {
    root.render(
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-8 text-center">
        <p className="text-sm">No se pudo abrir Finanzas. Revisa tu conexión.</p>
        <button className="rb-btn h-11 px-6" onClick={() => window.location.reload()}>
          Reintentar
        </button>
      </div>
    );
  }
);
