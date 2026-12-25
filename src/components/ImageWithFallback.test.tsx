import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ImageWithFallback from './ImageWithFallback';
import { clearCachedMediaUrls } from '@/utils/mediaUrlCache';

const brandApiMock = vi.hoisted(() => ({
  getSignedMediaSourceUrl: vi.fn(),
  getPrivateSignedFileUrl: vi.fn(),
  getPublicFileUrl: vi.fn(),
  getSignedFileUrl: vi.fn(),
  getSignedS3Url: vi.fn(),
  getSignedS3KeyUrl: vi.fn(),
  invalidateSignedUrlCache: vi.fn(),
}));

vi.mock('@/api/BrandApi', () => ({
  brandApi: brandApiMock,
}));

vi.mock('./media/MediaRenderer', () => ({
  default: ({ src, alt, onLoad, onError }: { src: string; alt: string; onLoad?: () => void; onError?: () => void }) => (
    <div data-testid="rendered-media" data-src={src} aria-label={alt} onClick={onLoad} onDoubleClick={onError} />
  ),
}));

vi.mock('./DefaultAvatar', () => ({
  default: ({ name }: { name: string }) => <div data-testid="fallback-avatar">{name}</div>,
}));

describe('ImageWithFallback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearCachedMediaUrls();
    brandApiMock.getSignedMediaSourceUrl.mockResolvedValue(null);
    sessionStorage.clear();
  });

  it('never paints a previous identity while a new file resolves', async () => {
    const first = 'https://cdn.example.com/old-avatar.jpg';
    const mounted = render(<ImageWithFallback src={first} alt="Brand A" keepPreviousOnReload />);
    expect(screen.getByTestId('rendered-media')).toHaveAttribute('data-src', first);
    brandApiMock.getSignedFileUrl.mockReturnValue(new Promise(() => {}));
    mounted.rerender(<ImageWithFallback fileId="second-brand-avatar" alt="Brand B" keepPreviousOnReload />);
    expect(screen.queryAllByTestId('rendered-media').some(node => node.getAttribute('data-src') === first)).toBe(false);
  });

  it('uses an immediate initials fallback until paint and retains only the exact decoded identity in-session', () => {
    const src = 'https://cdn.example.com/fixture-avatar.jpg';
    const mount = render(<ImageWithFallback src={src} alt="Synthetic brand" keepPreviousOnReload waitForDecode fallbackWhileLoading />);
    expect(screen.getByTestId('fallback-avatar')).toHaveTextContent('Synthetic brand');
    fireEvent.click(screen.getByTestId('rendered-media'));
    expect(screen.queryByTestId('fallback-avatar')).not.toBeInTheDocument();
    mount.unmount();
    const warm = render(<ImageWithFallback src={src} alt="Synthetic brand" keepPreviousOnReload waitForDecode fallbackWhileLoading />);
    expect(screen.queryByTestId('fallback-avatar')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('rendered-media').some(node => node.getAttribute('data-src') === src)).toBe(true);
    act(() => clearCachedMediaUrls());
    // Do not paint the old account URL from local component state at the epoch transition.
    expect(screen.getByTestId('fallback-avatar')).toHaveTextContent('Synthetic brand');
    warm.unmount();
  });

  it('does not render a raw private S3 URL when a durable file id can resolve it', async () => {
    const rawS3Url =
      'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/wiez-sit-media/BANNER_IMAGE/user/banner.jpg';
    brandApiMock.getSignedFileUrl.mockResolvedValue(
      'https://signed.example.com/banner.jpg',
    );

    render(
      <ImageWithFallback
        src={rawS3Url}
        fileId="banner-file-id"
        alt="Brand banner"
      />,
    );

    expect(screen.queryByTestId('rendered-media')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('rendered-media')).toHaveAttribute(
        'data-src',
        'https://signed.example.com/banner.jpg',
      );
    });

    expect(brandApiMock.getSignedFileUrl).toHaveBeenCalledWith(
      'banner-file-id',
    );
    expect(screen.queryByTestId('fallback-avatar')).not.toBeInTheDocument();
  });

  it('resolves an unsigned S3 URL before rendering media', async () => {
    const rawS3Url =
      'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/wiez-sit-media/PROFILE_IMAGE/user/avatar.jpg';
    const signedUrl =
      'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/wiez-sit-media/PROFILE_IMAGE/user/avatar.jpg?X-Amz-Signature=signed';
    brandApiMock.getSignedS3Url.mockResolvedValue(signedUrl);

    render(
      <ImageWithFallback
        src={rawS3Url}
        alt="Avery Cotour"
        fallbackName="Avery Cotour"
      />,
    );

    expect(screen.queryByTestId('rendered-media')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('rendered-media')).toHaveAttribute(
        'data-src',
        signedUrl,
      );
    });

    expect(brandApiMock.getSignedS3Url).toHaveBeenCalledWith(rawS3Url);
    expect(screen.getByTestId('rendered-media')).not.toHaveAttribute(
      'data-src',
      rawS3Url,
    );
  });

  it('falls back without rendering a raw S3 URL when signing fails', async () => {
    const rawS3Url =
      'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/wiez-sit-media/PROFILE_IMAGE/user/missing-avatar.jpg';
    brandApiMock.getSignedS3Url.mockResolvedValue(null);

    render(
      <ImageWithFallback
        src={rawS3Url}
        alt="Avery Cotour"
        fallbackName="Avery Cotour"
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('fallback-avatar')).toHaveTextContent(
        'Avery Cotour',
      );
    });

    expect(screen.queryByTestId('rendered-media')).not.toBeInTheDocument();
    expect(brandApiMock.getSignedS3Url).toHaveBeenCalledTimes(1);
  });

  it('resolves a raw storage key before rendering media', async () => {
    const rawStorageKey = 'PROFILE_IMAGE/user/key-avatar.jpg';
    const signedUrl =
      'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/wiez-sit-media/PROFILE_IMAGE/user/key-avatar.jpg?X-Amz-Signature=signed';
    brandApiMock.getSignedS3KeyUrl.mockResolvedValue(signedUrl);

    render(
      <ImageWithFallback
        src={rawStorageKey}
        alt="Key Avatar"
        fallbackName="Key Avatar"
      />,
    );

    expect(screen.queryByTestId('rendered-media')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('rendered-media')).toHaveAttribute(
        'data-src',
        signedUrl,
      );
    });

    expect(brandApiMock.getSignedS3KeyUrl).toHaveBeenCalledWith(rawStorageKey);
  });

  it('renders a still-valid signed S3 URL directly', () => {
    const expires = Math.floor((Date.now() + 10 * 60 * 1000) / 1000);
    const signedUrl =
      `https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/wiez-sit-media/PROFILE_IMAGE/user/signed-avatar.jpg?X-Amz-Signature=signed&Expires=${expires}`;

    render(
      <ImageWithFallback
        src={signedUrl}
        alt="Signed Avatar"
        fallbackName="Signed Avatar"
      />,
    );

    expect(screen.getByTestId('rendered-media')).toHaveAttribute(
      'data-src',
      signedUrl,
    );
    expect(brandApiMock.getSignedS3Url).not.toHaveBeenCalled();
  });
});
