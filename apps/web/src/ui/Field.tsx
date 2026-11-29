import { type InputHTMLAttributes, forwardRef, type TextareaHTMLAttributes, useId } from 'react';

import { inputClass } from './input-class';

interface Extra {
  label: string;
  error?: string;
  hint?: string;
}

function FieldMessage({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  if (!error && !hint) return null;
  return (
    <p id={id} className={`mt-1 text-xs ${error ? 'text-danger' : 'text-muted'}`}>
      {error ?? hint}
    </p>
  );
}

export const Field = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & Extra>(
  function Field({ label, error, hint, className = '', ...props }, ref) {
    const id = useId();
    return (
      <div className={className}>
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink-soft">
          {label}
        </label>
        <input
          ref={ref}
          id={id}
          className={inputClass}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? `${id}-message` : undefined}
          {...props}
        />
        <FieldMessage id={`${id}-message`} error={error} hint={hint} />
      </div>
    );
  },
);

export const TextArea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & Extra
>(function TextArea({ label, error, hint, className = '', ...props }, ref) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink-soft">
        {label}
      </label>
      <textarea
        ref={ref}
        id={id}
        rows={4}
        className={inputClass}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? `${id}-message` : undefined}
        {...props}
      />
      <FieldMessage id={`${id}-message`} error={error} hint={hint} />
    </div>
  );
});
