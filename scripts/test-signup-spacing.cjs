const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');

const page = readFileSync('src/pages/SignUp.tsx', 'utf8');
const form = page.slice(page.indexOf('<form onSubmit='), page.indexOf('</form>'));

test('signup feedback keeps one readable line without reserving a separate helper row', () => {
  for (const field of ['role', 'firstName', 'lastName', 'brandFullName', 'email', 'password', 'confirmPassword', 'terms']) {
    const id = 'signup-' + field + '-feedback';
    assert.match(form, new RegExp('id="' + id + '" className="min-h-4 break-words text-xs leading-4" aria-live="polite"'));
    assert.ok(form.includes('aria-describedby="' + id));
  }
  assert.equal((form.match(/<PasswordMatchFeedback/g) || []).length, 1);
  assert.match(form, /errors\.confirmPassword \?[^\n]+role="alert"[^\n]+: <PasswordMatchFeedback/);
});

test('signup spacing stays scoped and keeps full-size controls', () => {
  assert.match(form, /className="grid gap-2"/);
  assert.match(form, /grid min-w-0 content-start gap-1/);
  assert.match(form, /auth-input w-full min-h-11/);
  assert.match(form, /auth-btn-primary w-full min-h-11 py-2\.5 rounded-xl text-sm font-medium tracking-wide"/);
  assert.doesNotMatch(form, /animate-shake|auth-feedback-slot/);
});
