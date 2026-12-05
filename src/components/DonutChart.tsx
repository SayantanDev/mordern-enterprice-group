"use client";

import React from "react";

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  segments: DonutSegment[];
  size?: number;
  strokeWidth?: number;
}

export default function DonutChart({
  segments,
  size = 180,
  strokeWidth = 42,
}: DonutChartProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, seg) => sum + Math.max(0, seg.value), 0);

  const computedSegments = (() => {
    if (total === 0) {
      return [];
    }
    let accumulatedPercent = 0;
    return segments
      .filter((seg) => seg.value > 0)
      .map((seg) => {
        const fraction = seg.value / total;
        const dashLength = fraction * circumference;
        const gapLength = circumference - dashLength;
        const offset = -accumulatedPercent * circumference;
        accumulatedPercent += fraction;
        return {
          ...seg,
          dashArray: `${dashLength} ${gapLength}`,
          dashOffset: offset,
        };
      });
  })();

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 transform"
        role="img"
        aria-label="Donut chart"
      >
        {/* Base track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="#e2e8f0"
          strokeWidth={strokeWidth}
        />

        {/* Data segments */}
        {computedSegments.map((seg) => (
          <circle
            key={seg.label}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke={seg.color}
            strokeWidth={strokeWidth}
            strokeDasharray={seg.dashArray}
            strokeDashoffset={seg.dashOffset}
            strokeLinecap="butt"
            className="transition-all duration-500 ease-out"
          >
            <title>
              {seg.label}: {seg.value}
            </title>
          </circle>
        ))}
      </svg>
    </div>
  );
}
