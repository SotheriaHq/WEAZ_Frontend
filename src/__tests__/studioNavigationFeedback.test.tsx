import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import navbar from '@/components/Navbar.tsx?raw';
import studioScaffold from '@/components/studio/StudioScaffold.tsx?raw';
import { useEffect } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStudioNativeNavBridge } from '@/hooks/useStudioNativeNavBridge';
import { postStudioNativeEvent } from '@/utils/studioNativeBridge';

function Bridge() {
  useStudioNativeNavBridge();
  const location = useLocation();
  useEffect(() => {
    postStudioNativeEvent({ type: 'ROUTE_CHANGED',
      path: `${location.pathname}${location.search}${location.hash}` });
  }, [location]);
  return <output aria-label="Studio location">{location.pathname}{location.search}</output>;
}

beforeEach(() => {
  sessionStorage.clear();
  history.replaceState(null, '', '/studio?surface=mobile-app&tab=customers');
});
afterEach(() => { delete window.ReactNativeWebView; vi.restoreAllMocks(); });

it('drops late React route reports after the browser has moved to another section', () => {
  const postMessage = vi.fn();
  window.ReactNativeWebView = { postMessage };
  postStudioNativeEvent({ type: 'ROUTE_CHANGED', path: '/studio?surface=mobile-app' });
  expect(postMessage).not.toHaveBeenCalled();
  postStudioNativeEvent({ type: 'ROUTE_CHANGED', path: '/studio?surface=mobile-app&tab=customers' });
  expect(postMessage).toHaveBeenCalledOnce();
});

it('does not navigate again when native acknowledges the reported route', async () => {
  const postMessage = vi.fn();
  window.ReactNativeWebView = { postMessage };
  render(<BrowserRouter><Bridge /></BrowserRouter>);
  const replace = vi.spyOn(history, 'replaceState');
  await act(async () => { window.__WIEZ_STUDIO_NAV__?.('/studio?tab=customers'); });
  expect(replace).not.toHaveBeenCalled();
  expect(postMessage).toHaveBeenCalledOnce();
  expect(screen.getByLabelText('Studio location')).toHaveTextContent('tab=customers');
});

it('settles rapid native commands on the last destination without an echo loop', async () => {
  const messages: { type: string; path?: string }[] = [];
  window.ReactNativeWebView = { postMessage: (raw) => {
    const event = JSON.parse(raw);
    messages.push(event);
    if (messages.length > 10) throw new Error('Unbounded navigation feedback');
    if (event.type === 'ROUTE_CHANGED') window.__WIEZ_STUDIO_NAV__?.(event.path);
  } };
  render(<BrowserRouter><Bridge /></BrowserRouter>);
  await act(async () => {
    window.__WIEZ_STUDIO_NAV__?.('/studio?tab=orders');
    window.__WIEZ_STUDIO_NAV__?.('/studio?tab=analytics');
  });
  expect(screen.getByLabelText('Studio location')).toHaveTextContent('tab=analytics');
  expect(messages.length).toBeLessThanOrEqual(3);
  const count = messages.length;
  await act(async () => { await Promise.resolve(); });
  expect(messages).toHaveLength(count);
});

it('rejects protocol-relative external navigation', async () => {
  window.ReactNativeWebView = { postMessage: vi.fn() };
  render(<BrowserRouter><Bridge /></BrowserRouter>);
  await act(async () => { window.__WIEZ_STUDIO_NAV__?.('//other.example/studio'); });
  expect(window.location.pathname).toBe('/studio');
  expect(window.location.search).toContain('tab=customers');
});

it('preserves each deliberate native Studio hop for in-page Back, with a direct-entry boundary', async () => {
  history.replaceState(null, '', '/studio?surface=mobile-app');
  const postMessage = vi.fn();
  window.ReactNativeWebView = { postMessage };
  render(<BrowserRouter><Bridge /></BrowserRouter>);
  const entryIndex = history.state.idx;

  await act(async () => { window.__WIEZ_STUDIO_NAV__?.('/studio?tab=store', { replace: false }); });
  expect(screen.getByLabelText('Studio location')).toHaveTextContent('tab=store');
  expect(history.state.idx).toBe(entryIndex + 1);
  await act(async () => { window.__WIEZ_STUDIO_NAV__?.('/studio?tab=orders', { replace: false }); });
  expect(screen.getByLabelText('Studio location')).toHaveTextContent('tab=orders');
  expect(history.state.idx).toBe(entryIndex + 2);

  act(() => { history.back(); });
  await waitFor(() => expect(screen.getByLabelText('Studio location')).toHaveTextContent('tab=store'));
  expect(history.state.idx).toBe(entryIndex + 1);
  act(() => { history.back(); });
  await waitFor(() => expect(screen.getByLabelText('Studio location')).not.toHaveTextContent('tab='));
  expect(history.state.idx).toBe(entryIndex);

  // Browser history and the DOM can settle before Bridge's passive effect posts
  // the last route. Await the complete, unchanged sequence rather than racing
  // that effect; missing, reordered or extra route reports still fail.
  await waitFor(() => expect(postMessage.mock.calls.map(([raw]) => JSON.parse(raw).path)).toEqual([
    '/studio?surface=mobile-app',
    '/studio?tab=store&surface=mobile-app',
    '/studio?tab=orders&surface=mobile-app',
    '/studio?tab=store&surface=mobile-app',
    '/studio?surface=mobile-app',
  ]));
});

it('uses replacement for a non-interactive boot redirect and does not invent a previous Studio page', async () => {
  history.replaceState(null, '', '/studio?surface=mobile-app');
  window.ReactNativeWebView = { postMessage: vi.fn() };
  render(<BrowserRouter><Bridge /></BrowserRouter>);
  const entryIndex = history.state.idx;
  await act(async () => { window.__WIEZ_STUDIO_NAV__?.('/studio?tab=store', { replace: true }); });
  expect(screen.getByLabelText('Studio location')).toHaveTextContent('tab=store');
  expect(history.state.idx).toBe(entryIndex);
  await act(async () => { window.__WIEZ_STUDIO_NAV__?.('/studio?tab=store', { replace: false }); });
  expect(history.state.idx).toBe(entryIndex);
});

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

describe('Studio navbar surface', () => {
  it('uses the same themed page surface when scrolled, including dark and fallback styles', () => {
    const scoped = css.match(/nav\.wiez-nav-surface\.wiez-studio-nav-surface\s*\{([^}]+)\}/)?.[1];
    expect(studioScaffold).toContain('bg-[color:var(--surface-primary)]');
    expect(scoped).toContain('background-color: var(--surface-primary) !important;');
    expect(scoped).toContain('background-image: none !important;');
    expect(scoped).not.toMatch(/(backdrop-filter|position|height|padding|outline)/);
  });

  it('keeps the public scroll, top and immersive branches unchanged', () => {
    expect(navbar).toContain("isStudioProfileMenu ? ' wiez-studio-nav-surface' : ''");
    expect(navbar).toContain("'wiez-nav-surface-top'");
    expect(navbar).toContain("'border-b-0 bg-transparent'");
    expect(css).toContain('background-color: var(--wiez-lg-nav-bg);');
    expect(css).toContain('backdrop-filter: blur(var(--wiez-lg-blur-regular))');
  });
});


describe('Studio standard Orders status and search surfaces', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/pages/dashboard/OrderManagement.tsx'), 'utf8');
  const orderCss = readFileSync(resolve(process.cwd(), 'src/pages/dashboard/OrderManagement.responsive.css'), 'utf8');
  const filters = source.match(/<nav aria-label="Standard order categories"[\s\S]*?<\/nav>/)?.[0] ?? '';
  const search = source.match(/<input[\s\S]*?aria-label="Search order ID or customer"[\s\S]*?\/>/)?.[0] ?? '';
  it('keeps status categories neutral and scales only the selected text without underline', () => {
    expect(filters).toContain("active ? 'scale-[1.08]' : ''");
    expect(filters).toContain("aria-pressed={active}");
    expect(filters).toContain('handleStatusChipClick(tab.value)');
    expect(filters).toContain('motion-reduce:transition-none');
    expect(filters).toContain('aru-studio-order-category');
    expect(orderCss).toContain('.aru-studio-order-category:focus-visible');
    expect(orderCss).toContain('filter: var(--aru-focus-lift)');
    expect(filters).not.toMatch(/border-b|border-orange|text-orange/);
  });
  it('keeps the standard order search borderless, with visible focus and the existing search handler', () => {
    expect(search).toContain('border-0 bg-transparent');
    expect(search).toContain('aru-studio-order-search');
    expect(orderCss).toContain('.aru-studio-order-search:focus-visible');
    expect(orderCss).toContain('scale: var(--aru-scale-field)');
    expect(orderCss).toContain('filter: var(--aru-focus-lift)');
    expect(search).toContain('value={searchQuery}');
    expect(search).toContain('setSearchQuery(event.target.value)');
    expect(search).not.toMatch(/border-slate|dark:border|ring-orange/);
  });
});
