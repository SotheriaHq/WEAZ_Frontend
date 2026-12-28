import { describe, expect, it } from 'vitest';
import sidebar from './SideBar.tsx?raw';

describe('side menu drawer', () => {
  it('traps focus and closes on Escape whenever it is open, not only on Settings', () => {
    expect(sidebar).toContain('useFocusTrap({ active: isSidebarOpen, containerRef: settingsPanelRef, onEscape: () => dispatch(closeSidebar())');
    expect(sidebar).toContain('role="dialog"');
    expect(sidebar).toContain('inert={isSidebarOpen ? undefined : true}');
  });
});
