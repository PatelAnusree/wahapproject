import { useEffect, useRef, useState } from "react";

/** True once the element has been on screen. Without browser support, true from the start. */
export const useInView = (threshold = 0.35) => {
  const ref = useRef(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (seen || !ref.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), { threshold });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [seen, threshold]);
  return [ref, seen];
};
