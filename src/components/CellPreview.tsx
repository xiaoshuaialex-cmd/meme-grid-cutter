import { PointerEvent, WheelEvent, useEffect, useRef, useState } from 'react';
import { renderCellCanvas } from '../lib/export';
import { getCellRects } from '../lib/grid';
import { BatchPreset, CellTransform, SourceAsset } from '../types';

interface CellPreviewProps {
  asset: SourceAsset;
  preset: BatchPreset;
  onTransformChange: (cellKey: string, transform: CellTransform) => void;
  onReset: () => void;
  onCopyToRow: () => void;
  onCopyToAll: () => void;
}

export function CellPreview(props: CellPreviewProps) {
  const { asset, preset, onTransformChange, onReset, onCopyToRow, onCopyToAll } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dragOrigin, setDragOrigin] = useState<{ x: number; y: number; transform: CellTransform } | null>(null);

  const selectedCell = getCellRects(asset.grid, preset.rows, preset.cols).find((cell) => cell.key === asset.selectedCellKey);
  const transform = asset.cellTransforms[asset.selectedCellKey];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedCell) {
      return;
    }

    const preview = renderCellCanvas(asset.workingCanvas, selectedCell.rect, transform, 320, 'square', 'png');
    canvas.width = preview.width;
    canvas.height = preview.height;
    const context = canvas.getContext('2d');
    if (!context) {
      return;
    }
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(preview, 0, 0);
  }, [asset.selectedCellKey, asset.workingCanvas, asset.canvasVersion, preset.rows, preset.cols, selectedCell, transform]);

  if (!selectedCell) {
    return null;
  }

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    setDragOrigin({ x: event.clientX, y: event.clientY, transform });
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!dragOrigin) {
      return;
    }
    const deltaX = (event.clientX - dragOrigin.x) / 2;
    const deltaY = (event.clientY - dragOrigin.y) / 2;
    onTransformChange(asset.selectedCellKey, {
      ...dragOrigin.transform,
      offsetX: dragOrigin.transform.offsetX + deltaX,
      offsetY: dragOrigin.transform.offsetY + deltaY,
      lastEditedAt: Date.now(),
    });
  };

  const handlePointerUp = () => setDragOrigin(null);

  const handleWheel = (event: WheelEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const nextScale = Math.min(6, Math.max(0.6, transform.scale * (event.deltaY > 0 ? 0.96 : 1.04)));
    onTransformChange(asset.selectedCellKey, {
      ...transform,
      scale: nextScale,
      lastEditedAt: Date.now(),
    });
  };

  return (
    <section className="tool-card">
      <div className="tool-head">
        <div>
          <h3>{"\u5355\u683c\u5fae\u8c03"}</h3>
          <p>{"\u62d6\u52a8\u753b\u5e03\u79fb\u52a8\u5185\u5bb9\uff0c\u6eda\u8f6e\u7f29\u653e\u3002\u5f53\u524d\u683c\uff1a"}{selectedCell.row + 1}-{selectedCell.col + 1}</p>
        </div>
      </div>
      <canvas
        ref={canvasRef}
        className="preview-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={handleWheel}
      />
      <div className="inline-actions toolbar-actions">
        <button type="button" className="pill" onClick={onReset}>{"\u91cd\u7f6e\u5f53\u524d\u683c"}</button>
        <button type="button" className="pill" onClick={onCopyToRow}>{"\u590d\u5236\u5230\u672c\u884c"}</button>
        <button type="button" className="pill" onClick={onCopyToAll}>{"\u590d\u5236\u5230\u6574\u56fe"}</button>
      </div>
      <div className="transform-readout">
        <span>{"\u7f29\u653e "}{transform.scale.toFixed(2)}x</span>
        <span>X {Math.round(transform.offsetX)}</span>
        <span>Y {Math.round(transform.offsetY)}</span>
      </div>
    </section>
  );
}
