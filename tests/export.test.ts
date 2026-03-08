import { describe, expect, it } from 'vitest';
import { buildZipPath, computeOutputDimensions, getExportSize } from '../src/lib/export';
import { DEFAULT_PRESET } from '../src/constants';

describe('export helpers', () => {
  it('uses custom size when provided', () => {
    expect(getExportSize({ ...DEFAULT_PRESET, customSize: 1536 })).toBe(1536);
    expect(getExportSize({ ...DEFAULT_PRESET, customSize: null })).toBe(DEFAULT_PRESET.sizePreset);
  });

  it('computes keep-ratio dimensions from long edge', () => {
    expect(computeOutputDimensions({ x: 0, y: 0, width: 400, height: 200 }, 1080, 'keep-ratio')).toEqual({ width: 1080, height: 540 });
    expect(computeOutputDimensions({ x: 0, y: 0, width: 200, height: 400 }, 1080, 'keep-ratio')).toEqual({ width: 540, height: 1080 });
  });

  it('uses square output dimensions in square mode', () => {
    expect(computeOutputDimensions({ x: 0, y: 0, width: 300, height: 100 }, 512, 'square')).toEqual({ width: 512, height: 512 });
  });

  it('builds deterministic zip path', () => {
    expect(buildZipPath('funny-cat', 1, 2, 'png')).toBe('funny-cat/funny-cat_r2_c3.png');
  });
});