import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BrandedQRCode from './BrandedQRCode';

const state = vi.hoisted(() => ({ theme: 'light' as 'light' | 'dark' }));
vi.mock('@/hooks/useCurrentTheme', () => ({ useCurrentTheme: () => state.theme }));
vi.mock('@/utils/qrLogoResolver', () => ({ resolveQrLogo: vi.fn(async () => ({ url: null })) }));
vi.mock('react-qrcode-logo', () => ({
  QRCode: ({ value, qrStyle }: { value: string; qrStyle: string }) => <canvas data-testid="generic-qr" data-value={value} data-style={qrStyle} />,
}));

const calls = {
  fillRect: vi.fn(), save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(),
  rect: vi.fn(), clip: vi.fn(), fillText: vi.fn(),
  measureText: vi.fn(() => ({width: 30})), roundRect: vi.fn(), fill: vi.fn(),
};
describe('compact profile QR modal artwork', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(calls as never);
  });
  afterEach(() => vi.restoreAllMocks());
  it.each(['light','dark'] as const)('paints safe profile center on white without a rounded plate in %s', theme => {
    state.theme = theme;
    const { container } = render(<BrandedQRCode value="https://weaz.me/u/aru" username="aru" compactProfile previewSize={270} exportSize={960} />);
    expect(screen.getByRole('img', {name:'QR code for @aru'})).toBeInTheDocument();
    expect(container.querySelector('canvas')?.width).toBe(960);
    expect(calls.fillRect).toHaveBeenCalledWith(0,0,960,960);
    expect(calls.fillText).toHaveBeenCalledWith('@aru',480,480,expect.any(Number));
    expect(calls.clip).toHaveBeenCalledTimes(1);
    expect(calls.roundRect).not.toHaveBeenCalled();
    expect(screen.queryByTestId('generic-qr')).toBeNull();
  });
  it('shows a readable long handle below an untouched QR instead of forcing a tiny center', () => {
    const value = 'https://weaz.me/u/' + 'synthetic-long-handle-'.repeat(7);
    render(<BrandedQRCode value={value} username="synthetic-long-handle" compactProfile previewSize={270} />);
    expect(screen.getByText('@synthetic-long-handle')).toBeInTheDocument();
    expect(calls.fillText).not.toHaveBeenCalled();
    expect(calls.clip).not.toHaveBeenCalled();
  });
  it('renders the requested handle only inside the guarded symbol', () => {
    calls.measureText.mockImplementation(() => ({width: 210}));
    render(<BrandedQRCode value="https://weaz.me/u/aru" username="aru" compactProfile usernameInside previewSize={270} exportSize={960} />);
    expect(screen.getByRole('img', {name:'QR code for @aru'})).toBeInTheDocument();
    expect(screen.queryByText('@aru')).not.toBeInTheDocument();
    expect(calls.fillText).toHaveBeenCalledWith('@aru',expect.any(Number),expect.any(Number),expect.any(Number));
    expect(calls.clip).toHaveBeenCalledTimes(1);
    expect(calls.roundRect).not.toHaveBeenCalled();
  });
  it('preserves an untouched, accessible QR when a safe inside label cannot fit, without outside text', () => {
    const value = 'https://weaz.me/u/' + 'synthetic-long-handle-'.repeat(7);
    render(<BrandedQRCode value={value} username="synthetic-long-handle" compactProfile usernameInside previewSize={270} />);
    expect(screen.getByRole('img',{name:'QR code for @synthetic-long-handle'})).toBeInTheDocument();
    expect(screen.queryByText('@synthetic-long-handle')).not.toBeInTheDocument();
    expect(calls.fillText).not.toHaveBeenCalled();
    expect(calls.clip).not.toHaveBeenCalled();
  });

  it('leaves the non-profile order QR on the existing generic renderer', () => {
    render(<BrandedQRCode value="https://weaz.me/orders/synthetic" />);
    expect(screen.getByTestId('generic-qr')).toHaveAttribute('data-value','https://weaz.me/orders/synthetic');
    expect(screen.getByTestId('generic-qr')).toHaveAttribute('data-style','dots');
  });
});
