type CartLineQuantity = { quantity: number; maxQuantity?: number };

export function cartLineQuantityLimit(line: CartLineQuantity): number | null {
  return typeof line.maxQuantity === 'number' && Number.isSafeInteger(line.maxQuantity) && line.maxQuantity >= 0 && line.maxQuantity <= 99
    ? line.maxQuantity
    : null;
}

export function cartLineQuantityBlocked(line: CartLineQuantity): boolean {
  if (line.maxQuantity === undefined) return false;
  const max = cartLineQuantityLimit(line);
  return max === null || line.quantity > max;
}
