"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { ratingTicks, ratingSummary } from "@/lib/profileFormat";

// Same reading as the Yearly Top activity chart: quiet bars, the most given rating in the accent.
const BAR = "#3a6078";
const BAR_PEAK = "#7cc7e8";
const BAR_HOT = "#a5d8f0";

export default function RatingChart({ distribution, username }) {
  const router = useRouter();
  const ratings = Array.from({ length: 10 }, (_, i) => i + 1);
  const { total: totalRated, peak } = useMemo(
    () => ratingSummary(distribution),
    [distribution]
  );
  const maxCount = peak?.count || 1;
  const yTicks = useMemo(() => ratingTicks(maxCount), [maxCount]);
  const topTick = yTicks[yTicks.length - 1];
  const [hovered, setHovered] = useState(null);

  const chartHeight = 176;
  const chartWidth = 260;
  const paddingLeft = 30;
  const paddingBottom = 30;
  const paddingTop = 20;
  const paddingRight = 10;

  const plotWidth = chartWidth - paddingLeft - paddingRight;
  const plotHeight = chartHeight - paddingTop - paddingBottom;

  const xScale = (x) => paddingLeft + ((x - 1) / 9) * plotWidth;
  const yScale = (y) => paddingTop + plotHeight - (y / topTick) * plotHeight;
  const barWidth = Math.min(18, plotWidth / 11);

  const goToRating = (rating, count) => {
    if (!username || count <= 0) return;
    router.push(`/${username}/reviews?rating=${rating}`);
  };

  if (totalRated === 0) {
    return (
      <p className="text-sm text-stone-400 text-center py-6">No ratings yet</p>
    );
  }

  return (
    <div className="relative w-full">
      <p className="mb-2 text-xs text-stone-400">
        <span className="tabular-nums">{totalRated}</span> rated · Most given:{" "}
        <span className="font-semibold text-[#7cc7e8]">{peak.rating}</span>
      </p>
      <svg
        width="100%"
        height={chartHeight}
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        className="overflow-visible"
        role="group"
        aria-label="Rating distribution from 1 to 10"
      >
        {yTicks.slice(1).map((t) => (
          <line
            key={`h-${t}`}
            x1={paddingLeft}
            y1={yScale(t)}
            x2={chartWidth - paddingRight}
            y2={yScale(t)}
            stroke="#2a3645"
            strokeWidth={1}
          />
        ))}

        <line
          x1={paddingLeft}
          y1={yScale(0)}
          x2={chartWidth - paddingRight + 4}
          y2={yScale(0)}
          stroke="#3d5068"
          strokeWidth={1}
        />

        {yTicks.map((t) => (
          <text
            key={`yl-${t}`}
            x={paddingLeft - 6}
            y={yScale(t) + 4}
            textAnchor="end"
            fontSize={12}
            fill="#a8a29e"
          >
            {t}
          </text>
        ))}

        {ratings.map((r) => (
          <text
            key={`xl-${r}`}
            x={xScale(r)}
            y={chartHeight - paddingBottom + 18}
            textAnchor="middle"
            fontSize={12}
            fontWeight={peak.rating === r ? 700 : 400}
            fill={peak.rating === r ? "#f0f9ff" : "#a8a29e"}
          >
            {r}
          </text>
        ))}

        {ratings.map((rating) => {
          const count = distribution?.[rating] || 0;
          const x = xScale(rating);
          const y = count > 0 ? yScale(count) : yScale(0);
          const height = count > 0 ? Math.max(2, yScale(0) - y) : 0;
          const isHot = hovered === rating;
          const isPeak = peak.rating === rating;
          const clickable = Boolean(username) && count > 0;
          const fill = isHot ? (isPeak ? BAR_HOT : BAR_PEAK) : isPeak ? BAR_PEAK : BAR;
          const spoken = `${count} album${count !== 1 ? "s" : ""} rated ${rating}`;

          return (
            <g
              key={rating}
              onMouseEnter={() => setHovered(rating)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => goToRating(rating, count)}
              style={clickable ? { cursor: "pointer" } : undefined}
              {...(clickable
                ? {
                    role: "link",
                    tabIndex: 0,
                    "aria-label": `${spoken}, view reviews`,
                    onFocus: () => setHovered(rating),
                    onBlur: () => setHovered(null),
                    onKeyDown: (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        goToRating(rating, count);
                      }
                    },
                  }
                : {})}
            >
              <rect
                x={x - barWidth / 2 - 2}
                y={paddingTop}
                width={barWidth + 4}
                height={plotHeight}
                fill="transparent"
              />
              {count > 0 && (
                <rect
                  x={x - barWidth / 2}
                  y={y}
                  width={barWidth}
                  height={height}
                  fill={fill}
                  rx={3}
                  className="transition-colors duration-150"
                />
              )}
              {count > 0 && (isHot || isPeak || height > 22) && (
                <text
                  x={x}
                  y={y - 5}
                  textAnchor="middle"
                  fontSize={12}
                  fontWeight={600}
                  fill={isHot || isPeak ? "#f0f9ff" : "#a8a29e"}
                >
                  {count}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {hovered !== null && (
        <div className="absolute left-1/2 -translate-x-1/2 top-0 bg-[#0a121c] border border-[#2a3645] text-[13px] text-[#f0f9ff] px-3 py-1.5 rounded-[10px] shadow-lg pointer-events-none z-10 whitespace-nowrap">
          <span className="font-semibold text-[#7cc7e8]">
            {distribution?.[hovered] || 0}
          </span>{" "}
          album{(distribution?.[hovered] || 0) !== 1 ? "s" : ""} rated{" "}
          <span className="font-semibold">{hovered}</span>
          {username && (distribution?.[hovered] || 0) > 0 && (
            <span className="text-stone-400"> · click to view</span>
          )}
        </div>
      )}
    </div>
  );
}
