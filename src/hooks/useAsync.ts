import { useCallback, useEffect, useRef, useState } from 'react';

export type AsyncState<T> = {
  data:    T;
  loading: boolean;
  error:   string | null;
  reload:  () => void;
};

/**
 * Run an async loader and track its state.
 *
 * `initial` is returned until the first result arrives, which keeps screens free
 * of null checks. The loader is re-run whenever `deps` change, and a result that
 * arrives after unmount (or after a newer run started) is discarded so a slow
 * response cannot overwrite a fresh one.
 */
export function useAsync<T>(
  loader: () => Promise<T>,
  deps: unknown[],
  initial: T,
): AsyncState<T> {
  const [data,    setData]    = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const [nonce,   setNonce]   = useState(0);

  const runIdRef  = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    const runId = ++runIdRef.current;
    setLoading(true);
    setError(null);

    loader()
      .then((result) => {
        if (!mountedRef.current || runId !== runIdRef.current) return;
        setData(result);
      })
      .catch((e: any) => {
        if (!mountedRef.current || runId !== runIdRef.current) return;
        console.warn('[useAsync] load failed:', e?.message ?? e);
        setError(e?.message ?? 'Could not load. Pull to retry.');
      })
      .finally(() => {
        if (!mountedRef.current || runId !== runIdRef.current) return;
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  return { data, loading, error, reload };
}
