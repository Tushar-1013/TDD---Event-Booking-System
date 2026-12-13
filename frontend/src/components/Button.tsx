import type { ComponentProps } from 'react';

type Variant = 'primary' | 'ghost' | 'danger';

// ComponentProps (not ButtonHTMLAttributes) so `ref` is accepted: in React 19 it is an ordinary prop.
interface ButtonProps extends ComponentProps<'button'> {
  variant?: Variant;
}

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-dark',
  ghost: 'text-ink hover:bg-brand-soft',
  danger: 'bg-danger text-white hover:bg-danger/90',
};

/** The app's one button style. `type` defaults to "button" so it never submits a form by accident. */
export function Button({ variant = 'primary', className = '', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
