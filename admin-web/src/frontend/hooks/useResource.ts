import { useCallback, useEffect, useState } from 'react';
import { ERROR_MESSAGES } from '../constants/messages';

interface Resource<T> {
  data: T | null;
  loading: boolean;
  error: string;
  reload: () => void;
}

/**
 * Carga datos al montar y cada vez que cambia `load` (pásalo con useCallback o
 * como función de módulo). Conserva los datos anteriores mientras recarga e
 * ignora las respuestas que llegan tarde.
 */
export function useResource<T>(load: () => Promise<T>): Resource<T> {
  const [state, setState] = useState<Omit<Resource<T>, 'reload'>>({ data: null, loading: true, error: '' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setState(({ data }) => ({ data, loading: true, error: '' }));
    load()
      .then((data) => { if (current) setState({ data, loading: false, error: '' }); })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : ERROR_MESSAGES.unexpected;
        if (current) setState(({ data }) => ({ data, loading: false, error: message }));
      });
    return () => { current = false; };
  }, [load, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return { ...state, reload };
}
