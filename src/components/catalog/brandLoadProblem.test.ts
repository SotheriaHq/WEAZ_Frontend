import { expect, it } from 'vitest';
import { brandLoadProblem } from './brandLoadProblem';

const answer = (status: number) => ({ response: { status } });

it.each([
  ['asked to wait', [answer(404), answer(429)], false, /Too many requests. Wait a minute/],
  ['too slow', [], true, /in time/],
  ['offline', [{ isAxiosError: true, message: 'Network Error' }], false, /Check your connection/],
  ['a server fault', [answer(503), null], false, /on our side/],
  ['no such brand', [answer(404), answer(404)], false, /couldn’t find this brand/],
  ['an empty answer', [new Error('Brand not found')], false, /couldn’t find this brand/],
])('gives the real reason: %s', (_name, errors, timedOut, words) => {
  expect(brandLoadProblem(errors, timedOut).reason).toMatch(words);
});
