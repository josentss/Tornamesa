"use client";

// Segmented control for tabs and filters (docs/ui-redesign.md). 44px touch targets.
export default function Segmented({ items, value, onChange, label, className = "" }) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={`grid auto-cols-fr grid-flow-col gap-1 rounded-[15px] bg-[#131e2c] p-1 ${className}`}
    >
      {items.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`min-h-[44px] rounded-[12px] px-3 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7cc7e8] ${
              active
                ? "bg-[#2a3645] text-[#f0f9ff]"
                : "text-stone-400 hover:text-[#f0f9ff]"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
