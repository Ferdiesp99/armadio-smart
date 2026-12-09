import { useEffect, useState } from 'react';

/** Height the visual viewport must lose to count as "virtual keyboard open". */
const KEYBOARD_MIN_PX = 150;

const isTextField = (el: Element | null) =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLInputElement &&
    !['button', 'checkbox', 'radio', 'file', 'range', 'submit', 'color'].includes(el.type));

/**
 * True while the on-screen keyboard is open. On iOS fixed elements (the bottom navigation)
 * would otherwise float above the keyboard and cover what is being typed.
 */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    const update = () => {
      const shrunk = vv ? window.innerHeight - vv.height > KEYBOARD_MIN_PX : false;
      setOpen(shrunk && isTextField(document.activeElement));
    };
    vv?.addEventListener('resize', update);
    window.addEventListener('focusin', update);
    window.addEventListener('focusout', update);
    return () => {
      vv?.removeEventListener('resize', update);
      window.removeEventListener('focusin', update);
      window.removeEventListener('focusout', update);
    };
  }, []);
  return open;
}
