/**
 * Clears any runtime caches and cached API responses on logout or account switch
 * so private account data can never linger on a shared device.
 */
export async function clearPrivateClientCaches(options?: {
  cachesApi?: Pick<CacheStorage, 'keys' | 'open' | 'delete'>;
  swController?: { postMessage: (msg: unknown) => void } | null;
}): Promise<void> {
  const swController =
    options?.swController !== undefined
      ? options.swController
      : typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? navigator.serviceWorker.controller
        : null;

  try {
    swController?.postMessage({ type: 'CLEAR_RUNTIME_CACHES' });
  } catch {
    // Ignore restricted iframe / SW messaging errors
  }

  const cachesApi =
    options?.cachesApi !== undefined
      ? options.cachesApi
      : typeof window !== 'undefined' && 'caches' in window
        ? window.caches
        : undefined;

  if (!cachesApi) return;

  try {
    const keys = await cachesApi.keys();
    await Promise.all(
      keys.map(async (key) => {
        if (key.includes('runtime')) {
          await cachesApi.delete(key);
          return;
        }
        const cache = await cachesApi.open(key);
        const requests = await cache.keys();
        await Promise.all(
          requests
            .filter((req) => {
              try {
                const pathname = new URL(req.url).pathname;
                return (
                  pathname.startsWith('/api/') ||
                  pathname === '/api' ||
                  pathname.startsWith('/mcp') ||
                  pathname.startsWith('/.well-known/')
                );
              } catch {
                return false;
              }
            })
            .map((req) => cache.delete(req)),
        );
      }),
    );
  } catch {
    // Ignore restricted CacheStorage contexts gracefully
  }
}
