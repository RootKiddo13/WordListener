import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/utils'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'outline'
}

export function Button({ variant = 'default', className, ...props }: ButtonProps) {
  return <button className={cn('base-button', `base-button-${variant}`, className)} {...props} />
}
