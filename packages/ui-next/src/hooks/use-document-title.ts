import { useEffect } from 'react';
import { brandName } from '../globals';

/** Keep `document.title` in sync with the current page. */
export function useDocumentTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · ${brandName}` : brandName;
  }, [title]);
}
