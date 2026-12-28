import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import AuthRequiredPrompt from './AuthRequiredPrompt';
import runway from '@/components/designs/DesignViewModalContent.tsx?raw';

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.pathname}{location.search}</p>;
}

describe('sign-in box', () => {
  it('returns to the page it was opened on after signing in', () => {
    render(
      <MemoryRouter initialEntries={['/runway?runwayDesign=abc']}>
        <Routes>
          <Route path="/runway" element={<AuthRequiredPrompt isOpen onClose={() => {}} />} />
          <Route path="/login" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getAllByRole('button', { name: /sign in/i })[0]);
    expect(screen.getByTestId('where').textContent).toBe('/login?returnTo=%2Frunway%3FrunwayDesign%3Dabc');
  });

  it('opens for a guest who taps Message Brand on Runway', () => {
    expect(runway).toContain('setMessageAuthOpen(true);');
    expect(runway).not.toContain("toast.info('Please sign in to message this brand.')");
  });
});
