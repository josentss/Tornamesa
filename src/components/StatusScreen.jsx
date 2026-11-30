// One screen for "not found" and "something failed": what happened, and a way out.
export const primaryAction =
  'inline-flex items-center justify-center rounded-lg bg-[#7cc7e8] px-5 py-2.5 text-sm font-semibold text-[#0a121c] hover:bg-[#a5d8f0] transition-colors';
export const secondaryAction =
  'inline-flex items-center justify-center rounded-lg border border-[#2a3645] bg-[#131e2c] px-5 py-2.5 text-sm font-semibold text-[#f0f9ff] hover:border-[#7cc7e8] transition-colors';

export default function StatusScreen({ title, description, children }) {
  return (
    <main className="flex-1 w-full max-w-md mx-auto px-6 py-16 sm:py-24 flex flex-col items-center justify-center text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/tornamesa-icon.svg" alt="" width="88" height="88" />
      <h1 className="mt-8 text-2xl font-bold tracking-tight text-[#f0f9ff] break-words max-w-full">
        {title}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-stone-400">{description}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
    </main>
  );
}
