"use client";

import { useEffect, useRef, type FormEvent } from "react";

export function markInvalidField(event: FormEvent<HTMLFormElement>) {
  const field = event.target;
  if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) {
    field.setAttribute("aria-invalid", "true");
  }
}

export function clearValidField(event: FormEvent<HTMLFormElement>) {
  const field = event.target;
  if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) {
    if (field.validity.valid) field.removeAttribute("aria-invalid");
  }
}

export default function FormError({ message, id, className = "nc-error" }: {
  message: string;
  id: string;
  className?: string;
}) {
  const summary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) summary.current?.focus();
  }, [message]);
  return message ? <div ref={summary} id={id} className={className} role="alert" tabIndex={-1}>{message}</div> : null;
}
