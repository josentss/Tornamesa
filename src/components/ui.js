// Shared shapes of the interface (docs/ui-redesign.md). Touch targets are 44px or more.
const button = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] px-5 text-sm font-bold transition-colors';

export const primaryButton = `${button} bg-[#7cc7e8] text-[#0a121c] hover:bg-[#a5d8f0]`;
export const secondaryButton = `${button} bg-[#1f2b3a] text-[#f0f9ff] hover:bg-[#2a3645]`;
export const iconButton = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#1f2b3a] text-[#f0f9ff] hover:bg-[#2a3645] transition-colors';
export const panel = 'rounded-xl bg-[#131e2c]';
