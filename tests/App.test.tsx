import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/components/EditorCanvas', () => ({
  EditorCanvas: () => <div data-testid="editor-canvas" />,
}));

import App from '../src/App';

describe('App', () => {
  it('renders the editor workspace directly by default', () => {
    render(<App />);
    expect(screen.getAllByText('智能切图').length).toBeGreaterThan(0);
    expect(screen.getByText('图片列表')).toBeInTheDocument();
    expect(screen.getByText('图片预览')).toBeInTheDocument();
    expect(screen.getByText('图片预设')).toBeInTheDocument();
    expect(screen.getAllByText('点击图片上传').length).toBeGreaterThan(0);
  });
});
