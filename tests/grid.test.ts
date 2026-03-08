import { describe, expect, it } from 'vitest';
import { createDefaultGridSpec, createGridSpecFromRect, copyGridToSize, createEvenGuides, getCellRects } from '../src/lib/grid';

describe('grid helpers', () => {
  it('creates evenly spaced guides', () => {
    expect(createEvenGuides(4)).toEqual([0.25, 0.5, 0.75]);
  });

  it('creates cell rects inside the crop rect', () => {
    const grid = createGridSpecFromRect({ x: 100, y: 50, width: 400, height: 200 }, 2, 2, 'edge-scan');
    const cells = getCellRects(grid, 2, 2);
    expect(cells).toHaveLength(4);
    expect(cells[0].rect).toEqual({ x: 100, y: 50, width: 200, height: 100 });
    expect(cells[3].rect).toEqual({ x: 300, y: 150, width: 200, height: 100 });
  });

  it('copies grid proportions to another image size', () => {
    const grid = createDefaultGridSpec(1000, 500, 3, 3);
    grid.cropRect = { x: 100, y: 50, width: 800, height: 400 };
    const next = copyGridToSize(grid, 1000, 500, 2000, 1000);
    expect(next.cropRect).toEqual({ x: 200, y: 100, width: 1600, height: 800 });
    expect(next.rowGuides).toEqual(grid.rowGuides);
    expect(next.colGuides).toEqual(grid.colGuides);
  });
});