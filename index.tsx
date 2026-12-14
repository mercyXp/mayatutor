import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { LearnerProfileProvider } from './context/LearnerProfile';

try {
  const stored = localStorage.getItem('mayatutor.theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (stored === 'dark' || (!stored && prefersDark)) {
    document.documentElement.classList.add('dark');
  }
} catch {
  /* ignore */
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <LearnerProfileProvider>
      <App />
    </LearnerProfileProvider>
  </React.StrictMode>
);
