import {
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
  type Ref,
} from 'react'

type IconButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'aria-label'
> & {
  label: string
  tooltip: string
  icon: ReactNode
  ref?: Ref<HTMLButtonElement>
}

/** Round icon-only button with a tooltip that Escape can dismiss. */
export function IconButton({
  label,
  tooltip,
  icon,
  className,
  ref,
  onFocus,
  onBlur,
  type = 'button',
  ...buttonProps
}: IconButtonProps) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <span
      className="relative inline-flex"
      onPointerEnter={(event) => {
        if (event.pointerType !== 'touch') setOpen(true)
      }}
      onPointerLeave={() => setOpen(false)}
    >
      <button
        {...buttonProps}
        ref={ref}
        type={type}
        aria-label={label}
        onFocus={(event) => {
          // Not for focus handed back after a mouse click, which would leave the tooltip stuck.
          if (event.currentTarget.matches(':focus-visible')) setOpen(true)
          onFocus?.(event)
        }}
        onBlur={(event) => {
          setOpen(false)
          onBlur?.(event)
        }}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-md ring-1 ring-zinc-950/10 transition-colors hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 motion-reduce:transition-none ${className ?? ''}`}
      >
        {icon}
      </button>
      {open && (
        <span
          aria-hidden="true"
          className="absolute right-0 top-full z-10 pt-1.5"
        >
          <span className="block whitespace-nowrap rounded-md bg-zinc-900 px-2 py-1 text-xs font-semibold text-white shadow-lg ring-1 ring-white/20">
            {tooltip}
          </span>
        </span>
      )}
    </span>
  )
}
