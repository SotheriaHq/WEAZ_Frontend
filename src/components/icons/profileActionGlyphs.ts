import type { AruIconDefinition, IconColor } from './aruIconTypes';

const edge: IconColor = ['slate800', 'purpleShadow', 'slate200', 'purple200'];
const finish: IconColor = ['slate400', 'grad:m', 'slate500', 'grad:m'];
const glint: IconColor = ['slate100', 'slate100', 'slate200', 'slate100'];

// Supplemental controls use the same renderer and palette without altering the canonical icon set.
export const editProfileGlyph = {
  id: 41,
  name: 'edit-profile',
  label: 'Edit profile',
  category: 'Utilities',
  phase: 5,
  viewBox: '0 0 120 120',
  gradientsUsed: ['m', 'g'],
  primitives: [
    { kind: 'path', d: 'M18 103L25 73 81 17Q87 11 93 17L104 28Q110 34 104 40L48 96Z', fill: finish, stroke: edge, strokeWidth: 6, strokeLinejoin: 'round' },
    { kind: 'path', d: 'M66 33L89 56 104 40Q110 34 104 28L93 17Q87 11 81 17Z', fill: ['slate300', 'grad:g', 'slate400', 'grad:g'], stroke: edge, strokeWidth: 5, strokeLinejoin: 'round' },
    { kind: 'path', d: 'M18 103L25 73 48 96Z', fill: glint, stroke: edge, strokeWidth: 5, strokeLinejoin: 'round' },
    { kind: 'path', d: 'M34 77L68 43M19 102L23 89 32 98Z', fill: edge, stroke: glint, strokeWidth: 4, strokeLinecap: 'round' },
  ],
} as const satisfies AruIconDefinition;

const qrCorners = 'M15 15H47V47H15ZM73 15H105V47H73ZM15 73H47V105H15Z';
const qrPattern = 'M31 31h0M89 31h0M31 89h0M62 62h12m13 0h16m-41 15v14h14m12-15h16v28H89m-27 0h12';
export const profileQrGlyph = {
  id: 42,
  name: 'profile-qr',
  label: 'Profile QR code',
  category: 'Utilities',
  phase: 5,
  viewBox: '0 0 120 120',
  gradientsUsed: ['m'],
  primitives: [
    { kind: 'path', d: qrCorners, stroke: edge, strokeWidth: 11, strokeLinejoin: 'round' },
    { kind: 'path', d: qrCorners, stroke: finish, strokeWidth: 6, strokeLinejoin: 'round' },
    { kind: 'path', d: qrPattern, stroke: edge, strokeWidth: 10, strokeLinecap: 'round', strokeLinejoin: 'round' },
    { kind: 'path', d: qrPattern, stroke: finish, strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' },
  ],
} as const satisfies AruIconDefinition;

const cameraBody = 'M21 34H39L47 23H73L81 34H99Q108 34 108 43V87Q108 96 99 96H21Q12 96 12 87V43Q12 34 21 34Z';
export const profileCameraGlyph = {
  id: 43,
  name: 'profile-camera',
  label: 'Profile camera',
  category: 'Utilities',
  phase: 5,
  viewBox: '0 0 120 120',
  gradientsUsed: ['m', 'g', 'b'],
  primitives: [
    { kind: 'path', d: cameraBody, stroke: 'slate50', strokeWidth: 12, strokeLinejoin: 'round' },
    { kind: 'path', d: cameraBody, fill: finish, stroke: 'purpleShadow', strokeWidth: 6, strokeLinejoin: 'round' },
    { kind: 'circle', cx: 60, cy: 64, r: 20, fill: ['slate600', 'grad:b', 'slate800', 'grad:b'], stroke: 'slate50', strokeWidth: 6 },
    { kind: 'path', d: 'M52 60Q54 55 60 54', stroke: 'slate100', strokeWidth: 4, strokeLinecap: 'round' },
    { kind: 'rect', x: 88, y: 44, width: 12, height: 7, rx: 3, fill: ['slate200', 'grad:g', 'slate200', 'grad:g'], stroke: 'purpleShadow', strokeWidth: 2 },
  ],
} as const satisfies AruIconDefinition;
