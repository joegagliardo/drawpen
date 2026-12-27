import { app, Tray, Menu, BrowserWindow, screen, globalShortcut, shell, ipcMain, nativeTheme, systemPreferences, desktopCapturer, dialog } from 'electron';
import { updateElectronApp } from 'update-electron-app';
import Store from 'electron-store';
import { randomUUID } from 'crypto';
import { PostHog } from 'posthog-node'
import fs from 'fs';
import path from 'path';
import os from 'os';
import electronSquirrelStartup from 'electron-squirrel-startup';

if (electronSquirrelStartup) {
  app.quit();
}

const isDevelopment = process.env.NODE_ENV === 'development'

const isMac = process.platform === 'darwin'
const isLinux = process.platform === 'linux'
const isWin = process.platform === 'win32'

const KEY_SHOW_HIDE_APP = 'CmdOrCtrl+Shift+D'
const KEY_SHOW_HIDE_TOOLBAR = 'CmdOrCtrl+Shift+M'
const KEY_SHOW_HIDE_WHITEBOARD = 'CmdOrCtrl+Shift+W'
const KEY_SWAP_COLORS = 'CmdOrCtrl+Shift+C'
const KEY_CLEAR_DESK = 'CmdOrCtrl+Shift+K'
const KEY_TOOL_PEN = 'CmdOrCtrl+Shift+P'
const KEY_TOOL_HIGHLIGHTER = 'CmdOrCtrl+Shift+H'
const KEY_TOOL_LASER = 'CmdOrCtrl+Shift+L'
const KEY_TOOL_TEXT = 'CmdOrCtrl+Shift+T'
const KEY_SETTINGS = 'CmdOrCtrl+,'
const KEY_MAKE_SCREENSHOT = 'CmdOrCtrl+Shift+S'
const KEY_Q = 'CmdOrCtrl+Q'
const KEY_NULL = '[NULL]'

const TRAY_TOOLBAR_DEFAULT_WIDTH = 284
const TRAY_TOOLBAR_DEFAULT_HEIGHT = 360
const TRAY_POPOVER_MARGIN = 1

let lastShortcutTime = 0;
const throttleDelay = 250;

const schema = {
  user_id: {
    type: 'string',
    default: randomUUID()
  },
  show_whiteboard: {
    type: 'boolean',
    default: false
  },
  whiteboard_color: {
    type: 'string',
    default: 'white'
  },
  whiteboard_size_percent: {
    type: 'number',
    default: 80
  },
  show_tool_bar: {
    type: 'boolean',
    default: true
  },
  disable_toolbar_in_pointer_mode: {
    type: 'boolean',
    default: false
  },
  tool_bar_x: {
    type: 'number',
    default: 5
  },
  tool_bar_y: {
    type: 'number',
    default: 5
  },
  tool_bar_active_tool: {
    type: 'string',
    default: 'pen'
  },
  tool_bar_active_color_index: {
    type: 'number',
    default: 3
  },
  tool_bar_active_weight_index: {
    type: 'number',
    default: 1
  },
  tool_bar_default_brush: {
    type: 'string',
    default: 'pen'
  },
  tool_bar_default_figure: {
    type: 'string',
    default: 'arrow'
  },
  tool_bar_collapsed: {
    type: 'boolean',
    default: false
  },
  active_monitor_id: { // show on what monitor we renderED draw window last time
    type: 'number',
  },
  show_drawing_border: {
    type: 'boolean',
    default: true
  },
  show_cute_cursor: {
    type: 'boolean',
    default: true
  },
  app_icon_color: {
    type: 'string',
    default: 'default'
  },
  launch_on_login: {
    type: 'boolean',
    default: false
  },
  key_binding_show_hide_app: {
    type: 'string',
    default: KEY_SHOW_HIDE_APP
  },
  key_binding_show_hide_toolbar: {
    type: 'string',
    default: KEY_SHOW_HIDE_TOOLBAR
  },
  key_binding_show_hide_whiteboard: {
    type: 'string',
    default: KEY_SHOW_HIDE_WHITEBOARD
  },
  key_binding_swap_colors: {
    type: 'string',
    default: KEY_SWAP_COLORS
  },
  key_binding_clear_desk: {
    type: 'string',
    default: KEY_CLEAR_DESK
  },
  key_binding_tool_pen: {
    type: 'string',
    default: KEY_TOOL_PEN
  },
  key_binding_tool_highlighter: {
    type: 'string',
    default: KEY_TOOL_HIGHLIGHTER
  },
  key_binding_tool_laser: {
    type: 'string',
    default: KEY_TOOL_LASER
  },
  key_binding_tool_text: {
    type: 'string',
    default: KEY_TOOL_TEXT
  },
  shortcuts_migrated_v4: {
    type: 'boolean',
    default: false
  },
  fade_disappear_after_ms: {
    type: 'number',
    default: 1500
  },
  fade_out_duration_time_ms: {
    type: 'number',
    default: 1000
  },
  laser_time: {
    type: 'number',
    default: 2000
  },
  swap_colors_indexes: {
    type: 'array',
    default: [3, 1]
  },
  custom_colors: {
    type: 'object',
    default: {}
  },
  starts_hidden: {
    type: 'boolean',
    default: false
  },
  drawing_monitor: {
    type: 'object',
    default: {
      mode: 'auto', // auto | fixed
      display_id: null,
      label: null,
    }
  },
  auto_delete: {
    type: 'boolean',
    default: true
  },
  tool_bar_direction: {
    type: 'string',
    enum: ['up', 'down', 'left', 'right'],
    default: 'down'
  },
  show_whiteboard_dots: {
    type: 'boolean',
    default: true
  },
  ai_handwriting_recognition: {
    type: 'boolean',
    default: false
  },
  screenshot_save_path: {
    type: 'string',
    default: ''
  },
};

// rawLog('[STORE PATH]:', app.getPath('userData') + '/config.json');
const store = new Store({
  schema
});

if (!store.get('shortcuts_migrated_v4')) {
  if (store.get('key_binding_show_hide_app') === 'CmdOrCtrl+Shift+A') {
    store.set('key_binding_show_hide_app', KEY_SHOW_HIDE_APP);
  }
  if (['CmdOrCtrl+T', 'CmdOrCtrl+Shift+T'].includes(store.get('key_binding_show_hide_toolbar'))) {
    store.set('key_binding_show_hide_toolbar', KEY_SHOW_HIDE_TOOLBAR);
  }
  if (store.get('key_binding_show_hide_whiteboard') === 'CmdOrCtrl+E') {
    store.set('key_binding_show_hide_whiteboard', KEY_SHOW_HIDE_WHITEBOARD);
  }
  if (store.get('key_binding_swap_colors') === 'CmdOrCtrl+Shift+X') {
    store.set('key_binding_swap_colors', KEY_SWAP_COLORS);
  }
  if (store.get('key_binding_clear_desk') === 'CmdOrCtrl+K') {
    store.set('key_binding_clear_desk', KEY_CLEAR_DESK);
  }
  store.set('shortcuts_migrated_v4', true);
}

store.onDidChange('show_whiteboard', () => {
  broadcastToolbarStateToTray()
})

if (isDevelopment) {
  rawLog('Initial store: ', store.store)

  store.onDidAnyChange((newStore, _oldStore) => {
    rawLog('Updated store: ', newStore)
  })
}

let tray
let mainWindow
let trayToolbarWindow
let aboutWindow
let settingsWindow

let isQuitting = false
let isResetDialogOpen = false
let startAsHidden = false
let drawingMode = false
let activeToolState = store.get('tool_bar_active_tool')

let lastTrayBounds = null
let lastTrayPopoverBlurAt = 0
let ignoreTrayPopoverBlur = false
let ignoreTrayPopoverBlurTimeout = null
let trayPopoverSize = {
  width: TRAY_TOOLBAR_DEFAULT_WIDTH,
  height: TRAY_TOOLBAR_DEFAULT_HEIGHT,
}

const iconSrc = {
  WHITE: path.resolve(__dirname, '../renderer/assets/trayIconWhite.png'),
  BLACK: path.resolve(__dirname, '../renderer/assets/trayIconBlack.png'),
  DARWIN_TEMPLATE: path.resolve(__dirname, '../renderer/assets/trayIconTemplate@2x.png'),
}

function getTrayIconPath() {
  if (isMac) return iconSrc.DARWIN_TEMPLATE

  const appIconColor = store.get('app_icon_color')

  if (appIconColor === 'white') return iconSrc.WHITE
  if (appIconColor === 'black') return iconSrc.BLACK

  if (isWin && nativeTheme.shouldUseDarkColors) return iconSrc.WHITE
  if (isWin) return iconSrc.BLACK

  if (isLinux) return iconSrc.WHITE

  return iconSrc.BLACK
}

function buildContextMenu() {
  const show_whiteboard = store.get('show_whiteboard')
  const isTrayPopoverVisible = !!(trayToolbarWindow && trayToolbarWindow.isVisible())

  const key_show_hide_app = store.get('key_binding_show_hide_app')
  const key_show_hide_toolbar = store.get('key_binding_show_hide_toolbar')
  const key_show_hide_whiteboard = store.get('key_binding_show_hide_whiteboard')
  const key_clear_desk = store.get('key_binding_clear_desk')

  const accelForTray = (accel) => {
    if (!accel) return undefined;
    if (accel === KEY_NULL) return undefined;

    if (isLinux) return undefined; // Disable tray menu accelerators on Linux

    return accel
  };

  const withAccelHint = (label, accel) => {
    if (!accel) return label;
    if (accel === KEY_NULL) return label;

    if (isLinux) {
      return `${label} (${normalizeAcceleratorForUI(accel)})`;
    }

    return label;
  }

  return Menu.buildFromTemplate([
    {
      label: withAccelHint((drawingMode ? 'Enable Pointer Mode' : 'Enable Draw Mode'), key_show_hide_app),
      accelerator: accelForTray(key_show_hide_app),
      click: toggleDrawOrPointerMode
    },
    {
      label: withAccelHint((isTrayPopoverVisible ? 'Hide Toolset' : 'Show Toolset'), key_show_hide_toolbar),
      accelerator: accelForTray(key_show_hide_toolbar),
      click: () => toggleTrayToolbar()
    },
    {
      label: withAccelHint((show_whiteboard ? 'Hide Whiteboard' : 'Show Whiteboard'), key_show_hide_whiteboard),
      accelerator: accelForTray(key_show_hide_whiteboard),
      click: toggleWhiteboard
    },
    {
      label: withAccelHint('Clear desk', key_clear_desk),
      accelerator: accelForTray(key_clear_desk),
      click: resetScreen
    },
    { type: 'separator' },
    {
      label: 'Reset to original',
      click: resetApp
    },
    {
      label: withAccelHint('Settings', KEY_SETTINGS),
      accelerator: accelForTray(KEY_SETTINGS),
      click: showSettingsWindow
    },
    { type: 'separator' },
    {
      label: 'Capture Screen (Beta)',
      accelerator: accelForTray(KEY_MAKE_SCREENSHOT),
      click: makeScreenshot
    },
    { type: 'separator' },
    {
      label: 'About RebelDraw',
      click: showAboutWindow
    },
    {
      label: withAccelHint('Quit', KEY_Q),
      accelerator: accelForTray(KEY_Q),
      click: quitApp
    }
  ]);
}

function registerTrayActions() {
  nativeTheme.on('updated', () => {
    if (!tray) return;

    tray.setImage(getTrayIconPath())
  })

  tray.setToolTip('RebelDraw')

  tray.on('click', (_event, bounds) => {
    toggleTrayToolbar(bounds)
  })

  tray.on('right-click', () => {
    hideTrayToolbar()
    tray.popUpContextMenu(buildContextMenu())
  })
}

function createMainWindow() {
  const currentDisplay = getLockedMonitor() || getActiveMonitor() || getUnderCursorMonitor()

  if (store.get('active_monitor_id') !== currentDisplay.id) {
    store.set('active_monitor_id', currentDisplay.id)
  }

  let { x: displayX, y: displayY, width: displayWidth, height: displayHeight } = currentDisplay.workArea

  let isResizable = false
  let hasDevTools = false

  if (isDevelopment) {
    displayWidth = 500
    displayHeight = 500
    isResizable = true
    hasDevTools = true
  }

  mainWindow = new BrowserWindow({
    show: false,
    x: displayX,
    y: displayY,
    width: displayWidth,
    height: displayHeight,
    transparent: true,
    backgroundColor: '#00000000', // 8-symbol ARGB
    resizable: isResizable,
    minimizable: false,
    maximizable: false,
    frame: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    acceptFirstMouse: true,
    opacity: 0.9999999, // Fix transparency rendering artifacts
    autoHideMenuBar: true,
    webPreferences: {
      devTools: hasDevTools,
      nodeIntegration: false,
      preload: APP_WINDOW_PRELOAD_WEBPACK_ENTRY,
    }
  })

  mainWindow.loadURL(APP_WINDOW_WEBPACK_ENTRY);
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.setAlwaysOnTop(true, 'floating')

  mainWindow.on('close', function (event) {
    rawLog('Main window: on close')

    if (isQuitting) return;

    event.preventDefault();

    hideApp()
  })

  mainWindow.on('closed', function () {
    mainWindow = null

    app.quit()
  })

  mainWindow.webContents.setVisualZoomLevelLimits(1, 1);
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if ((input.control || input.meta) && !input.shift && ['+', '=', '-', '0', 'numadd', 'numsub'].includes(input.key.toLowerCase())) {
      event.preventDefault();
    }
  });
}

function createTrayToolbarWindow() {
  let hasDevTools = false

  if (isDevelopment) {
    hasDevTools = true
  }

  trayToolbarWindow = new BrowserWindow({
    show: false,
    width: trayPopoverSize.width,
    height: trayPopoverSize.height,
    transparent: true,
    backgroundColor: '#00000000', // 8-symbol ARGB
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    frame: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    autoHideMenuBar: true,
    webPreferences: {
      devTools: hasDevTools,
      nodeIntegration: false,
      preload: TRAY_TOOLBAR_WINDOW_PRELOAD_WEBPACK_ENTRY,
    }
  })

  trayToolbarWindow.loadURL(TRAY_TOOLBAR_WINDOW_WEBPACK_ENTRY)
  trayToolbarWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  trayToolbarWindow.setAlwaysOnTop(true, 'pop-up-menu')

  trayToolbarWindow.on('close', function (event) {
    rawLog('Tray toolbar window: on close')

    if (isQuitting) return;

    event.preventDefault();

    hideTrayToolbar()
  })

  trayToolbarWindow.on('closed', () => {
    if (ignoreTrayPopoverBlurTimeout) {
      clearTimeout(ignoreTrayPopoverBlurTimeout)
      ignoreTrayPopoverBlurTimeout = null
    }

    trayToolbarWindow = null
  })

  trayToolbarWindow.on('blur', () => {
    if (ignoreTrayPopoverBlur) return;
    if (!trayToolbarWindow || !trayToolbarWindow.isVisible()) return;

    const cursor = screen.getCursorScreenPoint();
    const bounds = tray ? tray.getBounds() : null;
    const clickedTray = !bounds || bounds.width === 0 || (
      cursor.x >= bounds.x - 6 && cursor.x <= bounds.x + bounds.width + 6 &&
      cursor.y >= bounds.y - 6 && cursor.y <= bounds.y + bounds.height + 6
    );

    if (clickedTray) {
      lastTrayPopoverBlurAt = Date.now();
    }

    hideTrayToolbar();
  })

  trayToolbarWindow.webContents.setVisualZoomLevelLimits(1, 1);
  trayToolbarWindow.webContents.on('before-input-event', (event, input) => {
    if ((input.control || input.meta) && !input.shift && ['+', '=', '-', '0', 'numadd', 'numsub'].includes(input.key.toLowerCase())) {
      event.preventDefault();
    }
  });
}

function showAboutWindow() {
  withThrottle(() => {
    hideTrayToolbar()

    if (drawingMode) {
      enablePointerMode()
    }

    if (aboutWindow) {
      aboutWindow.focus();
      return;
    }

    createAboutWindow();
  });
}

function createAboutWindow() {
  let hasDevTools = false

  if (isDevelopment) {
    hasDevTools = true
  }

  aboutWindow = new BrowserWindow({
    show: false,
    width: 250,
    height: 250,
    resizable: false,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    webPreferences: {
      devTools: hasDevTools,
      nodeIntegration: false,
      preload: ABOUT_WINDOW_PRELOAD_WEBPACK_ENTRY,
    }
  })
  aboutWindow.center();

  aboutWindow.loadURL(ABOUT_WINDOW_WEBPACK_ENTRY)

  aboutWindow.on('minimize', (event) => {
    event.preventDefault()
  })

  aboutWindow.on('closed', () => {
    aboutWindow = null
  })

  aboutWindow.webContents.on('did-finish-load', () => {
    aboutWindow.show()
  })

  aboutWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);

    return { action: "deny" };
  })

  aboutWindow.webContents.setVisualZoomLevelLimits(1, 1);
  aboutWindow.webContents.on('before-input-event', (event, input) => {
    if ((input.control || input.meta) && ['+', '=', '-', '0', 'numadd', 'numsub'].includes(input.key.toLowerCase())) {
      event.preventDefault();
    }
  });
}

function showSettingsWindow() {
  withThrottle(() => {
    hideTrayToolbar()

    if (drawingMode) {
      enablePointerMode()
    }

    if (settingsWindow) {
      settingsWindow.focus();
      return;
    }

    createSettingsWindow();
  });
}

function createSettingsWindow() {
  rawLog('Creating settings window...')

  let hasDevTools = false

  if (isDevelopment) {
    hasDevTools = true
  }

  settingsWindow = new BrowserWindow({
    show: false,
    width: 800,
    height: 600,
    resizable: false,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    webPreferences: {
      devTools: hasDevTools,
      nodeIntegration: false,
      preload: SETTINGS_WINDOW_PRELOAD_WEBPACK_ENTRY,
    }
  })
  settingsWindow.center();

  settingsWindow.loadURL(SETTINGS_WINDOW_WEBPACK_ENTRY)

  settingsWindow.on('minimize', (event) => {
    event.preventDefault()
  })

  settingsWindow.on('closed', () => {
    settingsWindow = null
  })

  settingsWindow.webContents.on('did-finish-load', () => {
    settingsWindow.show()
  })

  settingsWindow.webContents.setVisualZoomLevelLimits(1, 1);
  settingsWindow.webContents.on('before-input-event', (event, input) => {
    if ((input.control || input.meta) && ['+', '=', '-', '0', 'numadd', 'numsub'].includes(input.key.toLowerCase())) {
      event.preventDefault();
    }
  });
}

// Must be before "app.whenReady()"
if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0); // return is forbidden in this context
}

app.on('second-instance', () => {
  if (!mainWindow) return

  enableDrawMode()
});

app.commandLine.appendSwitch('disable-pinch');

app.whenReady().then(() => {
  launchTracker()

  hideDock()

  startAsHiddenCheck()

  createMainWindow()
  createTrayToolbarWindow()

  tray = new Tray(getTrayIconPath())
  registerTrayActions()

  registerGlobalShortcuts()

  updateApp()
  setApplicationName()

  screen.on('display-removed', hideApp)
  screen.on('display-metrics-changed', hideApp)
})

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('will-quit', () => {
  rawLog('Will quit app... (Unregister all shortcuts)')

  unRegisterGlobalShortcuts()
});

app.on('window-all-closed', () => {
  rawLog('All windows closed.')

  app.quit()
})

function startAsHiddenCheck() {
  if (safeWasOpenedAtLogin()) {
    startAsHidden = true
    return
  }

  if (store.get('starts_hidden')) {
    startAsHidden = true
    return
  }
}

function hideDock() {
  if (isMac) {
    app.dock.hide();
  }
}

function updateApp() {
  if (isLinux) return

  updateElectronApp()
}

ipcMain.handle('get_app_version', () => {
  return app.getVersion();
});

ipcMain.handle('get_settings', () => {
  return {
    show_whiteboard: store.get('show_whiteboard'),
    whiteboard_color: store.get('whiteboard_color'),
    whiteboard_size_percent: store.get('whiteboard_size_percent'),
    show_tool_bar: store.get('show_tool_bar'),
    show_drawing_border: store.get('show_drawing_border'),
    show_cute_cursor: store.get('show_cute_cursor'),
    tool_bar_x: store.get('tool_bar_x'),
    tool_bar_y: store.get('tool_bar_y'),
    tool_bar_active_tool: activeToolState || store.get('tool_bar_active_tool'),
    tool_bar_active_color_index: store.get('tool_bar_active_color_index'),
    tool_bar_active_weight_index: store.get('tool_bar_active_weight_index'),
    tool_bar_default_brush: store.get('tool_bar_default_brush'),
    tool_bar_default_figure: store.get('tool_bar_default_figure'),
    tool_bar_collapsed: store.get('tool_bar_collapsed'),
    swap_colors_indexes: store.get('swap_colors_indexes'),
    custom_colors: store.get('custom_colors'),
    fade_disappear_after_ms: store.get('fade_disappear_after_ms'),
    fade_out_duration_time_ms: store.get('fade_out_duration_time_ms'),
    laser_time: store.get('laser_time'),
    auto_delete: store.get('auto_delete'),
    tool_bar_direction: store.get('tool_bar_direction'),
    show_whiteboard_dots: store.get('show_whiteboard_dots'),
    ai_handwriting_recognition: store.get('ai_handwriting_recognition'),

    key_binding_show_hide_toolbar: normalizeAcceleratorForUI(store.get('key_binding_show_hide_toolbar')),
    key_binding_show_hide_whiteboard: normalizeAcceleratorForUI(store.get('key_binding_show_hide_whiteboard')),
    key_binding_swap_colors: normalizeAcceleratorForUI(store.get('key_binding_swap_colors')),
    key_binding_clear_desk: normalizeAcceleratorForUI(store.get('key_binding_clear_desk')),
    key_binding_tool_pen: normalizeAcceleratorForUI(store.get('key_binding_tool_pen')),
    key_binding_tool_highlighter: normalizeAcceleratorForUI(store.get('key_binding_tool_highlighter')),
    key_binding_tool_laser: normalizeAcceleratorForUI(store.get('key_binding_tool_laser')),
    key_binding_tool_text: normalizeAcceleratorForUI(store.get('key_binding_tool_text')),
    key_binding_open_settings: normalizeAcceleratorForUI(KEY_SETTINGS),
    key_binding_make_screenshot: normalizeAcceleratorForUI(KEY_MAKE_SCREENSHOT),
  };
});

ipcMain.handle('set_settings', (_event, newSettings) => {
  rawLog('Updating settings from Renderer:')

  store.set({ ...store.store, ...newSettings })

  return null
});

ipcMain.handle('close_app', () => {
  hideApp();

  return null
});

ipcMain.handle('toggle_draw_or_pointer_window', () => {
  toggleDrawOrPointerMode()

  return null
});

ipcMain.handle('toggle_toolbar', () => {
  toggleToolbar()

  return null
});

ipcMain.handle('sync_toolbar_state', (_event, state) => {
  if (!state) return null;

  let changed = false;

  if (typeof state.activeTool === 'string' && state.activeTool !== activeToolState) {
    activeToolState = state.activeTool;
    changed = true;
  }

  if (typeof state.activeColorIndex === 'number' && state.activeColorIndex !== store.get('tool_bar_active_color_index')) {
    store.set('tool_bar_active_color_index', state.activeColorIndex);
    changed = true;
  }

  if (typeof state.activeWidthIndex === 'number' && state.activeWidthIndex !== store.get('tool_bar_active_weight_index')) {
    store.set('tool_bar_active_weight_index', state.activeWidthIndex);
    changed = true;
  }

  if (typeof state.showWhiteboard === 'boolean' && state.showWhiteboard !== store.get('show_whiteboard')) {
    store.set('show_whiteboard', state.showWhiteboard);
    changed = true;
  }

  if (changed) {
    broadcastToolbarStateToTray();
  }

  return null;
});

ipcMain.handle('get_tray_toolbar_state', () => {
  return getTrayToolbarState();
});

ipcMain.handle('tray_select_tool', (_event, toolName) => {
  if (typeof toolName !== 'string') return null;

  activeToolState = toolName;
  if (toolName !== 'eraser') {
    store.set('tool_bar_active_tool', toolName);
  }

  if (mainWindow) {
    mainWindow.webContents.send('apply_toolbar_state', { activeTool: toolName });
  }

  if (!drawingMode) {
    enableDrawMode({ keepPopoverOpen: true, display: getTrayDisplay() });
  } else {
    broadcastToolbarStateToTray();
  }

  return null;
});

ipcMain.handle('tray_select_color', (_event, colorIndex) => {
  if (typeof colorIndex !== 'number') return null;

  store.set('tool_bar_active_color_index', colorIndex);

  if (mainWindow) {
    mainWindow.webContents.send('apply_toolbar_state', { activeColorIndex: colorIndex });
  }

  broadcastToolbarStateToTray();
  return null;
});

ipcMain.handle('tray_select_width', (_event, widthIndex) => {
  if (typeof widthIndex !== 'number') return null;

  store.set('tool_bar_active_weight_index', widthIndex);

  if (mainWindow) {
    mainWindow.webContents.send('apply_toolbar_state', { activeWidthIndex: widthIndex });
  }

  broadcastToolbarStateToTray();
  return null;
});

ipcMain.handle('tray_set_draw_mode', (_event, enabled) => {
  if (enabled) {
    if (!drawingMode) {
      enableDrawMode({ keepPopoverOpen: true, display: getTrayDisplay() });
    }
  } else {
    hideTrayToolbar();
    if (drawingMode) {
      enablePointerMode();
    }
  }

  return null;
});

ipcMain.handle('tray_toggle_whiteboard', () => {
  const nextShowWhiteboard = !store.get('show_whiteboard');
  store.set('show_whiteboard', nextShowWhiteboard);

  if (mainWindow) {
    mainWindow.webContents.send('apply_toolbar_state', { showWhiteboard: nextShowWhiteboard });
  }

  if (nextShowWhiteboard && !drawingMode) {
    enableDrawMode({ keepPopoverOpen: true, display: getTrayDisplay() });
  } else {
    broadcastToolbarStateToTray();
  }

  return null;
});

ipcMain.handle('tray_clear_desk', () => {
  resetScreen();
  return null;
});

ipcMain.handle('tray_make_screenshot', () => {
  hideTrayToolbar();
  setTimeout(() => {
    makeScreenshot();
  }, 120);
  return null;
});

ipcMain.handle('tray_open_settings', () => {
  hideTrayToolbar();
  showSettingsWindow();
  return null;
});

ipcMain.handle('tray_open_about', () => {
  hideTrayToolbar();
  showAboutWindow();
  return null;
});

ipcMain.handle('tray_reset_app', () => {
  hideTrayToolbar();
  resetApp();
  return null;
});

ipcMain.handle('tray_quit_app', () => {
  quitApp();
  return null;
});

ipcMain.handle('tray_hide_popover', () => {
  hideTrayToolbar();
  if (drawingMode && mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
    mainWindow.focus();
  }
  return null;
});

ipcMain.handle('set_custom_color', (_event, colorName, hexColor) => {
  if (typeof colorName !== 'string') return null;

  const current = store.get('custom_colors') || {};
  const nextCustomColors = { ...current };

  if (hexColor === null || hexColor === '') {
    delete nextCustomColors[colorName];
  } else if (typeof hexColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(hexColor)) {
    nextCustomColors[colorName] = hexColor.toUpperCase();
  } else {
    return current;
  }

  store.set('custom_colors', nextCustomColors);

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('apply_toolbar_state', { customColors: nextCustomColors });
  }

  broadcastToolbarStateToTray();
  return nextCustomColors;
});

ipcMain.handle('tray_resize_popover', (_event, size) => {
  if (!size || !size.width || !size.height) return null;

  const nextWidth = Math.max(200, Math.round(size.width));
  const nextHeight = Math.max(120, Math.round(size.height));

  if (nextWidth === trayPopoverSize.width && nextHeight === trayPopoverSize.height) {
    return null;
  }

  trayPopoverSize = { width: nextWidth, height: nextHeight };

  if (trayToolbarWindow) {
    if (trayToolbarWindow.isVisible()) {
      positionTrayToolbarWindow();
    } else {
      trayToolbarWindow.setSize(nextWidth, nextHeight);
    }
  }

  return null;
});

ipcMain.handle('open_settings', () => {
  showSettingsWindow()

  return null
});

ipcMain.handle('make_screenshot', () => {
  makeScreenshot()

  return null
});

ipcMain.handle('open_notification', (_event, info) => {
  if (info.action === 'open_screenshot') {
    enablePointerMode()

    const saveDir = getScreenshotSaveDir()
    const filePath = path.isAbsolute(info.data) ? info.data : path.join(saveDir, info.data)

    if (fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath)
    } else {
      shell.openPath(saveDir)
    }

    return null
  }

  if (info.action === 'open_security_preferences') {
    enablePointerMode()

    if (isMac) {
      shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
    }

    return null
  }
});

ipcMain.handle('reset_to_originals', () => {
  resetApp();

  return null
});

ipcMain.handle('get_configuration', () => {
  rawLog('Getting configuration...')

  return {
    app_version: app.getVersion(),

    whiteboard_color: store.get('whiteboard_color'),
    whiteboard_size_percent: store.get('whiteboard_size_percent'),
    show_drawing_border: store.get('show_drawing_border'),
    show_cute_cursor: store.get('show_cute_cursor'),
    swap_colors_indexes: store.get('swap_colors_indexes'),
    custom_colors: store.get('custom_colors'),
    fade_disappear_after_ms: store.get('fade_disappear_after_ms'),
    fade_out_duration_time_ms: store.get('fade_out_duration_time_ms'),
    laser_time: store.get('laser_time'),

    displays: getAllDisplaysInfo(),
    drawing_monitor: store.get('drawing_monitor'),
    app_icon_color: store.get('app_icon_color'),
    launch_on_login: store.get('launch_on_login'),
    starts_hidden: store.get('starts_hidden'),
    disable_toolbar_in_pointer_mode: store.get('disable_toolbar_in_pointer_mode'),
    tool_bar_direction: store.get('tool_bar_direction'),
    show_whiteboard_dots: store.get('show_whiteboard_dots'),
    ai_handwriting_recognition: store.get('ai_handwriting_recognition'),
    auto_delete: store.get('auto_delete'),
    screenshot_save_path: store.get('screenshot_save_path'),
    screenshot_save_path_default: app.getPath('desktop'),

    key_binding_show_hide_app: normalizeAcceleratorForUI(store.get('key_binding_show_hide_app')),
    key_binding_show_hide_app_default: normalizeAcceleratorForUI(schema.key_binding_show_hide_app.default),

    key_binding_show_hide_toolbar: normalizeAcceleratorForUI(store.get('key_binding_show_hide_toolbar')),
    key_binding_show_hide_toolbar_default: normalizeAcceleratorForUI(schema.key_binding_show_hide_toolbar.default),

    key_binding_show_hide_whiteboard: normalizeAcceleratorForUI(store.get('key_binding_show_hide_whiteboard')),
    key_binding_show_hide_whiteboard_default: normalizeAcceleratorForUI(schema.key_binding_show_hide_whiteboard.default),

    key_binding_swap_colors: normalizeAcceleratorForUI(store.get('key_binding_swap_colors')),
    key_binding_swap_colors_default: normalizeAcceleratorForUI(schema.key_binding_swap_colors.default),

    key_binding_clear_desk: normalizeAcceleratorForUI(store.get('key_binding_clear_desk')),
    key_binding_clear_desk_default: normalizeAcceleratorForUI(schema.key_binding_clear_desk.default),

    key_binding_tool_pen: normalizeAcceleratorForUI(store.get('key_binding_tool_pen')),
    key_binding_tool_pen_default: normalizeAcceleratorForUI(schema.key_binding_tool_pen.default),

    key_binding_tool_highlighter: normalizeAcceleratorForUI(store.get('key_binding_tool_highlighter')),
    key_binding_tool_highlighter_default: normalizeAcceleratorForUI(schema.key_binding_tool_highlighter.default),

    key_binding_tool_laser: normalizeAcceleratorForUI(store.get('key_binding_tool_laser')),
    key_binding_tool_laser_default: normalizeAcceleratorForUI(schema.key_binding_tool_laser.default),

    key_binding_tool_text: normalizeAcceleratorForUI(store.get('key_binding_tool_text')),
    key_binding_tool_text_default: normalizeAcceleratorForUI(schema.key_binding_tool_text.default),
  };
});

ipcMain.handle('can_register_shortcut', async (_event, value) => {
  rawLog('Checking shortcut registration:', value)

  const accelerator = deNormalizeAcceleratorFromUI(value)

  const shortcutsInUse = [
    store.get('key_binding_show_hide_app'),
    store.get('key_binding_show_hide_toolbar'),
    store.get('key_binding_show_hide_whiteboard'),
    store.get('key_binding_swap_colors'),
    store.get('key_binding_clear_desk'),
    store.get('key_binding_tool_pen'),
    store.get('key_binding_tool_highlighter'),
    store.get('key_binding_tool_laser'),
    store.get('key_binding_tool_text'),
    KEY_MAKE_SCREENSHOT,
  ].filter(s => s && s !== KEY_NULL)

  if (shortcutsInUse.includes(accelerator)) {
    return false;
  }

  if (globalShortcut.isRegistered(accelerator)) {
    return false;
  }

  try {
    const success = globalShortcut.register(accelerator, () => { });
    if (success) {
      globalShortcut.unregister(accelerator);
    }

    return success;
  } catch {
    return false;
  }
});

ipcMain.handle('set_shortcut', (_event, key, value) => {
  rawLog('Setting shortcut:', key, value)
  const accelerator = deNormalizeAcceleratorFromUI(value)

  unRegisterGlobalShortcuts()

  if (accelerator) {
    store.set(key, accelerator)
  } else {
    store.delete(key)
  }

  registerGlobalShortcuts();
  broadcastToolbarStateToTray();

  mainWindow.reload()

  return null
});

ipcMain.handle('set_launch_on_login', (_event, value) => {
  rawLog('Setting launch on login:', value)

  safeSetLoginItemSettings({ openAtLogin: value });

  store.set('launch_on_login', value)

  return null;
});

ipcMain.handle('set_starts_hidden', (_event, value) => {
  rawLog('Setting starts hidden:', value)

  store.set('starts_hidden', value)

  return null;
});

ipcMain.handle('set_show_drawing_border', (_event, value) => {
  rawLog('Setting drawing border:', value)

  store.set('show_drawing_border', value)

  refreshSettingsInRenderer();

  return null;
});

ipcMain.handle('set_whiteboard_color', (_event, value) => {
  rawLog('Setting whiteboard color:', value)

  store.set('whiteboard_color', value)

  refreshSettingsInRenderer()

  return null;
});

ipcMain.handle('set_whiteboard_size_percent', (_event, value) => {
  rawLog('Setting whiteboard size percent:', value)

  store.set('whiteboard_size_percent', value)

  refreshSettingsInRenderer()

  return null;
});

ipcMain.handle('set_show_cute_cursor', (_event, value) => {
  rawLog('Setting cute cursor:', value)

  store.set('show_cute_cursor', value)

  refreshSettingsInRenderer();

  return null;
});

ipcMain.handle('set_swap_colors', (_event, value) => {
  rawLog('Setting swap colors:', value)

  store.set('swap_colors_indexes', value)

  refreshSettingsInRenderer();

  return null;
});

ipcMain.handle('set_fade_disappear_after_ms', (_event, value) => {
  rawLog('Setting fade disappear after:', value)

  store.set('fade_disappear_after_ms', value)

  mainWindow.reload()

  return null
});

ipcMain.handle('set_fade_out_duration_time_ms', (_event, value) => {
  rawLog('Setting fade out duration time:', value)

  store.set('fade_out_duration_time_ms', value)

  mainWindow.reload()

  return null
});

ipcMain.handle('set_laser_time', (_event, value) => {
  rawLog('Setting laser time:', value)

  store.set('laser_time', value)

  mainWindow.reload()

  return null
});

ipcMain.handle('set_app_icon_color', (_event, value) => {
  rawLog('Setting app icon color:', value)

  store.set('app_icon_color', value)

  tray.setImage(getTrayIconPath())
  return null;
});

ipcMain.handle('set_drawing_monitor', (_event, value) => {
  rawLog('Setting drawing monitor:', value)

  store.set('drawing_monitor', value)

  return null
});

ipcMain.handle('choose_screenshot_save_path', async () => {
  const parentWindow = (settingsWindow && !settingsWindow.isDestroyed() && settingsWindow.isVisible())
    ? settingsWindow
    : undefined;

  const dialogOptions = {
    title: 'Choose Screenshot Save Folder',
    defaultPath: getScreenshotSaveDir(),
    properties: ['openDirectory', 'createDirectory'],
  };

  const result = parentWindow
    ? await dialog.showOpenDialog(parentWindow, dialogOptions)
    : await dialog.showOpenDialog(dialogOptions);

  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return null;
  }

  const chosenPath = result.filePaths[0];
  store.set('screenshot_save_path', chosenPath);
  return chosenPath;
});

ipcMain.handle('reset_screenshot_save_path', () => {
  store.set('screenshot_save_path', '');
  return '';
});

ipcMain.handle('set_disable_toolbar_in_pointer_mode', (_event, value) => {
  rawLog('Setting disable toolbar in pointer mode:', value)

  store.set('disable_toolbar_in_pointer_mode', value)

  return null
});

ipcMain.handle('set_auto_delete', (_event, value) => {
  rawLog('Setting auto delete:', value)

  store.set('auto_delete', value)

  refreshSettingsInRenderer();

  return null;
});

function refreshSettingsInRenderer() {
  if (!mainWindow) return;

  mainWindow.webContents.send('refresh_settings', {
    whiteboard_color: store.get('whiteboard_color'),
    whiteboard_size_percent: store.get('whiteboard_size_percent'),
    show_drawing_border: store.get('show_drawing_border'),
    show_cute_cursor: store.get('show_cute_cursor'),
    swap_colors_indexes: store.get('swap_colors_indexes'),
    custom_colors: store.get('custom_colors'),
    show_whiteboard_dots: store.get('show_whiteboard_dots'),
    ai_handwriting_recognition: store.get('ai_handwriting_recognition'),
    auto_delete: store.get('auto_delete'),
  })
}

function getTrayToolbarState() {
  return {
    drawingMode,
    activeTool: activeToolState || store.get('tool_bar_active_tool'),
    activeColorIndex: store.get('tool_bar_active_color_index'),
    activeWidthIndex: store.get('tool_bar_active_weight_index'),
    showWhiteboard: store.get('show_whiteboard'),
    customColors: store.get('custom_colors') || {},
    keyBindingShowHideToolbar: normalizeAcceleratorForUI(store.get('key_binding_show_hide_toolbar')),
    keyBindingToolPen: normalizeAcceleratorForUI(store.get('key_binding_tool_pen')),
    keyBindingToolHighlighter: normalizeAcceleratorForUI(store.get('key_binding_tool_highlighter')),
    keyBindingToolLaser: normalizeAcceleratorForUI(store.get('key_binding_tool_laser')),
    keyBindingToolText: normalizeAcceleratorForUI(store.get('key_binding_tool_text')),
  };
}

function broadcastToolbarStateToTray() {
  if (!trayToolbarWindow || trayToolbarWindow.isDestroyed()) return;

  trayToolbarWindow.webContents.send('sync_toolbar_state', getTrayToolbarState());
}

function registerGlobalShortcuts() {
  rawLog('REGISTER global shortcuts...')

  const keyApp = store.get('key_binding_show_hide_app')
  safeRegisterGlobalShortcut(keyApp, toggleDrawOrPointerMode)
}

function unRegisterGlobalShortcuts() {
  rawLog('UNREGISTER global shortcuts...')

  globalShortcut.unregisterAll();
}

function withThrottle(callback) {
  rawLog('withThrottle called...')

  const now = Date.now();
  if (now < lastShortcutTime + throttleDelay) return;
  lastShortcutTime = now;

  callback();
}

function toggleDrawOrPointerMode() {
  withThrottle(() => {
    rawLog('Toggling draw mode...')

    if (drawingMode) {
      enablePointerMode()
    } else {
      enableDrawMode()
    }
  });
}

function temporarilyIgnoreTrayPopoverBlur() {
  ignoreTrayPopoverBlur = true
  if (ignoreTrayPopoverBlurTimeout) {
    clearTimeout(ignoreTrayPopoverBlurTimeout)
  }
  ignoreTrayPopoverBlurTimeout = setTimeout(() => {
    ignoreTrayPopoverBlur = false
    ignoreTrayPopoverBlurTimeout = null
  }, 200)
}

function enableDrawMode(options = {}) {
  rawLog('Enable drawing mode...')

  const { keepPopoverOpen = false, display = null } = options;

  if (keepPopoverOpen && trayToolbarWindow && trayToolbarWindow.isVisible()) {
    temporarilyIgnoreTrayPopoverBlur()
    showMainWindow({ inactive: true, display })
    trayToolbarWindow.setAlwaysOnTop(true, 'pop-up-menu')
    trayToolbarWindow.moveTop()
    trayToolbarWindow.focus()
  } else {
    hideTrayToolbar()
    showMainWindow({ inactive: false, display })
  }

  drawingMode = true
  broadcastToolbarStateToTray()
}

function enablePointerMode() {
  rawLog('Enable pointer mode...')

  if (drawingMode && store.get('auto_delete') && mainWindow) {
    mainWindow.webContents.send('reset_screen');
  }

  if (mainWindow) {
    hideWindow(mainWindow)
  }

  drawingMode = false
  broadcastToolbarStateToTray()
}

function hideApp() {
  rawLog('Hiding app...')

  if (mainWindow) {
    mainWindow.webContents.send('reset_screen');
    hideWindow(mainWindow)
  }

  hideTrayToolbar()

  drawingMode = false
  broadcastToolbarStateToTray()
}

function toggleToolbar() {
  withThrottle(() => {
    rawLog('Toggling tray toolset dropdown...')

    toggleTrayToolbar()
  });
}

function toggleWhiteboard() {
  withThrottle(() => {
    rawLog('Toggling whiteboard...')

    const nextShowWhiteboard = !store.get('show_whiteboard');
    store.set('show_whiteboard', nextShowWhiteboard);

    if (mainWindow) {
      mainWindow.webContents.send('apply_toolbar_state', { showWhiteboard: nextShowWhiteboard });
    }

    if (nextShowWhiteboard && !drawingMode) {
      enableDrawMode();
    } else {
      broadcastToolbarStateToTray();
    }
  });
}

async function resetApp() {
  if (isResetDialogOpen) return;
  isResetDialogOpen = true;

  try {
    const parentWindow = (settingsWindow && !settingsWindow.isDestroyed() && settingsWindow.isVisible())
      ? settingsWindow
      : undefined;

    const dialogOptions = {
      type: 'warning',
      buttons: ['Reset', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      title: 'Reset RebelDraw',
      message: 'Reset all settings to defaults?',
      detail: 'This will restore default shortcuts, custom colors, and all preferences to their original values.',
    };

    const { response } = parentWindow
      ? await dialog.showMessageBox(parentWindow, dialogOptions)
      : await dialog.showMessageBox(dialogOptions);

    if (response !== 0) {
      return;
    }

    rawLog('Resetting app to original settings...')

    unRegisterGlobalShortcuts()

    const preservedUserId = store.get('user_id')

    store.clear()

    if (preservedUserId) {
      store.set('user_id', preservedUserId)
    }
    store.set('shortcuts_migrated_v4', true)

    activeToolState = store.get('tool_bar_active_tool')

    registerGlobalShortcuts()

    if (safeIsOpenAtLogin()) {
      safeSetLoginItemSettings({ openAtLogin: false });
    }

    tray.setImage(getTrayIconPath())

    hideTrayToolbar()
    enablePointerMode()

    if (mainWindow) {
      mainWindow.reload()
    }

    if (settingsWindow) {
      settingsWindow.reload()
    }

    broadcastToolbarStateToTray()
  } finally {
    isResetDialogOpen = false;
  }
}

function resetScreen() {
  withThrottle(() => {
    rawLog('Resetting screen...')

    mainWindow.webContents.send('reset_screen');
  });
}

function quitApp() {
  withThrottle(() => {
    rawLog('Quitting app...')

    app.quit();
  });
}

function screenshotTimecode4(date) {
  let value = date.getHours() * 3600 +
    date.getMinutes() * 60 +
    date.getSeconds(); // 0..86399

  let code = '';
  for (let i = 0; i < 4; i++) {
    code = String.fromCharCode(97 + (value % 26)) + code;
    value = Math.floor(value / 26);
  }

  return code;
}

function screenshotFilename(withUniqSuffix = false) {
  const date = new Date()

  const yyyy = date.getFullYear();
  const mm = (date.getMonth() + 1).toString().padStart(2, '0');
  const dd = (date.getDate()).toString().padStart(2, '0');

  const code = screenshotTimecode4(date);
  const suffix = withUniqSuffix ? `-${Date.now()}` : '';

  return `RBLDRW-${yyyy}${mm}${dd}-${code}${suffix}.png`;
}

function getScreenshotSaveDir() {
  const configured = store.get('screenshot_save_path');
  if (configured && typeof configured === 'string' && fs.existsSync(configured)) {
    return configured;
  }
  return app.getPath('desktop');
}

async function makeScreenshot() {
  if (!drawingMode) {
    enableDrawMode()
  }

  try {
    rawLog('Exporting as PNG...')

    if (isMac) {
      const status = systemPreferences.getMediaAccessStatus('screen');
      if (status !== 'granted') {
        // NOTE: Adds an app to Screen & System Audio Recording list
        try {
          await desktopCapturer.getSources({
            types: ['screen'],
            thumbnailSize: { width: 1, height: 1 },
          });
        } catch (_) { }

        throw new Error('Screen Recording permission is not granted.');
      }
    }

    const activeMonitor = getLockedMonitor() || getActiveMonitor() || getUnderCursorMonitor()

    const thumbnailSize = {
      width: Math.round(activeMonitor.size.width * (activeMonitor.scaleFactor || 1)),
      height: Math.round(activeMonitor.size.height * (activeMonitor.scaleFactor || 1)),
    };

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize,
    });

    if (sources.length === 0) {
      throw new Error('No screen sources available for capture.')
    }

    const source =
      sources.find(s => String(s.display_id ?? s.displayId ?? '') === String(activeMonitor.id)) ||
      sources.find(source => {
        const { width, height } = source.thumbnail.getSize()
        return width === thumbnailSize.width && height === thumbnailSize.height
      }) ||
      sources[0];

    const image = source.thumbnail;

    if (!image || image.isEmpty()) {
      throw new Error('Could not capture the screen.')
    }

    const saveDir = getScreenshotSaveDir();
    let savePath = path.join(saveDir, screenshotFilename());
    if (fs.existsSync(savePath)) {
      savePath = path.join(saveDir, screenshotFilename(true));
    }

    await fs.promises.writeFile(savePath, image.toPNG());

    sendNotification({
      title: `Click to open ${isMac ? 'in Finder' : 'folder'}`,
      body: savePath,
      button_label: 'Open',
      button_action: 'open_screenshot',
      button_data: savePath,
    });
  } catch (error) {
    sendNotification({
      title: 'Image export failed',
      body: error.message,
      button_label: isMac ? 'Settings' : null,
      button_action: isMac ? 'open_security_preferences' : null,
      button_data: null,
    });
  }
}

function sendNotification(data) {
  mainWindow.webContents.send('show_notification', data);
}

function hideWindow(targetWindow) {
  targetWindow.setOpacity(0)
  try {
    targetWindow.hide()
  } finally {
    targetWindow.setOpacity(1)
  }
}

function showWindow(targetWindow) {
  targetWindow.setOpacity(0)

  try {
    targetWindow.show()
    targetWindow.moveTop()
  } finally {
    targetWindow.setOpacity(1)
  }
}

function showWindowInactive(targetWindow) {
  targetWindow.setOpacity(0)

  try {
    targetWindow.showInactive()
  } finally {
    targetWindow.setOpacity(1)
  }
}

function getEffectiveTrayBounds(providedBounds) {
  if (providedBounds && (providedBounds.width > 0 || providedBounds.height > 0)) {
    lastTrayBounds = providedBounds;
    return providedBounds;
  }

  if (tray) {
    const liveBounds = tray.getBounds();
    if (liveBounds && (liveBounds.width > 0 || liveBounds.height > 0)) {
      lastTrayBounds = liveBounds;
      return liveBounds;
    }
  }

  return lastTrayBounds;
}

function getTrayDisplay() {
  const locked = getLockedMonitor();
  if (locked) return locked;

  const bounds = getEffectiveTrayBounds();
  if (bounds) {
    return screen.getDisplayMatching(bounds);
  }

  return getUnderCursorMonitor() || getActiveMonitor();
}

function positionTrayToolbarWindow(providedBounds) {
  if (!trayToolbarWindow) return;

  const { width, height } = trayPopoverSize;
  const bounds = getEffectiveTrayBounds(providedBounds);
  const display = bounds
    ? screen.getDisplayMatching(bounds)
    : (getLockedMonitor() || getUnderCursorMonitor() || getActiveMonitor());

  const workArea = display.workArea;
  const displayBounds = display.bounds;

  let x;
  let y;
  let placement = 'bottom';
  let caretX = Math.round(width / 2);

  if (bounds && (bounds.width > 0 || bounds.height > 0)) {
    const trayCenterX = bounds.x + bounds.width / 2;
    const idealX = Math.round(trayCenterX - width / 2);
    const minX = workArea.x + 6;
    const maxX = workArea.x + workArea.width - width - 6;
    x = Math.max(minX, Math.min(idealX, maxX));

    const rawCaretX = Math.round(trayCenterX - x);
    caretX = Math.max(24, Math.min(width - 24, rawCaretX));

    const isTrayInBottomHalf = bounds.y > displayBounds.y + displayBounds.height / 2;
    if (isTrayInBottomHalf) {
      placement = 'top';
      y = Math.round(bounds.y - height - TRAY_POPOVER_MARGIN);
    } else {
      placement = 'bottom';
      y = Math.round(Math.max(workArea.y, bounds.y + bounds.height) + TRAY_POPOVER_MARGIN);
    }
  } else {
    x = workArea.x + workArea.width - width - 12;
    y = workArea.y + 8;
    caretX = width - 32;
  }

  trayToolbarWindow.setBounds({ x, y, width, height });
  trayToolbarWindow.webContents.send('update_popover_layout', { caretX, placement });
}

function showTrayToolbar(trayBounds) {
  if (!trayToolbarWindow) return;

  broadcastToolbarStateToTray();
  positionTrayToolbarWindow(trayBounds);

  trayToolbarWindow.setAlwaysOnTop(true, 'pop-up-menu');
  showWindow(trayToolbarWindow);
  trayToolbarWindow.focus();
}

function hideTrayToolbar() {
  if (!trayToolbarWindow || !trayToolbarWindow.isVisible()) return;

  hideWindow(trayToolbarWindow);
}

function toggleTrayToolbar(trayBounds) {
  if (!trayToolbarWindow) return;

  if (trayToolbarWindow.isVisible()) {
    hideTrayToolbar();
    return;
  }

  if (Date.now() - lastTrayPopoverBlurAt < 250) {
    return;
  }

  showTrayToolbar(trayBounds);
}

// - Enable Draw Mode (From Tray Dropdown or Shortcut)
function showMainWindow(options = {}) {
  const { inactive = false, display = null } = options;
  const currentDisplay = display || getLockedMonitor() || getUnderCursorMonitor() || getActiveMonitor()

  updateMainWindowPosition(currentDisplay)

  if (inactive) {
    showWindowInactive(mainWindow)
  } else {
    showWindow(mainWindow)
  }
}

function updateMainWindowPosition(display) {
  if (store.get('active_monitor_id') === display.id) {
    return
  }

  mainWindow.setBounds(display.workArea)

  if (isDevelopment) {
    mainWindow.setBounds({
      width: 500,
      height: 500
    })
  }

  mainWindow.reload()

  store.set('active_monitor_id', display.id)
}

function getLockedMonitor() {
  const drawingMonitorOptions = store.get('drawing_monitor')

  if (drawingMonitorOptions.mode === 'fixed') {
    return screen.getAllDisplays().find(display => String(display.id) === drawingMonitorOptions.display_id)
  }

  return null
}

function getActiveMonitor() {
  const activeMonitorId = store.get('active_monitor_id')

  return screen.getAllDisplays().find(display => display.id === activeMonitorId)
}

function getUnderCursorMonitor() {
  return screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
}

function getAllDisplaysInfo() {
  const allDisplays = screen.getAllDisplays()

  return allDisplays.map(display => {
    const displayName = display.label || `Display ${display.id}`
    const resolution = `${display.size.width}x${display.size.height}`

    return {
      id: String(display.id),
      label: `${displayName} (${resolution})`,
    }
  })
}

function normalizeAcceleratorForUI(value) {
  if (!value) return value;

  const target = (isMac) ? 'Meta' : 'Control';
  return value.replace('CmdOrCtrl', target);
}

function deNormalizeAcceleratorFromUI(value) {
  if (!value) return value;

  const target = (isMac) ? 'Meta' : 'Control';
  return value.replace(target, 'CmdOrCtrl');
}

function safeRegisterGlobalShortcut(accelerator, callback) {
  if (!accelerator || accelerator === KEY_NULL) {
    return
  }

  try {
    if (globalShortcut.isRegistered(accelerator)) {
      rawLog('Global shortcut already registered:', accelerator);
      return
    }

    const success = globalShortcut.register(accelerator, callback);
    if (!success) {
      rawLog('Failed to register global shortcut:', accelerator);
    }
  } catch (error) {
    rawLog('Error registering global shortcut:', accelerator, error);
  }
}

function setApplicationName() {
  if (isWin) {
    app.setAppUserModelId('com.squirrel.RebelDraw.RebelDraw');
  }
}

function safeWasOpenedAtLogin() {
  if (isLinux) return false; // Linux не підтримує login items

  try {
    return !!app.getLoginItemSettings().wasOpenedAtLogin;
  } catch (error) {
    return false;
  }
}

function safeIsOpenAtLogin() {
  if (isLinux) return false;

  try {
    return !!app.getLoginItemSettings().openAtLogin
  } catch (error) {
    return false
  }
}

function safeSetLoginItemSettings(settings) {
  if (isLinux) return;

  try {
    app.setLoginItemSettings(settings)
  } catch (error) { }
}

function launchTracker() {
  if (isDevelopment) { return }

  try {
    const key = process.env.PUBLIC_POSTHOG_KEY;

    if (!key || key === 'undefined' || key === '') {
      return;
    }

    const posthog = new PostHog(key, {
      host: 'https://us.i.posthog.com',
      flushAt: 1
    })

    posthog.capture({
      distinctId: store.get('user_id') || 'anonymous',
      event: 'app_launch',
      properties: {
        platform: 'app',

        app_version: app.getVersion(),

        os_platform: os.platform(),
        os_release: os.release(),
        arch: os.arch(),

        config: store.store,
      }
    })
  } catch (_) { }
}

ipcMain.handle('set_tool_bar_direction', (_event, value) => {
  store.set('tool_bar_direction', value)

  refreshSettingsInRenderer();

  return null
})


ipcMain.handle('set_show_whiteboard_dots', (_event, value) => {
  store.set('show_whiteboard_dots', value)

  refreshSettingsInRenderer();

  return null
})

ipcMain.handle('set_ai_handwriting_recognition', (_event, value) => {
  store.set('ai_handwriting_recognition', value)

  refreshSettingsInRenderer();

  return null
})

function rawLog(message, ...args) {
  if (!isDevelopment) { return }

  console.log(message, ...args);
}

process.on('uncaughtException', (error) => {
  console.log('[REBELDRAW:FATAL] uncaughtException', error)
  app.quit();
})

process.on('unhandledRejection', (reason) => {
  console.log('[REBELDRAW:FATAL] unhandledRejection', reason)
  app.quit();
})
