import type React from "react";

export type InputVariant = "text" | "password" | "email" | "number" | "search" | "date" | "currency";

export interface InputProps {
  variant?: InputVariant;
  label?: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  helperText?: string;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
  autoFocus?: boolean;
  scopeKey?: string;
}
