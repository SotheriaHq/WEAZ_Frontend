import { act, cleanup, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useParams } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useScrollTopOnForwardEntry } from './useScrollTopOnForwardEntry';

const Entry = () => {
  const { id } = useParams();
  useScrollTopOnForwardEntry(id);
  return <p>{id}</p>;
};

const scrollTo = vi.fn();

beforeEach(() => {
  scrollTo.mockReset();
  vi.stubGlobal('scrollTo', scrollTo);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const mount = () => {
  const router = createMemoryRouter(
    [
      { path: '/store', element: <p>store</p> },
      { path: '/collections/:id', element: <Entry /> },
    ],
    { initialEntries: ['/store'] },
  );
  render(<RouterProvider router={router} />);
  return router;
};

it('starts a newly opened entry at the top', async () => {
  const router = mount();
  await act(() => router.navigate('/collections/one'));
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenCalledWith(0, 0);
  await act(() => router.navigate('/collections/two'));
  expect(scrollTo).toHaveBeenCalledTimes(2);
});

it('leaves the position alone on Back and on query changes', async () => {
  const router = mount();
  await act(() => router.navigate('/collections/one'));
  await act(() => router.navigate('/collections/one?tab=gallery'));
  expect(scrollTo).toHaveBeenCalledTimes(1);
  await act(() => router.navigate('/store'));
  scrollTo.mockReset();
  await act(() => router.navigate(-1));
  expect(scrollTo).not.toHaveBeenCalled();
});
