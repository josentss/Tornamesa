// The three listening figures (This Year, This Month, To Listen) in one row between dividers.
// They live inside the profile header: centered between hairlines on phones, and on wide screens
// left-aligned in three equal columns, like the totals of the Yearly Top.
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
            className={`flex min-h-[56px] flex-col items-center justify-center px-1 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8] md:min-h-[44px] md:items-start md:justify-start md:px-6 md:text-left md:first:pl-0 ${
              clickable ? "group cursor-pointer" : "cursor-default"
            }`}
          >
            <span
              className={`text-xl font-bold leading-none tabular-nums transition-colors md:text-3xl ${
                clickable
                  ? "text-[#f0f9ff] group-hover:text-[#7cc7e8]"
                  : "text-stone-300"
              }`}
            >
              {s.value}
            </span>
            <span className="mt-1.5 text-[13px] text-stone-400 md:mt-2 md:text-sm">
              {s.label}
              {s.showPrivateHint && (
                <span className="block text-xs">private</span>
              )}
            </span>
          </Comp>
        );
      })}
    </div>
  );
}
