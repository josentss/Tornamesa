// Presentation only: no Spotify or catalog requests are made by these helpers.
export function averageAlbumRating(reviews = []) {
  const ratings = reviews.map(review => Number(review.rating)).filter(value => Number.isFinite(value) && value >= 1 && value <= 10);
  return ratings.length ? (ratings.reduce((sum, value) => sum + value, 0) / ratings.length).toFixed(1) : null;
}

// Use a frequent, saturated hue from the already displayed cover; constrain
// lightness so white text remains readable, including for bright artwork.
export function coverAmbientColor(pixels) {
  const bins = Array.from({length: 12}, () => ({weight: 0, x: 0, y: 0}));
  let count = 0, luminance = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const [r,g,b] = [pixels[i], pixels[i+1], pixels[i+2]].map(v => v / 255);
    const max = Math.max(r,g,b), min = Math.min(r,g,b), delta = max - min;
    const light = (max + min) / 2;
    count++; luminance += light;
    if (delta < 0.12 || light < 0.12 || light > 0.88) continue;
    let h = max === r ? (g-b)/delta : max === g ? (b-r)/delta+2 : (r-g)/delta+4;
    h = (h*60+360)%360;
    const weight = delta * (1 - Math.abs(light - 0.5));
    const bin = bins[Math.floor(h / 30)];
    bin.weight += weight;
    bin.x += Math.cos(h * Math.PI / 180) * weight;
    bin.y += Math.sin(h * Math.PI / 180) * weight;
  }
  if (!count) return null;
  const best = bins.reduce((a,b) => a.weight >= b.weight ? a : b);
  if (best.weight < count * 0.025) return `hsl(216 12% ${Math.round(16 + 8 * luminance / count)}%)`;
  const hue = Math.round((Math.atan2(best.y,best.x)*180/Math.PI+360)%360);
  return `hsl(${hue} 45% 22%)`;
}

export function albumShareUrl(origin, id) {
  return new URL('/album/' + encodeURIComponent(id), origin).href;
}

export async function copyAlbumLink(url, navigatorObject, fallback) {
  if (typeof navigatorObject?.clipboard?.writeText === "function") {
    try { await navigatorObject.clipboard.writeText(url); return true; } catch { /* use selection fallback */ }
  }
  try { return Boolean(fallback?.(url)); } catch { return false; }
}

export async function shareAlbumLink(data, navigatorObject, copy) {
  if (typeof navigatorObject?.share === "function") {
    try {
      await navigatorObject.share(data);
      return "shared";
    } catch (error) {
      if (error?.name === "AbortError") return "cancelled";
    }
  }
  return await copy(data.url) ? "copied" : "unavailable";
}
