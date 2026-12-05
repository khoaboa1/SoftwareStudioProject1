import { useEffect, useRef, useState } from 'react'
import { PencilSimple, Trash } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { CATEGORY_LABELS, CONDITION_LABELS } from '../lib/listingOptions'
import type { Listing } from '../services/listingService'
import { ConfirmInline } from './ConfirmInline'
import { ListingStatusBadge } from './ListingStatusBadge'
import { ListingThumbnail } from './ListingThumbnail'
import { IconButton } from './ui/IconButton'
import { VerifiedBadge } from './VerifiedBadge'

function formatPostedDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
}

type ListingCardProps = {
  listing: Listing
  onEdit?: () => void
  onDelete?: () => Promise<void>
  onMessage?: () => void
}

export function ListingCard({
  listing,
  onEdit,
  onDelete,
  onMessage,
}: ListingCardProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const deleteButtonRef = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  const isOwner = Boolean(onEdit || onDelete)

  useEffect(() => {
    if (confirmingDelete || !restoreFocus.current) return
    restoreFocus.current = false
    deleteButtonRef.current?.focus()
  }, [confirmingDelete])

  function cancelDelete() {
    restoreFocus.current = true
    setConfirmingDelete(false)
  }

  return (
    <article className="group relative isolate flex flex-col overflow-hidden rounded-2xl border border-zinc-400 bg-white shadow-sm transition hover:shadow-md focus-within:ring-2 focus-within:ring-accent-300">
      <ListingThumbnail
        category={listing.category}
        imageUrl={listing.imageUrl}
        itemName={listing.itemName}
      />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="min-w-0 break-words text-base font-bold text-zinc-950">
            <Link
              to={`/listings/${listing.id}`}
              className="after:absolute after:inset-0"
            >
              {listing.itemName}
            </Link>
          </h2>
          <span className="shrink-0 text-base font-bold text-accent-800">
            ${listing.price.toFixed(2)}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full bg-accent-50 px-2.5 py-0.5 text-xs font-semibold text-accent-900">
            {CATEGORY_LABELS[listing.category]}
          </span>
          <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-800">
            {CONDITION_LABELS[listing.condition]}
          </span>
          <ListingStatusBadge status={listing.status} />
        </div>
        <div className="mt-auto flex items-center justify-between gap-2">
          <div
            data-testid="listing-seller"
            className="flex flex-wrap items-center gap-x-1.5 gap-y-1"
          >
            <p className="text-xs font-medium text-zinc-600">
              {listing.sellerName} · {formatPostedDate(listing.createdAt)}
            </p>
            {listing.sellerVerified === true && <VerifiedBadge />}
          </div>
          {onMessage && (
            <button
              type="button"
              onClick={onMessage}
              aria-label={`Message seller about ${listing.itemName}`}
              className="relative z-10 rounded-lg bg-accent-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500"
            >
              Message
            </button>
          )}
        </div>
      </div>
      {isOwner && (
        // Darkens the card under the icons; clicks pass through to the card link.
        <div
          aria-hidden="true"
          data-testid="listing-card-dim"
          className="pointer-events-none absolute inset-0 z-10 bg-zinc-950/0 transition-colors group-hover:bg-zinc-950/40 group-has-focus-visible:bg-zinc-950/40 motion-reduce:transition-none"
        />
      )}
      {isOwner && !confirmingDelete && (
        <div
          data-testid="listing-card-actions"
          className="absolute right-2 top-2 z-20 flex gap-1.5 transition-opacity motion-reduce:transition-none [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-has-focus-visible:opacity-100"
        >
          {onEdit && (
            <IconButton
              label={`Edit ${listing.itemName}`}
              tooltip="Edit"
              onClick={onEdit}
              className="text-zinc-800"
              icon={
                <PencilSimple
                  aria-hidden="true"
                  weight="bold"
                  className="h-[18px] w-[18px]"
                />
              }
            />
          )}
          {onDelete && (
            <IconButton
              ref={deleteButtonRef}
              label={`Delete ${listing.itemName}`}
              tooltip="Delete"
              onClick={() => setConfirmingDelete(true)}
              className="text-red-700"
              icon={
                <Trash
                  aria-hidden="true"
                  weight="bold"
                  className="h-[18px] w-[18px]"
                />
              }
            />
          )}
        </div>
      )}
      {confirmingDelete && onDelete && (
        <div className="absolute inset-0 z-30 flex items-end bg-zinc-950/60 p-3">
          <div className="max-h-full w-full overflow-y-auto rounded-xl bg-white p-4 shadow-lg">
            <ConfirmInline
              className=""
              message="Delete this listing?"
              confirmLabel="Delete"
              onConfirm={onDelete}
              onCancel={cancelDelete}
            />
          </div>
        </div>
      )}
    </article>
  )
}
