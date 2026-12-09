'use client';

import { useActionState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

import { INITIAL_FORM_STATE, type FormState } from '@/lib/form-state';

export type { FormState };

export function SubmitButton({
  children,
  className = 'btn-primary',
  pendingLabel = 'Saving…',
}: {
  children: ReactNode;
  className?: string;
  pendingLabel?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={pending}>
      {pending ? pendingLabel : children}
    </button>
  );
}

/**
 * Thin wrapper around useActionState so every dashboard form gets consistent
 * error/success feedback without repeating the plumbing.
 */
export function ActionForm({
  action,
  children,
  className,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  children: ReactNode;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, INITIAL_FORM_STATE);
  return (
    <form action={formAction} className={className}>
      {state.error && (
        <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {state.error}
        </p>
      )}
      {state.success && (
        <p className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          {state.success}
        </p>
      )}
      {children}
    </form>
  );
}
