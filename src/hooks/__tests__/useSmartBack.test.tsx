import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import NavigationTrailRecorder from '@/components/navigation/NavigationTrailRecorder';
import { useSmartBack } from '@/hooks/useSmartBack';

function Screen() {
  const location = useLocation();
  const goBack = useSmartBack();
  return (
    <div>
      <output aria-label="where">{`${location.pathname}${location.search}`}</output>
      <button type="button" onClick={goBack}>Back</button>
      <Link to="/studio/store?view=collections">Collections</Link>
      <Link to="/studio/store/collections/4">Collection</Link>
      <Link to="/studio/store/collections/4?tab=media">Media</Link>
    </div>
  );
}

const open = (path: string) => {
  window.history.replaceState(null, '', path);
  return render(
    <BrowserRouter>
      <NavigationTrailRecorder />
      <Routes>
        <Route path="*" element={<Screen />} />
      </Routes>
    </BrowserRouter>,
  );
};

const where = () => screen.getByLabelText('where').textContent;

describe('useSmartBack', () => {
  beforeEach(() => window.sessionStorage.clear());
  afterEach(cleanup);

  it('returns to the exact screen and its view', async () => {
    open('/studio');
    fireEvent.click(screen.getByText('Collections'));
    fireEvent.click(screen.getByText('Collection'));
    fireEvent.click(screen.getByText('Media'));
    fireEvent.click(screen.getByText('Back'));
    await waitFor(() => expect(where()).toBe('/studio/store?view=collections'));
    fireEvent.click(screen.getByText('Back'));
    await waitFor(() => expect(where()).toBe('/studio'));
  });

  it('opens the parent screen when the page was opened directly', async () => {
    open('/studio/store/collections/4');
    fireEvent.click(screen.getByText('Back'));
    await waitFor(() => expect(where()).toBe('/studio/store?view=collections'));
  });
});
