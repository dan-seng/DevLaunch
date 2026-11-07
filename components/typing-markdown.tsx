"use client";

import { useEffect, useState, type ReactNode } from "react";
import { MarkdownRenderer } from "./markdown-renderer";

export function TypingMarkdown({ text, animate, children }: {
  text: string;
  animate: boolean;
  children?: ReactNode;
}) {
  const [visibleLength, setVisibleLength] = useState(() => animate ? 0 : text.length);

  useEffect(() => {
    if (!animate) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = Math.min(1800, Math.max(300, text.length * 3));
    let start: number | undefined;
    let frame = 0;

    const reveal = (now: number) => {
      start ??= now;
      const progress = reducedMotion ? 1 : Math.min(1, (now - start) / duration);
      let end = Math.ceil(progress * text.length);
      // Do not reveal half of a UTF-16 character, such as an emoji.
      if (end < text.length && /[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end++;
      setVisibleLength(end);
      if (progress < 1) frame = requestAnimationFrame(reveal);
    };

    frame = requestAnimationFrame(reveal);
    return () => cancelAnimationFrame(frame);
  }, [text, animate]);

  const complete = !animate || visibleLength >= text.length;
  return <>
    <MarkdownRenderer text={animate ? text.slice(0, visibleLength) : text} />
    {!complete && <span role="status" className="sr-only">AI response is appearing</span>}
    {complete && children}
  </>;
}
