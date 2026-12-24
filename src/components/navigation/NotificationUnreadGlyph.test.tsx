import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import NotificationUnreadGlyph from './NotificationUnreadGlyph';

describe('NotificationUnreadGlyph', () => {
  it.each([[1, '1'], [99, '99'], [100, '99+']] as const)('keeps %i unread next to the bell without changing the accessible count', (count, preview) => {
    render(<button aria-label={`Notifications, ${count} unread`} className="w-10"><NotificationUnreadGlyph count={count} /></button>);
    const button = screen.getByRole('button', { name: `Notifications, ${count} unread` });
    const bell = screen.getByText('🔔');
    const badge = screen.getByText(preview);
    expect(bell.nextElementSibling).toBe(badge.parentElement);
    expect(badge.parentElement?.parentElement?.classList.contains('whitespace-nowrap')).toBe(true);
    expect(badge.classList.contains('absolute')).toBe(false);
    expect(button.contains(badge)).toBe(true);
  });

  it('omits zero from the visual trigger', () => {
    render(<NotificationUnreadGlyph count={0} />);
    expect(screen.getByText('🔔').nextElementSibling).toBeEmptyDOMElement();
  });
});
