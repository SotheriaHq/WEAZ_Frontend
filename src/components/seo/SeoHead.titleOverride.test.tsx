import { readFileSync } from 'node:fs';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { usePageTitleOverride } from './SeoHead';

function Page({ title }: { title: string | null }) {
  usePageTitleOverride(title);
  return null;
}

describe('page title overrides', () => {
  it('sets the title a page asks for', () => {
    document.title = 'ARU';
    render(<MemoryRouter initialEntries={['/market/sections/not-a-real-section']}><Page title="List Moved | ARU" /></MemoryRouter>);
    expect(document.title).toBe('List Moved | ARU');
  });

  it('gives Runway, the moved list and the not-found page their own titles', () => {
    expect(readFileSync('src/components/seo/SeoHead.tsx', 'utf8')).toContain("'/runway': `Runway | ${PRODUCT_NAME}`");
    expect(readFileSync('src/pages/MarketSectionComposedPage.tsx', 'utf8')).toContain('List Moved | ${PRODUCT_NAME}');
    expect(readFileSync('src/pages/placeholders/NotFound.tsx', 'utf8')).toContain('Page Not Found | ${PRODUCT_NAME}');
  });
});
