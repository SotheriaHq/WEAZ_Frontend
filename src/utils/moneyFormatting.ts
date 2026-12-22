const formatters = new Map<string, Intl.NumberFormat>();

export function formatMoney(amount: number, currency = 'NGN', minimumFractionDigits = 0): string {
  const digits = Math.max(minimumFractionDigits, Number.isInteger(amount) ? 0 : 2);
  const key = `${currency}:${digits}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    try {
      formatter = new Intl.NumberFormat('en-NG', {
        style: 'currency', currency, minimumFractionDigits: digits,
        maximumFractionDigits: Math.max(2, digits),
      });
    } catch {
      return `${currency} ${amount.toLocaleString('en-NG', { minimumFractionDigits: digits, maximumFractionDigits: 2 })}`;
    }
    formatters.set(key, formatter);
  }
  return formatter.format(amount);
}

export function groupMoneyInput(raw: string): string {
  const [whole, fraction] = raw.split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') +
    (fraction === undefined ? '' : '.' + fraction);
}

export function parseMoneyInput(text: string): string | null {
  const raw = text.replace(/[,\s₦]/g, '');
  return /^\d*(?:\.\d*)?$/.test(raw) ? raw : null;
}

export function parseMoneyPaste(text: string): string | null {
  const cleaned = text.trim().replace(/^₦\s*/, '');
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)?(?:\.\d*)?$/.test(cleaned)) return null;
  return parseMoneyInput(cleaned);
}

export function moneyCaret(formatted: string, rawOffset: number): number {
  if (rawOffset <= 0) return 0;
  let count = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (formatted[i] !== ',' && ++count === rawOffset) return i + 1;
  }
  return formatted.length;
}
