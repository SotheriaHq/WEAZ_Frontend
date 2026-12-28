import { describe, expect, it } from 'vitest';
import toolbar from './MarketListToolbar.tsx?raw';
import scrollAssist from '@/components/ui/ScrollAssist.tsx?raw';

describe('one sort control per width', () => {
  it('hides the toolbar sort below md when the Sort & filter sheet is offered', () => {
    expect(toolbar).toContain('className={`w-[13.5rem] ${onOpenFilters ? "max-md:hidden" : ""}`} data-toolbar-sort');
  });
});

describe('scroll assist', () => {
  it('waits for the shopper to scroll before showing the down button', () => {
    expect(scrollAssist).toContain('scrollY > viewport * 0.5 && scrollY + viewport < docHeight - viewport * 0.5');
  });
});
