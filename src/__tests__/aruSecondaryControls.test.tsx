import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProfileHeader from '@/components/catalog/ProfileHeader';
import ProfileActionsBar from '@/components/profile/ProfileActionsBar';
import { MarketFilterChip } from '@/components/market/composed/MarketFilterControls';
import Button from '@/components/ui/Button';

beforeAll(() => {
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

const profile = {
  id: 'brand-1',
  username: 'atelier',
  firstName: 'Lagos',
  lastName: 'Atelier',
  location: 'Lagos, Nigeria',
  isOwner: true,
  profileVisibility: 'UNLOCKED' as const,
};

describe('ARu secondary controls', () => {
  it('opts in without changing primary, brand, legacy neutral, destructive or disabled controls', () => {
    render(<>
      <Button variant="secondary-fill">Clear filters</Button>
      <Button variant="secondary-fill" disabled>Unavailable</Button>
      <Button variant="secondary-fill" aria-disabled="true">Unavailable via ARIA</Button>
      <Button variant="secondary">Legacy neutral</Button>
      <Button variant="primary">Confirm</Button>
      <Button variant="brand">Publish</Button>
      <Button variant="danger">Delete</Button>
    </>);
    expect(screen.getByRole('button', { name: 'Clear filters' })).toHaveClass('aru-secondary-control');
    expect(screen.getByRole('button', { name: 'Unavailable' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Legacy neutral' })).toHaveClass('wiez-lg-surface');
    for (const name of ['Unavailable', 'Unavailable via ARIA', 'Legacy neutral', 'Confirm', 'Publish', 'Delete']) {
      expect(screen.getByRole('button', { name })).not.toHaveClass('aru-secondary-control');
    }
  });

  it('strengthens owner and visitor identity and preserves the owner Quick Edit click', () => {
    const edit = vi.fn();
    const share = vi.fn();
    const { rerender } = render(<MemoryRouter>
      <ProfileHeader profile={profile} canEdit onEditProfile={edit} onShareProfile={share} />
    </MemoryRouter>);
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveClass('font-bold');
    expect(screen.getByText('Lagos, Nigeria').closest('p')).toHaveClass('text-theme');
    const editButton = screen.getByRole('button', { name: 'Quick edit profile' });
    expect(editButton).toHaveClass('aru-secondary-control');
    expect(screen.getByRole('button', { name: 'Share profile' })).not.toHaveClass('aru-secondary-control');
    fireEvent.click(editButton);
    expect(edit).toHaveBeenCalledOnce();

    rerender(<MemoryRouter>
      <ProfileHeader profile={{ ...profile, isOwner: false }} onEditProfile={edit} />
    </MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('font-bold');
    expect(screen.getByText('Lagos, Nigeria').closest('p')).toHaveClass('text-theme');
    expect(screen.queryByRole('button', { name: 'Quick edit profile' })).toBeNull();
  });

  it('keeps fitting warnings and Market selected and disabled states distinct', () => {
    const toggle = vi.fn();
    const share = vi.fn();
    render(<>
      <ProfileActionsBar actions={[
        { key: 'share', icon: '↗', label: 'Quick Share', onClick: share },
        { key: 'fits', icon: '!', label: 'Update Fittings', onClick: vi.fn(), pulse: true },
      ]} />
      <MarketFilterChip label="New pieces" pressed={false} onToggle={toggle} />
      <MarketFilterChip label="Made to order" pressed onToggle={toggle} />
      <MarketFilterChip label="No matches" pressed={false} disabled onToggle={toggle} />
    </>);
    expect(screen.getByRole('button', { name: 'Quick Share' })).toHaveClass('aru-secondary-control');
    expect(screen.getByRole('button', { name: 'Update Fittings' })).not.toHaveClass('aru-secondary-control');
    expect(screen.getByRole('button', { name: 'New pieces', pressed: false })).toHaveClass('bg-neutral-200', 'dark:bg-neutral-800');
    expect(screen.getByRole('button', { name: 'New pieces', pressed: false })).not.toHaveClass('aru-secondary-control');
    expect(screen.getByRole('button', { name: 'Made to order', pressed: true })).not.toHaveClass('aru-secondary-control');
    expect(screen.getByRole('button', { name: /No matches/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Quick Share' }));
    fireEvent.click(screen.getByRole('button', { name: 'New pieces' }));
    expect(toggle).toHaveBeenCalledOnce();
    expect(share).toHaveBeenCalledOnce();
  });
});
