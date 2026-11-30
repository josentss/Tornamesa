// Ambient header colour derived from the artist photo's pixels. The photo is
// only sampled: it is never blurred, filtered, duplicated or drawn over.
export function ambientColor(pixels, maxLuminance = 0.09) {
  let r = 0, g = 0, b = 0, total = 0;
  for (let i = 0; i + 3 < (pixels?.length || 0); i += 4) {
    if (pixels[i + 3] < 128) continue;
    const max = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
    const min = Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
    // Favour saturated pixels so greys do not wash the colour out.
    const weight = 0.05 + (max ? (max - min) / max : 0) * (max / 255);
    r += pixels[i] * weight; g += pixels[i + 1] * weight; b += pixels[i + 2] * weight;
    total += weight;
  }
  if (!total) return null;
  let color = [r / total, g / total, b / total];
  // Darken until white text and the muted link keep a high contrast.
  while (relativeLuminance(color) > maxLuminance) color = color.map(value => value * 0.92);
  return color.map(Math.round);
}

export function relativeLuminance([r, g, b]) {
  const linear = value => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}
