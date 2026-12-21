export function isProductStockConflict(error: unknown): boolean {
  const response = (error as { response?: { status?: number; data?: { code?: string; message?: { code?: string } | string } } })?.response;
  if (response?.status !== 409) return false;
  const message = response.data?.message;
  return (response.data?.code ?? (typeof message === 'object' ? message?.code : undefined)) === 'PRODUCT_STOCK_CHANGED';
}
