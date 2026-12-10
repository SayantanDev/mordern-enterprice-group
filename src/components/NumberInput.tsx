"use client";

import React, { useEffect, useState } from "react";

interface NumberInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "onChange"
  > {
  value: number;
  onValueChange: (val: number) => void;
  /** When true (default), shows "" with placeholder="0" when value is 0 so typing doesn't prepend 0. */
  blankZero?: boolean;
}

export default function NumberInput({
  value,
  onValueChange,
  blankZero = true,
  placeholder = "0",
  step = "any",
  onFocus,
  onBlur,
  onWheel,
  ...rest
}: NumberInputProps) {
  const formatProp = (v: number) => (blankZero && v === 0 ? "" : String(v));
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState<string>(() => formatProp(value));

  useEffect(() => {
    if (!focused) {
      setText(blankZero && value === 0 ? "" : String(value));
    }
  }, [value, focused, blankZero]);

  return (
    <input
      {...rest}
      type="number"
      step={step}
      value={focused ? text : formatProp(value)}
      placeholder={placeholder}
      onFocus={(e) => {
        setFocused(true);
        setText(blankZero && value === 0 ? "" : String(value));
        e.currentTarget.select();
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        setText(blankZero && value === 0 ? "" : String(value));
        onBlur?.(e);
      }}
      onWheel={(e) => {
        e.currentTarget.blur();
        onWheel?.(e);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        if (raw === "" || raw === "-") {
          onValueChange(0);
          return;
        }
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) {
          onValueChange(parsed);
        }
      }}
    />
  );
}
