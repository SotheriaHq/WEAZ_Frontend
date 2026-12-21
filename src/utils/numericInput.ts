
export const sanitizeDecimalInput = (
  value: string,
  options?: { allowNegative?: boolean; maxDecimals?: number },
): string => {
  const allowNegative = options?.allowNegative ?? false;
  const raw = String(value ?? '');

  const isNegative = allowNegative && /^\s*-/.test(raw);
  let cleaned = raw.replace(/[^0-9.]/g, '');

  const firstDot = cleaned.indexOf('.');
  if (firstDot !== -1) {
    const intPart = cleaned.slice(0, firstDot);
    const fracPart = cleaned.slice(firstDot + 1).replace(/\./g, '');
    const limitedFrac =
      typeof options?.maxDecimals === 'number'
        ? fracPart.slice(0, Math.max(0, options.maxDecimals))
        : fracPart;
    cleaned = `${intPart}.${limitedFrac}`;
  }

  return isNegative ? `-${cleaned}` : cleaned;
};

export const sanitizeIntegerInput = (
  value: string,
  options?: { allowNegative?: boolean },
): string => {
  const allowNegative = options?.allowNegative ?? false;
  const raw = String(value ?? '');
  const isNegative = allowNegative && /^\s*-/.test(raw);
  const digits = raw.replace(/[^0-9]/g, '');
  return isNegative && digits.length > 0 ? `-${digits}` : digits;
};
