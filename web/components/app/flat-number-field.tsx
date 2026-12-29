"use client";

import { useId, useState } from "react";
import type { z } from "zod";

import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

/** Only the editable text is local. Valid numbers go straight to the shared state. */
export function FlatNumberField<T extends number | null>({
  label,
  value,
  schema,
  onValueChange,
  onValidityChange,
  message,
  helper,
  nullable = false,
  integer = false,
}: {
  label: string;
  value: T;
  schema: z.ZodType<T>;
  onValueChange: (value: T) => void;
  onValidityChange?: (valid: boolean) => void;
  message: string;
  helper?: string;
  nullable?: boolean;
  integer?: boolean;
}) {
  const id = useId();
  const [draft, setDraft] = useState<{ text: string; basedOn: T } | null>(null);
  // Back, copied links and other instances can change the shared value underneath this input.
  const text = draft?.basedOn === value ? draft.text : String(value ?? "");
  const parse = (text: string) =>
    schema.safeParse(text.trim() === "" ? (nullable ? null : undefined) : Number(text));
  const invalid = !parse(text).success;

  return (
    <Field data-invalid={invalid || undefined}>
      <FieldLabel htmlFor={id} className="text-sm font-normal">
        {label}
      </FieldLabel>
      <Input
        id={id}
        type="text"
        inputMode={integer ? "numeric" : "decimal"}
        autoComplete="off"
        className="h-10 text-sm tabular-nums"
        value={text}
        aria-invalid={invalid || undefined}
        aria-describedby={
          [helper && `${id}-help`, invalid && `${id}-error`].filter(Boolean).join(" ") || undefined
        }
        onChange={(event) => {
          const text = event.target.value;
          const result = parse(text);
          setDraft({ text, basedOn: result.success ? result.data : value });
          onValidityChange?.(result.success);
          if (result.success) onValueChange(result.data);
        }}
      />
      {helper && (
        <FieldDescription id={`${id}-help`} className="text-[12.5px]">
          {helper}
        </FieldDescription>
      )}
      {invalid && (
        <FieldError id={`${id}-error`} className="text-[12.5px]">
          {message}
        </FieldError>
      )}
    </Field>
  );
}
