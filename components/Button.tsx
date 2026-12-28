import type { ComponentProps } from 'react';

const VARIANTS = {
  solid: 'bg-ink text-white hover:bg-ink/85',
  plain: 'text-ink hover:bg-ink/8',
};

interface Props extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANTS;
}

export function Button({ variant = 'plain', className = '', ...props }: Props) {
  return (
    <button
      type="button"
      className={`min-h-11 rounded-full px-5 font-medium max-[22rem]:px-3 whitespace-nowrap transition active:scale-[0.97] disabled:opacity-60 motion-reduce:transition-none ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
