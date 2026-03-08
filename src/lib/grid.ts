import { MIN_GUIDE_GAP } from '../constants';
import { CellTransform, GridSpec, Rect } from '../types';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createEvenGuides(count: number): number[] {
  if (count <= 1) {
    return [];
  }

  return Array.from({ length: count - 1 }, (_, index) => (index + 1) / count);
}

export function sanitizeGuides(guides: number[], minGap = MIN_GUIDE_GAP): number[] {
  const sorted = [...guides].sort((a, b) => a - b);
  const output: number[] = [];

  for (let index = 0; index < sorted.length; index += 1) {
    const previous = index === 0 ? minGap : output[index - 1] + minGap;
    const nextLimit = index === sorted.length - 1 ? 1 - minGap : sorted[index + 1] - minGap;
    output.push(clamp(sorted[index], previous, Math.max(previous, nextLimit)));
  }

  return output;
}

export function createDefaultGridSpec(width: number, height: number, rows: number, cols: number): GridSpec {
  return {
    cropRect: { x: 0, y: 0, width, height },
    rowGuides: createEvenGuides(rows),
    colGuides: createEvenGuides(cols),
    autoDerivedFrom: 'edge-scan',
  };
}

export function createGridSpecFromRect(
  rect: Rect,
  rows: number,
  cols: number,
  autoDerivedFrom: GridSpec['autoDerivedFrom'],
): GridSpec {
  return {
    cropRect: { ...rect },
    rowGuides: createEvenGuides(rows),
    colGuides: createEvenGuides(cols),
    autoDerivedFrom,
  };
}

export function createCellKey(row: number, col: number): string {
  return `${row}:${col}`;
}

export function createDefaultCellTransforms(rows: number, cols: number): Record<string, CellTransform> {
  const transforms: Record<string, CellTransform> = {};
  const now = Date.now();

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      transforms[createCellKey(row, col)] = {
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        lastEditedAt: now,
      };
    }
  }

  return transforms;
}

export function syncCellTransforms(
  existing: Record<string, CellTransform>,
  rows: number,
  cols: number,
): Record<string, CellTransform> {
  const nextTransforms = createDefaultCellTransforms(rows, cols);

  Object.keys(nextTransforms).forEach((key) => {
    if (existing[key]) {
      nextTransforms[key] = { ...existing[key] };
    }
  });

  return nextTransforms;
}

export interface GridCell {
  key: string;
  row: number;
  col: number;
  rect: Rect;
}

export function getCellRects(grid: GridSpec, rows: number, cols: number): GridCell[] {
  const xStops = [0, ...grid.colGuides, 1];
  const yStops = [0, ...grid.rowGuides, 1];
  const cells: GridCell[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const left = grid.cropRect.x + grid.cropRect.width * xStops[col];
      const right = grid.cropRect.x + grid.cropRect.width * xStops[col + 1];
      const top = grid.cropRect.y + grid.cropRect.height * yStops[row];
      const bottom = grid.cropRect.y + grid.cropRect.height * yStops[row + 1];

      cells.push({
        key: createCellKey(row, col),
        row,
        col,
        rect: {
          x: left,
          y: top,
          width: right - left,
          height: bottom - top,
        },
      });
    }
  }

  return cells;
}

export function copyGridToSize(grid: GridSpec, sourceWidth: number, sourceHeight: number, targetWidth: number, targetHeight: number): GridSpec {
  return {
    cropRect: {
      x: (grid.cropRect.x / sourceWidth) * targetWidth,
      y: (grid.cropRect.y / sourceHeight) * targetHeight,
      width: (grid.cropRect.width / sourceWidth) * targetWidth,
      height: (grid.cropRect.height / sourceHeight) * targetHeight,
    },
    rowGuides: [...grid.rowGuides],
    colGuides: [...grid.colGuides],
    autoDerivedFrom: grid.autoDerivedFrom,
  };
}

export function clampCropRect(rect: Rect, imageWidth: number, imageHeight: number): Rect {
  const minSize = 24;
  const width = clamp(rect.width, minSize, imageWidth);
  const height = clamp(rect.height, minSize, imageHeight);
  const x = clamp(rect.x, 0, imageWidth - width);
  const y = clamp(rect.y, 0, imageHeight - height);
  return { x, y, width, height };
}
