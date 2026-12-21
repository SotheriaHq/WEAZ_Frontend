import '@testing-library/jest-dom/vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import MobileExitGuard from '../MobileExitGuard';

const info = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast: { info } }));

let go: (path: string) => void = () => undefined;

function Where() {
  const location = useLocation();
  const navigate = useNavigate();
  go = (path) => void navigate(path);
  return <output aria-label="where">{`${location.pathname}${location.search}`}</output>;
}

const where = () => screen.getByLabelText('where').textContent;

const devicePop = (state: unknown, href: string) =>
  act(() => {
    window.history.replaceState(state, '', href);
    window.dispatchEvent(new PopStateEvent('popstate', { state }));
  });

describe('MobileExitGuard', () => {
  beforeEach(() => {
    info.mockClear();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    window.sessionStorage.clear();
  });
  afterEach(cleanup);

  it('lets device Back land on the previous studio screen instead of the catalogue', async () => {
    window.history.replaceState(null, '', '/studio/store?view=collections');
    render(
      <BrowserRouter>
        <MobileExitGuard />
        <Where />
      </BrowserRouter>,
    );
    act(() => go('/studio/finance'));
    await waitFor(() => expect(where()).toBe('/studio/finance'));
    devicePop({ idx: 1, key: 'k1', usr: null }, '/studio/store?view=collections');
    await waitFor(() => expect(where()).toBe('/studio/store?view=collections'));
    expect(info).not.toHaveBeenCalled();
  });

  it('asks before leaving from the home feed', async () => {
    window.history.replaceState(null, '', '/runway');
    render(
      <BrowserRouter>
        <MobileExitGuard />
        <Where />
      </BrowserRouter>,
    );
    devicePop({ idx: 0, key: 'k0', usr: null }, '/runway');
    await waitFor(() =>
      expect(info).toHaveBeenCalledWith('Press back again to exit', expect.anything()),
    );
  });
});
