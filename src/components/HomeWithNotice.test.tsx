import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ profile: null as Record<string, unknown> | null, showNotice: vi.fn() }));
vi.mock('react-redux', () => ({
  useSelector: (select: (root: unknown) => unknown) => select({ user: { profile: state.profile } }),
}));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ loading: false }) }));
vi.mock('@/hooks/useEmbeddedSurface', () => ({ useEmbeddedSurface: () => null }));
vi.mock('@/components/ui/NoticeModal', () => ({ showNotice: state.showNotice }));

import RequireBrand from './RequireBrand';
import RequireAdmin from './admin/RequireAdmin';

const open = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/" element={<p>Home page</p>} />
      <Route path="/studio" element={<RequireBrand access="brand"><p>Studio content</p></RequireBrand>} />
      <Route path="/admin" element={<RequireAdmin><p>Admin content</p></RequireAdmin>} />
    </Routes>
  </MemoryRouter>,
);

describe('pages that are not the visitor’s', () => {
  afterEach(() => { cleanup(); state.showNotice.mockClear(); });

  it.each([
    ['/studio', 'Studio content', /for brands/],
    ['/admin', 'Admin content', /for ARU staff/],
  ])('sends a shopper home from %s and says why', (path, content, reason) => {
    state.profile = { id: 'u1', type: 'REGULAR', role: 'User', brandMemberships: [] };
    open(path);
    expect(screen.getByText('Home page')).toBeInTheDocument();
    expect(screen.queryByText(content)).toBeNull();
    expect(state.showNotice).toHaveBeenCalledWith({ message: expect.stringMatching(reason), tone: 'info' });
  });

  it('says nothing to the staff and brands who belong there', () => {
    state.profile = { id: 'a1', type: 'REGULAR', role: 'Admin' };
    open('/admin');
    expect(screen.getByText('Admin content')).toBeInTheDocument();
    expect(state.showNotice).not.toHaveBeenCalled();
  });
});
