import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProfileHeader from './ProfileHeader';

const profile = {
  id: 'brand-one',
  username: 'atelier',
  firstName: 'ARu',
  lastName: 'Atelier',
  isOwner: true,
  profileVisibility: 'UNLOCKED' as const,
};

describe('Brand profile action icons', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      disconnect() {}
    });
  });

  afterEach(() => {
    document.documentElement.classList.remove('dark');
    vi.unstubAllGlobals();
  });

  it.each(['light', 'dark'] as const)('renders three ARu icons without button backgrounds in %s mode', (theme) => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const edit = vi.fn();
    const qr = vi.fn();
    const camera = vi.fn();
    const viewPhoto = vi.fn();
    const share = vi.fn();

    render(
      <MemoryRouter>
        <ProfileHeader
          profile={profile}
          canEdit
          onEditProfile={edit}
          onShowQrCode={qr}
          onEditAvatar={camera}
          onViewAvatar={viewPhoto}
          onShareProfile={share}
        />
      </MemoryRouter>,
    );

    for (const [label, icon, callback] of [
      ['Quick edit profile', 'edit-profile', edit],
      ['Show brand QR code', 'profile-qr', qr],
      ['Edit profile photo', 'profile-camera', camera],
    ] as const) {
      const button = screen.getByRole('button', { name: label });
      const glyph = button.querySelector(`svg[data-aru-icon="${icon}"]`);
      expect(glyph).toHaveAttribute('aria-hidden', 'true');
      expect(glyph).toHaveAttribute('data-aru-theme', theme);
      expect(button).toHaveClass('bg-transparent', 'h-10', 'w-10');
      expect(button.className.split(' ').filter((name) => /(^|:)bg-|shadow|wiez-lg/.test(name)))
        .toEqual(['bg-transparent']);
      expect(button.className).toContain('focus-visible:outline-2');
      fireEvent.click(button);
      expect(callback).toHaveBeenCalledTimes(1);
    }

    const photoEdit = screen.getByRole('button', { name: 'Edit profile photo' });
    expect(fireEvent.keyDown(photoEdit, { key: 'Enter' })).toBe(true);
    expect(viewPhoto).not.toHaveBeenCalled();

    const shareButton = screen.getByRole('button', { name: 'Share profile' });
    expect(shareButton).toHaveClass('bg-indigo-500');
    expect(shareButton).toHaveTextContent('🔗');
    fireEvent.click(shareButton);
    expect(share).toHaveBeenCalledTimes(1);
  });
});
