// Small, pure checks shared by the flows.
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

export const emailsIn = (text) => [...new Set(String(text ?? '').match(EMAIL) ?? [])];

/** Visits every key and value of an API answer. */
export function walk(value, visit, path = '') {
  if (Array.isArray(value)) { value.forEach((item, index) => walk(item, visit, `${path}[${index}]`)); return; }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      const next = path ? `${path}.${key}` : key;
      visit(key, child, next);
      walk(child, visit, next);
    }
  }
}

const filled = (value) => value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && !value.length);

/** Paths of filled keys that match. Values are never returned. */
export function filledKeys(value, pattern) {
  const found = [];
  walk(value, (key, child, path) => { if (pattern.test(key) && filled(child)) found.push(path); });
  return found;
}

/** Paths whose text value holds an email address. */
export function pathsWithEmail(value) {
  const found = [];
  walk(value, (_key, child, path) => { if (typeof child === 'string' && emailsIn(child).length) found.push(path); });
  return found;
}

export const PRIVATE_KEYS = /^(password|passwordHash|refreshToken|accessToken|verificationToken|resetToken|ceoNin|ceoFirstName|ceoLastName|cacNumber|tin|accountNumber|bankCode|recipientCode|phoneNumber|phone|email|contactEmail|dateOfBirth|ipAddress)$/;
export const STAFF_ID_KEYS = /^(actorId|changedById|updatedById|decidedById|claimedById|assignedToId|resolvedById|releasedById|adminId|staffId|moderatedById)$/;

/** Unwraps the `{statusCode, message, data}` envelope, once or more. */
export function unwrap(body) {
  let value = body;
  while (value && typeof value === 'object' && !Array.isArray(value) && 'data' in value) value = value.data;
  return value;
}

/** First list of records in an API answer, whatever the list is called. */
export function rowsOf(body) {
  const seen = [body];
  while (seen.length) {
    const value = seen.shift();
    if (Array.isArray(value)) { if (!value.length || (value[0] && typeof value[0] === 'object')) return value; continue; }
    if (value && typeof value === 'object') {
      for (const key of ['data', 'documents', 'items', 'orders', 'results', 'rows', 'collections', 'designs', 'products']) if (key in value) seen.push(value[key]);
    }
  }
  return [];
}

/** True when the orders hold any history, so "no staff id" means something. */
export const haveHistory = (orders) => orders.some(({ order }) => (order.timelineEvents?.length ?? 0) + (order.progressEvents?.length ?? 0) > 0);

const MASK = '•••';
const DISPATCHED_CUSTOM = new Set(['IN_TRANSIT', 'DELIVERED_PENDING_BUYER_CONFIRMATION', 'COMPLETED']);
const DISPATCHED_STANDARD = new Set(['SHIPPED', 'DELIVERED', 'RETURNED']);

export function isDispatched(order, kind) {
  if (order.deliveredAt) return true;
  if (kind === 'custom') return DISPATCHED_CUSTOM.has(order.status) || order.lane === 'IN_DELIVERY' || Boolean(order.completedAt);
  return DISPATCHED_STANDARD.has(order.status);
}

/** The brand marked the custom order ready, so it sees the phone number while the email still waits for dispatch. */
export const isReadyToShip = (order, kind) => kind === 'custom' && !isDispatched(order, kind) && (order.status === 'READY_FOR_DISPATCH' || order.currentProgressStage === 'READY_FOR_DELIVERY');

const CONTACT_KEY = /email|phone|mobile|whatsapp/i;

/** Contact fields of the shopper in a brand's view, split by masked or not. */
export function contactFields(order) {
  const masked = []; const open = [];
  walk(order, (key, child, path) => {
    if (!CONTACT_KEY.test(key) || typeof child !== 'string' || !child.trim()) return;
    if (/^brand(\.|\[)|\.brand\./.test(path) || /masked|visible/i.test(key)) return;
    (child.includes(MASK) ? masked : open).push(path);
  });
  return { masked, open };
}

/** Contact fields that a brand sees too early, or still does not see. Empty when right. */
export function contactFaults(order, kind) {
  const { masked, open } = contactFields(order);
  const sent = isDispatched(order, kind); const phone = (path) => !/email/i.test(path);
  if (order.contactMasked !== !sent) return [`contactMasked is ${order.contactMasked}`];
  if (sent) return masked;
  return isReadyToShip(order, kind) ? [...open.filter((path) => !phone(path)), ...masked.filter(phone)] : open;
}

/** Evidence for the ready-to-dispatch case, without logging any contact values. */
export function readyContactProof(order, viewText) {
  if (!isReadyToShip(order, 'custom')) return false;
  const phone = order.contactInfo?.phone;
  const email = order.contactInfo?.email;
  const note = order.contactVisibilityNote;
  if (typeof phone !== 'string' || !phone.trim() || phone.includes(MASK)) return false;
  if (typeof email !== 'string' || !email.includes(MASK)) return false;
  if (typeof note !== 'string' || !note.trim()) return false;
  const text = String(viewText ?? '');
  return text.includes(phone) && text.includes(email) && text.includes(note.trim())
    && !/phone shown once|full email and phone shown once you dispatch/i.test(text);
}

/** 383620 as a page writes it: 383,620 */
export const grouped = (amount) => Math.trunc(Number(amount)).toLocaleString('en-US');

/** "NGN 5,000" or "5,000 NGN" where a person should see the naira sign. */
export const nairaCodes = (text) => String(text).match(/\bNGN\s?\d[\d,.]*|\d[\d,.]*\s?NGN\b/g) ?? [];

/** One robots group must not both allow and forbid the whole site. */
export function robotsConflict(text) {
  const rules = {};
  let agents = []; let readingAgents = false;
  for (const line of String(text).split(/\r?\n/).map((item) => item.replace(/#.*/, '').trim()).filter(Boolean)) {
    const [name, ...rest] = line.split(':');
    const key = name.trim().toLowerCase(); const value = rest.join(':').trim();
    if (key === 'user-agent') { if (!readingAgents) agents = []; agents.push(value); readingAgents = true; continue; }
    readingAgents = false;
    for (const agent of agents) (rules[agent] ??= []).push(`${key}:${value}`);
  }
  const everyone = rules['*'] ?? [];
  return everyone.includes('allow:/') && everyone.includes('disallow:/');
}

/** Nigerian states with a country that is not Nigeria, as in "Lagos State, American Samoa". */
const NIGERIAN_PLACE = /\b(lagos|abuja|federal capital|rivers|oyo|kano|kaduna|ogun|enugu|bayelsa|anambra|edo|delta)\b/i;
export function locationMismatch({ country, state, city, area, location } = {}) {
  const place = [state, city, area, location].filter(Boolean).join(', ');
  if (!NIGERIAN_PLACE.test(place)) return false;
  const text = `${country ?? ''} ${location ?? ''}`;
  if (/american samoa/i.test(text)) return true;
  return Boolean(country) && !/nigeria|^NG$/i.test(country);
}
