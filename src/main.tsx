import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './editor/App';
import { confirmCloseWindow } from './editor/actions';
import { installDesktop } from './editor/host/desktop';
import './editor/editor.css';

installDesktop(() => void confirmCloseWindow());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
