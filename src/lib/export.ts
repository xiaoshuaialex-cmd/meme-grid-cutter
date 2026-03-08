import JSZip from 'jszip';
import { BatchPreset, CellTransform, OutputFormat, Rect, SourceAsset } from '../types';
import { getCellRects } from './grid';

export function getExportSize(preset: BatchPreset): number {
  return preset.customSize && preset.customSize > 0 ? preset.customSize : preset.sizePreset;
}

export function getJpgMime(format: OutputFormat): string {
  return format === 'png' ? 'image/png' : 'image/jpeg';
}

export function computeOutputDimensions(rect: Rect, size: number, mode: BatchPreset['canvasMode']): { width: number; height: number } {
  if (mode === 'square') {
    return { width: size, height: size };
  }

  if (rect.width >= rect.height) {
    return {
      width: size,
      height: Math.max(1, Math.round((rect.height / rect.width) * size)),
    };
  }

  return {
    width: Math.max(1, Math.round((rect.width / rect.height) * size)),
    height: size,
  };
}

export function buildZipPath(slug: string, row: number, col: number, format: OutputFormat): string {
  return `${slug}/${slug}_r${row + 1}_c${col + 1}.${format}`;
}

export async function exportAssetsToZip(options: {
  assets: SourceAsset[];
  preset: BatchPreset;
  onProgress?: (done: number, total: number, label: string) => void;
}): Promise<Blob> {
  const { assets, preset, onProgress } = options;
  const zip = new JSZip();
  const size = getExportSize(preset);
  const total = assets.reduce((count, asset) => count + getCellRects(asset.grid, preset.rows, preset.cols).length, 0);
  let done = 0;

  for (const asset of assets) {
    const cells = getCellRects(asset.grid, preset.rows, preset.cols);
    for (const cell of cells) {
      const transform = asset.cellTransforms[cell.key] ?? defaultTransform();
      const cellCanvas = renderCellCanvas(asset.workingCanvas, cell.rect, transform, size, preset.canvasMode, preset.format);
      const blob = await canvasToBlob(cellCanvas, getJpgMime(preset.format), preset.jpgQuality);
      zip.file(buildZipPath(asset.slug, cell.row, cell.col, preset.format), blob);
      done += 1;
      onProgress?.(done, total, `${asset.fileName} / ${cell.row + 1}-${cell.col + 1}`);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  return zip.generateAsync({ type: 'blob' });
}

export function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function renderCellCanvas(
  sourceCanvas: HTMLCanvasElement,
  sourceRect: Rect,
  transform: CellTransform | undefined,
  size: number,
  canvasMode: BatchPreset['canvasMode'],
  format: OutputFormat,
): HTMLCanvasElement {
  const safeTransform = transform ?? defaultTransform();
  const dimensions = computeOutputDimensions(sourceRect, size, canvasMode);
  const canvas = document.createElement('canvas');
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('无法创建导出画布');
  }

  const sampleWidth = sourceRect.width / safeTransform.scale;
  const sampleHeight = sourceRect.height / safeTransform.scale;
  let sampleX = sourceRect.x + (sourceRect.width - sampleWidth) / 2 - safeTransform.offsetX;
  let sampleY = sourceRect.y + (sourceRect.height - sampleHeight) / 2 - safeTransform.offsetY;

  sampleX = clamp(sampleX, 0, Math.max(0, sourceCanvas.width - sampleWidth));
  sampleY = clamp(sampleY, 0, Math.max(0, sourceCanvas.height - sampleHeight));

  if (format === 'jpg') {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (canvasMode === 'square') {
    const scale = Math.min(canvas.width / sourceRect.width, canvas.height / sourceRect.height);
    const drawWidth = sourceRect.width * scale;
    const drawHeight = sourceRect.height * scale;
    const drawX = (canvas.width - drawWidth) / 2;
    const drawY = (canvas.height - drawHeight) / 2;
    context.drawImage(sourceCanvas, sampleX, sampleY, sampleWidth, sampleHeight, drawX, drawY, drawWidth, drawHeight);
  } else {
    context.drawImage(sourceCanvas, sampleX, sampleY, sampleWidth, sampleHeight, 0, 0, canvas.width, canvas.height);
  }

  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('导出图片失败'));
        return;
      }
      resolve(blob);
    }, mime, quality);
  });
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function defaultTransform(): CellTransform {
  return {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    lastEditedAt: Date.now(),
  };
}
