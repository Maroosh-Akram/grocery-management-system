"use client";

import { useFormStatus } from "react-dom";

/** Submit button that disables itself and shows progress while its form is saving. */
export default function SubmitButton({
  children,
  className = "button-primary",
  pendingText = "Saving…",
  disabled,
}: {
  children: React.ReactNode;
  className?: string;
  pendingText?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={disabled || pending} aria-busy={pending}>
      {pending ? pendingText : children}
    </button>
  );
}
