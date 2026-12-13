import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';

// A chat box that grows with what is typed (user, 2026-12-12: a long prompt showed two lines at a time). It grows up
// to `maxRows` lines, then scrolls; it shrinks back when the text is sent or deleted.

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & { maxRows?: number };

export const AutoTextarea = forwardRef<HTMLTextAreaElement, Props>(function AutoTextarea({ maxRows = 14, value, style, ...rest }, ref) {
  const el = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => el.current as HTMLTextAreaElement);
  useLayoutEffect(() => {
    const t = el.current;
    if (!t) return;
    const cs = getComputedStyle(t);
    const line = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
    const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
    const max = line * maxRows + pad;
    t.style.height = 'auto';
    const want = Math.min(t.scrollHeight + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth), max);
    t.style.height = `${want}px`;
    t.style.overflowY = t.scrollHeight + pad > max + 1 ? 'auto' : 'hidden';
  }, [value, maxRows]);
  return <textarea ref={el} value={value} rows={1} style={style} {...rest} />;
});
