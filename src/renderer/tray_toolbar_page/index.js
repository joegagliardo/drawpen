import React from 'react';
import { createRoot } from 'react-dom/client';
import TrayToolbar from './components/TrayToolbar';

console.log('[REBELDRAW]: Tray toolbar page loading...');

const root = createRoot(document.getElementById('root'));

window.electronAPI.invokeGetState().then((initialState) => {
  root.render(<TrayToolbar initialState={initialState} />);
});
