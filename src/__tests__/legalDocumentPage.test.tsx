import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import LegalDocumentPage from '@/pages/legal/LegalDocumentPage';
import { LEGAL_PAGES } from '@/pages/legal/legalDocuments';


const renderDocument = (slug: string) =>
  render(
    <MemoryRouter initialEntries={[`/${slug}`]}>
      <Routes>
        <Route path="/:slug" element={<LegalDocumentPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('a legal document', () => {
  it('renders its schedules as tables, not as pipes', () => {
    const { container } = renderDocument('privacy');

    const tables = container.querySelectorAll('table');
    expect(tables.length).toBeGreaterThan(0);

    const taxonomy = [...tables].find((table) =>
      table.textContent?.includes('Technical Fields & Data Elements'),
    );
    expect(taxonomy).toBeDefined();
    expect(within(taxonomy as HTMLElement).getAllByRole('row').length).toBeGreaterThan(4);

    expect(container.textContent).not.toMatch(/\|\s*---\s*\|/);
  });

  it('shows no code panel anywhere in the legal corpus', () => {
    for (const document of LEGAL_PAGES) {
      expect(document.content, `${document.title} has a fenced block`).not.toContain('```');
      expect(document.content, `${document.title} still draws a table`).not.toMatch(
        /[─-╿]/,
      );
    }
  });

  it('gives every section an anchor so a clause can be cited', () => {
    const { container } = renderDocument('privacy');

    const nav = screen.getAllByRole('navigation', { name: 'Sections' })[0];
    const links = within(nav).getAllByRole('link');
    expect(links.length).toBeGreaterThan(5);

    for (const link of links) {
      const id = link.getAttribute('href')?.slice(1) ?? '';
      expect(id).not.toBe('');
      expect(container.querySelector(`#${CSS.escape(id)}`)).not.toBeNull();
    }
  });
});
