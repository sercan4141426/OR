import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD && import.meta.env.MODE !== 'artifact') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW registration failed', e));
  });
}

// Warm the HTTP/SW cache for the exercise screen while the patient is on the home page:
// the 3D reference avatar chunk and the pose runtime (no model initialisation here).
if (typeof window !== 'undefined' && import.meta.env.MODE !== 'artifact') {
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1500));
  ric(() => {
    void import('./ui/reference/Avatar3D').catch(() => {});
  }, { timeout: 3000 });
}
