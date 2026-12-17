import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import BrandOutboundLinks, { getBrandOutboundLinks } from './BrandOutboundLinks';

describe('brand link trust', () => {
  it('keeps matched HTTPS links and handles but hides misleading stored links', () => {
    const links = getBrandOutboundLinks({
      instagram: 'https://example.org/studio',
      facebook: '@maker',
      twitter: 'https://x.com/maker',
    });
    render(<BrandOutboundLinks links={links} />);
    expect(screen.queryByRole('link', { name: /Instagram/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Facebook: facebook.com/ })).toHaveAttribute('href', 'https://facebook.com/maker');
    expect(screen.getByRole('link', { name: /X: x.com/ })).toHaveAttribute('href', 'https://x.com/maker');
  });

  it('discloses a permitted website hostname visibly and to assistive technology', () => {
    render(<BrandOutboundLinks links={getBrandOutboundLinks({ website: 'example.org/shop' })} />);
    expect(screen.getByText(/example.org/)).toBeVisible();
    const link = screen.getByRole('link', { name: /External website: example.org.*outside ARu/ });
    expect(link).toHaveAttribute('href', 'https://example.org/shop');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
