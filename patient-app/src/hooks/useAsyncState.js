import { useCallback, useState } from 'react';
import axios from 'axios';
import { extractApiError } from '../utils/errorParser';

export function useAsyncState(initialData = null) {
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = useCallback(async (asyncFn) => {
    setLoading(true);
    setError('');
    try {
      const result = await asyncFn();
      setData(result);
      return result;
    } catch (err) {
      if (axios.isCancel(err) || err?.code === 'ERR_CANCELED') {
        return undefined;
      }
      const message = extractApiError(err);
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { data, setData, loading, error, setError, run };
}
