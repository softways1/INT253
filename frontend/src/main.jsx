import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

function readInitialProps() {
  const el = document.getElementById('app-props');
  if (!el) return {};
  try {
    return JSON.parse(el.textContent || '{}');
  } catch {
    return {};
  }
}

const initialProps = readInitialProps();
const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App initialProps={initialProps} />);
}
