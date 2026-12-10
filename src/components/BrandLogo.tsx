import React from "react";
import Image from "next/image";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  rounded?: boolean;
}

export default function BrandLogo({ size = "md", rounded = false }: BrandLogoProps) {
  const isMarkOnly = size === "sm" || rounded;
  const px = size === "sm" ? 32 : size === "md" ? 44 : 68;
  const sizeClasses = {
    sm: "h-8 w-8 p-1",
    md: "h-11 w-11 p-0.5",
    lg: "h-16 w-16 p-1",
  }[size];

  return (
    <div
      className={`inline-flex shrink-0 select-none items-center justify-center overflow-hidden border border-slate-200/90 bg-white shadow-xs ${sizeClasses} ${
        rounded ? "rounded-full" : "rounded-md"
      }`}
    >
      <Image
        src={isMarkOnly ? "/brand-mark.png" : "/brand-logo.png"}
        alt="Modern Enterprise"
        width={px}
        height={px}
        priority
        unoptimized
        className="h-full w-full object-contain"
      />
    </div>
  );
}
