import { useEffect } from "react";

/** Names the browser tab after the page, e.g. "Workshops · Secret Santa". */
export function useTitle(page: string) {
  useEffect(() => {
    document.title = `${page} · Secret Santa`;
  }, [page]);
}
