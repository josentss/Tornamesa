export function scrollEdges({scrollLeft, scrollWidth, clientWidth}) {
  const max = Math.max(0, scrollWidth - clientWidth);
  const position = Math.min(max, Math.max(0, scrollLeft));
  return { left: position > 1, right: max - position > 1 };
}
