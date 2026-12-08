import React from "react";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  rounded?: boolean;
}

export default function BrandLogo({ size = "md", rounded = false }: BrandLogoProps) {
  const sizeClasses = {
    sm: "h-8 w-8 text-xs",
    md: "h-9 w-9 text-sm",
    lg: "h-14 w-14 text-xl",
  }[size];

  return (
    <div
      className={`inline-flex shrink-0 select-none flex-col items-center justify-center border border-amber-400/70 bg-neutral-900 font-extrabold tracking-tight shadow-sm ${sizeClasses} ${
        rounded ? "rounded-full" : "rounded-sm"
      }`}
    >
      <div className="flex items-center leading-none">
        <span className="text-amber-300">M</span>
        <span className="-ml-0.5 text-red-500">E</span>
      </div>
      <span className="mt-0.5 text-[6px] font-semibold uppercase tracking-widest text-amber-200/80">
        GROUP
      </span>
    </div>
  );
}
