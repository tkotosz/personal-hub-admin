/** Calls `then` once, as soon as the element is near the screen, also in a row that scrolls by itself. Gives the way to stop waiting. */
export function whenNear(element: Element, then: () => void): () => void {
  const margin = '600px';
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      then();
    },
    { rootMargin: margin, scrollMargin: margin },
  );
  observer.observe(element);
  return () => observer.disconnect();
}
