import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NotificationAvatarBadge } from './NotificationUnreadGlyph';

describe('NotificationAvatarBadge', () => {
  it('raises a purple count at the avatar corner, out of the row flow', () => {
    const { container } = render(<NotificationAvatarBadge count={1} />);
    const badge = container.querySelector('[data-avatar-unread-badge]') as HTMLElement;
    expect(badge).toBeTruthy();
    expect(badge.className).toMatch(/\babsolute\b/);
    expect(badge.className).toMatch(/-top-2/);
    expect(badge.textContent).toBe('1');
    expect(badge.innerHTML).toContain('--wiez-brand-accent');
  });

  it('shows nothing when there is nothing unread', () => {
    const { container } = render(<NotificationAvatarBadge count={0} />);
    expect(container.textContent).toBe('');
  });

  it('keeps the profile trigger at the avatar width so the count cannot push it', () => {
    const navbar = readFileSync('src/components/Navbar.tsx', 'utf8');
    expect(navbar).not.toContain('w-[70px] gap-0.5');
    expect(navbar).toContain('relative flex h-10 w-10 !border-0');
  });
});
