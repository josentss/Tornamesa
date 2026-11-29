// The Tornamesa wordmark. Each variant is drawn on the pixel grid of the size it
// is shown at, so edges stay sharp: do not resize it with CSS. For any other
// size use public/brand/tornamesa-wordmark.svg.
const VARIANTS = {
  nav: { src: "/brand/tornamesa-nav.svg", width: 133, height: 21 },
  auth: { src: "/brand/tornamesa-auth.svg", width: 164, height: 25 },
};

export default function Logo({ variant = "nav" }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...VARIANTS[variant]} alt="Tornamesa" className="block max-w-none" />
  );
}
