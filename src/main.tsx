import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { TestScreen } from './editor/TestScreen';
import './editor/test-screen.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TestScreen />
  </StrictMode>,
);
