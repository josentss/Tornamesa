// The Tornamesa wordmark. Each size is drawn on the pixel grid it is shown at,
// so edges stay sharp: do not resize it with CSS. For any other size use
// public/brand/tornamesa-wordmark.svg.
const SM = { src: "/brand/tornamesa-sm.svg", width: 140, height: 24 };
const MD = { src: "/brand/tornamesa-md.svg", width: 155, height: 28 };
const LG = { src: "/brand/tornamesa-lg.svg", width: 186, height: 32 };

// "nav" grows on wider screens; "auth" is the large lockup of the sign-in pages.
export default function Logo({ variant = "nav" }) {
  const base = variant === "auth" ? LG : SM;
  return (
    <picture className="block shrink-0">
      {variant === "nav" && (
        <source media="(min-width: 640px)" srcSet={MD.src} width={MD.width} height={MD.height} />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...base} alt="Tornamesa" className="block max-w-none" />
    </picture>
  );
}
