import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { ensureSeeded } from './lib/seedLoader';
import { loadLibrary } from './lib/library';
import { requestPersistence } from './lib/store';
import './fonts.css';
import './index.css';

ensureSeeded();
registerSW({ immediate: true });
void requestPersistence();
// warm up the opening library in the background (it is a separate chunk)
setTimeout(() => void loadLibrary(), 1500);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
