import { BatchPreset, MaskEditState } from './types';

export const SIZE_PRESETS = [512, 1024, 1080];
export const JPG_QUALITY_PRESETS = [
  { label: '\u9ad8\u6e05', value: 0.92 },
  { label: '\u5747\u8861', value: 0.82 },
  { label: '\u5c0f\u4f53\u79ef', value: 0.72 },
] as const;

export const DEFAULT_PRESET: BatchPreset = {
  rows: 2,
  cols: 2,
  format: 'png',
  sizePreset: 1024,
  customSize: null,
  canvasMode: 'square',
  jpgQuality: 0.92,
  applyAiRemovalByDefault: false,
};

export const DEFAULT_MASK_STATE: MaskEditState = {
  mode: 'erase',
  brushSize: 48,
  feather: 0.18,
  strokes: [],
  historyStack: [[]],
  redoStack: [],
};

export const MIN_GUIDE_GAP = 0.06;
export const MAX_HISTORY_STEPS = 12;
