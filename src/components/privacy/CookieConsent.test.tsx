import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import { OPTIONAL_OFF, openConsentSettings, saveConsent } from '@/privacy/consent';
import CookieConsent from './CookieConsent';

afterEach(cleanup);

it('gives focus back to the button that opened the cookie choices (E11)', () => {
  act(() => saveConsent(OPTIONAL_OFF));
  render(
    <MemoryRouter>
      <button type="button" onClick={openConsentSettings}>Change cookie settings</button>
      <CookieConsent />
    </MemoryRouter>,
  );
  const opener = screen.getByRole('button', { name: 'Change cookie settings' });
  opener.focus();
  fireEvent.click(opener);
  expect(screen.getByRole('heading', { name: 'Choose your cookies' })).toHaveFocus();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(opener).toHaveFocus();
});
