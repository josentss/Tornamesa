// The Tornamesa wordmark (dark background version). Set the height with
// className; the width follows. Source files live in public/brand.
export default function Logo({ className = "h-5" }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/tornamesa-wordmark.svg"
      alt="Tornamesa"
      width={1134}
      height={159}
      className={`w-auto ${className}`}
    />
  );
}
