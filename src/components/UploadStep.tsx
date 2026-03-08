interface UploadStepProps {
  assetCount: number;
  busyMessage: string | null;
  onFilesSelected: (files: FileList | null) => void;
  onLoadDemo: () => void;
}

export function UploadStep(props: UploadStepProps) {
  const { assetCount, busyMessage, onFilesSelected, onLoadDemo } = props;

  return (
    <section className="upload-shell">
      <div className="hero-card compact-hero">
        <div className="hero-copy">
          <span className="eyebrow">点击上传 / 网格编辑 / 一键下载</span>
          <h1>智能切图</h1>
          <p>点击图片上传，支持单图或批量导入。上传后会在图片预览区域直接显示照片和网格编辑，调好后可导出单张切片或一键打包 ZIP。</p>

          <div className="topbar-actions">
            <button className="primary-button" type="button" onClick={onLoadDemo}>载入示例预览</button>
            <span className="status-chip">
              {assetCount > 0 ? `${assetCount} 张图片已导入` : '支持单图或批量导入'}
            </span>
          </div>
        </div>

        <label className="dropzone upload-dropzone">
          <input
            className="file-input"
            type="file"
            accept="image/*"
            multiple
            onChange={(event) => onFilesSelected(event.target.files)}
          />
          <div>
            <strong>点击图片上传</strong>
            <p>支持单图或者批量导入。上传后，图片预览框会立刻出现照片和网格编辑。</p>
          </div>
          {busyMessage ? <p className="status-chip">{busyMessage}</p> : null}
        </label>
      </div>
    </section>
  );
}
