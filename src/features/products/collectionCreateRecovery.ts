export const isDefinitiveCollectionCreateRejection = (error: unknown): boolean => {
  const status = (error as { response?: { status?: number } })?.response?.status;
  return status === 400 || status === 401 || status === 403 || status === 422;
};

export async function settleCollectionProductSetup<T>(
  configure: () => Promise<unknown>,
  uploads: Array<() => Promise<T>>,
): Promise<T[]> {
  const [configuration, media] = await Promise.all([
    Promise.allSettled([Promise.resolve().then(configure)]),
    Promise.allSettled(uploads.map((upload) => Promise.resolve().then(upload))),
  ]);
  if (configuration[0].status === 'rejected') throw configuration[0].reason;
  return media.map((result) => {
    if (result.status === 'rejected') throw result.reason;
    return result.value;
  });
}
