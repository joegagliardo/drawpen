import React, { useEffect, useRef, useState } from 'react';
import './TrayToolbar.scss';
import { colorList } from '../../app_page/components/constants.js';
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
} from 'react-icons/fa';
import { FaFont } from 'react-icons/fa6';
import { GiLaserburn } from 'react-icons/gi';
import { LuSquareMousePointer, LuPenTool } from 'react-icons/lu';

const TOOLS = [
  { id: 'pen', label: 'Pen', Icon: FaPaintBrush },
  { id: 'highlighter', label: 'Highlighter', Icon: FaHighlighter },
  { id: 'eraser', label: 'Eraser', Icon: FaEraser },
  { id: 'text', label: 'Text', Icon: FaFont },
  { id: 'laser', label: 'Laser', Icon: GiLaserburn },
];

const WIDTH_SEGMENTS = 10;

const getColorTitle = (name) => {
  const map = {
    color_rainbow: 'Rainbow',
    color_red: 'Red',
    color_magenta: 'Magenta',
    color_orange: 'Orange',
    color_yellow: 'Yellow',
    color_green: 'Green',
    color_blue: 'Blue',
    color_purple: 'Purple',
    color_black: 'Black',
    color_white: 'White',
    color_clear: 'Clear',
  };
  return map[name] || name;
};

const getSliderAccentColor = (colorItem) => {
  if (!colorItem) return '#1E1E1E';
  if (['color_white', 'color_clear', 'color_rainbow'].includes(colorItem.name)) {
    return '#1E1E1E';
  }
  return colorItem.color;
};

const TrayToolbar = ({ initialState }) => {
  const [state, setState] = useState(initialState);
  const [layout, setLayout] = useState({ caretX: null, placement: 'bottom' });
  const [isDraggingWidth, setIsDraggingWidth] = useState(false);

  const wrapperRef = useRef(null);
  const widthTrackRef = useRef(null);

  useEffect(() => {
    const unsubscribeState = window.electronAPI.onSyncState((nextState) => {
      setState(nextState);
    });
    const unsubscribeLayout = window.electronAPI.onUpdateLayout((nextLayout) => {
      setLayout(nextLayout);
    });

    return () => {
      unsubscribeState();
      unsubscribeLayout();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        window.electronAPI.invokeHidePopover();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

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

  const isColorControlDisabled = ['laser', 'eraser'].includes(activeTool);
  const activeColorItem = colorList[activeColorIndex] || colorList[1];
  const sliderAccentColor = getSliderAccentColor(activeColorItem);
  const activeWidthSegment = Math.round(activeWidthIndex * 1.8);

  const handleSelectTool = (toolId) => {
    setState((prev) => ({ ...prev, activeTool: toolId, drawingMode: true }));
    window.electronAPI.invokeSelectTool(toolId);
  };

  const handleSelectColor = (index) => {
    if (isColorControlDisabled) return;
    setState((prev) => ({ ...prev, activeColorIndex: index }));
    window.electronAPI.invokeSelectColor(index);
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
            <span className="tray-section__meta">
              {isColorControlDisabled ? 'N/A' : getColorTitle(activeColorItem.name)}
            </span>
          </div>
          <div className="tray-colors-grid">
            {colorList.map((color, index) => (
              <button
                key={color.name}
                type="button"
                tabIndex={-1}
                disabled={isColorControlDisabled}
                className={`color-swatch ${color.name} ${!isColorControlDisabled && activeColorIndex === index ? 'active' : ''}`}
                onClick={() => handleSelectColor(index)}
                title={getColorTitle(color.name)}
              />
            ))}
          </div>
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
            title="About DrawPen"
          >
            <FaInfoCircle />
            <span>About</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            className="footer-btn footer-btn--danger"
            onClick={() => window.electronAPI.invokeQuitApp()}
            title="Quit DrawPen"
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
