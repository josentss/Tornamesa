// The three listening figures (This Year, This Month, To Listen): one centered band between two
// hairlines, right under the identity. It looks the same on every screen size. The figures that
// lead somewhere carry a small arrow, so the link is visible.
const format = (value) => (typeof value === "number" ? value.toLocaleString("en-US") : value);

export default function ProfileFigures({ stats, className = "" }) {
  return (
    <div className={`grid grid-cols-3 divide-x divide-[#2a3645] ${className}`}>
      {stats.map((s) => {
        const clickable = typeof s.go === "function";
        const Comp = clickable ? "button" : "div";
        return (
          <Comp
            key={s.label}
            type={clickable ? "button" : undefined}
            onClick={clickable ? s.go : undefined}
            className={`flex min-h-[72px] flex-col items-center justify-center px-1 py-3 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8] ${
              clickable ? "group cursor-pointer" : "cursor-default"
            }`}
          >
            <span
              className={`text-2xl font-bold leading-none tabular-nums text-[#f0f9ff] transition-colors md:text-[28px] ${
                clickable ? "group-hover:text-[#7cc7e8]" : ""
              }`}
            >
              {format(s.value)}
            </span>
            <span className="mt-2 text-[13px] text-stone-400 md:text-sm">
              {s.label}
              {clickable && (
                <span aria-hidden="true" className="ml-1 text-[#7cc7e8]">
                  ›
                </span>
              )}
              {s.showPrivateHint && <span className="block text-xs">private</span>}
            </span>
          </Comp>
        );
      })}
    </div>
  );
}
