import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ThreadActivityIndicator from './ThreadActivityIndicator';

describe('ThreadActivityIndicator', () => {
  it('renders the canonical ARU threads spool vector without legacy emoji glyphs', () => {
    render(<ThreadActivityIndicator active state="adding" size={24} />);

    const indicator = screen.getByTestId('thread-activity-indicator');
    const svg = indicator.querySelector('svg[data-aru-icon="threads"]');
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('data-aru-active', 'true');
    expect(indicator).not.toHaveTextContent(String.fromCodePoint(0x1f9f5));
    expect(indicator).not.toHaveTextContent(String.fromCodePoint(129697));
    expect(indicator).toHaveAttribute('aria-hidden', 'true');
    expect(indicator).toHaveAttribute('data-active', 'true');
  });
});
