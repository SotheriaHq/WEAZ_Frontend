const compactCountFormatter = new Intl.NumberFormat('en', { notation: 'compact' });

export const formatCompactCount = (count: number): string => compactCountFormatter.format(count);
