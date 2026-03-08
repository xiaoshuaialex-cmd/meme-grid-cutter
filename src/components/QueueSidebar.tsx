import { useMemo } from 'react';
import { SourceAsset } from '../types';

interface QueueSidebarProps {
  assets: SourceAsset[];
  currentAssetId: string | null;
  busyMessage: string | null;
  onSelect: (assetId: string) => void;
  onFilesSelected: (files: FileList | null) => void;
  onLoadDemo: () => void;
}

export function QueueSidebar(props: QueueSidebarProps) {
  const { assets, currentAssetId, busyMessage, onSelect, onFilesSelected, onLoadDemo } = props;
  const thumbnails = useMemo(
    () =>
      Object.fromEntries(
        assets.map((asset) => [asset.id, asset.workingCanvas.toDataURL('image/png')]),
      ),
    [assets],
  );

  return (
    <aside className="queue-sidebar">
      <div className="sidebar-head">
        <h2>图片列表</h2>
        <span>{assets.length} 张</span>
      </div>

      <label className="queue-upload">
        <input
          className="file-input"
          type="file"
          accept="image/*"
          multiple
          onChange={(event) => onFilesSelected(event.target.files)}
        />
        <strong>点击图片上传</strong>
        <p>支持单图或批量导入</p>
      </label>

      <div className="sidebar-actions">
        <button type="button" className="pill" onClick={onLoadDemo}>载入示例</button>
        {busyMessage ? <span className="status-chip sidebar-status">{busyMessage}</span> : null}
      </div>

      {assets.length > 0 ? (
        <div className="queue-list">
          {assets.map((asset, index) => (
            <button
              key={asset.id}
              type="button"
              className={asset.id === currentAssetId ? 'queue-item active' : 'queue-item'}
              onClick={() => onSelect(asset.id)}
            >
              <img src={thumbnails[asset.id]} alt={asset.fileName} className="queue-thumb" />
              <div className="queue-item-copy">
                <strong>{index + 1}. {asset.fileName}</strong>
                <p>{asset.width} × {asset.height}</p>
              </div>
              <span className={`status-dot status-${asset.status}`}>{getStatusLabel(asset.status)}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="queue-empty">
          <h3>还没有图片</h3>
          <p>上传后，缩略图列表会显示在这里，点一下就能切换当前预览。</p>
        </div>
      )}
    </aside>
  );
}

function getStatusLabel(status: SourceAsset['status']): string {
  switch (status) {
    case 'ready':
      return '就绪';
    case 'exporting':
      return '导出中';
    case 'editing':
      return '编辑中';
    case 'removing-bg':
      return '处理中';
    case 'error':
      return '异常';
    default:
      return status;
  }
}
