import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initPWAUpdate } from './pwaUpdate.ts';

initPWAUpdate();

createRoot(document.getElementById('root')!).render(<App />);
