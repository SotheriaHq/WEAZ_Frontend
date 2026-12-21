export type ProductFabricPricingSuggestion = {
  includedYards: string;
  materialPerYard: string;
  materialTotal: string;
  baseProductionCharge: string;
};

const asHundredths = (value: string | number): bigint | null => {
  const match = String(value).trim().match(/^(\d{1,12})(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
};

const fromHundredths = (value: bigint): string =>
  `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;

export function suggestProductFabricPricing(
  regularPrice: string | number,
  includedYards: string,
  materialPerYard: string,
): ProductFabricPricingSuggestion | null {
  const price = asHundredths(regularPrice);
  const yards = asHundredths(includedYards);
  const rate = asHundredths(materialPerYard);
  if (price == null || yards == null || rate == null || price <= 0n || yards <= 0n || rate <= 0n) return null;
  const material = (yards * rate + 50n) / 100n;
  if (material <= 0n || material >= price) return null;
  return {
    includedYards: fromHundredths(yards),
    materialPerYard: fromHundredths(rate),
    materialTotal: fromHundredths(material),
    baseProductionCharge: fromHundredths(price - material),
  };
}

export function productPriceCurrencyPrefix(currency: string): string {
  try {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })
      .formatToParts(0).find((part) => part.type === 'currency')?.value ?? currency;
  } catch {
    return currency;
  }
}
