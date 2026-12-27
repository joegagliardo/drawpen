import './Application.scss';

import React, { useCallback, useState, useEffect, useRef } from 'react';
import { throttle, debounce } from 'lodash';
import DrawDesk from './components/DrawDesk.js';
import CuteCursor from './components/CuteCursor.js';
import RippleEffect from './components/RippleEffect.js';
import Toast from './components/Toast.js';
import TextEditor from './components/TextEditor.js';
import { getLaserColors } from './components/drawer/figures.js';
import {
  filterClosePoints,
  getMouseCoordinates,
  distanceBetweenPoints,
  calculateCanvasTextWidth,
  applySoftSnap,
  applyAspectRatioLock,
} from './utils/general.js';
import {
  isOnFigure,
  isOverFigure,
  areFiguresIntersecting,
  getDotNameOnFigure,
  getDotOffsetCoordinates,
  dragFigure,
  resizeFigure,
  moveToCoordinates,
  calculateAspectRatio,
} from './utils/figureDetection.js';
import {
  recognizeHanddrawnLetter,
  computeStrokesBBox,
  mergeBBoxes,
  shouldMergeStrokeWithCluster,
  computeTextPlacementForBBox,
} from './utils/handwritingRecognizer.js';
import { FaPaintBrush, FaHighlighter, FaRegSquare, FaRegCircle, FaSquare, FaCircle, FaArrowRight, FaLongArrowAltRight, FaEraser, FaRegTrashAlt, FaAngleLeft, FaAngleRight, FaAngleUp, FaAngleDown, FaChalkboard } from "react-icons/fa";
import { AiOutlineLine } from "react-icons/ai";
import { GiLaserburn } from "react-icons/gi";
import { MdOutlineClose } from "react-icons/md";
import { FaFont } from "react-icons/fa6";
import { LuSquareMousePointer } from "react-icons/lu";
import FaMagicPaintBrush from "./components/icons/FaMagicPaintBrush.js";

import {
  fadeOutDestroyAfterMs,
  eraserTime,
  brushList,
  shapeList,
  colorList,
  applyCustomColors,
  widthList,
  minObjectDistance,
  pastCooldownMs,
  escDoubleTapMs,
  AI_HANDWRITING_FEATURE_ENABLED,
} from './constants.js'

const Icons = {
  DrawModeEnabled: LuSquareMousePointer,
  Close: MdOutlineClose,
  Brush: FaPaintBrush,
  MagicBrush: FaMagicPaintBrush,
  Arrow: FaArrowRight,
  FlatArrow: FaLongArrowAltRight,
  Rectangle: FaRegSquare,
  RectangleFilled: FaSquare,
  Oval: FaRegCircle,
  OvalFilled: FaCircle,
  Line: AiOutlineLine,
  Text: FaFont,
  Highlighter: FaHighlighter,
  Laser: GiLaserburn,
  Eraser: FaEraser,
  Trash: FaRegTrashAlt,
  AngleLeft: FaAngleLeft,
  AngleRight: FaAngleRight,
  AngleUp: FaAngleUp,
  AngleDown: FaAngleDown,
  Whiteboard: FaChalkboard,
};

const Application = (settings) => {
  // console.log('App render');

  const initialColorDeg = Math.random() * 360
  const initialActiveTool = settings.tool_bar_active_tool
  const initialActiveColor = settings.tool_bar_active_color_index
  const initialActiveWidth = settings.tool_bar_active_weight_index
  const initialShowWhiteboard = settings.show_whiteboard
  const initialWhiteboardColor = settings.whiteboard_color
  const initialWhiteboardSizePercent = settings.whiteboard_size_percent
  const initialShowDrawingBorder = settings.show_drawing_border
  const initialShowCuteCursor = settings.show_cute_cursor
  const initialToolbarDefaultBrush = settings.tool_bar_default_brush
  const initialToolbarDefaultFigure = shapeList.includes(settings.tool_bar_default_figure)
    ? settings.tool_bar_default_figure
    : shapeList[0]
  const [initialMainColorIndex, initialSecondaryColorIndex] = settings.swap_colors_indexes
  const initialLaserTime = settings.laser_time
  const initialFadeDisappearAfterMs = settings.fade_disappear_after_ms
  const initialFadeOutDurationTimeMs = settings.fade_out_duration_time_ms

  const key_show_hide_toolbar       = settings.key_binding_show_hide_toolbar
  const key_show_hide_whiteboard    = settings.key_binding_show_hide_whiteboard
  const key_swap_colors             = settings.key_binding_swap_colors
  const key_clear_desk              = settings.key_binding_clear_desk
  const key_tool_pen                = settings.key_binding_tool_pen
  const key_tool_highlighter        = settings.key_binding_tool_highlighter
  const key_tool_laser              = settings.key_binding_tool_laser
  const key_tool_text               = settings.key_binding_tool_text
  const key_binding_open_settings   = settings.key_binding_open_settings
  const key_binding_make_screenshot = settings.key_binding_make_screenshot

  let initialFigures = []

  if (process.env.NODE_ENV === 'development') {
    initialFigures = [
      { id: Date.now() + 0, type: 'arrow',     colorIndex: 0, widthIndex: 2, points: [[100, 100], [400, 100]], rainbowColorDeg: (Math.random() * 360) },
      { id: Date.now() + 1, type: 'line',      colorIndex: 0, widthIndex: 2, points: [[100, 200], [400, 200]], rainbowColorDeg: 250 },
      { id: Date.now() + 2, type: 'rectangle', colorIndex: 0, widthIndex: 2, points: [[70, 150], [450, 250]],  rainbowColorDeg: (Math.random() * 360), ratio: 1 },
      { id: Date.now() + 3, type: 'oval',      colorIndex: 0, widthIndex: 2, points: [[100, 300], [400, 450]], rainbowColorDeg: (Math.random() * 360), ratio: 1 },
      { id: Date.now() + 4, type: 'text',      colorIndex: 2, widthIndex: 2, points: [[152, 118]],             rainbowColorDeg: (Math.random() * 360), text: 'Hello World', width: 400, height: 150, scale: 1 },
    ]
  }

  const [rainbowColorDeg, updateRainbowColorDeg] = useState(initialColorDeg);
  const [mouseCoordinates, setMouseCoordinates] = useState({ x: 0, y: 0 });
  const [allFigures, setAllFigures] = useState(initialFigures);
  const [allLaserFigures, setLaserFigure] = useState([]);
  const [allEraserFigures, setEraserFigure] = useState([]);
  const [allFadeFigures, setFadeFigures] = useState([]);
  const [activeTool, setActiveTool] = useState(initialActiveTool);
  const [activeFigureInfo, setActiveFigureInfo] = useState(null);
  const [activeColorIndex, setActiveColorIndex] = useState(initialActiveColor);
  const [activeWidthIndex, setActiveWidthIndex] = useState(initialActiveWidth);
  const [isDrawing, setIsDrawing] = useState(false);
  const [textEditorContainer, setTextEditorContainer] = useState(null);
  const [cursorType, setCursorType] = useState('crosshair');
  const [showWhiteboard, setShowWhiteboard] = useState(initialShowWhiteboard);
  const [whiteboardColor, setWhiteboardColor] = useState(initialWhiteboardColor);
  const [whiteboardSizePercent, setWhiteboardSizePercent] = useState(initialWhiteboardSizePercent);
  const [toolbarLastActiveBrush, setToolbarLastActiveBrush] = useState(initialToolbarDefaultBrush);
  const [toolbarLastActiveFigure, setToolbarLastActiveFigure] = useState(initialToolbarDefaultFigure);
  const [rippleEffects, setRippleEffects] = useState([]);
  const [undoStackFigures, setUndoStackFigures] = useState([]);
  const [redoStackFigures, setRedoStackFigures] = useState([]);
  const [clipboardFigure, setClipboardFigure] = useState(null);
  const [isShiftPressed, setIsShiftPressed] = useState(false);
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [isFadeDrawing, setIsFadeDrawing] = useState(false);
  const [showDrawingBorder, setShowDrawingBorder] = useState(initialShowDrawingBorder);
  const [showCuteCursor, setShowCuteCursor] = useState(initialShowCuteCursor);
  const [showWhiteboardDots, setShowWhiteboardDots] = useState(settings.show_whiteboard_dots);
  const [aiHandwriting, setAiHandwriting] = useState(
    AI_HANDWRITING_FEATURE_ENABLED && (settings.ai_handwriting_recognition ?? false)
  );
  const [autoDelete, setAutoDelete] = useState(settings.auto_delete);
  const [mainColorIndex, setMainColorIndex] = useState(initialMainColorIndex);
  const [secondaryColorIndex, setSecondaryColorIndex] = useState(initialSecondaryColorIndex);
  const [customColors, setCustomColors] = useState(() => {
    const initial = settings.custom_colors || {};
    applyCustomColors(initial);
    return initial;
  });
  const [toastInfo, setToastInfo] = useState(null);
  const [fadeOpacity, setFadeOpacity] = useState(1.0);
  const [widthBadgeValue, setWidthBadgeValue] = useState(null);
  const widthBadgeTimerRef = useRef(null);

  const triggerWidthBadge = useCallback((nextWidthIndex) => {
    const sizeNumber = Math.round(nextWidthIndex * 1.8) + 1;
    setWidthBadgeValue(sizeNumber);
    if (widthBadgeTimerRef.current) {
      clearTimeout(widthBadgeTimerRef.current);
    }
    widthBadgeTimerRef.current = setTimeout(() => {
      setWidthBadgeValue(null);
      widthBadgeTimerRef.current = null;
    }, 2000);
  }, []);

  useEffect(() => {
    return () => {
      if (widthBadgeTimerRef.current) {
        clearTimeout(widthBadgeTimerRef.current);
      }
    };
  }, []);

  const activeFigureInfoRef = useRef(activeFigureInfo);
  useEffect(() => {
    activeFigureInfoRef.current = activeFigureInfo;
  }, [activeFigureInfo]);

  useEffect(() => {
    window.electronAPI.onResetScreen(handleReset);
    window.electronAPI.onRefreshSettings(handleRefreshSettings);
    window.electronAPI.onApplyToolbarState(handleApplyToolbarState);
    window.electronAPI.onShowNotification(handleShowNotification);
  }, []);

  const lastPasteAtRef = useRef(0);
  const lastEscapeAtRef = useRef(0);

  const allFiguresRef = useRef(allFigures);
  useEffect(() => {
    allFiguresRef.current = allFigures;
  }, [allFigures]);

  const aiHandwritingRef = useRef(aiHandwriting);
  useEffect(() => {
    aiHandwritingRef.current = aiHandwriting;
  }, [aiHandwriting]);

  const pendingHandwritingRef = useRef(null);
  const nextHandwritingIdRef = useRef(1);

  const cancelPendingHandwriting = useCallback(() => {
    const pending = pendingHandwritingRef.current;
    if (pending && pending.timerId) {
      clearTimeout(pending.timerId);
    }
    pendingHandwritingRef.current = null;
  }, []);

  const flushPendingHandwriting = useCallback(() => {
    const pending = pendingHandwritingRef.current;
    if (!pending) return;

    if (pending.timerId) {
      clearTimeout(pending.timerId);
    }
    pendingHandwritingRef.current = null;

    if (!AI_HANDWRITING_FEATURE_ENABLED || !aiHandwritingRef.current) return;

    const currentFigures = allFiguresRef.current;
    const idSet = new Set(pending.figureIds);
    const liveClusterFigures = currentFigures.filter((f) => idSet.has(f.id));

    // Abort if any stroke in the cluster was erased or undone
    if (liveClusterFigures.length !== pending.figureIds.length) {
      return;
    }

    const strokes = liveClusterFigures.map((f) => f.points);
    const nearbyTextFigures = currentFigures.filter((f) => f.type === 'text');

    const result = recognizeHanddrawnLetter(strokes, {
      nearbyTextFigures,
      widthIndex: pending.widthIndex,
    });

    if (!result) return;

    const placement = computeTextPlacementForBBox(result.char, result.bbox, pending.widthIndex);

    const textFigure = {
      id: Date.now() * 1000 + (nextHandwritingIdRef.current++ % 1000),
      type: 'text',
      colorIndex: pending.colorIndex,
      widthIndex: pending.widthIndex,
      rainbowColorDeg: pending.rainbowColorDeg,
      text: result.char,
      points: [placement.startAt],
      scale: placement.scale,
      width: placement.width,
      height: placement.height,
    };

    setAllFigures((prevFigures) => {
      const existing = prevFigures.filter((f) => idSet.has(f.id));
      if (existing.length !== pending.figureIds.length) {
        return prevFigures;
      }

      const firstIdx = prevFigures.findIndex((f) => idSet.has(f.id));
      const remaining = prevFigures.filter((f) => !idSet.has(f.id));
      remaining.splice(firstIdx, 0, textFigure);
      allFiguresRef.current = remaining;
      return remaining;
    });

    setUndoStackFigures((prevUndoStack) => [
      ...prevUndoStack,
      { type: 'replace', removedFigures: liveClusterFigures, addedFigures: [textFigure] },
    ]);
    setRedoStackFigures([]);
  }, []);

  useEffect(() => {
    return () => {
      cancelPendingHandwriting();
    };
  }, [cancelPendingHandwriting]);

  const handleKeyDown = useCallback((event) => {
    const eventKey = (event.key || '').toLowerCase();
    const eventCode = (event.code || '').toLowerCase();
    const ctrlOrMeta = event.ctrlKey || event.metaKey;
    const shiftKey = event.shiftKey;
    const eventRepeat = event.repeat;

    const direction = shiftKey ? -1 : 1;

    if (textEditorContainer) {
      return
    }

    if (eventKey === 'shift' && !eventRepeat) {
      setIsShiftPressed(true);
    }

    if (eventCode === 'space' && !eventRepeat) {
      setIsSpacePressed(true);
    }

    if (isDrawing || isActiveFigureMoving()) {
      return
    }

    // Dynamic keyboard shortcuts
    if (eventMatches(event, key_show_hide_toolbar)) {
      event.preventDefault();
      handleToggleToolbar();
      return
    }
    if (eventMatches(event, key_show_hide_whiteboard)) {
      event.preventDefault();
      handleToggleWhiteboard();
      return
    }
    if (eventMatches(event, key_swap_colors)) {
      event.preventDefault();
      if (activeTool !== 'eraser') {
        if (activeColorIndex !== mainColorIndex) {
          handleChangeColor(mainColorIndex);
        } else if (activeColorIndex !== secondaryColorIndex) {
          handleChangeColor(secondaryColorIndex);
        }
      }
      return
    }
    if (eventMatches(event, key_clear_desk)) {
      event.preventDefault();
      handleReset();
      return
    }
    if (eventMatches(event, key_tool_pen)) {
      event.preventDefault();
      handleChangeTool('pen');
      return
    }
    if (eventMatches(event, key_tool_highlighter)) {
      event.preventDefault();
      handleChangeTool('highlighter');
      return
    }
    if (eventMatches(event, key_tool_laser)) {
      event.preventDefault();
      handleChangeTool('laser');
      return
    }
    if (eventMatches(event, key_tool_text)) {
      event.preventDefault();
      handleChangeTool('text');
      return
    }
    if (eventMatches(event, key_binding_open_settings)) {
      event.preventDefault();
      invokeOpenSettings();
      return
    }
    if (eventMatches(event, key_binding_make_screenshot)) {
      event.preventDefault();
      invokeMakeScreenshot();
      return
    }

    const isThicknessIncrease =
      !event.altKey && (
        (ctrlOrMeta && shiftKey && (eventCode === 'equal' || eventCode === 'numpadadd' || event.key === '+' || event.key === '=')) ||
        (!ctrlOrMeta && (event.key === '+' || event.key === '=' || eventCode === 'numpadadd'))
      );
    const isThicknessDecrease =
      !event.altKey && (
        (ctrlOrMeta && shiftKey && (eventCode === 'minus' || eventCode === 'numpadsubtract' || event.key === '-' || event.key === '_')) ||
        (!ctrlOrMeta && (event.key === '-' || eventCode === 'numpadsubtract'))
      );

    if (isThicknessIncrease || isThicknessDecrease) {
      event.preventDefault();
      const WIDTH_SEGMENTS = 10;
      const currentSegment = Math.round(activeWidthIndex * ((WIDTH_SEGMENTS - 1) / 5));
      const delta = isThicknessIncrease ? 1 : -1;
      const nextSegment = Math.max(0, Math.min(WIDTH_SEGMENTS - 1, currentSegment + delta));
      const nextWidthIndex = (nextSegment / (WIDTH_SEGMENTS - 1)) * 5;
      handleChangeWidth(nextWidthIndex);
      triggerWidthBadge(nextWidthIndex);
      return
    }

    // Static keyboard shortcuts
    switch (eventKey) {
      case 'v': {
        if (ctrlOrMeta) {
          if (clipboardFigure) {
            const now = Date.now();
            if (now - lastPasteAtRef.current < pastCooldownMs) return;
            lastPasteAtRef.current = now;

            const { x, y } = mouseCoordinates;

            const newFigure = {
              ...clipboardFigure,
              id: Date.now(),
              points: moveToCoordinates(clipboardFigure, x, y),
            };

            setActiveFigureInfo({ id: newFigure.id, x, y });
            setAllFigures(prevAllFigures => [...prevAllFigures, newFigure]);

            setUndoStackFigures(prevUndoStack => [...prevUndoStack, { type: 'add', figures: [newFigure] }]);
            setRedoStackFigures([]);
          }
        }

        break;
      }
      case 'c': {
        if (ctrlOrMeta) {
          if (activeFigureInfo) {
            const activeFigure = findActiveFigure();

            setClipboardFigure({
              ...activeFigure,
              points: activeFigure.points.map(p => [...p]) // Avoid mutation
            });
          }
        }

        break;
      }
      case 'z': {
        if (ctrlOrMeta) {
          if (activeFigureInfo) {
            setActiveFigureInfo(null);
            break;
          }

          // REDO:
          if (shiftKey) {
            cancelPendingHandwriting();
            if (redoStackFigures.length > 0) {
              const lastAction = redoStackFigures.at(-1);
              let newActiveFigures

              if (lastAction.type === 'add') {
                newActiveFigures = [...allFigures, ...lastAction.figures];
              }

              if (lastAction.type === 'remove') {
                newActiveFigures = allFigures.filter(figure => !lastAction.figures.some(f => f.id === figure.id))
              }

              if (lastAction.type === 'replace') {
                const removedIds = new Set(lastAction.removedFigures.map(f => f.id));
                newActiveFigures = [...allFigures.filter(figure => !removedIds.has(figure.id)), ...lastAction.addedFigures];
              }

              setAllFigures(newActiveFigures);
              setUndoStackFigures(prevUndoStack => [...prevUndoStack, lastAction]);
              setRedoStackFigures(prevRedoStack => prevRedoStack.slice(0, -1));
            }

            break;
          }

          // UNDO:
          cancelPendingHandwriting();
          if (undoStackFigures.length > 0) {
            const lastAction = undoStackFigures.at(-1);
            let newActiveFigures

            if (lastAction.type === 'add') {
              newActiveFigures = allFigures.filter(figure => !lastAction.figures.some(f => f.id === figure.id))
            }

            if (lastAction.type === 'remove') {
              newActiveFigures = [...allFigures, ...lastAction.figures];
            }

            if (lastAction.type === 'replace') {
              const addedIds = new Set(lastAction.addedFigures.map(f => f.id));
              newActiveFigures = [...allFigures.filter(figure => !addedIds.has(figure.id)), ...lastAction.removedFigures];
            }

            setAllFigures(newActiveFigures);
            setUndoStackFigures(prevUndoStack => prevUndoStack.slice(0, -1));
            setRedoStackFigures(prevRedoStack => [...prevRedoStack, lastAction]);
          }
        }
        break;
      }
      case 'arrowleft':
      case 'arrowright':
      case 'arrowup':
      case 'arrowdown': {
        if (activeFigureInfo) {
          const activeFigure = findActiveFigure()

          let offset = 2;
          if (shiftKey) { offset *= 5 }

          const directionMap = {
            arrowleft:  [-offset, 0],
            arrowright: [offset, 0],
            arrowup:    [0, -offset],
            arrowdown:  [0, offset],
          };

          const [dx, dy] = directionMap[eventKey];

          activeFigure.points.forEach((point) => {
            point[0] += dx;
            point[1] += dy;
          });

          setAllFigures([...allFigures]);
        }
        break;
      }
      case 'delete':
      case 'backspace': {
        if (activeFigureInfo) {
          const figureToRemove = allFigures.find(figure => figure.id === activeFigureInfo.id);
          const newActiveFigures = allFigures.filter(figure => figure.id !== activeFigureInfo.id)

          setActiveFigureInfo(null);
          setAllFigures(newActiveFigures);

          setUndoStackFigures(prevUndoStack => [...prevUndoStack, { type: 'remove', figures: [figureToRemove] }]);
          setRedoStackFigures([]);
        }
        break;
      }
      case 'enter': {
        if (activeFigureInfo) {
          const activeFigure = findActiveFigure()

          if (activeFigure.type === 'text') {
            activateTextEditor(activeFigure);

            event.preventDefault();
          }
        }
        break;
      }
      case 'escape': {
        if (eventRepeat) break;

        if (activeFigureInfo) {
          setActiveFigureInfo(null);
          break;
        }

        const now = Date.now();
        if (now - lastEscapeAtRef.current < escDoubleTapMs) {
          lastEscapeAtRef.current = 0;
          invokePointerMode();
        } else {
          lastEscapeAtRef.current = now;
        }

        break;
      }
      case 'e': {
        handleChangeTool('eraser');
        break;
      }
    }

    switch (eventCode) {
      case 'digit1': {
        let nextBrush = toolbarLastActiveBrush;

        if (activeTool === toolbarLastActiveBrush) {
          const activeBrushIndex = brushList.indexOf(activeTool);
          const nextBrushIndex = (activeBrushIndex + direction + brushList.length) % brushList.length;

          nextBrush = brushList[nextBrushIndex];
        }

        handleChangeTool(nextBrush);
        break;
      }
      case 'digit2': {
        let nextShape = toolbarLastActiveFigure;

        if (activeTool === toolbarLastActiveFigure) {
          const activeShapeIndex = shapeList.indexOf(activeTool);
          const nextShapeIndex = (activeShapeIndex + direction + shapeList.length) % shapeList.length;

          nextShape = shapeList[nextShapeIndex];
        }

        handleChangeTool(nextShape);
        break;
      }
      case 'digit3': {
        handleChangeTool('text');
        break;
      }
      case 'digit4': {
        handleChangeTool('highlighter');
        break;
      }
      case 'digit5': {
        handleChangeTool('laser');
        break;
      }
      case 'digit6': {
        handleChangeTool('eraser');
        break;
      }
      case 'digit7': {
        if (activeTool === 'eraser') {
          break;
        }
        const nextColorIndex = (activeColorIndex + direction + colorList.length) % colorList.length;

        handleChangeColor(nextColorIndex);
        break;
      }
      case 'digit8': {
        const nextWidthIndex = Math.max(0, Math.min(widthList.length - 1, Math.round(activeWidthIndex + direction)));

        handleChangeWidth(nextWidthIndex);
        triggerWidthBadge(nextWidthIndex);
        break;
      }
    }
  }, [allFigures, undoStackFigures, redoStackFigures, clipboardFigure, isDrawing, activeFigureInfo, activeTool, activeColorIndex, activeWidthIndex, toolbarLastActiveBrush, toolbarLastActiveFigure, textEditorContainer, mouseCoordinates, mainColorIndex, secondaryColorIndex]);

  const handleKeyUp = useCallback((event) => {
    const eventKey = (event.key || '').toLowerCase();
    const eventCode = (event.code || '').toLowerCase();

    if (textEditorContainer) {
      return
    }

    if (eventKey === 'shift') {
      setIsShiftPressed(false);
    }

    if (eventCode === 'space') {
      setIsSpacePressed(false);

      event.preventDefault();
    }
  }, [textEditorContainer]);

  const parseAccelerator = (shortcut) => {
    if (!shortcut) return null
    if (shortcut === '[NULL]') return null

    const keyParts = shortcut.split('+')
    let mainKey = keyParts[keyParts.length - 1].toUpperCase();

    if (mainKey.length === 1 && mainKey >= '0' && mainKey <= '9') {
      mainKey = `DIGIT${mainKey}`;
    }

    return {
      wantMeta: keyParts.includes('Meta'),
      wantCtrl: keyParts.includes('Control'),
      wantAlt: keyParts.includes('Alt'),
      wantShift: keyParts.includes('Shift'),
      mainKey: mainKey,
    };
  }

  const eventMatches = (event, shortcut) => {
    const eventKey = (event.key || '').toUpperCase()
    const eventCode = (event.code || '').toUpperCase()
    const ctrlKey = event.ctrlKey
    const metaKey = event.metaKey
    const shiftKey = event.shiftKey
    const eventRepeat = event.repeat

    if (eventRepeat) return false;

    const accelOptions = parseAccelerator(shortcut);
    if (!accelOptions) return false;

    const pressedKey = eventCode.startsWith('KEY')
      ? eventCode.slice(3)
      : (eventCode.startsWith('DIGIT') ? eventCode : eventKey);

    return (
      (accelOptions.mainKey === pressedKey) &&
      (accelOptions.wantMeta === metaKey) &&
      (accelOptions.wantCtrl === ctrlKey) &&
      (accelOptions.wantShift === shiftKey) &&
      (accelOptions.wantAlt === event.altKey)
    )
  };

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handleKeyDown, handleKeyUp]);

  const firstSyncLaunch = useRef(true);
  useEffect(() => {
    if (firstSyncLaunch.current) {
      firstSyncLaunch.current = false;
      return;
    }

    window.electronAPI.invokeSyncToolbarState({
      activeTool,
      activeColorIndex,
      activeWidthIndex,
      showWhiteboard,
    });
  }, [activeTool, activeColorIndex, activeWidthIndex, showWhiteboard]);

  const firstLaunch = useRef(true);
  useEffect(() => {
    if (firstLaunch.current) {
      firstLaunch.current = false;
      return;
    }

    if (activeTool === 'eraser') {
      return;
    }

    const debouncedUpdateSettings = debounce(() => {
      invokeSetSettings({
        show_whiteboard: showWhiteboard,
        tool_bar_active_tool: activeTool,
        tool_bar_active_color_index: activeColorIndex,
        tool_bar_active_weight_index: activeWidthIndex,
        tool_bar_default_brush: toolbarLastActiveBrush,
        tool_bar_default_figure: toolbarLastActiveFigure,
        ai_handwriting_recognition: aiHandwriting,
      });
    }, 300);

    debouncedUpdateSettings();

    return () => {
      debouncedUpdateSettings.cancel();
    };
  }, [showWhiteboard, activeTool, activeColorIndex, activeWidthIndex, toolbarLastActiveBrush, toolbarLastActiveFigure, aiHandwriting]);

  useEffect(() => {
    if (!activeFigureInfo) { return }

    const activeFigure = findActiveFigure();

    setActiveColorIndex(activeFigure.colorIndex)
    setActiveWidthIndex(activeFigure.widthIndex)
  }, [activeFigureInfo])

  const allLasersFiguresByRef = useRef(null)
  useEffect(() => {
    allLasersFiguresByRef.current = allLaserFigures;
  }, [allLaserFigures]);

  const allErasersFiguresByRef = useRef(null)
  useEffect(() => {
    allErasersFiguresByRef.current = allEraserFigures;
  }, [allEraserFigures]);

  const idleTimerRef = useRef(null);
  const fadeRafRef = useRef(null);
  const allFadeFiguresByRef = useRef(null)
  useEffect(() => {
    allFadeFiguresByRef.current = allFadeFigures;
  }, [allFadeFigures]);

  useEffect(() => {
    const fadePaused = isSpacePressed || isFadeDrawing;

    if (fadePaused) {
      resetFadeTimer();
    }

    if (!fadePaused && allFadeFiguresByRef.current.length > 0) {
      startIdleTimer();
    }
  }, [isSpacePressed, isFadeDrawing]);

  const startIdleTimer = () => {
    resetFadeTimer();

    idleTimerRef.current = setTimeout(() => {
      idleTimerRef.current = null;
      startFading();
    }, initialFadeDisappearAfterMs);
  }

  const resetFadeTimer = useCallback(() => {
    setFadeOpacity(1.0);

    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }

    if (fadeRafRef.current) {
      cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
  }, []);

  const getFadeOpacity = (elapsedMs, opacityDuration) => {
    let progress = 1 - (elapsedMs / opacityDuration);

    if (progress < 0) progress = 0; // clamp to 0..1
    if (progress > 1) progress = 1;

    return Math.round(progress * 100) / 100; // round to 0.01
  };

  const startFading = () => {
    const fadeStartAt = Date.now();
    let memoLastOpacity = null;

    const tick = () => {
      if (!fadeRafRef.current) return;

      const now = Date.now();
      const elapsedMs = now - fadeStartAt;
      const opacity = getFadeOpacity(elapsedMs, initialFadeOutDurationTimeMs)

      if (memoLastOpacity !== opacity) {
        memoLastOpacity = opacity;

        setFadeOpacity(opacity);
      }

      if (elapsedMs >= (initialFadeOutDurationTimeMs + fadeOutDestroyAfterMs)) {
        setFadeFigures([]);

        fadeRafRef.current = null;
        return;
      }

      fadeRafRef.current = requestAnimationFrame(tick);
    };

    fadeRafRef.current = requestAnimationFrame(tick);
  }

  const isActiveFigureMoving = () => {
    return activeFigureInfo && (activeFigureInfo.dragging || activeFigureInfo.resizing)
  }

  const findActiveFigure = () => {
    return allFigures.find((figure) => figure.id === activeFigureInfo.id);
  }

  const scheduleClearLaserTail = (id) => {
    // https://felixgerschau.com/react-hooks-settimeout/
    setTimeout(() => {
      const updatedLaserFigures = clearTail(id, allLasersFiguresByRef.current);

      setLaserFigure([...updatedLaserFigures])
    }, initialLaserTime)
  }

  const scheduleClearEraserTail = (id) => {
    setTimeout(() => {
      const updatedEraserFigures = clearTail(id, allErasersFiguresByRef.current);

      setEraserFigure([...updatedEraserFigures])
    }, eraserTime)
  }

  const clearTail = (id, figures) => {
    const figure = figures.find(figure => figure.id === id);
    if (figure) {
      figure.points.shift();
    }

    return figures
  }

  const handleChangeColor = (newColorIndex) => {
    if (activeFigureInfo) {
      const activeFigure = findActiveFigure()

      activeFigure.colorIndex = newColorIndex
    }

    setActiveColorIndex(newColorIndex);
    setAllFigures([...allFigures]);
  };

  const handleChangeWidth = (newWidthIndex) => {
    if (activeFigureInfo) {
      const activeFigure = findActiveFigure()

      activeFigure.widthIndex = newWidthIndex

      if (activeFigure.type === 'text') {
        const [width, height] = calculateCanvasTextWidth(activeFigure.text, activeFigure.widthIndex);

        activeFigure.width = width;
        activeFigure.height = height;
        activeFigure.scale = 1;
      }
    }

    setActiveWidthIndex(newWidthIndex);
    setAllFigures([...allFigures]);
  };

  const handleChangeTool = (toolName) => {
    if (activeTool === toolName) {
      return
    }

    if (toolName === 'eraser') {
      cancelPendingHandwriting();
    } else {
      flushPendingHandwriting();
    }

    setActiveFigureInfo(null);
    setActiveTool(toolName);

    if (brushList.includes(toolName)) {
      setToolbarLastActiveBrush(toolName);
    }

    if (shapeList.includes(toolName)) {
      setToolbarLastActiveFigure(toolName);
    }
  };

  const moveFigureToTop = (figureId) => {
    setAllFigures(figures => {
      const target = figures.find(figure => figure.id === figureId);
      if (!target) return figures;

      const others = figures.filter(figure => figure.id !== figureId);

      return [...others, target];
    });
  };

  const getFigureAtMousePosition = (x, y) => {
    return allFigures.findLast((figure) => isOnFigure(x, y, figure))
  };

  const getDotNameAtMousePosition = (x, y) => {
    const activeFigure = findActiveFigure()

    return getDotNameOnFigure(x, y, activeFigure)
  }

  const setActiveHoveredDotName = (hoveredDotName) => {
    setActiveFigureInfo(prev => {
      if (!prev) return prev;
      if (prev.hoveredDotName === hoveredDotName) return prev;

      return { ...prev, hoveredDotName };
    });
  }

  const getResizeCursorByFigure = (figure, resizingDotName) => {
    if (['line', 'arrow', 'flat_arrow'].includes(figure.type)) {
      return 'pointer';
    }

    if (['rectangle', 'oval'].includes(figure.type)) {
      const [pointA, pointB] = figure.points;
      const cornersByDotName = {
        pointA,
        pointB,
        pointC: [pointA[0], pointB[1]],
        pointD: [pointB[0], pointA[1]],
      };

      const activeCorner = cornersByDotName[resizingDotName];
      const minX = Math.min(pointA[0], pointB[0]);
      const minY = Math.min(pointA[1], pointB[1]);
      const isLeft = activeCorner[0] === minX;
      const isTop = activeCorner[1] === minY;

      const isPrimaryDiagonal = isLeft === isTop; // top-left (true,true), bottom-right (false,false)

      return isPrimaryDiagonal ? 'nwse-resize' : 'nesw-resize';
    }

    if (figure.type === 'text') {
      if (['pointAScale', 'pointBScale'].includes(resizingDotName)) return 'nwse-resize';
      if (['pointCScale', 'pointDScale'].includes(resizingDotName)) return 'nesw-resize';
    }

    return 'crosshair';
  }

  const setMouseCursor = (x, y) => {
    if (activeFigureInfo) {
      const activeFigure = findActiveFigure()
      const resizingDotName = getDotNameAtMousePosition(x, y);

      if (resizingDotName) {
        setActiveHoveredDotName(resizingDotName);
        setCursorType(getResizeCursorByFigure(activeFigure, resizingDotName));
        return
      }

      if (isOverFigure(x, y, activeFigure)) {
        setActiveHoveredDotName(null);
        setCursorType('move');
        return
      }

      setActiveHoveredDotName(null);
    }

    if ([...brushList, ...shapeList, 'text'].includes(activeTool)) {
      const selectedFigure = getFigureAtMousePosition(x, y);

      if (selectedFigure) {
        setCursorType('move');
        return
      }
    }

    setCursorType('crosshair');
  };
  const setMouseCursorThrottle = throttle(setMouseCursor, 100);

  const eraseOnIntersection = (eraserFigure) => (prevFigures) => {
    let hasChanges = false;

    const updatedFigures = prevFigures.map((figure) => {
      if (!figure.erased && areFiguresIntersecting(eraserFigure, figure)) {
        hasChanges = true;
        return { ...figure, erased: true };
      }
      return figure;
    });

    return hasChanges ? updatedFigures : prevFigures;
  };

  const eraseFiguresOnIntersection = (eraserFigure) => {
    setAllFigures(eraseOnIntersection(eraserFigure));
    setFadeFigures(eraseOnIntersection(eraserFigure));
  }

  const handleMouseDown = ({ x, y }) => {
    // Handle any pending handwriting cluster before starting a new interaction
    const pending = pendingHandwritingRef.current;
    if (pending) {
      const isPenDrawing = activeTool === 'pen' && aiHandwriting && colorList[activeColorIndex].name !== 'color_clear';
      if (isPenDrawing && pending.colorIndex === activeColorIndex && pending.figureIds.length < 5) {
        const maxDim = Math.max(pending.bbox.width, pending.bbox.height, 40);
        const pad = Math.max(36, Math.min(80, maxDim * 0.65));
        const isNearPending =
          x >= pending.bbox.minX - pad &&
          x <= pending.bbox.maxX + pad &&
          y >= pending.bbox.minY - pad &&
          y <= pending.bbox.maxY + pad;

        if (isNearPending) {
          if (pending.timerId) {
            clearTimeout(pending.timerId);
            pending.timerId = null;
          }
        } else {
          flushPendingHandwriting();
        }
      } else if (activeTool === 'eraser') {
        cancelPendingHandwriting();
      } else {
        flushPendingHandwriting();
      }
    }

    // Diactivate text editor
    if (textEditorContainer) {
      setTextEditorContainer({ ...textEditorContainer, isActive: false });
    }

    // With Active Figure
    if (activeFigureInfo) {
      // Click on dots of the active figure
      const activeFigure = findActiveFigure()
      const resizingDotName = getDotNameAtMousePosition(x, y);

      if (resizingDotName) {
        const resizingPointerOffset = getDotOffsetCoordinates(activeFigure, resizingDotName, x, y);

        setActiveFigureInfo(prev => {
          if (!prev) return prev;

          return {
            ...prev,
            resizing: true,
            resizingDotName: resizingDotName,
            resizingPointerOffset: resizingPointerOffset,
            hoveredDotName: null
          };
        });
        return;
      }

      if (isOverFigure(x, y, activeFigure)) {
        setActiveFigureInfo(prev => {
          if (!prev) return prev;

          return { ...prev, dragging: true, x, y, hoveredDotName: null };
        });

        return;
      }

      // Diactivate active figure
      setActiveFigureInfo(null);
    }

    // Click on the figure
    if ([...brushList, ...shapeList, 'text'].includes(activeTool)) {
      const selectedFigure = getFigureAtMousePosition(x, y);

      if (selectedFigure) {
        moveFigureToTop(selectedFigure.id)
        setActiveFigureInfo({ id: selectedFigure.id, dragging: true, x, y });
        return;
      }
    }

    if (activeTool === 'laser') {
      let laserFigure = {
        id: Date.now(),
        type: 'laser',
        colorIndex: activeColorIndex,
        widthIndex: activeWidthIndex,
        rainbowColorDeg: rainbowColorDeg,
        points: [[x, y]],
      };

      setLaserFigure([...allLaserFigures, laserFigure]);
      scheduleClearLaserTail(laserFigure.id)
      setIsDrawing(true);
      return;
    }

    if (activeTool === 'eraser') {
      let eraserFigure = {
        id: Date.now(),
        type: 'eraser',
        widthIndex: activeWidthIndex,
        points: [[x, y]],
      };

      eraseFiguresOnIntersection(eraserFigure);
      setEraserFigure([...allEraserFigures, eraserFigure]);
      scheduleClearEraserTail(eraserFigure.id)
      setIsDrawing(true);
      return;
    }

    if (activeTool === 'text') {
      if (!textEditorContainer) {
        const newTextEditor = {
          id: Date.now(),
          isActive: true,
          startAt: [x, y],
          colorIndex: activeColorIndex,
          widthIndex: activeWidthIndex,
          rainbowColorDeg: rainbowColorDeg,
          text: '',
          scale: 1,
        };

        setTextEditorContainer(newTextEditor);
      }

      return;
    }

    let newFigure = {
      id: Date.now(),
      type: activeTool,
      colorIndex: activeColorIndex,
      widthIndex: activeWidthIndex,
      points: [[x, y]],
      rainbowColorDeg: rainbowColorDeg,
      ratio: 1,
    };

    if (shapeList.includes(newFigure.type)) {
      newFigure.points.push([x, y]);
    }

    if (activeTool === 'fadepen') {
      setIsFadeDrawing(true);
      setFadeFigures(prevFadeFigures => [...prevFadeFigures, newFigure]);
      setIsDrawing(true);
      return;
    }

    setAllFigures(prevAllFigures => [...prevAllFigures, newFigure]);
    setIsDrawing(true);
  };

  const handleMouseMove = ({ x, y }) => {
    if (isActiveFigureMoving()) {
      const activeFigure = findActiveFigure()

      if (activeFigureInfo.dragging) {
        dragFigure(activeFigure, { x: activeFigureInfo.x, y: activeFigureInfo.y }, { x, y })
      }

      if (activeFigureInfo.resizing) {
        resizeFigure(
          activeFigure,
          activeFigureInfo,
          { x, y, isShiftPressed }
        )
      }

      setActiveFigureInfo(prev => ({ ...prev, x, y }));
      setAllFigures([...allFigures]);
      return
    }

    if (isDrawing) {
      if (activeTool === 'laser') {
        const currentLaser = allLaserFigures[allLaserFigures.length - 1];

        currentLaser.points = [...currentLaser.points, [x, y]];

        setLaserFigure([...allLaserFigures]);
        scheduleClearLaserTail(currentLaser.id)
        return;
      }

      if (activeTool === 'eraser') {
        const currentEraser = allEraserFigures[allEraserFigures.length - 1];

        currentEraser.points = [...currentEraser.points, [x, y]];

        eraseFiguresOnIntersection(currentEraser);
        setEraserFigure([...allEraserFigures]);
        scheduleClearEraserTail(currentEraser.id)
        return;
      }

      if (activeTool === 'fadepen') {
        const currentFigure = allFadeFigures[allFadeFigures.length - 1];

        currentFigure.points = [...currentFigure.points, [x, y]];

        setFadeFigures([...allFadeFigures]);
        return;
      }

      if (['pen', 'highlighter'].includes(activeTool)) {
        const currentFigure = allFigures[allFigures.length - 1];

        currentFigure.points = [...currentFigure.points, [x, y]];

        setAllFigures([...allFigures]);
        return
      }

      if (shapeList.includes(activeTool)) {
        const currentFigure = allFigures[allFigures.length - 1];

        if (isShiftPressed) {
          if (['line', 'arrow', 'flat_arrow'].includes(currentFigure.type)) {
            const startPoint = currentFigure.points[0];

            const result = applySoftSnap(startPoint[0], startPoint[1], x, y);
            x = result.x;
            y = result.y;
          }

          if (['rectangle', 'rectangle_filled', 'oval', 'oval_filled'].includes(currentFigure.type)) {
            const startPoint = currentFigure.points[0];

            const result = applyAspectRatioLock(startPoint[0], startPoint[1], x, y, currentFigure.ratio);
            x = result.x;
            y = result.y;
          }
        }

        currentFigure.points[1] = [x, y];

        setAllFigures([...allFigures]);
        return
      }
    }

    setMouseCursorThrottle(x, y)
  };

  const handleMouseUp = ({ x, y }) => {
    if (isDrawing) {
      const upPoint = [x, y];

      if (activeTool === 'laser') {
        const currentLaser = allLaserFigures[allLaserFigures.length - 1];
        const amountOfPoints = currentLaser.points.length;

        let laserDistance = 0;
        if (amountOfPoints > 0) {
          laserDistance = distanceBetweenPoints(currentLaser.points[0], upPoint);
        }

        if (laserDistance < minObjectDistance && amountOfPoints < 10) {
          const { rippleColor } = getLaserColors(currentLaser.colorIndex, currentLaser.rainbowColorDeg);
          const ripple = {
            id: Date.now(),
            points: upPoint,
            color: rippleColor,
          };

          setRippleEffects([...rippleEffects, ripple]);

          currentLaser.points = [];
          setLaserFigure([...allLaserFigures]);
        }

        if (colorList[currentLaser.colorIndex]?.name === 'color_rainbow') {
          updateRainbowColorDeg((prev) => (prev + 35) % 360);
        }
      }

      if (activeTool === 'eraser') {
        const figuresToRemove = allFigures.filter(figure => figure.erased).map(figure => ({ ...figure, erased: false }));
        const fadeFiguresToRemove = allFadeFigures.filter(figure => figure.erased).map(figure => ({ ...figure, erased: false }));

        if (figuresToRemove.length > 0) {
          setUndoStackFigures(prevUndoStack => [...prevUndoStack, { type: 'remove', figures: figuresToRemove }]);
          setRedoStackFigures([]);

          setAllFigures(allFigures.filter(figure => !figure.erased));
        }

        if (fadeFiguresToRemove.length > 0) {
          setFadeFigures(allFadeFigures.filter(figure => !figure.erased));
        }
      }

      if (activeTool === 'highlighter') {
        const currentFigure = allFigures.at(-1);

        setUndoStackFigures(prevUndoStack => [...prevUndoStack, { type: 'add', figures: [currentFigure] }]);
        setRedoStackFigures([]);
      }

      if (activeTool === 'fadepen') {
        const currentFigure = allFadeFigures.at(-1);

        if (colorList[currentFigure.colorIndex].name !== 'color_rainbow') {
          currentFigure.points = [...filterClosePoints(currentFigure.points, currentFigure.widthIndex)];
        }

        setFadeFigures([...allFadeFigures]);
        setIsFadeDrawing(false);
      }

      if (activeTool === 'pen') {
        const currentFigure = allFigures.at(-1);

        if (colorList[currentFigure.colorIndex].name !== 'color_rainbow') {
          currentFigure.points = [...filterClosePoints(currentFigure.points, currentFigure.widthIndex)];
        }

        setUndoStackFigures(prevUndoStack => [...prevUndoStack, { type: 'add', figures: [currentFigure] }]);
        setRedoStackFigures([]);

        const updatedFigures = [...allFigures];
        allFiguresRef.current = updatedFigures;
        setAllFigures(updatedFigures);

        if (AI_HANDWRITING_FEATURE_ENABLED && aiHandwriting && colorList[currentFigure.colorIndex].name !== 'color_clear') {
          const strokeBBox = computeStrokesBBox([currentFigure.points]);
          let cluster = pendingHandwritingRef.current;

          if (cluster) {
            const canMerge =
              cluster.colorIndex === currentFigure.colorIndex &&
              shouldMergeStrokeWithCluster(cluster.bbox, strokeBBox, cluster.figureIds.length);

            if (canMerge) {
              if (cluster.timerId) clearTimeout(cluster.timerId);
              cluster.figureIds.push(currentFigure.id);
              cluster.bbox = mergeBBoxes(cluster.bbox, strokeBBox);
            } else {
              flushPendingHandwriting();
              cluster = null;
            }
          }

          if (!cluster) {
            cluster = {
              figureIds: [currentFigure.id],
              bbox: strokeBBox,
              colorIndex: currentFigure.colorIndex,
              widthIndex: currentFigure.widthIndex,
              rainbowColorDeg: currentFigure.rainbowColorDeg,
              timerId: null,
            };
            pendingHandwritingRef.current = cluster;
          }

          cluster.timerId = setTimeout(() => {
            flushPendingHandwriting();
          }, 650);
        }
      }

      if (shapeList.includes(activeTool)) {
        const currentFigure = allFigures.at(-1);
        const shapeDistance = distanceBetweenPoints(currentFigure.points[0], upPoint);

        if (['rectangle', 'oval'].includes(currentFigure.type)) {
          currentFigure.ratio = calculateAspectRatio(currentFigure);
        }

        if (shapeDistance < minObjectDistance) {
          setAllFigures(allFigures => allFigures.slice(0, -1));
        } else {
          setUndoStackFigures(prevUndoStack => [...prevUndoStack, { type: 'add', figures: [currentFigure] }]);
          setRedoStackFigures([]);
          setAllFigures([...allFigures]);
        }
      }
    }

    if (isActiveFigureMoving()) {
      const activeFigure = findActiveFigure()

      if (activeFigureInfo.resizing) {
        if (['rectangle', 'oval'].includes(activeFigure.type)) {
          activeFigure.ratio = calculateAspectRatio(activeFigure);

          setAllFigures([...allFigures]);
        }
      }

      setActiveFigureInfo({ id: activeFigureInfo.id });
    }

    setIsDrawing(false);
  };

  const handleDoubleClick = ({ x, y }) => {
    if (activeFigureInfo) {
      const activeFigure = findActiveFigure()

      if (activeFigure.type === 'text') {
        activateTextEditor(activeFigure);
      }
    }
  };

  const handleMousePosition = (event) => {
    setMouseCoordinates(getMouseCoordinates(event));
  }

  const handleContextMenu = (_event) => {
    invokePointerMode();
  }

  const invokeOpenSettings = () => {
    console.log('Renderer -> Main: Invoke Open Settings');

    window.electronAPI.invokeOpenSettings();
  }

  const invokeMakeScreenshot = () => {
    console.log('Renderer -> Main: Invoke Make Screenshot');

    window.electronAPI.invokeMakeScreenshot();
  }

  const invokeOpenNotification = (info) => {
    console.log('Renderer -> Main: Invoke Open Notification');

    window.electronAPI.invokeOpenNotification(info);
  }

  const invokePointerMode = () => {
    console.log('Renderer -> Main: Invoke Pointer Mode');

    window.electronAPI.invokePointerMode();
  }

  const invokeCloseApp = () => {
    console.log('Renderer -> Main: Invoke Close App');

    window.electronAPI.invokeCloseApp();
  }

  const handleReset = useCallback(() => {
    console.log('Main -> Renderer: Handle Reset - Clearing all figures');

    cancelPendingHandwriting();
    setIsDrawing(false);
    setActiveFigureInfo(null);
    setAllFigures([]);
    setFadeFigures([]);
    resetFadeTimer();
    setLaserFigure([]);
    setEraserFigure([]);
    setRippleEffects([]);
    setTextEditorContainer(null);
    setUndoStackFigures([]);
    setRedoStackFigures([]);
    setClipboardFigure(null);
  }, [resetFadeTimer, cancelPendingHandwriting]);

  const handleToggleToolbar = () => {
    console.log('Renderer -> Main: Toggle Tray Toolset');

    window.electronAPI.invokeToggleToolbar();
  };

  const handleToggleWhiteboard = () => {
    console.log('Main -> Renderer: Toggle Whiteboard');

    setShowWhiteboard((prevShowWhiteboard) => !prevShowWhiteboard);
  };

  const handleRefreshSettings = (_, newSettings) => {
    console.log('Main -> Renderer: Refresh Settings');

    setWhiteboardColor(newSettings.whiteboard_color);
    setWhiteboardSizePercent(newSettings.whiteboard_size_percent);
    setShowDrawingBorder(newSettings.show_drawing_border);
    setShowCuteCursor(newSettings.show_cute_cursor);
    setMainColorIndex(newSettings.swap_colors_indexes[0]);
    setSecondaryColorIndex(newSettings.swap_colors_indexes[1]);
    if (newSettings.custom_colors) {
      applyCustomColors(newSettings.custom_colors);
      setCustomColors(newSettings.custom_colors);
    }
    setShowWhiteboardDots(newSettings.show_whiteboard_dots);
    if (typeof newSettings.ai_handwriting_recognition === 'boolean') {
      const nextEnabled = AI_HANDWRITING_FEATURE_ENABLED && newSettings.ai_handwriting_recognition;
      setAiHandwriting(nextEnabled);
      if (!nextEnabled) {
        cancelPendingHandwriting();
      }
    }
    setAutoDelete(newSettings.auto_delete);

    console.log('New auto-delete setting received:', newSettings.auto_delete);
  };

  const handleApplyToolbarState = useCallback((_, partialState) => {
    if (!partialState) return;

    if (typeof partialState.activeTool === 'string') {
      const toolName = partialState.activeTool;
      if (toolName === 'eraser') {
        cancelPendingHandwriting();
      } else {
        flushPendingHandwriting();
      }

      setActiveFigureInfo(null);
      setActiveTool(toolName);

      if (brushList.includes(toolName)) {
        setToolbarLastActiveBrush(toolName);
      }

      if (shapeList.includes(toolName)) {
        setToolbarLastActiveFigure(toolName);
      }
    }

    if (typeof partialState.activeColorIndex === 'number') {
      const nextColorIndex = partialState.activeColorIndex;
      const currentActiveFigure = activeFigureInfoRef.current;

      if (currentActiveFigure) {
        setAllFigures((prevFigures) =>
          prevFigures.map((fig) =>
            fig.id === currentActiveFigure.id ? { ...fig, colorIndex: nextColorIndex } : fig
          )
        );
      }

      setActiveColorIndex(nextColorIndex);
    }

    if (typeof partialState.activeWidthIndex === 'number') {
      const nextWidthIndex = partialState.activeWidthIndex;
      const currentActiveFigure = activeFigureInfoRef.current;

      if (currentActiveFigure) {
        setAllFigures((prevFigures) =>
          prevFigures.map((fig) => {
            if (fig.id !== currentActiveFigure.id) return fig;
            if (fig.type === 'text') {
              const [width, height] = calculateCanvasTextWidth(fig.text, nextWidthIndex);
              return { ...fig, widthIndex: nextWidthIndex, width, height, scale: 1 };
            }
            return { ...fig, widthIndex: nextWidthIndex };
          })
        );
      }

      setActiveWidthIndex(nextWidthIndex);
    }

    if (typeof partialState.showWhiteboard === 'boolean') {
      setShowWhiteboard(partialState.showWhiteboard);
    }

    if (partialState.customColors && typeof partialState.customColors === 'object') {
      applyCustomColors(partialState.customColors);
      setCustomColors(partialState.customColors);
    }
  }, [cancelPendingHandwriting, flushPendingHandwriting]);

  const handleShowNotification = (_, data) => {
    console.log('Main -> Renderer: Show Notification');

    setToastInfo({
      title: data.title,
      body: data.body,
      button_label: data.button_label,
      button_action: data.button_action,
      button_data: data.button_data
    });
  };

  const invokeSetSettings = (settings) => {
    console.log('Renderer -> Main: Invoke Set Settings');

    window.electronAPI.invokeSetSettings(settings);
  };

  const handleToastClicked = () => {
    invokeOpenNotification({
      action: toastInfo.button_action,
      data: toastInfo.button_data,
    });

    setToastInfo(null);
  };

  const handleTextEditorBlur = (text) => {
    const cleanedText = text.replace(/[\s\u200B\u200C\u200D\uFEFF]+$/g, ''); // прибираємо сміття з кінця

    if (cleanedText === '') {
      setTextEditorContainer(null);
      return;
    }

    const [width, height] = calculateCanvasTextWidth(cleanedText, activeWidthIndex);

    const textFigure = {
      id: Date.now(),
      type: 'text',
      colorIndex: textEditorContainer.colorIndex,
      widthIndex: textEditorContainer.widthIndex,
      rainbowColorDeg: textEditorContainer.rainbowColorDeg,
      text: cleanedText,
      points: [textEditorContainer.startAt],
      scale: textEditorContainer.scale,
      width: width,
      height: height,
    };

    setAllFigures([...allFigures, textFigure]);
    setTextEditorContainer(null);

    setUndoStackFigures(prevUndoStack => [...prevUndoStack, { type: 'add', figures: [textFigure] }]);
    setRedoStackFigures([]);
  };

  const activateTextEditor = (pickedFigure) => {
    const newTextEditor = {
      isActive: true,
      startAt: pickedFigure.points[0],
      colorIndex: pickedFigure.colorIndex,
      widthIndex: pickedFigure.widthIndex,
      rainbowColorDeg: pickedFigure.rainbowColorDeg,
      text: pickedFigure.text,
      scale: pickedFigure.scale,
    };

    setTextEditorContainer(newTextEditor);
    setActiveFigureInfo(null);
    setAllFigures(allFigures.filter(figure => figure.id !== pickedFigure.id));

    setUndoStackFigures(prevUndoStack => [...prevUndoStack, { type: 'remove', figures: [pickedFigure] }]);
    setRedoStackFigures([]);
  }

  const manipulation = (isDrawing || isActiveFigureMoving()) ? "manipulation_mode" : "";

  return (
    <div id="root_wrapper" className={manipulation} onPointerMove={handleMousePosition} onContextMenu={handleContextMenu}>

      {
        showWhiteboard &&
        <div id="whiteboard" className={`whiteboard--${whiteboardColor} whiteboard--size-${whiteboardSizePercent}${showWhiteboardDots ? " whiteboard--dots" : ""}`}></div>
      }

      {
        showDrawingBorder &&
        <div id="zone_borders"></div>
      }

      {
        toastInfo &&
          <Toast
            info={toastInfo}
            handleToastClicked={handleToastClicked}
          />
      }

      {
        rippleEffects &&
          <RippleEffect
            rippleEffects={rippleEffects}
          />
      }

      {
        textEditorContainer &&
          <TextEditor
            textEditorContainer={textEditorContainer}
            handleTextEditorBlur={handleTextEditorBlur}
          />
      }

      {
        (showCuteCursor || widthBadgeValue !== null) &&
          <CuteCursor
            mouseCoordinates={mouseCoordinates}
            activeColorIndex={activeColorIndex}
            activeWidthIndex={activeWidthIndex}
            activeTool={activeTool}
            customColors={customColors}
            showIcon={showCuteCursor}
            widthBadgeValue={widthBadgeValue}
            Icons={Icons}
          />
      }

      <DrawDesk
        allFigures={allFigures}
        allFadeFigures={allFadeFigures}
        allLaserFigures={allLaserFigures}
        allEraserFigures={allEraserFigures}
        fadeOpacity={fadeOpacity}
        activeFigureInfo={activeFigureInfo}
        cursorType={cursorType}
        handleMouseDown={handleMouseDown}
        handleMouseMove={handleMouseMove}
        handleMouseUp={handleMouseUp}
        handleDoubleClick={handleDoubleClick}
        updateRainbowColorDeg={updateRainbowColorDeg}
        activeTool={activeTool}
        handleChangeTool={handleChangeTool}
        isShiftPressed={isShiftPressed}
        customColors={customColors}
      />
    </div>
  );
};

export default Application;
