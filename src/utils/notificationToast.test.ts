import { expect, it } from 'vitest';
import { summarizeNotificationForToast } from './notificationToast';

it('leaves a patch the shopper just made to the button they pressed', () => {
  expect(summarizeNotificationForToast({ type: 'PATCH', message: 'You have successfully patched on Fixture Brand.', payload: { action: 'USER_PATCH_CONFIRMED' } })).toBeNull();
});

it('still tells a brand that someone patched it', () => {
  expect(summarizeNotificationForToast({ type: 'PATCH', message: 'Ada patched on your profile', payload: { action: 'PROFILE_PATCHED' } })).toBe('Ada patched on your profile');
});
