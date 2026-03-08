import { createCanvasFromImage } from './image';

export interface BackgroundRemovalProvider {
  id: string;
  label: string;
  isAvailable: () => boolean;
  removeBackground: (image: HTMLImageElement) => Promise<Uint8ClampedArray>;
}

class HeuristicBackgroundRemovalProvider implements BackgroundRemovalProvider {
  public readonly id = 'heuristic-floodfill';
  public readonly label = '本地启发式抠图';

  public isAvailable(): boolean {
    return typeof document !== 'undefined';
  }

  public async removeBackground(image: HTMLImageElement): Promise<Uint8ClampedArray> {
    const canvas = createCanvasFromImage(image);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      throw new Error('无法获取图片像素');
    }
    const { width, height } = canvas;
    const { data } = context.getImageData(0, 0, width, height);
    const mask = new Uint8ClampedArray(width * height);
    mask.fill(255);

    const background = sampleCorners(data, width, height);
    const visited = new Uint8Array(width * height);
    const queueX = new Int32Array(width * height);
    const queueY = new Int32Array(width * height);
    let head = 0;
    let tail = 0;

    const enqueue = (x: number, y: number) => {
      const index = y * width + x;
      if (visited[index]) {
        return;
      }
      const offset = index * 4;
      const alpha = data[offset + 3];
      if (alpha < 12) {
        visited[index] = 1;
        mask[index] = 0;
        return;
      }
      const distance = colorDistance(data[offset], data[offset + 1], data[offset + 2], background);
      if (distance > 46) {
        return;
      }
      visited[index] = 1;
      queueX[tail] = x;
      queueY[tail] = y;
      tail += 1;
    };

    for (let x = 0; x < width; x += 1) {
      enqueue(x, 0);
      enqueue(x, height - 1);
    }
    for (let y = 0; y < height; y += 1) {
      enqueue(0, y);
      enqueue(width - 1, y);
    }

    while (head < tail) {
      const x = queueX[head];
      const y = queueY[head];
      head += 1;
      const index = y * width + x;
      mask[index] = 0;

      if (head % 120000 === 0) {
        await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
      }

      const neighbors = [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ];

      for (const [nextX, nextY] of neighbors) {
        if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) {
          continue;
        }
        const nextIndex = nextY * width + nextX;
        if (visited[nextIndex]) {
          continue;
        }
        const offset = nextIndex * 4;
        const alpha = data[offset + 3];
        const distance = colorDistance(data[offset], data[offset + 1], data[offset + 2], background);
        if (alpha > 12 && distance <= 46) {
          visited[nextIndex] = 1;
          queueX[tail] = nextX;
          queueY[tail] = nextY;
          tail += 1;
        }
      }
    }

    return mask;
  }
}

export function getDefaultBackgroundRemovalProvider(): BackgroundRemovalProvider {
  return new HeuristicBackgroundRemovalProvider();
}

function sampleCorners(data: Uint8ClampedArray, width: number, height: number): [number, number, number] {
  const points = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ] as const;
  let red = 0;
  let green = 0;
  let blue = 0;

  points.forEach(([x, y]) => {
    const index = (y * width + x) * 4;
    red += data[index];
    green += data[index + 1];
    blue += data[index + 2];
  });

  return [Math.round(red / 4), Math.round(green / 4), Math.round(blue / 4)];
}

function colorDistance(red: number, green: number, blue: number, background: [number, number, number]): number {
  return Math.sqrt(
    (red - background[0]) ** 2 +
      (green - background[1]) ** 2 +
      (blue - background[2]) ** 2,
  );
}
