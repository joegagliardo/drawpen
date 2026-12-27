import React, { useState } from 'react';
import './Settings.scss';
import ShortcutRecorder from './ShortcutRecorder';
import {
  colorList,
  isCustomizableColor,
  getEffectiveColorList,
  getColorDisplayName,
  timeStep,
  laserTimeMin,
  laserTimeMax,
  fadeDisappearAfterMin,
  fadeDisappearAfterMax,
  fadeOutDurationTimeMsMin,
  fadeOutDurationTimeMsMax,
  AI_HANDWRITING_FEATURE_ENABLED,
} from "../../app_page/components/constants.js";

import {
  IoRefreshCircleOutline,
  IoCloseCircleOutline,
  IoGlobeOutline,
  IoChevronDown,
  IoChevronForward,
  IoColorPaletteOutline,
  IoApps,
} from "react-icons/io5";
import { HiSwitchHorizontal } from "react-icons/hi";
import { FaRegKeyboard } from "react-icons/fa6";
import { FaPlus, FaMinus } from "react-icons/fa";


const ShortcutRow = ({ title, description, hint, shortcut, onCheck, onChange, onReset, onRemove }) => {
  const canReset  = !!shortcut.init && shortcut.init !== shortcut.accelerator;
  const canRemove = (shortcut.accelerator || shortcut.init) && shortcut.accelerator !== '[NULL]';

  return (
    <div className="settings-item">
      {
        hint && <div className="settings-item-hint"><IoGlobeOutline className="icon" title={hint} /></div>
      }

      <div className="settings-item-info">
        <div className="settings-item-title">{title}</div>
        <div className="settings-item-description">{description}</div>
      </div>

      <div className="settings-item-control">
        { canReset && <IoRefreshCircleOutline className="icon" title="Reset to default" onClick={onReset} /> }
        { canRemove && <IoCloseCircleOutline className="icon" title="Remove shortcut" onClick={onRemove} /> }

        <ShortcutRecorder accelerator={shortcut.accelerator} onCheck={onCheck} onChange={onChange} />
      </div>
    </div>
  );
};

const Settings = (config) => {
  const [whiteboardColor, setWhiteboardColor] = useState(config.whiteboard_color);
  const [whiteboardSizePercent, setWhiteboardSizePercent] = useState(config.whiteboard_size_percent);
  const [showDrawingBorder, setShowDrawingBorder] = useState(config.show_drawing_border);
  const [showCuteCursor, setShowCuteCursor] = useState(config.show_cute_cursor);
  const [appIconColor, setAppIconColor] = useState(config.app_icon_color);
  const [fadeDisappearAfterMs, setFadeDisappearAfterMs] = useState(config.fade_disappear_after_ms);
  const [fadeOutDurationTimeMs, setFadeOutDurationTimeMs] = useState(config.fade_out_duration_time_ms);
  const [laserTimeMs, setLaserTimeMs] = useState(config.laser_time);
  const [launchOnLogin, setLaunchOnLogin] = useState(config.launch_on_login);
  const [startsHidden, setStartsHidden] = useState(config.starts_hidden);
  const [autoDelete, setAutoDelete] = useState(config.auto_delete);
  const [showWhiteboardDots, setShowWhiteboardDots] = useState(config.show_whiteboard_dots);
  const [aiHandwritingRecognition, setAiHandwritingRecognition] = useState(
    AI_HANDWRITING_FEATURE_ENABLED && (config.ai_handwriting_recognition ?? false)
  );

  const [showHideApp, setShowHideApp]               = useState({ accelerator: config.key_binding_show_hide_app,        init: config.key_binding_show_hide_app_default });
  const [showHideToolbar, setShowHideToolbar]       = useState({ accelerator: config.key_binding_show_hide_toolbar,    init: config.key_binding_show_hide_toolbar_default });
  const [showHideWhiteboard, setShowHideWhiteboard] = useState({ accelerator: config.key_binding_show_hide_whiteboard, init: config.key_binding_show_hide_whiteboard_default });
  const [swapColors, setSwapColors]                 = useState({ accelerator: config.key_binding_swap_colors,          init: config.key_binding_swap_colors_default });
  const [clearDesk, setClearDesk]                   = useState({ accelerator: config.key_binding_clear_desk,           init: config.key_binding_clear_desk_default });
  const [toolPen, setToolPen]                       = useState({ accelerator: config.key_binding_tool_pen,             init: config.key_binding_tool_pen_default });
  const [toolHighlighter, setToolHighlighter]       = useState({ accelerator: config.key_binding_tool_highlighter,     init: config.key_binding_tool_highlighter_default });
  const [toolLaser, setToolLaser]                   = useState({ accelerator: config.key_binding_tool_laser,           init: config.key_binding_tool_laser_default });
  const [toolText, setToolText]                     = useState({ accelerator: config.key_binding_tool_text,            init: config.key_binding_tool_text_default });

  const [mainColor, setMainColor]           = useState(config.swap_colors_indexes[0]);
  const [secondaryColor, setSecondaryColor] = useState(config.swap_colors_indexes[1]);
  const [customColors, setCustomColors]     = useState(config.custom_colors || {});
  const [drawingMonitor, setDrawingMonitor] = useState(config.drawing_monitor);
  const [screenshotSavePath, setScreenshotSavePath] = useState(config.screenshot_save_path || '');
  const defaultScreenshotSavePath = config.screenshot_save_path_default || '';

  const effectiveColors = getEffectiveColorList(customColors);

  const [activeTab, setActiveTab] = useState('shortcuts');

  const displays = config.displays || [];
  const appVersion = config.app_version;

  const resetToOriginals = () => {
    window.electronAPI.resetToOriginals();
  }

  const canRegisterShortcut = async (accelerator) => {
    return await window.electronAPI.canRegisterShortcut(accelerator);
  }

  const applyShortcut = (key, accelerator) => {
    window.electronAPI.setShortcut(key, accelerator);

    switch (key) {
      case 'key_binding_show_hide_app':
        setShowHideApp({ ...showHideApp, accelerator });
        break;
      case 'key_binding_show_hide_toolbar':
        setShowHideToolbar({ ...showHideToolbar, accelerator });
        break;
      case 'key_binding_show_hide_whiteboard':
        setShowHideWhiteboard({ ...showHideWhiteboard, accelerator });
        break;
      case 'key_binding_swap_colors':
        setSwapColors({ ...swapColors, accelerator });
        break;
      case 'key_binding_clear_desk':
        setClearDesk({ ...clearDesk, accelerator });
        break;
      case 'key_binding_tool_pen':
        setToolPen({ ...toolPen, accelerator });
        break;
      case 'key_binding_tool_highlighter':
        setToolHighlighter({ ...toolHighlighter, accelerator });
        break;
      case 'key_binding_tool_laser':
        setToolLaser({ ...toolLaser, accelerator });
        break;
      case 'key_binding_tool_text':
        setToolText({ ...toolText, accelerator });
        break;
    }
  };

  const resetShortcut = (key) => {
    window.electronAPI.setShortcut(key, null);

    switch (key) {
      case 'key_binding_show_hide_app':
        setShowHideApp({ ...showHideApp, accelerator: showHideApp.init });
        break;
      case 'key_binding_show_hide_toolbar':
        setShowHideToolbar({ ...showHideToolbar, accelerator: showHideToolbar.init });
        break;
      case 'key_binding_show_hide_whiteboard':
        setShowHideWhiteboard({ ...showHideWhiteboard, accelerator: showHideWhiteboard.init });
        break;
      case 'key_binding_swap_colors':
        setSwapColors({ ...swapColors, accelerator: swapColors.init });
        break;
      case 'key_binding_clear_desk':
        setClearDesk({ ...clearDesk, accelerator: clearDesk.init });
        break;
      case 'key_binding_tool_pen':
        setToolPen({ ...toolPen, accelerator: toolPen.init });
        break;
      case 'key_binding_tool_highlighter':
        setToolHighlighter({ ...toolHighlighter, accelerator: toolHighlighter.init });
        break;
      case 'key_binding_tool_laser':
        setToolLaser({ ...toolLaser, accelerator: toolLaser.init });
        break;
      case 'key_binding_tool_text':
        setToolText({ ...toolText, accelerator: toolText.init });
        break;
    }
  };

  const removeShortcut = (key) => {
    window.electronAPI.setShortcut(key, '[NULL]');

    switch (key) {
      case 'key_binding_show_hide_app':
        setShowHideApp({ ...showHideApp, accelerator: '[NULL]' });
        break;
      case 'key_binding_show_hide_toolbar':
        setShowHideToolbar({ ...showHideToolbar, accelerator: '[NULL]' });
        break;
      case 'key_binding_show_hide_whiteboard':
        setShowHideWhiteboard({ ...showHideWhiteboard, accelerator: '[NULL]' });
        break;
      case 'key_binding_swap_colors':
        setSwapColors({ ...swapColors, accelerator: '[NULL]' });
        break;
      case 'key_binding_clear_desk':
        setClearDesk({ ...clearDesk, accelerator: '[NULL]' });
        break;
      case 'key_binding_tool_pen':
        setToolPen({ ...toolPen, accelerator: '[NULL]' });
        break;
      case 'key_binding_tool_highlighter':
        setToolHighlighter({ ...toolHighlighter, accelerator: '[NULL]' });
        break;
      case 'key_binding_tool_laser':
        setToolLaser({ ...toolLaser, accelerator: '[NULL]' });
        break;
      case 'key_binding_tool_text':
        setToolText({ ...toolText, accelerator: '[NULL]' });
        break;
    }
  };

  const toggleDrawingBorder = () => {
    const nextState = !showDrawingBorder;
    setShowDrawingBorder(nextState);

    window.electronAPI.setShowDrawingBorder(nextState);
  };

  const toggleCuteCursor = () => {
    const nextState = !showCuteCursor;
    setShowCuteCursor(nextState);

    window.electronAPI.setShowCuteCursor(nextState);
  };

  const toggleLaunch = () => {
    const nextState = !launchOnLogin;
    setLaunchOnLogin(nextState);

    window.electronAPI.setLaunchOnLogin(nextState);
  };

  const toggleStartsHidden = () => {
    const nextState = !startsHidden;
    setStartsHidden(nextState);

    window.electronAPI.setStartsHidden(nextState);
  };

  const toggleAutoDelete = () => {
    const nextState = !autoDelete;
    setAutoDelete(nextState);

    window.electronAPI.setAutoDelete(nextState);
  };

  const toggleWhiteboardDots = () => {
    const nextState = !showWhiteboardDots;
    setShowWhiteboardDots(nextState);
    window.electronAPI.setShowWhiteboardDots(nextState);
  }

  const toggleAiHandwritingRecognition = () => {
    const nextState = !aiHandwritingRecognition;
    setAiHandwritingRecognition(nextState);

    window.electronAPI.setAiHandwritingRecognition(nextState);
  };

  const selectAppIconColor = (event) => {
    const iconColor = event.target.value;
    setAppIconColor(iconColor);

    window.electronAPI.setAppIconColor(iconColor);
  }

  const selectWhiteboardColor = (event) => {
    const nextColor = event.target.value;
    setWhiteboardColor(nextColor);

    window.electronAPI.setWhiteboardColor(nextColor);
  }

  const selectWhiteboardSizePercent = (event) => {
    const nextSizePercent = Number(event.target.value);
    setWhiteboardSizePercent(nextSizePercent);

    window.electronAPI.setWhiteboardSizePercent(nextSizePercent);
  }

  const applyLaserTime = (value) => {
    const newLaserTimeMs = Math.min(laserTimeMax, Math.max(laserTimeMin, Number(value)))

    if (newLaserTimeMs === laserTimeMs) return

    setLaserTimeMs(newLaserTimeMs)
    window.electronAPI.setLaserTimeMs(newLaserTimeMs)
  }

  const applyFadeDisappearAfter = (value) => {
    const ms = Math.min(fadeDisappearAfterMax, Math.max(fadeDisappearAfterMin, Number(value)))

    if (ms === fadeDisappearAfterMs) return

    setFadeDisappearAfterMs(ms)
    window.electronAPI.setFadeDisappearAfterMs(ms)
  }

  const applyFadeOutDurationTimeMs = (value) => {
    const ms = Math.min(fadeOutDurationTimeMsMax, Math.max(fadeOutDurationTimeMsMin, Number(value)))

    if (ms === fadeOutDurationTimeMs) return

    setFadeOutDurationTimeMs(ms)
    window.electronAPI.setFadeOutDurationTimeMs(ms)
  }

  const nextMainColor = () => {
    const nextColor = (mainColor + 1) % colorList.length;
    setMainColor(nextColor);

    window.electronAPI.setSwapColors([nextColor, secondaryColor]);
  }

  const nextSecondaryColor = () => {
    const nextColor = (secondaryColor + 1) % colorList.length;
    setSecondaryColor(nextColor);

    window.electronAPI.setSwapColors([mainColor, nextColor]);
  }

  const updateCustomColor = (colorName, hexColor) => {
    const normalized = hexColor ? hexColor.toUpperCase() : null;
    setCustomColors((prev) => {
      const next = { ...prev };
      if (!normalized) {
        delete next[colorName];
      } else {
        next[colorName] = normalized;
      }
      return next;
    });

    window.electronAPI.setCustomColor(colorName, normalized);
  }

  const selectDrawingMonitor = (event) => {
    const value = event.target.value;
    let newMonitor = {
      mode: 'auto' ,
      display_id: null,
      label: null
    };

    const display = displays.find(display => display.id === value);
    if (display) {
      newMonitor = {
        mode: 'fixed',
        display_id: value,
        label: display.label
      };
    }

    setDrawingMonitor(newMonitor);
    window.electronAPI.setDrawingMonitor(newMonitor);
  }

  const chooseScreenshotFolder = async () => {
    const chosen = await window.electronAPI.chooseScreenshotSavePath();
    if (chosen) {
      setScreenshotSavePath(chosen);
    }
  }

  const resetScreenshotFolder = async () => {
    await window.electronAPI.resetScreenshotSavePath();
    setScreenshotSavePath('');
  }

  return (
    <div className="settings-page">
      <div className="settings-sidebar-wrapper">
        <div className="settings-sidebar">
          <div
            className={`settings-sidebar-item ${activeTab === 'shortcuts' ? 'active' : ''}`}
            onClick={() => setActiveTab('shortcuts')}
          >
            <FaRegKeyboard className="icon" />
            Keyboard Shortcuts
          </div>

          <div
            className={`settings-sidebar-item ${activeTab === 'appearance' ? 'active' : ''}`}
            onClick={() => setActiveTab('appearance')}
          >
            <IoColorPaletteOutline className="icon" />
            Appearance
          </div>

          <div
            className={`settings-sidebar-item ${activeTab === 'application' ? 'active' : ''}`}
            onClick={() => setActiveTab('application')}
          >
            <IoApps className="icon" />
            Application
          </div>

          <div className="settings-sidebar-version">
            RebelDraw {appVersion}
          </div>
        </div>
      </div>

      <div className="settings-container-wrapper">
        {activeTab === 'shortcuts' && (
          <div className="settings-container">
            <div className="settings-header">
              <div className="settings-title">Shortcuts</div>
            </div>

            <div className="settings-content">
              <div className="settings-section">

                <ShortcutRow
                  title="Show/Hide App"
                  description="Toggles the main application window"
                  hint="Global shortcut"
                  shortcut={showHideApp}
                  onCheck={canRegisterShortcut}
                  onChange={(acc) => applyShortcut('key_binding_show_hide_app', acc)}
                  onReset={() => resetShortcut('key_binding_show_hide_app')}
                  onRemove={() => removeShortcut('key_binding_show_hide_app')}
                />

                <ShortcutRow
                  title="Show/Hide Toolset"
                  description="Toggles the status bar toolset dropdown"
                  shortcut={showHideToolbar}
                  onCheck={canRegisterShortcut}
                  onChange={(acc) => applyShortcut('key_binding_show_hide_toolbar', acc)}
                  onReset={() => resetShortcut('key_binding_show_hide_toolbar')}
                  onRemove={() => removeShortcut('key_binding_show_hide_toolbar')}
                />

                <ShortcutRow
                  title="Show/Hide Whiteboard"
                  description="Toggles the whiteboard overlay"
                  shortcut={showHideWhiteboard}
                  onCheck={canRegisterShortcut}
                  onChange={(acc) => applyShortcut('key_binding_show_hide_whiteboard', acc)}
                  onReset={() => resetShortcut('key_binding_show_hide_whiteboard')}
                  onRemove={() => removeShortcut('key_binding_show_hide_whiteboard')}
                />

                <ShortcutRow
                  title="Swap Colors"
                  description="Switches between the two color swap swatches"
                  shortcut={swapColors}
                  onCheck={canRegisterShortcut}
                  onChange={(acc) => applyShortcut('key_binding_swap_colors', acc)}
                  onReset={() => resetShortcut('key_binding_swap_colors')}
                  onRemove={() => removeShortcut('key_binding_swap_colors')}
                />

                <ShortcutRow
                  title="Clear Desk"
                  description="Clears all drawings from the whiteboard"
                  shortcut={clearDesk}
                  onCheck={canRegisterShortcut}
                  onChange={(acc) => applyShortcut('key_binding_clear_desk', acc)}
                  onReset={() => resetShortcut('key_binding_clear_desk')}
                  onRemove={() => removeShortcut('key_binding_clear_desk')}
                />

                <ShortcutRow
                  title="Pen Mode"
                  description="Switches to the pen drawing tool"
                  shortcut={toolPen}
                  onCheck={canRegisterShortcut}
                  onChange={(acc) => applyShortcut('key_binding_tool_pen', acc)}
                  onReset={() => resetShortcut('key_binding_tool_pen')}
                  onRemove={() => removeShortcut('key_binding_tool_pen')}
                />

                <ShortcutRow
                  title="Highlighter Mode"
                  description="Switches to the highlighter tool"
                  shortcut={toolHighlighter}
                  onCheck={canRegisterShortcut}
                  onChange={(acc) => applyShortcut('key_binding_tool_highlighter', acc)}
                  onReset={() => resetShortcut('key_binding_tool_highlighter')}
                  onRemove={() => removeShortcut('key_binding_tool_highlighter')}
                />

                <ShortcutRow
                  title="Laser Mode"
                  description="Switches to the laser pointer tool"
                  shortcut={toolLaser}
                  onCheck={canRegisterShortcut}
                  onChange={(acc) => applyShortcut('key_binding_tool_laser', acc)}
                  onReset={() => resetShortcut('key_binding_tool_laser')}
                  onRemove={() => removeShortcut('key_binding_tool_laser')}
                />

                <ShortcutRow
                  title="Text Mode"
                  description="Switches to the text tool"
                  shortcut={toolText}
                  onCheck={canRegisterShortcut}
                  onChange={(acc) => applyShortcut('key_binding_tool_text', acc)}
                  onReset={() => resetShortcut('key_binding_tool_text')}
                  onRemove={() => removeShortcut('key_binding_tool_text')}
                />

                <div className="settings-item">
                  <div className="settings-item-info">
                    <div className="settings-item-title">Color Swap</div>
                    <div className="settings-item-description">
                      Press {window.electronAPI.isMac ? 'Command+Shift+C' : 'Control+Shift+C'} to switch colors
                    </div>
                  </div>

                  <div className="settings-item-control">
                    <div className="color-swatches">
                      <div
                        onClick={nextMainColor}
                        className={`color-plate ${effectiveColors[mainColor].name}`}
                        style={isCustomizableColor(effectiveColors[mainColor]) ? { backgroundColor: effectiveColors[mainColor].color } : undefined}
                      ></div>

                      <HiSwitchHorizontal
                        className="icon icon--disabled"
                        title={`Press ${window.electronAPI.isMac ? 'Command+Shift+C' : 'Control+Shift+C'} to switch colors`}
                      />

                      <div
                        onClick={nextSecondaryColor}
                        className={`color-plate ${effectiveColors[secondaryColor].name}`}
                        style={isCustomizableColor(effectiveColors[secondaryColor]) ? { backgroundColor: effectiveColors[secondaryColor].color } : undefined}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'appearance' && (
          <div className="settings-container">
            <div className="settings-header">
              <div className="settings-title">Appearance</div>
            </div>

            <div className="settings-content">
              <div className="settings-section">

                <div className="settings-item">
                  <div className="settings-item-info">
                    <div className="settings-item-title">Color Palette</div>
                    <div className="settings-item-description">Click any color to customize it</div>
                  </div>

                  <div className="settings-item-control">
                    <div className="palette-customizer">
                      {effectiveColors.filter(isCustomizableColor).map((colorItem) => (
                        <label
                          key={colorItem.name}
                          className={`palette-swatch ${colorItem.name === 'color_white' ? 'palette-swatch--light' : ''}`}
                          style={{ backgroundColor: colorItem.color }}
                          title={`Customize ${getColorDisplayName(colorItem.name)} (${colorItem.color})`}
                        >
                          <input
                            type="color"
                            value={colorItem.color}
                            onChange={(e) => updateCustomColor(colorItem.name, e.target.value)}
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="settings-item">
                  <div className="settings-item-info">
                    <div className="settings-item-title">Hide Drawing Border</div>
                  </div>

                  <div className="settings-item-control">
                    <div
                      className={`toggle ${showDrawingBorder ? '' : 'active'}`}
                      onClick={toggleDrawingBorder}
                    ></div>
                  </div>
                </div>

                <div className="settings-item">
                  <div className="settings-item-info">
                    <div className="settings-item-title">Hide Cute Cursor</div>
                  </div>

                  <div className="settings-item-control">
                    <div
                      className={`toggle ${showCuteCursor ? '' : 'active'}`}
                      onClick={toggleCuteCursor}
                    ></div>
                  </div>
                </div>

                <div className="settings-item">
                  <div className="settings-item-info">
                    <div className="settings-item-title">Whiteboard Theme</div>
                  </div>

                  <div className="settings-item-control">
                    <div className="selectbar-container">
                      <select
                        className="selectbar"
                        value={whiteboardColor}
                        onChange={selectWhiteboardColor}
                      >
                        <option value="white">Light</option>
                        <option value="cream">Cream</option>
                        <option value="blue">Blue</option>
                        <option value="black">Dark</option>
                      </select>

                      <div className="selectbar-arrow">
                        <IoChevronDown className="icon" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="settings-item--nested">
                  <div className="settings-item">
                    <div className="settings-item--forward">
                      <IoChevronForward className="icon" />
                    </div>

                    <div className="settings-item-info">
                      <div className="settings-item-title">Whiteboard Grid</div>
                      <div className="settings-item-description">Show grid dots on the whiteboard</div>
                    </div>
                    <div className="settings-item-control">
                      <input type="checkbox" checked={showWhiteboardDots} onChange={toggleWhiteboardDots} />
                    </div>
                  </div>
                </div>

                <div className="settings-item--nested">
                  <div className="settings-item">
                    <div className="settings-item--forward">
                      <IoChevronForward className="icon" />
                    </div>

                    <div className="settings-item-info">
                      <div className="settings-item-title">Whiteboard Size</div>
                    </div>

                    <div className="settings-item-control">
                      <div className="selectbar-container">
                        <select
                          className="selectbar"
                          value={whiteboardSizePercent}
                          onChange={selectWhiteboardSizePercent}
                        >
                          <option value={80}>80%</option>
                          <option value={90}>90%</option>
                          <option value={100}>100%</option>
                        </select>

                        <div className="selectbar-arrow">
                          <IoChevronDown className="icon" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="settings-item">
                  <div className="settings-item-info">
                    <div className="settings-item-title">Fade start delay</div>
                    <div className="settings-item-description">Press SPACE to pause the timer</div>
                  </div>

                  <div className="settings-item-control">
                    <div className="stepper-container">
                      <div className="stepper-button" onClick={() => applyFadeDisappearAfter(fadeDisappearAfterMs - timeStep)}>
                        <FaMinus className="stepper-button--icon" />
                      </div>
                      <div className="stepper-value">{fadeDisappearAfterMs / 1000}s</div>
                      <div className="stepper-button" onClick={() => applyFadeDisappearAfter(fadeDisappearAfterMs + timeStep)}>
                        <FaPlus className="stepper-button--icon" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="settings-item--nested">
                  <div className="settings-item">
                    <div className="settings-item--forward">
                      <IoChevronForward className="icon" />
                    </div>

                    <div className="settings-item-info">
                      <div className="settings-item-title">Fade-out duration</div>
                      <div className="settings-item-description">Duration of the fade animation</div>
                    </div>

                    <div className="settings-item-control">
                      <div className="stepper-container">
                        <div className="stepper-button" onClick={() => applyFadeOutDurationTimeMs(fadeOutDurationTimeMs - timeStep)}>
                          <FaMinus className="stepper-button--icon" />
                        </div>
                        <div className="stepper-value">{fadeOutDurationTimeMs / 1000}s</div>
                        <div className="stepper-button" onClick={() => applyFadeOutDurationTimeMs(fadeOutDurationTimeMs + timeStep)}>
                          <FaPlus className="stepper-button--icon" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="settings-item">
                  <div className="settings-item-info">
                    <div className="settings-item-title">Laser Duration</div>
                    <div className="settings-item-description">Adjust how long the laser remains on screen</div>
                  </div>

                  <div className="settings-item-control">
                    <div className="stepper-container">
                      <div className="stepper-button" onClick={() => applyLaserTime(laserTimeMs - timeStep)}>
                        <FaMinus className="stepper-button--icon" />
                      </div>
                      <div className="stepper-value">{laserTimeMs / 1000}s</div>
                      <div className="stepper-button" onClick={() => applyLaserTime(laserTimeMs + timeStep)}>
                        <FaPlus className="stepper-button--icon" />
                      </div>
                    </div>
                  </div>
                </div>

              </div>
            </div>
          </div>
        )}

        {activeTab === 'application' && (
          <div className="settings-container">
            <div className="settings-header">
              <div className="settings-title">Application</div>
            </div>

            <div className="settings-content">
              <div className="settings-section">

                <div className="settings-item">
                  <div className="settings-item-info">
                    <div className="settings-item-title">App Icon Color</div>
                  </div>

                  <div className="settings-item-control">
                    <div className="selectbar-container">
                      <select
                        className="selectbar"
                        value={appIconColor}
                        onChange={selectAppIconColor}
                      >
                        <option value="default">Default</option>
                        <option value="white">White</option>
                        <option value="black">Black</option>
                      </select>

                      <div className="selectbar-arrow">
                        <IoChevronDown className="icon" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="settings-item">
                  <div className="settings-item-info">
                    <div className="settings-item-title">Lock drawing monitor</div>
                  </div>

                  <div className="settings-item-control">
                    <div className="selectbar-container">
                      <select
                        className="selectbar"
                        value={drawingMonitor.display_id || 'auto'}
                        onChange={selectDrawingMonitor}
                      >
                        <option value="auto">Auto</option>
                        {
                          displays.map(display => (
                            <option key={display.id} value={display.id}>{display.label}</option>
                          ))
                        }

                        {
                          drawingMonitor.mode === 'fixed' &&
                          !displays.find(display => display.id === drawingMonitor.display_id) &&
                            (
                              <option disabled value={drawingMonitor.display_id}>
                                {drawingMonitor.label} (disconnected)
                              </option>
                            )
                        }
                      </select>

                      <div className="selectbar-arrow">
                        <IoChevronDown className="icon" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="settings-item">
                  <div className="settings-item-info">
                    <div className="settings-item-title">Screenshot Save Folder</div>
                    <div
                      className="settings-item-description settings-item-path"
                      title={screenshotSavePath || defaultScreenshotSavePath}
                    >
                      {screenshotSavePath || `${defaultScreenshotSavePath} (Default)`}
                    </div>
                  </div>

                  <div className="settings-item-control">
                    {screenshotSavePath && (
                      <IoRefreshCircleOutline
                        className="icon"
                        title="Reset to Desktop"
                        onClick={resetScreenshotFolder}
                      />
                    )}
                    <button className="button" onClick={chooseScreenshotFolder}>Choose...</button>
                  </div>
                </div>

                <div className="settings-item">
                  <div className="settings-item-info">
                    <div className="settings-item-title">Auto Delete</div>
                    <div className="settings-item-description">Clear annotations when exiting Draw Mode</div>
                  </div>

                  <div className="settings-item-control">
                    <div
                      className={`toggle ${autoDelete ? 'active' : ''}`}
                      onClick={toggleAutoDelete}
                    ></div>
                  </div>
                </div>

                {AI_HANDWRITING_FEATURE_ENABLED && (
                  <div className="settings-item">
                    <div className="settings-item-info">
                      <div className="settings-item-title">AI Handwriting to Text</div>
                      <div className="settings-item-description">Replace hand-drawn letters with neat text while drawing with Pen</div>
                    </div>

                    <div className="settings-item-control">
                      <div
                        className={`toggle ${aiHandwritingRecognition ? 'active' : ''}`}
                        onClick={toggleAiHandwritingRecognition}
                      ></div>
                    </div>
                  </div>
                )}

                <div className="settings-item">
                  <div className="settings-item-info">
                    <div className="settings-item-title">Starts hidden on launch</div>
                  </div>

                  <div className="settings-item-control">
                    <div
                      className={`toggle ${startsHidden ? 'active' : ''}`}
                      onClick={toggleStartsHidden}
                    ></div>
                  </div>
                </div>

                <div className="settings-item">
                  <div className="settings-item-info">
                    <div className="settings-item-title">Launch on system startup</div>
                  </div>

                  <div className="settings-item-control">
                    <div
                      className={`toggle ${launchOnLogin ? 'active' : ''}`}
                      onClick={toggleLaunch}
                    ></div>
                  </div>
                </div>

                <div className="settings-item">
                  <div className="settings-item-info">
                    <div className="settings-item-title">Reset to defaults</div>
                  </div>

                  <div className="settings-item-control">
                    <button className="button" onClick={resetToOriginals}>Reset All</button>
                  </div>
                </div>
                
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Settings;
