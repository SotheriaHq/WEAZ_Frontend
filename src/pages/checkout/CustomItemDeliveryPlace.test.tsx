import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CustomItemDeliveryPlace, deliversElsewhere } from './CustomItemDeliveryPlace';

describe('CustomItemDeliveryPlace', () => {
  it('says where the piece goes when checkout uses the same place', () => {
    render(<CustomItemDeliveryPlace place={{ city: 'Lekki', state: 'Lagos', country: 'Nigeria' }} checkout={{ city: 'Lekki', state: 'Lagos State' }} />);
    expect(screen.getByTestId('custom-item-delivery-place')).toHaveTextContent('Delivers to Lekki, Lagos');
  });

  it('warns when checkout sends the rest of the bag somewhere else', () => {
    render(<CustomItemDeliveryPlace place={{ city: 'Lekki', state: 'Lagos', country: 'Nigeria' }} checkout={{ city: 'Abeokuta', state: 'Ogun' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('priced for delivery to Lekki, Lagos, not the address above');
  });

  it('shows nothing for an old bag line without a delivery place', () => {
    const { container } = render(<CustomItemDeliveryPlace place={null} checkout={{ city: 'Lekki', state: 'Lagos' }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('compares cities too, and waits for a state before warning', () => {
    expect(deliversElsewhere({ city: 'Lekki', state: 'Lagos' }, { city: 'Eti-Osa', state: 'Lagos' })).toBe(true);
    expect(deliversElsewhere({ city: 'Lekki', state: 'Lagos' }, { city: '', state: '' })).toBe(false);
  });
});
