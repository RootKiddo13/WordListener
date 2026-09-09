import { forwardRef, type HTMLAttributes, type ReactNode } from 'react'
import { useAnimatedReveal, type RevealVariant } from '../lib/use-animated-reveal'

type AnimatedRevealProps = HTMLAttributes<HTMLDivElement> & {
  show: boolean
  variant?: RevealVariant
  children: ReactNode
}

export const AnimatedReveal = forwardRef<HTMLDivElement, AnimatedRevealProps>(function AnimatedReveal(
  { show, variant = 'bar', className, children, ...props },
  ref,
) {
  const { mounted, exiting } = useAnimatedReveal(show, variant)

  if (!mounted) return null

  const surfaceClass = `reveal-surface reveal-surface--${variant}${exiting ? ' is-exiting' : ''}`
  const mergedClassName = className ? `${surfaceClass} ${className}` : surfaceClass

  return (
    <div ref={ref} className={mergedClassName} {...props}>
      {children}
    </div>
  )
})
