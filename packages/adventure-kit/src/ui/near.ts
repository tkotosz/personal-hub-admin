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

/** Calls `then` once, the next time the element comes onto the screen, or as soon as the connection is back. Gives the way to stop waiting. */
export function whenAgain(element: Element, then: () => void): () => void {
  let isFirst = true;
  const observer = new IntersectionObserver((entries) => {
    // the first answer only tells where it is now
    if (!isFirst && entries.some((e) => e.isIntersecting)) again();
    isFirst = false;
  });
  const stop = () => {
    observer.disconnect();
    removeEventListener('online', again);
  };
  const again = () => {
    stop();
    then();
  };
  observer.observe(element);
  addEventListener('online', again);
  return stop;
}
