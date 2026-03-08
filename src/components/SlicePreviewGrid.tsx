import { useMemo } from 'react';
import { renderCellCanvas } from '../lib/export';
import { getCellRects } from '../lib/grid';
import { BatchPreset, SourceAsset } from '../types';

interface SlicePreviewGridProps {
  asset: SourceAsset;
  preset: BatchPreset;
  onSelectCell: (cellKey: string) => void;
  onDownloadCell: (cellKey: string) => void;
  onDownloadCurrent: () => void;
  onDownloadAll: () => void;
}

export function SlicePreviewGrid(props: SlicePreviewGridProps) {
  const { asset, preset, onSelectCell, onDownloadCell, onDownloadCurrent, onDownloadAll } = props;

  const previews = useMemo(() => {
    return getCellRects(asset.grid, preset.rows, preset.cols).map((cell) => {
      const transform = asset.cellTransforms[cell.key];
      const canvas = renderCellCanvas(asset.workingCanvas, cell.rect, transform, 200, preset.canvasMode, 'png');
      return {
        key: cell.key,
        row: cell.row,
        col: cell.col,
        src: canvas.toDataURL('image/png'),
      };
    });
  }, [asset.cellTransforms, asset.grid, asset.workingCanvas, preset.canvasMode, preset.cols, preset.rows]);

  return (
    <section className="tool-card slice-section">
      <div className="tool-head compact">
        <div>
          <h3>切图预览</h3>
          <p>下方会实时显示切好的小图，可逐张下载，也可以一键下载当前图或整批 ZIP。</p>
        </div>
        <div className="inline-actions toolbar-actions">
          <button type="button" className="pill" onClick={onDownloadCurrent}>下载当前图切片</button>
          <button type="button" className="primary-button" onClick={onDownloadAll}>一键下载全部 ZIP</button>
        </div>
      </div>

      <div className="slice-grid">
        {previews.map((item) => (
          <article
            key={item.key}
            className={asset.selectedCellKey === item.key ? 'slice-card active' : 'slice-card'}
            onClick={() => onSelectCell(item.key)}
          >
            <div className="slice-card-head">
              <strong>{item.row + 1}-{item.col + 1}</strong>
              <button
                type="button"
                className="pill small-pill"
                onClick={(event) => {
                  event.stopPropagation();
                  onDownloadCell(item.key);
                }}
              >
                下载
              </button>
            </div>
            <div className="slice-thumb-frame">
              <img src={item.src} alt={`切片 ${item.row + 1}-${item.col + 1}`} className="slice-thumb" />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
