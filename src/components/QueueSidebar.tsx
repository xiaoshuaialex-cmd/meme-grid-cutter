import { useMemo } from 'react';
import { SourceAsset } from '../types';

interface QueueSidebarProps {
  assets: SourceAsset[];
  currentAssetId: string | null;
  onSelect: (assetId: string) => void;
}

export function QueueSidebar({ assets, currentAssetId, onSelect }: QueueSidebarProps) {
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
