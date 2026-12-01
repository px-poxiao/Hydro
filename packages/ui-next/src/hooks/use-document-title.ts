import { useEffect } from 'react';
import { serverName } from '../globals';

/** Keep `document.title` in sync with the current page. */
export function useDocumentTitle(title?: string) {
  useEffect(() => {
    if (!title) {
      document.title = serverName;
      return;
    }
    document.title = `${title} - ${serverName}`;
  }, [title]);
}
