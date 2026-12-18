import { useEffect } from 'react';

// Sets the browser tab title for each page.
export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Candi Tattoo` : 'Candi Tattoo';
  }, [title]);
}
