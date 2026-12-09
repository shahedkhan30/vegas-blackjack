import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import App from './App';
import './index.css';

// iOS Safari ignores user-scalable=no for pinch; block the gesture so the table never zooms.
document.addEventListener('gesturestart', (e) => e.preventDefault());

// Offline play (src/offline/serviceWorker.ts): only in the deployed build, never on the dev server.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
