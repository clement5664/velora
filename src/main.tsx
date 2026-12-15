import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { App } from './App';
import { LockGate } from './components/Lock';
import { setupPwa } from './lib/pwa';
import { STORAGE_KEY, useBank } from './store/bank';
import './index.css';

// Persist the demo data on first launch so it stays identical across reloads.
try {
  if (!localStorage.getItem(STORAGE_KEY)) useBank.setState({});
} catch {
  // Storage unavailable (private mode, sandboxed frame): the simulation still runs in memory.
}

// Keep several open tabs in sync with the persisted simulation.
window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY) void useBank.persist.rehydrate();
});

void setupPwa();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <LockGate>
        <App />
      </LockGate>
    </HashRouter>
  </StrictMode>,
);
