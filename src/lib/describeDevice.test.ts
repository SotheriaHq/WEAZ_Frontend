import { describe, expect, it } from 'vitest';
import { describeDevice } from './describeDevice';

const KIT = 'AppleWebKit/537.36 (KHTML, like Gecko)';
describe('describeDevice', () => {
  it.each([
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${KIT} Chrome/143.0 Safari/537.36`, 'Chrome on Windows'],
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${KIT} Chrome/143.0 Safari/537.36 Edg/143.0`, 'Edge on Windows'],
    ['Mozilla/5.0 (Windows NT 10.0; rv:146.0) Gecko/20100101 Firefox/146.0', 'Firefox on Windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1 (KHTML, like Gecko) Version/19.0 Safari/605.1', 'Safari on Mac'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1 (KHTML, like Gecko) Version/19.0 Mobile Safari/604.1', 'Safari on iPhone'],
    [`Mozilla/5.0 (Linux; Android 15; SM-A175) ${KIT} Chrome/143.0 Mobile Safari/537.36`, 'Chrome on Android'],
    ['okhttp/4.12.0', 'ARU app on Android'],
  ])('reads %s', (agent, name) => {
    expect(describeDevice(null, agent)).toBe(name);
  });

  it('prefers the name the device gave, and never guesses without details', () => {
    expect(describeDevice(' Galaxy A17 ', 'okhttp/4.12.0')).toBe('Galaxy A17');
    expect(describeDevice(null, null)).toBe('Unknown device');
    expect(describeDevice('', '', 'App or browser')).toBe('App or browser');
  });
});
