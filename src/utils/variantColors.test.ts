import { describe, expect, it } from 'vitest';
import { resolveVariantColorPresentation } from './variantColors';

const swatch = (color: string) => resolveVariantColorPresentation(color).swatchStyle;

describe('resolveVariantColorPresentation', () => {
  it('matches palette names without regard to case', () => {
    expect(swatch('indigo')).toEqual({ backgroundColor: '#4F46E5' });
    expect(swatch(' IVORY ')).toEqual({ backgroundColor: '#FFFFF0' });
    expect(swatch('black/gold')).toEqual(swatch('Black/Gold'));
  });

  it.each(['Indigo and Ivory', 'indigo & ivory', 'Indigo/Ivory', 'Indigo + Ivory', 'Indigo, Ivory'])(
    'splits %s into its known colours',
    (color) => {
      expect(swatch(color)).toEqual({
        background: 'linear-gradient(135deg, #4F46E5 0% 50%, #FFFFF0 50% 100%)',
      });
    },
  );

  it('splits three known colours evenly', () => {
    expect(swatch('Red, White, and Blue')).toEqual({
      background:
        'linear-gradient(135deg, #DC2626 0% 33.33%, #FFFFFF 33.33% 66.67%, #2563EB 66.67% 100%)',
    });
  });

  it('uses one neutral pattern for names that are not fully recognised', () => {
    const neutral = swatch('Midnight Bloom');
    expect(neutral.backgroundColor).toBeUndefined();
    expect(neutral.background).toContain('repeating-linear-gradient');
    for (const color of ['Indigo and Moonlight', 'Sandstorm', 'Multi and Red', 'constructor']) {
      expect(swatch(color)).toEqual(neutral);
    }
  });

  it('keeps seller images and hex codes ahead of the palette', () => {
    const color = 'Indigo and Ivory';
    const colorHexCodes = { 'indigo and ivory': '#123456' };
    expect(resolveVariantColorPresentation(color, { colorHexCodes }).swatchStyle).toEqual({
      backgroundColor: '#123456',
    });
    expect(
      resolveVariantColorPresentation(color, {
        colorHexCodes,
        colorImages: { [color]: 'https://cdn.test/fabric.jpg' },
      }),
    ).toMatchObject({
      hasImage: true,
      swatchStyle: { backgroundImage: 'url(https://cdn.test/fabric.jpg)' },
    });
  });
});
