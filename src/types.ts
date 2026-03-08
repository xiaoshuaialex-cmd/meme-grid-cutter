export type OutputFormat = 'png' | 'jpg';
export type CanvasMode = 'keep-ratio' | 'square';
export type AssetStatus = 'ready' | 'removing-bg' | 'editing' | 'exporting' | 'error';
export type AutoDerivedFrom = 'edge-scan' | 'mask-bounds';
export type EditorTab = 'grid' | 'mask';
export type ThemeMode = 'aurora' | 'editorial';

export interface BatchPreset {
  rows: number;
  cols: number;
  format: OutputFormat;
  sizePreset: number;
  customSize: number | null;
  canvasMode: CanvasMode;
  jpgQuality: number;
  applyAiRemovalByDefault: boolean;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GridSpec {
  cropRect: Rect;
  rowGuides: number[];
  colGuides: number[];
  autoDerivedFrom: AutoDerivedFrom;
}

export interface CellTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  lastEditedAt: number;
}

export interface MaskPoint {
  x: number;
  y: number;
}

export interface MaskStroke {
  points: MaskPoint[];
  mode: 'erase' | 'restore';
  size: number;
  feather: number;
}

export interface MaskEditState {
  mode: 'erase' | 'restore';
  brushSize: number;
  feather: number;
  strokes: MaskStroke[];
  historyStack: MaskStroke[][];
  redoStack: MaskStroke[][];
}

export interface ExportJob {
  sourceId: string;
  targetCells: string[];
  format: OutputFormat;
  pixelRule: number;
  canvasMode: CanvasMode;
  zipPath: string;
  blobUrl?: string;
}

export interface SourceAsset {
  id: string;
  file: File;
  fileName: string;
  slug: string;
  width: number;
  height: number;
  objectUrl: string;
  originalImage: HTMLImageElement;
  workingCanvas: HTMLCanvasElement;
  baseMask?: Uint8ClampedArray;
  grid: GridSpec;
  cellTransforms: Record<string, CellTransform>;
  selectedCellKey: string;
  maskState: MaskEditState;
  status: AssetStatus;
  errors: string[];
  aiSupported: boolean;
  canvasVersion: number;
}

export interface CropSuggestion {
  rect: Rect;
  source: AutoDerivedFrom;
}
