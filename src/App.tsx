import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorCanvas } from './components/EditorCanvas';
import { MaskEditor } from './components/MaskEditor';
import { QueueSidebar } from './components/QueueSidebar';
import { SlicePreviewGrid } from './components/SlicePreviewGrid';
import { UploadStep } from './components/UploadStep';
import { DEFAULT_MASK_STATE, DEFAULT_PRESET, JPG_QUALITY_PRESETS, MAX_HISTORY_STEPS } from './constants';
import { getDefaultBackgroundRemovalProvider } from './lib/ai';
import { buildZipPath, canvasToBlob, exportAssetsToZip, getExportSize, getJpgMime, renderCellCanvas, triggerDownload } from './lib/export';
import { createCellKey, createDefaultCellTransforms, createGridSpecFromRect, copyGridToSize, getCellRects, syncCellTransforms } from './lib/grid';
import { createCanvasFromImage, detectEdgeCropFromSource, detectOpaqueBoundsFromCanvas, loadImageFromFile, renderMaskedCanvas, slugifyFileName } from './lib/image';
import { BatchPreset, GridSpec, MaskStroke, SourceAsset, ThemeMode } from './types';

function App() {
  const [preset, setPreset] = useState<BatchPreset>(DEFAULT_PRESET);
  const [theme] = useState<ThemeMode>(() => getInitialTheme());
  const [assets, setAssets] = useState<SourceAsset[]>([]);
  const [currentAssetId, setCurrentAssetId] = useState<string | null>(null);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [showTextCleanup, setShowTextCleanup] = useState(false);
  const seededDemoRef = useRef(false);
  const backgroundProvider = useMemo(() => getDefaultBackgroundRemovalProvider(), []);

  const currentAsset = useMemo(
    () => assets.find((asset) => asset.id === currentAssetId) ?? assets[0] ?? null,
    [assets, currentAssetId],
  );

  useEffect(() => {
    if (assets.length > 0 && !currentAssetId) {
      setCurrentAssetId(assets[0].id);
    }
  }, [assets, currentAssetId]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme === 'editorial' ? 'light' : 'dark';

    const params = new URLSearchParams(window.location.search);
    params.set('theme', theme);
    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
    window.history.replaceState({}, '', nextUrl);
  }, [theme]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (seededDemoRef.current || params.get('demo') !== '1') {
      return;
    }
    seededDemoRef.current = true;

    void (async () => {
      const demoFiles = await createDemoFiles();
      await ingestFiles(demoFiles, true);
    })();
  }, []);

  const handlePresetChange = (patch: Partial<BatchPreset>) => {
    const nextRows = normalizeGridCount(patch.rows ?? preset.rows);
    const nextCols = normalizeGridCount(patch.cols ?? preset.cols);
    const nextPreset = { ...preset, ...patch, rows: nextRows, cols: nextCols };
    const gridSizeChanged = nextRows !== preset.rows || nextCols !== preset.cols;

    setPreset(nextPreset);

    if (!gridSizeChanged) {
      return;
    }

    setAssets((previous) =>
      previous.map((asset) => {
        const nextGrid = createGridSpecFromRect(asset.grid.cropRect, nextRows, nextCols, asset.grid.autoDerivedFrom);
        const nextCellTransforms = syncCellTransforms(asset.cellTransforms, nextRows, nextCols);
        const nextSelectedCellKey = nextCellTransforms[asset.selectedCellKey] ? asset.selectedCellKey : createCellKey(0, 0);

        return {
          ...asset,
          grid: nextGrid,
          cellTransforms: nextCellTransforms,
          selectedCellKey: nextSelectedCellKey,
        };
      }),
    );
  };

  const ingestFiles = async (files: File[], replaceExisting = false) => {
    if (files.length === 0) {
      return;
    }

    setBusyMessage('正在读取图片并生成网格预览...');

    try {
      const nextAssets = await Promise.all(
        files.map(async (file, index) => {
          const image = await loadImageFromFile(file);
          const workingCanvas = createCanvasFromImage(image);
          const suggestion = detectEdgeCropFromSource(workingCanvas);
          const now = Date.now() + index;
          return {
            id: `${now}-${Math.random().toString(36).slice(2, 9)}`,
            file,
            fileName: file.name,
            slug: slugifyFileName(file.name),
            width: image.naturalWidth,
            height: image.naturalHeight,
            objectUrl: '',
            originalImage: image,
            workingCanvas,
            grid: createGridSpecFromRect(suggestion.rect, preset.rows, preset.cols, suggestion.source),
            cellTransforms: createDefaultCellTransforms(preset.rows, preset.cols),
            selectedCellKey: createCellKey(0, 0),
            maskState: cloneMaskState(DEFAULT_MASK_STATE),
            status: 'ready',
            errors: [],
            aiSupported: backgroundProvider.isAvailable(),
            canvasVersion: 1,
          } satisfies SourceAsset;
        }),
      );

      setAssets((previous) => (replaceExisting ? nextAssets : [...previous, ...nextAssets]));
      setCurrentAssetId(nextAssets[0]?.id ?? null);
    } catch (error) {
      setBusyMessage(error instanceof Error ? error.message : '读取图片失败');
      return;
    }

    setBusyMessage(null);
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) {
      return;
    }

    const files = Array.from(fileList).filter((file) => file.type.startsWith('image/'));
    await ingestFiles(files);
  };

  const handleLoadDemo = async () => {
    const files = await createDemoFiles();
    await ingestFiles(files, true);
  };

  const updateCurrentAsset = (updater: (asset: SourceAsset) => SourceAsset) => {
    if (!currentAsset) {
      return;
    }

    setAssets((previous) => previous.map((asset) => (asset.id === currentAsset.id ? updater(asset) : asset)));
  };

  const rebuildMaskedAsset = (asset: SourceAsset, nextMaskState: SourceAsset['maskState']): SourceAsset => {
    const workingCanvas = createCanvasFromImage(asset.originalImage);
    renderMaskedCanvas(asset.originalImage, workingCanvas, asset.baseMask, nextMaskState.strokes);
    return {
      ...asset,
      workingCanvas,
      maskState: nextMaskState,
      canvasVersion: asset.canvasVersion + 1,
      status: 'editing',
      errors: [],
    };
  };

  const handleAutoCropCurrent = () => {
    if (!currentAsset) {
      return;
    }

    updateCurrentAsset((asset) => {
      const suggestion = asset.baseMask
        ? detectOpaqueBoundsFromCanvas(asset.workingCanvas)
        : detectEdgeCropFromSource(asset.originalImage);
      return {
        ...asset,
        grid: createGridSpecFromRect(suggestion.rect, preset.rows, preset.cols, suggestion.source),
        selectedCellKey: createCellKey(0, 0),
        errors: [],
      };
    });
  };

  const handleRemoveBackgroundCurrent = async () => {
    if (!currentAsset || !backgroundProvider.isAvailable()) {
      return;
    }

    const targetAssetId = currentAsset.id;
    setBusyMessage('正在进行背景抠图...');
    setAssets((previous) => previous.map((asset) => (asset.id === targetAssetId ? { ...asset, status: 'removing-bg', errors: [] } : asset)));

    try {
      const baseMask = await backgroundProvider.removeBackground(currentAsset.originalImage);
      setAssets((previous) =>
        previous.map((asset) => {
          if (asset.id !== targetAssetId) {
            return asset;
          }

          const maskedCanvas = createCanvasFromImage(asset.originalImage);
          const nextMaskState = cloneMaskState(DEFAULT_MASK_STATE);
          renderMaskedCanvas(asset.originalImage, maskedCanvas, baseMask, nextMaskState.strokes);
          const suggestion = detectOpaqueBoundsFromCanvas(maskedCanvas);

          return {
            ...asset,
            workingCanvas: maskedCanvas,
            baseMask,
            maskState: nextMaskState,
            grid: createGridSpecFromRect(suggestion.rect, preset.rows, preset.cols, suggestion.source),
            selectedCellKey: createCellKey(0, 0),
            canvasVersion: asset.canvasVersion + 1,
            status: 'ready',
            errors: [],
          };
        }),
      );
      setBusyMessage(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : '背景抠图失败';
      setAssets((previous) => previous.map((asset) => (asset.id === targetAssetId ? { ...asset, status: 'error', errors: [message] } : asset)));
      setBusyMessage(message);
    }
  };

  const handleRestoreOriginalCurrent = () => {
    if (!currentAsset) {
      return;
    }

    updateCurrentAsset((asset) => {
      const workingCanvas = createCanvasFromImage(asset.originalImage);
      const suggestion = detectEdgeCropFromSource(workingCanvas);
      return {
        ...asset,
        workingCanvas,
        baseMask: undefined,
        maskState: cloneMaskState(DEFAULT_MASK_STATE),
        grid: createGridSpecFromRect(suggestion.rect, preset.rows, preset.cols, suggestion.source),
        selectedCellKey: createCellKey(0, 0),
        canvasVersion: asset.canvasVersion + 1,
        status: 'ready',
        errors: [],
      };
    });
    setBusyMessage(null);
  };

  const handleMaskBrushChange = (brushSize: number, feather: number, mode: 'erase' | 'restore') => {
    updateCurrentAsset((asset) => ({
      ...asset,
      maskState: {
        ...asset.maskState,
        brushSize,
        feather,
        mode,
      },
    }));
  };

  const handleMaskAddStroke = (stroke: MaskStroke) => {
    updateCurrentAsset((asset) => {
      const nextStrokes = [...asset.maskState.strokes, cloneStroke(stroke)];
      const nextMaskState = {
        ...asset.maskState,
        strokes: nextStrokes,
        historyStack: appendHistory(asset.maskState.historyStack, nextStrokes),
        redoStack: [],
      };
      return rebuildMaskedAsset(asset, nextMaskState);
    });
  };

  const handleMaskUndo = () => {
    updateCurrentAsset((asset) => {
      if (asset.maskState.historyStack.length <= 1) {
        return asset;
      }

      const nextHistoryStack = asset.maskState.historyStack.slice(0, -1).map((snapshot) => cloneStrokeList(snapshot));
      const restoredStrokes = cloneStrokeList(nextHistoryStack[nextHistoryStack.length - 1] ?? []);
      const nextRedoStack = [...asset.maskState.redoStack.map((snapshot) => cloneStrokeList(snapshot)), cloneStrokeList(asset.maskState.strokes)]
        .slice(-MAX_HISTORY_STEPS);

      const nextMaskState = {
        ...asset.maskState,
        strokes: restoredStrokes,
        historyStack: nextHistoryStack,
        redoStack: nextRedoStack,
      };
      return rebuildMaskedAsset(asset, nextMaskState);
    });
  };

  const handleMaskRedo = () => {
    updateCurrentAsset((asset) => {
      if (asset.maskState.redoStack.length === 0) {
        return asset;
      }

      const redoSnapshot = cloneStrokeList(asset.maskState.redoStack[asset.maskState.redoStack.length - 1]);
      const nextRedoStack = asset.maskState.redoStack.slice(0, -1).map((snapshot) => cloneStrokeList(snapshot));
      const nextMaskState = {
        ...asset.maskState,
        strokes: redoSnapshot,
        historyStack: appendHistory(asset.maskState.historyStack, redoSnapshot),
        redoStack: nextRedoStack,
      };
      return rebuildMaskedAsset(asset, nextMaskState);
    });
  };

  const handleMaskClear = () => {
    updateCurrentAsset((asset) => {
      if (asset.maskState.strokes.length === 0) {
        return asset;
      }

      const nextMaskState = {
        ...asset.maskState,
        strokes: [],
        historyStack: appendHistory(asset.maskState.historyStack, []),
        redoStack: [],
      };
      return rebuildMaskedAsset(asset, nextMaskState);
    });
  };

  const handleApplyGridToBatch = () => {
    if (!currentAsset) {
      return;
    }

    setAssets((previous) =>
      previous.map((asset) => {
        if (asset.id === currentAsset.id) {
          return asset;
        }
        return {
          ...asset,
          grid: copyGridToSize(currentAsset.grid, currentAsset.width, currentAsset.height, asset.width, asset.height),
          cellTransforms: createDefaultCellTransforms(preset.rows, preset.cols),
          selectedCellKey: createCellKey(0, 0),
        };
      }),
    );
  };

  const setGridForCurrent = (grid: GridSpec) => {
    updateCurrentAsset((asset) => ({ ...asset, grid }));
  };

  const setSelectedCell = (cellKey: string) => {
    updateCurrentAsset((asset) => ({ ...asset, selectedCellKey: cellKey }));
  };

  const navigateAsset = (direction: -1 | 1) => {
    if (!currentAsset) {
      return;
    }
    const currentIndexValue = assets.findIndex((asset) => asset.id === currentAsset.id);
    const nextIndex = Math.min(assets.length - 1, Math.max(0, currentIndexValue + direction));
    setCurrentAssetId(assets[nextIndex]?.id ?? currentAsset.id);
  };

  const handleExport = async (scope: 'current' | 'all') => {
    const targetAssets = scope === 'current' && currentAsset ? [currentAsset] : assets;
    if (targetAssets.length === 0) {
      return;
    }

    setBusyMessage('正在生成 ZIP 压缩包...');
    setExportProgress({ done: 0, total: targetAssets.length * preset.rows * preset.cols, label: '准备导出' });
    setAssets((previous) => previous.map((asset) => (targetAssets.some((item) => item.id === asset.id) ? { ...asset, status: 'exporting' } : asset)));

    try {
      const blob = await exportAssetsToZip({
        assets: targetAssets,
        preset,
        onProgress: (done, total, label) => setExportProgress({ done, total, label }),
      });
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      triggerDownload(blob, `meme-grid-${scope}-${timestamp}.zip`);
      setAssets((previous) => previous.map((asset) => (targetAssets.some((item) => item.id === asset.id) ? { ...asset, status: 'ready' } : asset)));
    } catch (error) {
      setBusyMessage(error instanceof Error ? error.message : '导出失败');
      setExportProgress(null);
      setAssets((previous) => previous.map((asset) => (targetAssets.some((item) => item.id === asset.id) ? { ...asset, status: 'error' } : asset)));
      return;
    }

    setBusyMessage(null);
    setExportProgress(null);
  };

  const handleDownloadCell = async (cellKey: string) => {
    if (!currentAsset) {
      return;
    }

    const targetCell = getCellRects(currentAsset.grid, preset.rows, preset.cols).find((cell) => cell.key === cellKey);
    if (!targetCell) {
      return;
    }

    const transform = currentAsset.cellTransforms[cellKey];
    const outputSize = getExportSize(preset);
    const canvas = renderCellCanvas(currentAsset.workingCanvas, targetCell.rect, transform, outputSize, preset.canvasMode, preset.format);
    const blob = await canvasToBlob(canvas, getJpgMime(preset.format), preset.jpgQuality);
    const zipPath = buildZipPath(currentAsset.slug, targetCell.row, targetCell.col, preset.format);
    triggerDownload(blob, zipPath.split('/')[1]);
  };

  const currentIndex = currentAsset ? assets.findIndex((asset) => asset.id === currentAsset.id) : -1;
  const qualityLabel = JPG_QUALITY_PRESETS.find((item) => item.value === preset.jpgQuality)?.label ?? '高清';

  return (
    <main className="app-shell editor-shell">
      <UploadStep
        assetCount={assets.length}
        busyMessage={busyMessage}
        onFilesSelected={handleFilesSelected}
        onLoadDemo={handleLoadDemo}
      />

      {exportProgress ? (
        <section className="status-bar">
          <span>{exportProgress.done}/{exportProgress.total}</span>
          <span>{exportProgress.label}</span>
        </section>
      ) : null}

      <section className="workspace-stack">
        <section className="workspace-layout">
          <QueueSidebar
            assets={assets}
            currentAssetId={currentAsset?.id ?? null}
            busyMessage={busyMessage}
            onSelect={setCurrentAssetId}
            onFilesSelected={handleFilesSelected}
            onLoadDemo={handleLoadDemo}
          />

          <div className="preview-main">
            <div className="canvas-head">
              <div>
                <h2>图片预览</h2>
                <p>{currentAsset ? `${currentAsset.fileName}，上传后会直接显示照片和网格编辑。` : '点击上传后，照片和网格编辑会直接显示在这里。'}</p>
              </div>
              <div className="inline-actions">
                <button type="button" className="pill" onClick={() => navigateAsset(-1)} disabled={!currentAsset || currentIndex <= 0}>上一张</button>
                <button type="button" className="pill" onClick={() => navigateAsset(1)} disabled={!currentAsset || currentIndex >= assets.length - 1}>下一张</button>
              </div>
            </div>

            {currentAsset ? (
              <EditorCanvas
                asset={currentAsset}
                rows={preset.rows}
                cols={preset.cols}
                theme={theme}
                onGridChange={setGridForCurrent}
                onSelectCell={setSelectedCell}
              />
            ) : (
              <label className="tool-card preview-empty">
                <input
                  className="file-input"
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(event) => handleFilesSelected(event.target.files)}
                />
                <div>
                  <strong>点击图片上传</strong>
                  <p>打开网页后直接进入编辑工作台。上传图片后，这里会立即出现照片和网格编辑。</p>
                </div>
                <span className="status-chip">{busyMessage ?? '支持单图或批量导入'}</span>
              </label>
            )}
          </div>

          <aside className="side-column">
            <section className="tool-card preset-panel">
              <div className="tool-head compact">
                <div>
                  <h3>图片预设</h3>
                  <p>这里只保留行、列、导出格式和画质设置。</p>
                </div>
              </div>

              <div className="preset-grid compact-grid">
                <label>
                  <span>行</span>
                  <input type="number" min={1} max={12} value={preset.rows} onChange={(event) => handlePresetChange({ rows: normalizeGridCount(Number(event.target.value)) })} />
                </label>
                <label>
                  <span>列</span>
                  <input type="number" min={1} max={12} value={preset.cols} onChange={(event) => handlePresetChange({ cols: normalizeGridCount(Number(event.target.value)) })} />
                </label>
                <label>
                  <span>导出格式</span>
                  <select value={preset.format} onChange={(event) => handlePresetChange({ format: event.target.value as BatchPreset['format'] })}>
                    <option value="png">PNG</option>
                    <option value="jpg">JPG</option>
                  </select>
                </label>
                <label>
                  <span>画质</span>
                  <select value={String(preset.jpgQuality)} onChange={(event) => handlePresetChange({ jpgQuality: Number(event.target.value) })}>
                    {JPG_QUALITY_PRESETS.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="status-chip">{`${preset.rows} x ${preset.cols} / ${preset.format.toUpperCase()} / ${qualityLabel}`}</div>
            </section>

            <section className="tool-card action-panel">
              <div className="tool-head compact">
                <div>
                  <h3>快捷操作</h3>
                  <p>边缘识别、背景抠图和消除文字都放在这里，和图片预设区分开。</p>
                </div>
              </div>

              <div className="toolbar-actions action-cluster vertical-actions">
                <button type="button" className="pill" onClick={handleAutoCropCurrent} disabled={!currentAsset}>自动识别边缘</button>
                <button type="button" className="pill" onClick={handleRemoveBackgroundCurrent} disabled={!currentAsset || !currentAsset.aiSupported}>背景抠图</button>
                <button type="button" className={showTextCleanup ? 'pill active' : 'pill'} onClick={() => setShowTextCleanup((previous) => !previous)} disabled={!currentAsset}>
                  消除文字
                </button>
                <button type="button" className="pill" onClick={handleRestoreOriginalCurrent} disabled={!currentAsset}>恢复原图</button>
                <button type="button" className="pill" onClick={handleApplyGridToBatch} disabled={!currentAsset || assets.length < 2}>同步当前网格到全部</button>
              </div>
            </section>
          </aside>
        </section>

        {currentAsset && showTextCleanup ? (
          <MaskEditor
            asset={currentAsset}
            onBrushChange={handleMaskBrushChange}
            onAddStroke={handleMaskAddStroke}
            onUndo={handleMaskUndo}
            onRedo={handleMaskRedo}
            onClear={handleMaskClear}
          />
        ) : null}

        {currentAsset ? (
          <SlicePreviewGrid
            asset={currentAsset}
            preset={preset}
            onSelectCell={setSelectedCell}
            onDownloadCell={handleDownloadCell}
            onDownloadCurrent={() => handleExport('current')}
            onDownloadAll={() => handleExport('all')}
          />
        ) : null}

        {currentAsset && currentAsset.errors.length > 0 ? (
          <section className="tool-card danger-card">
            <h3>错误信息</h3>
            <ul className="error-list">
              {currentAsset.errors.map((item, index) => (
                <li key={`${item}-${index}`}>{item}</li>
              ))}
            </ul>
          </section>
        ) : null}
      </section>
    </main>
  );
}

function getInitialTheme(): ThemeMode {
  const params = new URLSearchParams(window.location.search);
  const queryTheme = params.get('theme');
  return queryTheme === 'aurora' ? 'aurora' : 'editorial';
}

async function createDemoFiles(): Promise<File[]> {
  const outputs: File[] = [];
  outputs.push(await createDemoFile('demo-cat-wow.png', 0));
  outputs.push(await createDemoFile('demo-dog-hype.png', 1));
  return outputs;
}

async function createDemoFile(fileName: string, variant: number): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 900;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Unable to create demo canvas');
  }

  const gradients = [
    ['#ffd69a', '#ff9159'],
    ['#8bd8ff', '#4565ff'],
  ] as const;
  const [start, end] = gradients[variant % gradients.length];
  const background = context.createLinearGradient(0, 0, canvas.width, canvas.height);
  background.addColorStop(0, start);
  background.addColorStop(1, end);
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.fillStyle = 'rgba(255,255,255,0.2)';
  context.beginPath();
  context.arc(220, 180, 120, 0, Math.PI * 2);
  context.arc(980, 720, 160, 0, Math.PI * 2);
  context.fill();

  context.save();
  context.translate(canvas.width / 2, canvas.height / 2 + 20);
  context.fillStyle = variant === 0 ? '#3f2418' : '#2f2058';
  context.beginPath();
  context.ellipse(0, 30, 260, 250, 0, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.ellipse(-96, -150, 84, 110, -0.3, 0, Math.PI * 2);
  context.ellipse(96, -150, 84, 110, 0.3, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#fff8f2';
  context.beginPath();
  context.ellipse(0, 60, 160, 138, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#161515';
  context.beginPath();
  context.arc(-70, 10, 18, 0, Math.PI * 2);
  context.arc(70, 10, 18, 0, Math.PI * 2);
  context.fill();
  context.lineWidth = 12;
  context.strokeStyle = '#161515';
  context.beginPath();
  context.moveTo(-34, 102);
  context.quadraticCurveTo(0, 126, 34, 102);
  context.stroke();
  context.fillStyle = variant === 0 ? '#ffb38c' : '#ff9fb4';
  context.beginPath();
  context.arc(0, 76, 26, 0, Math.PI * 2);
  context.fill();
  context.restore();

  context.fillStyle = '#ffffff';
  context.font = '900 96px Microsoft YaHei UI';
  context.textAlign = 'center';
  context.shadowColor = 'rgba(0,0,0,0.24)';
  context.shadowBlur = 18;
  context.fillText(variant === 0 ? 'SO DRAMATIC' : 'GO ALL IN', canvas.width / 2, 132);
  context.shadowBlur = 0;
  context.font = '700 52px Microsoft YaHei UI';
  context.fillText(variant === 0 ? 'Demo: Cat Sticker Sheet' : 'Demo: Dog Sticker Sheet', canvas.width / 2, 816);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => {
      if (!value) {
        reject(new Error('Failed to create demo image'));
        return;
      }
      resolve(value);
    }, 'image/png');
  });

  return new File([blob], fileName, { type: 'image/png' });
}

function appendHistory(history: MaskStroke[][], strokes: MaskStroke[]): MaskStroke[][] {
  return [...history.map((snapshot) => cloneStrokeList(snapshot)), cloneStrokeList(strokes)].slice(-MAX_HISTORY_STEPS);
}

function cloneMaskState(maskState: typeof DEFAULT_MASK_STATE) {
  return {
    ...maskState,
    strokes: cloneStrokeList(maskState.strokes),
    historyStack: maskState.historyStack.map((snapshot) => cloneStrokeList(snapshot)),
    redoStack: maskState.redoStack.map((snapshot) => cloneStrokeList(snapshot)),
  };
}

function cloneStroke(stroke: MaskStroke): MaskStroke {
  return {
    ...stroke,
    points: stroke.points.map((point) => ({ ...point })),
  };
}

function cloneStrokeList(strokes: MaskStroke[]): MaskStroke[] {
  return strokes.map((stroke) => cloneStroke(stroke));
}

function normalizeGridCount(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }

  return Math.min(12, Math.max(1, Math.round(value)));
}

export default App;