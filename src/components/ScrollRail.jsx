"use client";

import { useEffect, useRef, useState } from "react";
import { scrollEdges } from "@/lib/scrollEdges.mjs";

// A purely visual hint: never covers the scroll interaction or becomes a
// keyboard stop. Only the edge with more content gets a fade.
export default function ScrollRail({ className, children }) {
  const ref = useRef(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => {
      const next = scrollEdges(node);
      setEdges(old => old.left === next.left && old.right === next.right ? old : next);
    };
    measure();
    node.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(node);
    Array.from(node.children).forEach(child => observer?.observe(child));
    return () => {
      node.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [children]);
  return (
    <div className="relative min-w-0">
      <div ref={ref} className={className}>{children}</div>
      {edges.left && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 -left-0.5 w-5 bg-gradient-to-r from-[#0a0f16] to-transparent" />}
      {edges.right && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 -right-0.5 w-5 bg-gradient-to-l from-[#0a0f16] to-transparent" />}
    </div>
  );
}
