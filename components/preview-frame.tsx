"use client";

// A sandboxed preview page, shared by the Section Library and Theme Sets.

import { useEffect, useRef, useState } from "react";

export function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // A zero width means the element is momentarily not laid out; keeping the last real
    // width stops the previews from being torn down and reloaded.
    const observer = new ResizeObserver(([entry]) => setWidth((w) => entry.contentRect.width || w));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * The snippet's page in an iframe laid out `viewport` px wide and scaled down to
 * fit `width`. The frame grows to the height of its content, so nothing scrolls,
 * unless `screenHeight` makes it a screen of that height that scrolls.
 */
export default function PreviewFrame({
  doc,
  viewport,
  width,
  title,
  interactive = false,
  screenHeight,
}: {
  doc: string;
  viewport: number;
  width: number;
  title: string;
  interactive?: boolean;
  screenHeight?: number;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [contentHeight, setHeight] = useState(0);
  const height = screenHeight ?? contentHeight;
  const scale = Math.min(1, width / viewport);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    let observer: ResizeObserver | null = null;
    const measure = () => {
      const body = frame.contentDocument?.body;
      if (body) setHeight(body.offsetHeight);
    };
    // Runs for every page the frame loads; fonts arriving later change the height again.
    const onLoad = () => {
      observer?.disconnect();
      const body = frame.contentDocument?.body;
      if (!body) return;
      measure();
      observer = new ResizeObserver(measure);
      observer.observe(body);
    };
    frame.addEventListener("load", onLoad);
    if (frame.contentDocument?.readyState === "complete") onLoad();
    return () => {
      frame.removeEventListener("load", onLoad);
      observer?.disconnect();
    };
  }, []);

  return (
    <div
      className="mx-auto overflow-hidden"
      style={{ width: viewport * scale, height: height ? height * scale : 240 }}
    >
      {/* No allow-scripts, so nothing in the page can run. allow-same-origin only lets
          this component measure the page's height. */}
      <iframe
        ref={frameRef}
        title={title}
        sandbox="allow-same-origin"
        srcDoc={doc}
        tabIndex={interactive ? 0 : -1}
        className="block origin-top-left border-0"
        style={{
          width: viewport,
          height: Math.max(height, 1),
          transform: `scale(${scale})`,
          pointerEvents: interactive ? "auto" : "none",
        }}
      />
    </div>
  );
}
