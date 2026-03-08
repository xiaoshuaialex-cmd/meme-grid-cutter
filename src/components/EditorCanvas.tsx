import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Image as KonvaImage, Layer, Line, Rect as KonvaRect, Stage, Text } from 'react-konva';
import { MIN_GUIDE_GAP } from '../constants';
import { clampCropRect, getCellRects } from '../lib/grid';
import { GridSpec, Rect, SourceAsset, ThemeMode } from '../types';

interface EditorCanvasProps {
  asset: SourceAsset;
  rows: number;
  cols: number;
  theme: ThemeMode;
  onGridChange: (grid: GridSpec) => void;
  onSelectCell: (cellKey: string) => void;
}

export function EditorCanvas({ asset, rows, cols, theme, onGridChange, onSelectCell }: EditorCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 900, height: 620 });

  useEffect(() => {
    if (!hostRef.current) {
      return undefined;
    }
    const observer = new ResizeObserver(([entry]) => {
      setSize({
        width: Math.max(360, Math.floor(entry.contentRect.width)),
        height: Math.max(440, Math.floor(entry.contentRect.height)),
      });
    });
    observer.observe(hostRef.current);
    return () => observer.disconnect();
  }, []);

  const viewport = useMemo(() => {
    const padding = 32;
    const scale = Math.min(
      (size.width - padding * 2) / asset.width,
      (size.height - padding * 2) / asset.height,
    );
    const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
    const offsetX = (size.width - asset.width * safeScale) / 2;
    const offsetY = (size.height - asset.height * safeScale) / 2;
    return { scale: safeScale, offsetX, offsetY };
  }, [asset.height, asset.width, size.height, size.width]);

  const palette = theme === 'editorial'
    ? {
        cellStroke: 'rgba(66, 44, 28, 0.38)',
        selectedStroke: '#8f2d1a',
        selectedFill: 'rgba(200, 76, 50, 0.10)',
        label: 'rgba(51, 31, 19, 0.76)',
        cropStroke: '#b84328',
        guideFill: 'rgba(184, 67, 40, 0.16)',
        edgeFill: 'rgba(45, 27, 16, 0.16)',
      }
    : {
        cellStroke: 'rgba(255, 255, 255, 0.45)',
        selectedStroke: '#ffedd8',
        selectedFill: 'rgba(255, 196, 112, 0.08)',
        label: 'rgba(255, 255, 255, 0.76)',
        cropStroke: '#ffe29c',
        guideFill: 'rgba(255, 226, 156, 0.16)',
        edgeFill: 'rgba(255, 255, 255, 0.14)',
      };

  const stageRect = (rect: Rect) => ({
    x: viewport.offsetX + rect.x * viewport.scale,
    y: viewport.offsetY + rect.y * viewport.scale,
    width: rect.width * viewport.scale,
    height: rect.height * viewport.scale,
  });

  const crop = stageRect(asset.grid.cropRect);
  const cells = getCellRects(asset.grid, rows, cols);
  const handleSize = 10;

  const updateCrop = (patch: Partial<Rect>) => {
    onGridChange({
      ...asset.grid,
      cropRect: clampCropRect({ ...asset.grid.cropRect, ...patch }, asset.width, asset.height),
    });
  };

  const updateGuide = (type: 'rowGuides' | 'colGuides', index: number, nextValue: number) => {
    const sourceGuides = [...asset.grid[type]];
    const previous = index === 0 ? MIN_GUIDE_GAP : sourceGuides[index - 1] + MIN_GUIDE_GAP;
    const next = index === sourceGuides.length - 1 ? 1 - MIN_GUIDE_GAP : sourceGuides[index + 1] - MIN_GUIDE_GAP;
    sourceGuides[index] = Math.min(next, Math.max(previous, nextValue));
    onGridChange({ ...asset.grid, [type]: sourceGuides });
  };

  return (
    <div className="canvas-card" ref={hostRef}>
      <Stage width={size.width} height={size.height}>
        <Layer>
          <KonvaImage image={asset.workingCanvas} x={viewport.offsetX} y={viewport.offsetY} scaleX={viewport.scale} scaleY={viewport.scale} />

          {cells.map((cell) => {
            const rect = stageRect(cell.rect);
            const selected = asset.selectedCellKey === cell.key;
            return (
              <Fragment key={cell.key}>
                <KonvaRect
                  x={rect.x}
                  y={rect.y}
                  width={rect.width}
                  height={rect.height}
                  stroke={selected ? palette.selectedStroke : palette.cellStroke}
                  strokeWidth={selected ? 2 : 1}
                  dash={selected ? undefined : [6, 4]}
                  fill={selected ? palette.selectedFill : 'transparent'}
                  onClick={() => onSelectCell(cell.key)}
                />
                <Text
                  x={rect.x + 8}
                  y={rect.y + 8}
                  text={`${cell.row + 1}-${cell.col + 1}`}
                  fontSize={12}
                  fill={palette.label}
                />
              </Fragment>
            );
          })}

          <KonvaRect
            x={crop.x}
            y={crop.y}
            width={crop.width}
            height={crop.height}
            stroke={palette.cropStroke}
            strokeWidth={2.5}
            cornerRadius={6}
            draggable
            dragBoundFunc={(pos) => ({
              x: Math.min(viewport.offsetX + (asset.width - asset.grid.cropRect.width) * viewport.scale, Math.max(viewport.offsetX, pos.x)),
              y: Math.min(viewport.offsetY + (asset.height - asset.grid.cropRect.height) * viewport.scale, Math.max(viewport.offsetY, pos.y)),
            })}
            onDragMove={(event) => {
              const nextX = (event.target.x() - viewport.offsetX) / viewport.scale;
              const nextY = (event.target.y() - viewport.offsetY) / viewport.scale;
              updateCrop({ x: nextX, y: nextY });
            }}
          />

          {asset.grid.colGuides.map((guide, index) => {
            const x = crop.x + crop.width * guide;
            return (
              <KonvaRect
                key={`v-${index}`}
                x={x - handleSize / 2}
                y={crop.y}
                width={handleSize}
                height={crop.height}
                fill={palette.guideFill}
                draggable
                dragBoundFunc={(pos) => ({ x: pos.x, y: crop.y })}
                onDragMove={(event) => {
                  const center = event.target.x() + handleSize / 2;
                  updateGuide('colGuides', index, (center - crop.x) / crop.width);
                }}
              />
            );
          })}

          {asset.grid.rowGuides.map((guide, index) => {
            const y = crop.y + crop.height * guide;
            return (
              <KonvaRect
                key={`h-${index}`}
                x={crop.x}
                y={y - handleSize / 2}
                width={crop.width}
                height={handleSize}
                fill={palette.guideFill}
                draggable
                dragBoundFunc={(pos) => ({ x: crop.x, y: pos.y })}
                onDragMove={(event) => {
                  const center = event.target.y() + handleSize / 2;
                  updateGuide('rowGuides', index, (center - crop.y) / crop.height);
                }}
              />
            );
          })}

          <Line points={[crop.x, crop.y, crop.x + crop.width, crop.y]} stroke={palette.cropStroke} strokeWidth={2} />
          <Line points={[crop.x, crop.y + crop.height, crop.x + crop.width, crop.y + crop.height]} stroke={palette.cropStroke} strokeWidth={2} />
          <Line points={[crop.x, crop.y, crop.x, crop.y + crop.height]} stroke={palette.cropStroke} strokeWidth={2} />
          <Line points={[crop.x + crop.width, crop.y, crop.x + crop.width, crop.y + crop.height]} stroke={palette.cropStroke} strokeWidth={2} />

          <KonvaRect
            x={crop.x - handleSize / 2}
            y={crop.y}
            width={handleSize}
            height={crop.height}
            fill={palette.edgeFill}
            draggable
            dragBoundFunc={(pos) => ({ x: pos.x, y: crop.y })}
            onDragMove={(event) => {
              const nextX = Math.min(asset.grid.cropRect.x + asset.grid.cropRect.width - 24, Math.max(0, (event.target.x() + handleSize / 2 - viewport.offsetX) / viewport.scale));
              updateCrop({ x: nextX, width: asset.grid.cropRect.x + asset.grid.cropRect.width - nextX });
            }}
          />
          <KonvaRect
            x={crop.x + crop.width - handleSize / 2}
            y={crop.y}
            width={handleSize}
            height={crop.height}
            fill={palette.edgeFill}
            draggable
            dragBoundFunc={(pos) => ({ x: pos.x, y: crop.y })}
            onDragMove={(event) => {
              const right = Math.max(asset.grid.cropRect.x + 24, Math.min(asset.width, (event.target.x() + handleSize / 2 - viewport.offsetX) / viewport.scale));
              updateCrop({ width: right - asset.grid.cropRect.x });
            }}
          />
          <KonvaRect
            x={crop.x}
            y={crop.y - handleSize / 2}
            width={crop.width}
            height={handleSize}
            fill={palette.edgeFill}
            draggable
            dragBoundFunc={(pos) => ({ x: crop.x, y: pos.y })}
            onDragMove={(event) => {
              const nextY = Math.min(asset.grid.cropRect.y + asset.grid.cropRect.height - 24, Math.max(0, (event.target.y() + handleSize / 2 - viewport.offsetY) / viewport.scale));
              updateCrop({ y: nextY, height: asset.grid.cropRect.y + asset.grid.cropRect.height - nextY });
            }}
          />
          <KonvaRect
            x={crop.x}
            y={crop.y + crop.height - handleSize / 2}
            width={crop.width}
            height={handleSize}
            fill={palette.edgeFill}
            draggable
            dragBoundFunc={(pos) => ({ x: crop.x, y: pos.y })}
            onDragMove={(event) => {
              const bottom = Math.max(asset.grid.cropRect.y + 24, Math.min(asset.height, (event.target.y() + handleSize / 2 - viewport.offsetY) / viewport.scale));
              updateCrop({ height: bottom - asset.grid.cropRect.y });
            }}
          />
        </Layer>
      </Stage>
    </div>
  );
}
