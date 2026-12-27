console.log('[REBELDRAW]: Tray toolbar page preloading...');

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Renderer -> Main
  invokeGetState: () => ipcRenderer.invoke('get_tray_toolbar_state'),
  invokeSelectTool: (tool) => ipcRenderer.invoke('tray_select_tool', tool),
  invokeSelectColor: (colorIndex) => ipcRenderer.invoke('tray_select_color', colorIndex),
  invokeSetCustomColor: (colorName, hexColor) => ipcRenderer.invoke('set_custom_color', colorName, hexColor),
  invokeSelectWidth: (widthIndex) => ipcRenderer.invoke('tray_select_width', widthIndex),
  invokeSetDrawMode: (enabled) => ipcRenderer.invoke('tray_set_draw_mode', enabled),
  invokeToggleWhiteboard: () => ipcRenderer.invoke('tray_toggle_whiteboard'),
  invokeClearDesk: () => ipcRenderer.invoke('tray_clear_desk'),
  invokeMakeScreenshot: () => ipcRenderer.invoke('tray_make_screenshot'),
  invokeOpenSettings: () => ipcRenderer.invoke('tray_open_settings'),
  invokeOpenAbout: () => ipcRenderer.invoke('tray_open_about'),
  invokeResetApp: () => ipcRenderer.invoke('tray_reset_app'),
  invokeQuitApp: () => ipcRenderer.invoke('tray_quit_app'),
  invokeHidePopover: () => ipcRenderer.invoke('tray_hide_popover'),
  invokeResizePopover: (size) => ipcRenderer.invoke('tray_resize_popover', size),

  // Main -> Renderer
  onSyncState: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('sync_toolbar_state', handler);
    return () => ipcRenderer.removeListener('sync_toolbar_state', handler);
  },
  onUpdateLayout: (callback) => {
    const handler = (_event, layout) => callback(layout);
    ipcRenderer.on('update_popover_layout', handler);
    return () => ipcRenderer.removeListener('update_popover_layout', handler);
  },
});
