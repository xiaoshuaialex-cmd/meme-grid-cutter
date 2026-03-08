import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/components/EditorCanvas', () => ({
  EditorCanvas: () => <div data-testid="editor-canvas" />,
}));

import App from '../src/App';

describe('App', () => {
  it('renders the direct upload workspace by default', () => {
    render(<App />);
    expect(screen.getByText('智能切图')).toBeInTheDocument();
    expect(screen.getByText('点击图片上传')).toBeInTheDocument();
    expect(screen.getByText('还没有图片预览')).toBeInTheDocument();
  });
});
