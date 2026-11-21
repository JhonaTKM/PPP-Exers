import { useCallback, useEffect, useRef, useState } from 'react';

export function useApi(fetcher, deps = [], initialData = null) {
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(!!fetcher);
  const [error, setError] = useState(null);
  const callId = useRef(0);

  const run = useCallback(fetcher || (() => null), deps);

  const reload = useCallback(
    async ({ silent = false } = {}) => {
      if (!fetcher) return;
      const id = ++callId.current;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const result = await run();
        if (id === callId.current) setData(result);
      } catch (e) {
        if (id === callId.current) setError(e);
      } finally {
        if (id === callId.current) setLoading(false);
      }
    },
    [run, !!fetcher]
  );

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, setData, loading, error, reload };
}
