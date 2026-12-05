import { primaryButton, secondaryButton } from './ui';

// One screen for "not found" and "something failed": what happened, and a way out.
export const primaryAction = primaryButton;
export const secondaryAction = secondaryButton;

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
