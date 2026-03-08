import { CropSuggestion, MaskStroke, Rect } from '../types';

export async function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);

  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`�޷���ȡͼƬ: ${file.name}`));
    };
    image.src = objectUrl;
  });
}

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function createCanvasFromImage(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = createCanvas(image.naturalWidth || image.width, image.naturalHeight || image.height);
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('�޷���������������');
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function slugifyFileName(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, '')
    .normalize('NFKD')
    .replace(/[^\w\u4e00-\u9fa5-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'meme';
}

export function averageCornerColor(imageData: ImageData, sampleSize = 12): [number, number, number] {
  const { width, height, data } = imageData;
  const corners = [
    [0, 0],
    [Math.max(width - sampleSize, 0), 0],
    [0, Math.max(height - sampleSize, 0)],
    [Math.max(width - sampleSize, 0), Math.max(height - sampleSize, 0)],
  ] as const;

  let red = 0;
  let green = 0;
  let blue = 0;
  let count = 0;

  for (const [startX, startY] of corners) {
    for (let y = startY; y < Math.min(startY + sampleSize, height); y += 1) {
      for (let x = startX; x < Math.min(startX + sampleSize, width); x += 1) {
        const index = (y * width + x) * 4;
        red += data[index];
        green += data[index + 1];
        blue += data[index + 2];
        count += 1;
      }
    }
  }

  return [Math.round(red / count), Math.round(green / count), Math.round(blue / count)];
}

export function detectEdgeCropFromSource(source: CanvasImageSource): CropSuggestion {
  const width = (source as HTMLCanvasElement).width ?? (source as HTMLImageElement).naturalWidth;
  const height = (source as HTMLCanvasElement).height ?? (source as HTMLImageElement).naturalHeight;
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    throw new Error('�޷���ȡͼƬ����');
  }
  context.drawImage(source, 0, 0, width, height);
  const imageData = context.getImageData(0, 0, width, height);
  const background = averageCornerColor(imageData);

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const alpha = imageData.data[index + 3];
      const distance = colorDistance(
        imageData.data[index],
        imageData.data[index + 1],
        imageData.data[index + 2],
        background,
      );

      if (alpha > 16 && distance > 36) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        found = true;
      }
    }
  }

  if (!found) {
    return {
      rect: { x: 0, y: 0, width, height },
      source: 'edge-scan',
    };
  }

  return {
    rect: inflateRect({ x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }, width, height),
    source: 'edge-scan',
  };
}

export function detectOpaqueBoundsFromCanvas(canvas: HTMLCanvasElement): CropSuggestion {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    throw new Error('�޷���ȡ��������');
  }
  const { width, height } = canvas;
  const imageData = context.getImageData(0, 0, width, height);

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = imageData.data[(y * width + x) * 4 + 3];
      if (alpha > 18) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        found = true;
      }
    }
  }

  if (!found) {
    return {
      rect: { x: 0, y: 0, width, height },
      source: 'mask-bounds',
    };
  }

  return {
    rect: inflateRect({ x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }, width, height),
    source: 'mask-bounds',
  };
}

export function renderMaskedCanvas(
  originalImage: HTMLImageElement,
  targetCanvas: HTMLCanvasElement,
  baseMask: Uint8ClampedArray | undefined,
  strokes: MaskStroke[],
): void {
  const { naturalWidth, naturalHeight } = originalImage;
  targetCanvas.width = naturalWidth;
  targetCanvas.height = naturalHeight;

  const targetContext = targetCanvas.getContext('2d');
  const maskCanvas = createCanvas(naturalWidth, naturalHeight);
  const maskContext = maskCanvas.getContext('2d');
  if (!targetContext || !maskContext) {
    throw new Error('�޷������ɰ滭��');
  }

  targetContext.clearRect(0, 0, naturalWidth, naturalHeight);
  targetContext.drawImage(originalImage, 0, 0, naturalWidth, naturalHeight);

  if (baseMask) {
    const maskData = maskContext.createImageData(naturalWidth, naturalHeight);
    for (let index = 0; index < baseMask.length; index += 1) {
      const offset = index * 4;
      maskData.data[offset] = 255;
      maskData.data[offset + 1] = 255;
      maskData.data[offset + 2] = 255;
      maskData.data[offset + 3] = baseMask[index];
    }
    maskContext.putImageData(maskData, 0, 0);
  } else {
    maskContext.fillStyle = '#ffffff';
    maskContext.fillRect(0, 0, naturalWidth, naturalHeight);
  }

  for (const stroke of strokes) {
    if (stroke.points.length === 0) {
      continue;
    }

    maskContext.save();
    maskContext.lineCap = 'round';
    maskContext.lineJoin = 'round';
    maskContext.lineWidth = stroke.size;
    maskContext.strokeStyle = '#ffffff';
    maskContext.fillStyle = '#ffffff';
    maskContext.globalCompositeOperation = stroke.mode === 'erase' ? 'destination-out' : 'source-over';
    maskContext.shadowColor = '#ffffff';
    maskContext.shadowBlur = stroke.size * stroke.feather * 0.6;
    maskContext.beginPath();
    stroke.points.forEach((point, index) => {
      if (index === 0) {
        maskContext.moveTo(point.x, point.y);
      } else {
        maskContext.lineTo(point.x, point.y);
      }
    });
    if (stroke.points.length === 1) {
      const point = stroke.points[0];
      maskContext.arc(point.x, point.y, stroke.size / 2, 0, Math.PI * 2);
      maskContext.fill();
    } else {
      maskContext.stroke();
    }
    maskContext.restore();
  }

  targetContext.globalCompositeOperation = 'destination-in';
  targetContext.drawImage(maskCanvas, 0, 0);
  targetContext.globalCompositeOperation = 'source-over';
}

function inflateRect(rect: Rect, width: number, height: number): Rect {
  const padX = Math.max(Math.round(rect.width * 0.02), 4);
  const padY = Math.max(Math.round(rect.height * 0.02), 4);
  const x = Math.max(0, rect.x - padX);
  const y = Math.max(0, rect.y - padY);
  const right = Math.min(width, rect.x + rect.width + padX);
  const bottom = Math.min(height, rect.y + rect.height + padY);
  return { x, y, width: right - x, height: bottom - y };
}

function colorDistance(red: number, green: number, blue: number, background: [number, number, number]): number {
  return Math.sqrt(
    (red - background[0]) ** 2 +
      (green - background[1]) ** 2 +
      (blue - background[2]) ** 2,
  );
}