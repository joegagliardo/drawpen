console.log('[REBELDRAW]: Main page preloading...');

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Renderer -> Main
  invokeCloseApp: () => ipcRenderer.invoke('close_app'),
  invokePointerMode: () => ipcRenderer.invoke('toggle_draw_or_pointer_window'),
  invokeToggleToolbar: () => ipcRenderer.invoke('toggle_toolbar'),
  invokeOpenSettings: () => ipcRenderer.invoke('open_settings'),
  invokeMakeScreenshot: () => ipcRenderer.invoke('make_screenshot'),
  invokeOpenNotification: (info) => ipcRenderer.invoke('open_notification', info),
  invokeGetSettings: () => ipcRenderer.invoke('get_settings'),
  invokeSetSettings: (settings) => ipcRenderer.invoke('set_settings', settings),
  invokeSyncToolbarState: (state) => ipcRenderer.invoke('sync_toolbar_state', state),

  // Main -> Renderer
  onResetScreen: (callback) => ipcRenderer.on('reset_screen', callback),
  onRefreshSettings: (callback) => ipcRenderer.on('refresh_settings', callback),
  onApplyToolbarState: (callback) => ipcRenderer.on('apply_toolbar_state', callback),
  onShowNotification: (callback) => ipcRenderer.on('show_notification', callback),
});
