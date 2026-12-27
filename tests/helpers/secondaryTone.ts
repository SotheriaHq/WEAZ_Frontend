import { expect, type Locator } from '@playwright/test';

/** Inspect the actual rendered node in both palettes without changing any account preference. */
export async function expectSecondaryTone(target: Locator, role = '--aru-link', background = '--surface-primary') {
  await expect(target).toBeVisible();
  const results = await target.evaluate((node, { role, background }) => {
    const root = document.documentElement;
    const originalDark = root.classList.contains('dark');
    const probe = document.createElement('span');
    const element = node as HTMLElement;
    const originalTransition = element.style.getPropertyValue('transition');
    const transitionPriority = element.style.getPropertyPriority('transition');
    element.style.setProperty('transition','none','important');
    node.append(probe);
    const paint = (color: string) => {
      probe.style.color = color;
      return getComputedStyle(probe).color;
    };
    const luminance = (color: string) => {
      const channels = color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map(v => {
        const x = v / 255;
        return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;
      });
      return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
    };
    try {
      return [false, true].map(dark => {
        root.classList.toggle('dark', dark);
        const color = getComputedStyle(node).color;
        const semantic = paint(`rgb(var(${role}))`);
        const palette = paint(`rgb(var(--palette-lagoon-${dark ? 400 : 700}))`);
        const bg = paint(`var(${background})`);
        const [lower, upper] = [luminance(color), luminance(bg)].sort((a, b) => a - b);
        return { color, semantic, palette, contrast: (upper + .05) / (lower + .05), dark };
      });
    } finally {
      root.classList.toggle('dark', originalDark);
      probe.remove();
      if(originalTransition) element.style.setProperty('transition',originalTransition,transitionPriority);
      else element.style.removeProperty('transition');
    }
  }, { role, background });
  for (const result of results) {
    expect(result.color, `secondary tone (${result.dark ? 'dark' : 'light'})`).toBe(result.semantic);
    expect(result.semantic).toBe(result.palette);
    expect(result.contrast).toBeGreaterThanOrEqual(4.5);
  }
}
