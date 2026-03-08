interface UploadStepProps {
  assetCount: number;
  busyMessage: string | null;
  onFilesSelected: (files: FileList | null) => void;
  onLoadDemo: () => void;
}

export function UploadStep(props: UploadStepProps) {
  const { assetCount, busyMessage, onFilesSelected, onLoadDemo } = props;

  return (
    <section className="tool-card workspace-header">
      <div className="workspace-header-copy">
        <span className="eyebrow">智能切图</span>
        <h1>智能切图</h1>
        <p>打开网页后直接进入编辑工作台。支持单图或批量导入，上传后立刻在预览区显示照片和网格编辑。</p>
      </div>

      <div className="workspace-header-actions">
        <label className="primary-button upload-trigger">
          <input
            className="file-input"
            type="file"
            accept="image/*"
            multiple
            onChange={(event) => onFilesSelected(event.target.files)}
          />
          <span>点击图片上传</span>
        </label>
        <button className="pill" type="button" onClick={onLoadDemo}>载入示例</button>
        <span className="status-chip">
          {busyMessage ?? (assetCount > 0 ? `${assetCount} 张图片已导入` : '直接进入编辑工作台')}
        </span>
      </div>
    </section>
  );
}
