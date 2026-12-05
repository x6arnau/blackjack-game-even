// Entry: mounts the phone UI and side-effect-imports the glasses HUD, which never depends on
// React. Both read and write the single shared GameStore (src/app-store.ts).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { gameStore } from './app-store';
import './app.css';
import './glasses-main';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App store={gameStore} />
  </StrictMode>,
);
