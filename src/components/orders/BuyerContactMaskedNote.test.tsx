import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BUYER_CONTACT_MASKED_NOTE, BuyerContactMaskedNote } from './BuyerContactMaskedNote';

afterEach(cleanup);

describe('BuyerContactMaskedNote', () => {
  it("shows the server's words when it sends them, even with the phone visible", () => {
    render(<BuyerContactMaskedNote masked={false} note="Phone shown now. Email shown once you dispatch the order." />);
    expect(screen.getByText('Phone shown now. Email shown once you dispatch the order.')).toBeTruthy();
    expect(screen.queryByText(BUYER_CONTACT_MASKED_NOTE)).toBeNull();
  });

  it('keeps the fixed line for a masked order with no server note', () => {
    render(<BuyerContactMaskedNote masked note={null} />);
    expect(screen.getByText(BUYER_CONTACT_MASKED_NOTE)).toBeTruthy();
  });

  it('shows nothing when nothing is masked and no note is sent', () => {
    const { container } = render(<BuyerContactMaskedNote masked={false} />);
    expect(container.textContent).toBe('');
  });
});
