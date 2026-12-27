import React, { useEffect, useRef, useState } from 'react';
import './TrayToolbar.scss';
import {
  defaultColorList,
  isCustomizableColor,
  getEffectiveColorList,
  getColorDisplayName,
} from '../../app_page/components/constants.js';
import {
  FaPaintBrush,
  FaHighlighter,
  FaEraser,
  FaRegTrashAlt,
  FaChalkboard,
  FaCamera,
  FaCog,
  FaInfoCircle,
  FaUndoAlt,
  FaPowerOff,
  FaSlidersH,
} from 'react-icons/fa';
import { FaFont } from 'react-icons/fa6';
import { GiLaserburn } from 'react-icons/gi';
import { LuSquareMousePointer, LuPenTool } from 'react-icons/lu';

const TOOLS = [
  { id: 'pen', label: 'Pen', Icon: FaPaintBrush },
  { id: 'highlighter', label: 'Highlighter', Icon: FaHighlighter },
  { id: 'laser', label: 'Laser', Icon: GiLaserburn },
  { id: 'text', label: 'Text', Icon: FaFont },
  { id: 'eraser', label: 'Eraser', Icon: FaEraser },
];

const WIDTH_SEGMENTS = 10;

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

const hexToHsv = (hex) => {
  const clean = (hex || '#FF0000').replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === r) h = 60 * (((g - b) / delta) % 6);
    else if (max === g) h = 60 * ((b - r) / delta + 2);
    else h = 60 * ((r - g) / delta + 4);
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : delta / max;
  const v = max;

  return { h, s, v };
};

const hsvToHex = (h, s, v) => {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 1);
  const val = clamp(v, 0, 1);

  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;

  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (n) => Math.round((n + m) * 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
};

const parseAccelerator = (shortcut) => {
  if (!shortcut || shortcut === '[NULL]') return null;

  const keyParts = shortcut.split('+');
  let mainKey = keyParts[keyParts.length - 1].toUpperCase();
  if (mainKey.length === 1 && mainKey >= '0' && mainKey <= '9') {
    mainKey = `DIGIT${mainKey}`;
  }

  return {
    wantMeta: keyParts.includes('Meta'),
    wantCtrl: keyParts.includes('Control'),
    wantAlt: keyParts.includes('Alt'),
    wantShift: keyParts.includes('Shift'),
    mainKey,
  };
};

const eventMatchesAccelerator = (event, shortcut) => {
  if (event.repeat) return false;
  const accel = parseAccelerator(shortcut);
  if (!accel) return false;

  const eventKey = (event.key || '').toUpperCase();
  const eventCode = (event.code || '').toUpperCase();
  const pressedKey = eventCode.startsWith('KEY')
    ? eventCode.slice(3)
    : (eventCode.startsWith('DIGIT') ? eventCode : eventKey);

  return (
    accel.mainKey === pressedKey &&
    accel.wantMeta === event.metaKey &&
    accel.wantCtrl === event.ctrlKey &&
    accel.wantShift === event.shiftKey &&
    accel.wantAlt === event.altKey
  );
};

const TrayToolbar = ({ initialState }) => {
  const [state, setState] = useState(initialState);
  const [layout, setLayout] = useState({ caretX: null, placement: 'bottom' });
  const [isDraggingWidth, setIsDraggingWidth] = useState(false);

  const [editingColorName, setEditingColorName] = useState(null);
  const [pickerHsv, setPickerHsv] = useState({ h: 0, s: 1, v: 1 });
  const [hexInput, setHexInput] = useState('#FF0000');
  const [dragTarget, setDragTarget] = useState(null);

  const wrapperRef = useRef(null);
  const widthTrackRef = useRef(null);
  const svAreaRef = useRef(null);
  const hueBarRef = useRef(null);
  const pickerHsvRef = useRef(pickerHsv);
  pickerHsvRef.current = pickerHsv;

  const effectiveColors = getEffectiveColorList(state.customColors);

  useEffect(() => {
    const unsubscribeState = window.electronAPI.onSyncState((nextState) => {
      setState(nextState);
    });
    const unsubscribeLayout = window.electronAPI.onUpdateLayout((nextLayout) => {
      setLayout(nextLayout);
    });
    const handleWindowBlur = () => {
      setEditingColorName(null);
      setDragTarget(null);
    };

    window.addEventListener('blur', handleWindowBlur);

    return () => {
      unsubscribeState();
      unsubscribeLayout();
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (eventMatchesAccelerator(event, state.keyBindingShowHideToolbar)) {
        event.preventDefault();
        setEditingColorName(null);
        window.electronAPI.invokeHidePopover();
        return;
      }

      if (eventMatchesAccelerator(event, state.keyBindingToolPen)) {
        event.preventDefault();
        setState((prev) => ({ ...prev, activeTool: 'pen', drawingMode: true }));
        window.electronAPI.invokeSelectTool('pen');
        return;
      }
      if (eventMatchesAccelerator(event, state.keyBindingToolHighlighter)) {
        event.preventDefault();
        setState((prev) => ({ ...prev, activeTool: 'highlighter', drawingMode: true }));
        window.electronAPI.invokeSelectTool('highlighter');
        return;
      }
      if (eventMatchesAccelerator(event, state.keyBindingToolLaser)) {
        event.preventDefault();
        setState((prev) => ({ ...prev, activeTool: 'laser', drawingMode: true }));
        window.electronAPI.invokeSelectTool('laser');
        return;
      }
      if (eventMatchesAccelerator(event, state.keyBindingToolText)) {
        event.preventDefault();
        setState((prev) => ({ ...prev, activeTool: 'text', drawingMode: true }));
        window.electronAPI.invokeSelectTool('text');
        return;
      }

      const isInputFocused = event.target && ['INPUT', 'TEXTAREA'].includes(event.target.tagName);
      const ctrlOrMeta = event.metaKey || event.ctrlKey;
      const isThicknessIncrease =
        !isInputFocused && !event.altKey && (
          (ctrlOrMeta && event.shiftKey && (event.code === 'Equal' || event.code === 'NumpadAdd' || event.key === '+' || event.key === '=')) ||
          (!ctrlOrMeta && (event.key === '+' || event.key === '=' || event.code === 'NumpadAdd'))
        );
      const isThicknessDecrease =
        !isInputFocused && !event.altKey && (
          (ctrlOrMeta && event.shiftKey && (event.code === 'Minus' || event.code === 'NumpadSubtract' || event.key === '-' || event.key === '_')) ||
          (!ctrlOrMeta && (event.key === '-' || event.code === 'NumpadSubtract'))
        );

      if (isThicknessIncrease || isThicknessDecrease) {
        event.preventDefault();
        const delta = isThicknessIncrease ? 1 : -1;
        const currentSegment = Math.round(state.activeWidthIndex * ((WIDTH_SEGMENTS - 1) / 5));
        const nextSegment = Math.max(0, Math.min(WIDTH_SEGMENTS - 1, currentSegment + delta));
        const nextWidthIndex = (nextSegment / (WIDTH_SEGMENTS - 1)) * 5;
        setState((prev) => ({ ...prev, activeWidthIndex: nextWidthIndex }));
        window.electronAPI.invokeSelectWidth(nextWidthIndex);
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        if (editingColorName) {
          setEditingColorName(null);
        } else {
          window.electronAPI.invokeHidePopover();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    state.keyBindingShowHideToolbar,
    state.keyBindingToolPen,
    state.keyBindingToolHighlighter,
    state.keyBindingToolLaser,
    state.keyBindingToolText,
    state.activeWidthIndex,
    editingColorName,
  ]);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const sendSize = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.ceil(rect.width);
      const height = Math.ceil(rect.height);
      if (width > 0 && height > 0) {
        window.electronAPI.invokeResizePopover({ width, height });
      }
    };

    const observer = new ResizeObserver(sendSize);
    observer.observe(el);
    sendSize();

    return () => observer.disconnect();
  }, []);

  const commitCustomColor = (colorName, hexColor) => {
    const normalized = hexColor ? hexColor.toUpperCase() : null;
    setState((prev) => {
      const nextCustom = { ...(prev.customColors || {}) };
      if (!normalized) {
        delete nextCustom[colorName];
      } else {
        nextCustom[colorName] = normalized;
      }
      return { ...prev, customColors: nextCustom };
    });
    window.electronAPI.invokeSetCustomColor(colorName, normalized);
  };

  const openColorEditor = (colorItem) => {
    if (!isCustomizableColor(colorItem)) return;
    setEditingColorName(colorItem.name);
    setPickerHsv(hexToHsv(colorItem.color));
    setHexInput(colorItem.color.toUpperCase());
  };

  const updateSvFromPointer = (clientX, clientY) => {
    const box = svAreaRef.current;
    if (!box || !editingColorName) return;

    const rect = box.getBoundingClientRect();
    const s = clamp((clientX - rect.left) / rect.width, 0, 1);
    const v = clamp(1 - (clientY - rect.top) / rect.height, 0, 1);

    const next = { ...pickerHsvRef.current, s, v };
    const hex = hsvToHex(next.h, next.s, next.v);
    pickerHsvRef.current = next;
    setPickerHsv(next);
    setHexInput(hex);
    commitCustomColor(editingColorName, hex);
  };

  const updateHueFromPointer = (clientX) => {
    const bar = hueBarRef.current;
    if (!bar || !editingColorName) return;

    const rect = bar.getBoundingClientRect();
    const h = clamp((clientX - rect.left) / rect.width, 0, 1) * 360;

    const next = { ...pickerHsvRef.current, h };
    const hex = hsvToHex(next.h, next.s, next.v);
    pickerHsvRef.current = next;
    setPickerHsv(next);
    setHexInput(hex);
    commitCustomColor(editingColorName, hex);
  };

  useEffect(() => {
    if (!dragTarget) return;

    const handlePointerMove = (event) => {
      if (dragTarget === 'sv') {
        updateSvFromPointer(event.clientX, event.clientY);
      } else if (dragTarget === 'hue') {
        updateHueFromPointer(event.clientX);
      }
    };

    const handlePointerUp = () => {
      setDragTarget(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragTarget, editingColorName]);

  const selectWidthFromPointer = (clientX) => {
    const track = widthTrackRef.current;
    if (!track) return;

    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const segmentIndex = Math.min(WIDTH_SEGMENTS - 1, Math.floor(ratio * WIDTH_SEGMENTS));
    const nextWidthIndex = (segmentIndex / (WIDTH_SEGMENTS - 1)) * 5;

    setState((prev) => ({ ...prev, activeWidthIndex: nextWidthIndex }));
    window.electronAPI.invokeSelectWidth(nextWidthIndex);
  };

  useEffect(() => {
    if (!isDraggingWidth) return;

    const handlePointerMove = (event) => {
      selectWidthFromPointer(event.clientX);
    };

    const handlePointerUp = () => {
      setIsDraggingWidth(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isDraggingWidth]);

  const {
    drawingMode,
    activeTool,
    activeColorIndex,
    activeWidthIndex,
    showWhiteboard,
  } = state;

  const isColorControlDisabled = activeTool === 'eraser';
  const activeColorItem = effectiveColors[activeColorIndex] || effectiveColors[3];
  const sliderAccentColor = '#1E1E1E';
  const activeWidthSegment = Math.round(activeWidthIndex * 1.8);

  const editingColorItem = editingColorName
    ? effectiveColors.find((c) => c.name === editingColorName)
    : null;
  const editingDefaultItem = editingColorName
    ? defaultColorList.find((c) => c.name === editingColorName)
    : null;
  const isEditingColorModified = !!(
    editingColorItem &&
    editingDefaultItem &&
    editingColorItem.color.toUpperCase() !== editingDefaultItem.color.toUpperCase()
  );

  const handleSelectTool = (toolId) => {
    if (toolId === 'eraser') {
      setEditingColorName(null);
    }
    setState((prev) => ({ ...prev, activeTool: toolId, drawingMode: true }));
    window.electronAPI.invokeSelectTool(toolId);
  };

  const handleSelectColor = (index) => {
    if (isColorControlDisabled) return;

    const clickedColor = effectiveColors[index];
    if (activeColorIndex === index) {
      if (isCustomizableColor(clickedColor)) {
        if (editingColorName === clickedColor.name) {
          setEditingColorName(null);
        } else {
          openColorEditor(clickedColor);
        }
      }
      return;
    }

    setState((prev) => ({ ...prev, activeColorIndex: index }));
    window.electronAPI.invokeSelectColor(index);

    if (editingColorName) {
      if (isCustomizableColor(clickedColor)) {
        openColorEditor(clickedColor);
      } else {
        setEditingColorName(null);
      }
    }
  };

  const handleContextMenuColor = (event, index) => {
    event.preventDefault();
    if (isColorControlDisabled) return;

    const clickedColor = effectiveColors[index];
    if (!isCustomizableColor(clickedColor)) return;

    if (activeColorIndex !== index) {
      setState((prev) => ({ ...prev, activeColorIndex: index }));
      window.electronAPI.invokeSelectColor(index);
    }
    openColorEditor(clickedColor);
  };

  const handleHexInputChange = (event) => {
    let val = event.target.value.toUpperCase();
    if (val && !val.startsWith('#')) {
      val = `#${val}`;
    }
    setHexInput(val);

    if (editingColorName && /^#[0-9A-F]{6}$/.test(val)) {
      setPickerHsv(hexToHsv(val));
      commitCustomColor(editingColorName, val);
    }
  };

  const handleResetEditingColor = () => {
    if (!editingColorName || !editingDefaultItem) return;
    commitCustomColor(editingColorName, null);
    setPickerHsv(hexToHsv(editingDefaultItem.color));
    setHexInput(editingDefaultItem.color.toUpperCase());
  };

  const handleSelectWidthSegment = (segmentIndex) => {
    const val = (segmentIndex / (WIDTH_SEGMENTS - 1)) * 5;
    setState((prev) => ({ ...prev, activeWidthIndex: val }));
    window.electronAPI.invokeSelectWidth(val);
  };

  const handleSetDrawMode = (enabled) => {
    setState((prev) => ({ ...prev, drawingMode: enabled }));
    window.electronAPI.invokeSetDrawMode(enabled);
  };

  const handleToggleWhiteboard = () => {
    setState((prev) => ({
      ...prev,
      showWhiteboard: !prev.showWhiteboard,
      drawingMode: !prev.showWhiteboard ? true : prev.drawingMode,
    }));
    window.electronAPI.invokeToggleWhiteboard();
  };

  const caretStyle = layout.caretX != null ? { left: `${layout.caretX}px` } : undefined;
  const huePureColor = hsvToHex(pickerHsv.h, 1, 1);

  return (
    <div
      ref={wrapperRef}
      className={`tray-popover tray-popover--${layout.placement || 'bottom'}`}
      style={{ '--active-width-slider-color': sliderAccentColor }}
    >
      <div className="tray-popover__caret" style={caretStyle} />

      <div className="tray-popover__card">
        {/* Mode Switcher */}
        <div className="tray-section tray-mode-switcher" role="group" aria-label="Mode">
          <button
            type="button"
            tabIndex={-1}
            className={`mode-btn ${drawingMode ? 'active' : ''}`}
            onClick={() => handleSetDrawMode(true)}
            title="Enable Draw Mode"
          >
            <LuPenTool className="mode-btn__icon" />
            <span>Draw</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            className={`mode-btn ${!drawingMode ? 'active' : ''}`}
            onClick={() => handleSetDrawMode(false)}
            title="Enable Pointer Mode"
          >
            <LuSquareMousePointer className="mode-btn__icon" />
            <span>Pointer</span>
          </button>
        </div>

        {/* Drawing Tools */}
        <div className="tray-section">
          <div className="tray-section__label">Tools</div>
          <div className="tray-tools-row">
            {TOOLS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                tabIndex={-1}
                className={`tool-btn ${activeTool === id ? 'active' : ''}`}
                onClick={() => handleSelectTool(id)}
                title={label}
              >
                <Icon className="tool-btn__icon" />
                <span className="tool-btn__label">{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Color Palette */}
        <div className={`tray-section ${isColorControlDisabled ? 'tray-section--disabled' : ''}`}>
          <div className="tray-section__header">
            <span className="tray-section__label">Color</span>
            <div className="tray-color-header-right">
              <span className="tray-section__meta">
                {isColorControlDisabled ? 'N/A' : getColorDisplayName(activeColorItem.name)}
              </span>
              {!isColorControlDisabled && isCustomizableColor(activeColorItem) && (
                <button
                  type="button"
                  tabIndex={-1}
                  className={`color-edit-toggle ${editingColorName ? 'active' : ''}`}
                  onClick={() => {
                    if (editingColorName === activeColorItem.name) {
                      setEditingColorName(null);
                    } else {
                      openColorEditor(activeColorItem);
                    }
                  }}
                  title="Customize selected color"
                >
                  <FaSlidersH />
                </button>
              )}
            </div>
          </div>
          <div className="tray-colors-grid">
            {effectiveColors.map((color, index) => {
              const customizable = isCustomizableColor(color);
              const isActive = !isColorControlDisabled && activeColorIndex === index;
              const colorTitle = customizable
                ? (isActive
                  ? `${getColorDisplayName(color.name)} — click to customize`
                  : `${getColorDisplayName(color.name)} (click active or right-click to customize)`)
                : getColorDisplayName(color.name);

              return (
                <button
                  key={color.name}
                  type="button"
                  tabIndex={-1}
                  disabled={isColorControlDisabled}
                  className={`color-swatch ${color.name} ${isActive ? 'active' : ''}`}
                  style={customizable ? { backgroundColor: color.color } : undefined}
                  onClick={() => handleSelectColor(index)}
                  onContextMenu={(e) => handleContextMenuColor(e, index)}
                  title={colorTitle}
                />
              );
            })}
          </div>

          {!isColorControlDisabled && editingColorItem && (
            <div className="tray-color-editor">
              <div
                ref={svAreaRef}
                className="color-editor__sv"
                style={{ backgroundColor: huePureColor }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDragTarget('sv');
                  updateSvFromPointer(e.clientX, e.clientY);
                }}
              >
                <div className="color-editor__sv-white" />
                <div className="color-editor__sv-black" />
                <div
                  className="color-editor__sv-thumb"
                  style={{
                    left: `${pickerHsv.s * 100}%`,
                    top: `${(1 - pickerHsv.v) * 100}%`,
                    backgroundColor: editingColorItem.color,
                  }}
                />
              </div>

              <div
                ref={hueBarRef}
                className="color-editor__hue"
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDragTarget('hue');
                  updateHueFromPointer(e.clientX);
                }}
              >
                <div
                  className="color-editor__hue-thumb"
                  style={{
                    left: `${(pickerHsv.h / 360) * 100}%`,
                    backgroundColor: huePureColor,
                  }}
                />
              </div>

              <div className="color-editor__controls">
                <span
                  className="color-editor__preview"
                  style={{ backgroundColor: editingColorItem.color }}
                />
                <input
                  type="text"
                  className="color-editor__hex"
                  value={hexInput}
                  maxLength={7}
                  onChange={handleHexInputChange}
                  aria-label="Hex color"
                />
                {isEditingColorModified && (
                  <button
                    type="button"
                    tabIndex={-1}
                    className="color-editor__btn"
                    onClick={handleResetEditingColor}
                    title={`Reset ${getColorDisplayName(editingColorItem.name)} to default`}
                  >
                    Default
                  </button>
                )}
                <button
                  type="button"
                  tabIndex={-1}
                  className="color-editor__btn color-editor__btn--done"
                  onClick={() => setEditingColorName(null)}
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Brush Size */}
        <div className="tray-section">
          <div className="tray-section__header">
            <span className="tray-section__label">Size</span>
            <span className="tray-section__meta">{activeWidthSegment + 1} / {WIDTH_SEGMENTS}</span>
          </div>
          <div
            ref={widthTrackRef}
            className="tray-width-track"
            onPointerDown={(event) => {
              setIsDraggingWidth(true);
              selectWidthFromPointer(event.clientX);
            }}
          >
            {[...Array(WIDTH_SEGMENTS)].map((_, i) => {
              const isActive = activeWidthSegment === i;
              const isFilled = i <= activeWidthSegment;
              return (
                <button
                  key={i}
                  type="button"
                  tabIndex={-1}
                  className={`width-segment ${isFilled ? 'filled' : ''} ${isActive ? 'active' : ''}`}
                  style={{ '--segment-height': `${4 + i * 2.4}px` }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setIsDraggingWidth(true);
                    handleSelectWidthSegment(i);
                  }}
                  title={`Size ${i + 1}`}
                />
              );
            })}
          </div>
        </div>

        {/* Canvas Actions */}
        <div className="tray-section tray-canvas-actions">
          <button
            type="button"
            tabIndex={-1}
            className={`action-btn ${showWhiteboard ? 'active' : ''}`}
            onClick={handleToggleWhiteboard}
            title={showWhiteboard ? 'Hide Whiteboard' : 'Show Whiteboard'}
          >
            <FaChalkboard className="action-btn__icon" />
            <span>Whiteboard</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            className="action-btn"
            onClick={() => window.electronAPI.invokeClearDesk()}
            title="Clear Desk"
          >
            <FaRegTrashAlt className="action-btn__icon" />
            <span>Clear</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            className="action-btn"
            onClick={() => window.electronAPI.invokeMakeScreenshot()}
            title="Capture Screen (Beta)"
          >
            <FaCamera className="action-btn__icon" />
            <span>Capture</span>
          </button>
        </div>

        {/* Footer Controls */}
        <div className="tray-footer">
          <button
            type="button"
            tabIndex={-1}
            className="footer-btn"
            onClick={() => window.electronAPI.invokeOpenSettings()}
            title="Settings"
          >
            <FaCog />
            <span>Settings</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            className="footer-btn"
            onClick={() => window.electronAPI.invokeResetApp()}
            title="Reset to original"
          >
            <FaUndoAlt />
            <span>Reset</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            className="footer-btn"
            onClick={() => window.electronAPI.invokeOpenAbout()}
            title="About RebelDraw"
          >
            <FaInfoCircle />
            <span>About</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            className="footer-btn footer-btn--danger"
            onClick={() => window.electronAPI.invokeQuitApp()}
            title="Quit RebelDraw"
          >
            <FaPowerOff />
            <span>Quit</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default TrayToolbar;
