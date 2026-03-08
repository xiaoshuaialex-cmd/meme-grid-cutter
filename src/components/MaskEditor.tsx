import { PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { MaskStroke, SourceAsset } from '../types';

interface MaskEditorProps {
  asset: SourceAsset;
  onBrushChange: (brushSize: number, feather: number, mode: 'erase' | 'restore') => void;
  onAddStroke: (stroke: MaskStroke) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
}

export function MaskEditor(props: MaskEditorProps) {
  const { asset, onBrushChange, onAddStroke, onUndo, onRedo, onClear } = props;
  const frameRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const [displaySize, setDisplaySize] = useState({ width: 520, height: 520, scale: 1 });
  const [cursorPoint, setCursorPoint] = useState<{ x: number; y: number } | null>(null);
  const pointsRef = useRef<{ x: number; y: number }[]>([]);
  const drawingRef = useRef(false);

  useEffect(() => {
    if (!frameRef.current) {
      return undefined;
    }
    const observer = new ResizeObserver(([entry]) => {
      const maxWidth = Math.max(320, Math.floor(entry.contentRect.width));
      const maxHeight = 520;
      const scale = Math.min(maxWidth / asset.width, maxHeight / asset.height);
      setDisplaySize({
        width: Math.max(120, Math.floor(asset.width * scale)),
        height: Math.max(120, Math.floor(asset.height * scale)),
        scale,
      });
    });
    observer.observe(frameRef.current);
    return () => observer.disconnect();
  }, [asset.height, asset.width]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const overlay = overlayRef.current;
    if (!canvas || !overlay) {
      return;
    }

    canvas.width = displaySize.width;
    canvas.height = displaySize.height;
    overlay.width = displaySize.width;
    overlay.height = displaySize.height;
    const context = canvas.getContext('2d');
    const overlayContext = overlay.getContext('2d');
    if (!context || !overlayContext) {
      return;
    }
    context.clearRect(0, 0, displaySize.width, displaySize.height);
    context.drawImage(asset.workingCanvas, 0, 0, displaySize.width, displaySize.height);
    overlayContext.clearRect(0, 0, displaySize.width, displaySize.height);
  }, [asset.canvasVersion, asset.workingCanvas, displaySize.height, displaySize.width]);

  const brushPreview = useMemo(() => Math.max(4, Math.round(asset.maskState.brushSize * displaySize.scale)), [asset.maskState.brushSize, displaySize.scale]);

  const getPoint = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * asset.width,
      y: ((event.clientY - rect.top) / rect.height) * asset.height,
    };
  };

  const drawOverlay = () => {
    const overlay = overlayRef.current;
    if (!overlay) {
      return;
    }
    const context = overlay.getContext('2d');
    if (!context) {
      return;
    }
    context.clearRect(0, 0, overlay.width, overlay.height);

    if (pointsRef.current.length > 0) {
      context.strokeStyle = asset.maskState.mode === 'erase' ? 'rgba(232, 61, 42, 0.96)' : 'rgba(95, 212, 255, 0.95)';
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.lineWidth = brushPreview;
      context.beginPath();
      pointsRef.current.forEach((point, index) => {
        const x = point.x * displaySize.scale;
        const y = point.y * displaySize.scale;
        if (index === 0) {
          context.moveTo(x, y);
        } else {
          context.lineTo(x, y);
        }
      });
      context.stroke();
    }

    if (cursorPoint) {
      const color = asset.maskState.mode === 'erase' ? 'rgba(226, 47, 35, 0.98)' : 'rgba(95, 212, 255, 0.98)';
      const cursorX = cursorPoint.x * displaySize.scale;
      const cursorY = cursorPoint.y * displaySize.scale;
      const radius = brushPreview / 2;

      context.save();
      context.strokeStyle = color;
      context.fillStyle = asset.maskState.mode === 'erase' ? 'rgba(226, 47, 35, 0.14)' : 'rgba(95, 212, 255, 0.12)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(cursorX, cursorY, radius, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.beginPath();
      context.moveTo(cursorX - radius - 10, cursorY);
      context.lineTo(cursorX + radius + 10, cursorY);
      context.moveTo(cursorX, cursorY - radius - 10);
      context.lineTo(cursorX, cursorY + radius + 10);
      context.stroke();
      context.restore();
    }
  };

  useEffect(() => {
    drawOverlay();
  }, [cursorPoint, brushPreview, asset.maskState.mode, displaySize.scale]);

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    drawingRef.current = true;
    const point = getPoint(event);
    setCursorPoint(point);
    pointsRef.current = [{ x: point.x, y: point.y }];
    drawOverlay();
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const point = getPoint(event);
    setCursorPoint(point);
    if (!drawingRef.current) {
      drawOverlay();
      return;
    }
    pointsRef.current = [...pointsRef.current, { x: point.x, y: point.y }];
    drawOverlay();
  };

  const handlePointerUp = () => {
    if (!drawingRef.current || pointsRef.current.length === 0) {
      return;
    }
    drawingRef.current = false;
    onAddStroke({
      points: pointsRef.current,
      mode: asset.maskState.mode,
      size: asset.maskState.brushSize,
      feather: asset.maskState.feather,
    });
    pointsRef.current = [];
    drawOverlay();
  };

  const handlePointerLeave = () => {
    setCursorPoint(null);
    if (drawingRef.current) {
      handlePointerUp();
      return;
    }
    drawOverlay();
  };

  return (
    <section className="tool-card text-cleanup-panel">
      <div className="tool-head">
        <div>
          <h3>消除文字</h3>
          <p>在图上直接用画笔擦掉文字，也可以切换恢复模式补回误删区域。</p>
        </div>
        <div className="inline-actions">
          <button type="button" className={asset.maskState.mode === 'erase' ? 'pill active' : 'pill'} onClick={() => onBrushChange(asset.maskState.brushSize, asset.maskState.feather, 'erase')}>
            擦除
          </button>
          <button type="button" className={asset.maskState.mode === 'restore' ? 'pill active' : 'pill'} onClick={() => onBrushChange(asset.maskState.brushSize, asset.maskState.feather, 'restore')}>
            恢复
          </button>
        </div>
      </div>

      <div className="slider-grid">
        <label>
          <span>画笔大小</span>
          <input
            type="range"
            min={4}
            max={256}
            value={asset.maskState.brushSize}
            onChange={(event) => onBrushChange(Number(event.target.value), asset.maskState.feather, asset.maskState.mode)}
          />
        </label>
        <label>
          <span>羽化</span>
          <input
            type="range"
            min={0}
            max={0.6}
            step={0.02}
            value={asset.maskState.feather}
            onChange={(event) => onBrushChange(asset.maskState.brushSize, Number(event.target.value), asset.maskState.mode)}
          />
        </label>
      </div>

      <div className="inline-actions toolbar-actions">
        <button type="button" className="pill" onClick={onUndo} disabled={asset.maskState.historyStack.length <= 1}>撤销</button>
        <button type="button" className="pill" onClick={onRedo} disabled={asset.maskState.redoStack.length === 0}>重做</button>
        <button type="button" className="pill" onClick={onClear} disabled={asset.maskState.strokes.length === 0}>清空消字记录</button>
      </div>

      <div className="mask-frame" ref={frameRef}>
        <canvas ref={canvasRef} className="mask-canvas" />
        <canvas
          ref={overlayRef}
          className="mask-canvas overlay cleanup-overlay"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerLeave}
        />
      </div>
    </section>
  );
}
