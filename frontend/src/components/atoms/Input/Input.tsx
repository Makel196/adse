import { useId, useState } from "react";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import type { InputProps } from "./Input.types";
import { DatePicker } from "@/components/molecules/DatePicker";

/**
 * Kestrim 24px squircle form giriş alanı.
 * Path: src/components/atoms/Input/Input.tsx
 */
export function Input({
  variant = "text",
  label,
  placeholder,
  value,
  onChange,
  error,
  helperText,
  prefix,
  suffix,
  multiline = false,
  rows = 3,
  maxLength,
  autoFocus,
  scopeKey,
}: InputProps) {
  const [focused, setFocused] = useState(false);
  const fieldId = useId();

  if (variant === "date") {
    return <DatePicker key={scopeKey} id={fieldId} label={label} value={value}
      onChange={onChange} error={error} helperText={helperText} placeholder={placeholder}
      autoFocus={autoFocus} prefix={prefix} suffix={suffix} scopeKey={scopeKey} />;
  }

  const borderColor = error
    ? colors.danger
    : focused
      ? colors.primary
      : colors.border;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, width: "100%" }}>
      {label && (
        <label
          htmlFor={fieldId}
          style={{
            fontSize: 13,
            fontWeight: 700,
            color: colors.ink,
          }}
        >
          {label}
        </label>
      )}

      <Squircle
        radius={radii.control}
        background={colors.surfaceAlt}
        borderColor={borderColor}
        borderWidth={1}
        style={{
          display: "flex",
          alignItems: multiline ? "flex-start" : "center",
          gap: 10,
          padding: multiline ? "14px 16px" : "0 16px",
          minHeight: multiline ? undefined : 52,
        }}
      >
        {prefix && (
          <span style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }}>
            {prefix}
          </span>
        )}

        {multiline ? (
          <textarea
            id={fieldId}
            aria-invalid={!!error}
            value={value}
            rows={rows}
            maxLength={maxLength}
            autoFocus={autoFocus}
            placeholder={placeholder}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => onChange(e.target.value)}
            style={{
              width: "100%",
              border: "none",
              outline: "none",
              background: "transparent",
              color: colors.ink,
              fontSize: 16,
              fontWeight: 500,
              lineHeight: 1.5,
              resize: "none",
            }}
          />
        ) : (
          <input
            id={fieldId}
            aria-invalid={!!error}
            type={variant === "currency" ? "text" : variant}
            value={value}
            maxLength={maxLength}
            autoFocus={autoFocus}
            placeholder={placeholder}
            inputMode={variant === "currency" ? "decimal" : variant === "number" ? "numeric" : undefined}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => onChange(e.target.value)}
            style={{
              width: "100%",
              minHeight: 50,
              border: "none",
              outline: "none",
              background: "transparent",
              color: colors.ink,
              fontSize: 16,
              fontWeight: 500,
              colorScheme: "inherit",
            }}
          />
        )}

        {suffix && (
          <span style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }}>
            {suffix}
          </span>
        )}
      </Squircle>

      {error && (
        <span style={{ fontSize: 12, fontWeight: 600, color: colors.danger }}>
          {error}
        </span>
      )}
      {!error && helperText && (
        <span style={{ fontSize: 12, fontWeight: 500, color: colors.textSecondary }}>
          {helperText}
        </span>
      )}
    </div>
  );
}
