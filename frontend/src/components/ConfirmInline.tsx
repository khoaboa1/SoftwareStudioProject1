import { useEffect, useId, useRef, useState } from 'react'
import { Button } from './ui/Button'
import { FormAlert } from './ui/FormAlert'
import { getErrorMessage } from '../lib/apiError'

export function ConfirmInline({
  message,
  confirmLabel,
  onConfirm,
  onCancel,
  className = 'mt-4 border-l-2 border-accent-700 pl-4',
}: {
  message: string
  confirmLabel: string
  onConfirm: () => Promise<void>
  onCancel: () => void
  className?: string
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const messageId = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    cancelRef.current?.focus()
  }, [])

  async function confirm() {
    if (loading) return
    setLoading(true)
    setError(null)
    try {
      await onConfirm()
    } catch (cause) {
      setError(getErrorMessage(cause, 'Could not complete this action.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      role="group"
      aria-labelledby={messageId}
      className={className}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || loading) return
        event.stopPropagation()
        onCancel()
      }}
    >
      <p id={messageId} className="mb-3 text-sm text-zinc-800">
        {message}
      </p>
      {error && <FormAlert kind="error">{error}</FormAlert>}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          fullWidth={false}
          loading={loading}
          onClick={confirm}
        >
          {confirmLabel}
        </Button>
        <button
          ref={cancelRef}
          type="button"
          disabled={loading}
          onClick={onCancel}
          className="text-sm font-medium text-zinc-600 hover:text-zinc-900"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
