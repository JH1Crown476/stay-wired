import { useEffect, useState } from "react";

/**
 * Keeps a modal mounted long enough for its CSS exit animation to finish.
 */
export function useModalTransition(
  open: boolean,
  durationMs = 200
): { rendered: boolean; closing: boolean } {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
      return;
    }

    if (!rendered) return;
    setClosing(true);
    const timer = setTimeout(() => {
      setRendered(false);
      setClosing(false);
    }, durationMs);
    return () => clearTimeout(timer);
  }, [open, rendered, durationMs]);

  return { rendered, closing };
}
