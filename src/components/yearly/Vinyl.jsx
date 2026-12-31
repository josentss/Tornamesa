// A record drawn in CSS. The sheen makes the spin visible; it stays still with reduced motion.
export default function Vinyl({ label, className = "" }) {
  return (
    <span aria-hidden="true" className={"pointer-events-none block aspect-square " + className}>
      <span className="relative block h-full w-full rounded-full shadow-lg shadow-black/40 ring-1 ring-white/15 motion-safe:animate-[spin_7s_linear_infinite] bg-[repeating-radial-gradient(circle,#05080c_0,#05080c_2px,#2a3645_3px,#05080c_4px)]">
        <span className="absolute inset-0 rounded-full bg-[conic-gradient(from_20deg,transparent_0deg,rgba(255,255,255,0.16)_35deg,transparent_80deg,transparent_180deg,rgba(255,255,255,0.1)_215deg,transparent_260deg)]" />
        <span className={"absolute rounded-full bg-[#7cc7e8] " + (label ? "inset-[24%]" : "inset-[32%]")} />
        {!label && <span className="absolute inset-[47%] rounded-full bg-[#0a0f16]" />}
      </span>
      {label && <span className="absolute inset-0 flex items-center justify-center text-xs font-extrabold text-[#0a0f16]">{label}</span>}
    </span>
  );
}
