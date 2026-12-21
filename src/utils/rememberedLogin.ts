const LOGIN_KEY = 'wiez-remembered-login';
const EMAILS_KEY = 'wiez-remembered-emails';

const normalizeEmails = (emails: unknown[]): string[] => {
  const unique = new Map<string, string>();
  for (const value of emails) {
    const address = typeof value === 'string' ? value.trim() : '';
    if (address && !unique.has(address.toLowerCase())) unique.set(address.toLowerCase(), address);
  }
  return Array.from(unique.values()).slice(0, 5);
};

export function readRememberedLogin() {
  const empty = { remember: false, lastEmail: '', emails: [] as string[] };
  try {
    const current = JSON.parse(window.localStorage.getItem(LOGIN_KEY) ?? 'null');
    if (current?.remember !== true || typeof current.email !== 'string' || !current.email.trim()) return empty;
    const lastEmail = current.email.trim();
    let recent: unknown = [];
    try { recent = JSON.parse(window.localStorage.getItem(EMAILS_KEY) ?? '[]'); } catch { /* Ignore corrupt history. */ }
    return { remember: true, lastEmail, emails: normalizeEmails([lastEmail, ...(Array.isArray(recent) ? recent : [])]) };
  } catch {
    return empty;
  }
}

export function clearRememberedLogin() {
  for (const key of [LOGIN_KEY, EMAILS_KEY]) {
    try { window.localStorage.removeItem(key); } catch { /* Remembering is optional. */ }
  }
}

export function saveRememberedLogin(email: string, emails: string[]) {
  try { window.localStorage.setItem(LOGIN_KEY, JSON.stringify({ remember: true, email })); } catch { return; }
  try { window.localStorage.setItem(EMAILS_KEY, JSON.stringify(normalizeEmails([email, ...emails]))); } catch { /* Keep sign-in usable. */ }
}
