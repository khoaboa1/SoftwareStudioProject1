import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { ListingCard } from '../components/ListingCard'
import { MessageSellerModal } from '../components/MessageSellerModal'
import { ListingGrid } from '../components/ListingGrid'
import { ListingGridSkeleton } from '../components/ListingCardSkeleton'
import { ListingsEmptyState } from '../components/ListingsEmptyState'
import { ListingForm } from '../components/ListingForm'
import type { ListingPhoto } from '../components/ListingPhotoPicker'
import { Pagination } from '../components/Pagination'
import { FeedError } from '../components/FeedError'
import { SearchBar } from '../components/SearchBar'
import { FilterBar } from '../components/FilterBar'
import {
  COMPOSE_PARAM,
  parseBrowseParams,
  toSearchParams,
} from '../lib/browseParams'
import { useAuth } from '../lib/auth-context'
import { getErrorMessage } from '../lib/apiError'
import { useAsyncResource } from '../lib/useAsyncResource'
import {
  createListing,
  deleteListing,
  getCategories,
  searchListings,
  updateListing,
  type Category,
  type Condition,
  type Listing,
} from '../services/listingService'

function resetFormDefaults() {
  return {
    itemName: '',
    description: '',
    price: '',
    condition: 'GOOD' as Condition,
    category: 'OTHER' as Category,
  }
}

export function FeedPage() {
  const { student } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = useMemo(() => parseBrowseParams(searchParams), [searchParams])
  const filtersKey = JSON.stringify(filters)
  const { state: feedState, reload } = useAsyncResource(
    () => searchListings(toSearchParams(filters)),
    [filtersKey],
    {
      onSuccess: ({ items, meta }) => {
        if (
          items.length === 0 &&
          meta.totalPages > 0 &&
          filters.page > meta.totalPages
        ) {
          updateParams({
            page: meta.totalPages > 1 ? String(meta.totalPages) : null,
          })
          return true
        }
      },
    }
  )
  const [clearVersion, setClearVersion] = useState(0)
  const [categoryOptions, setCategoryOptions] = useState<Category[]>([])
  const [messageListing, setMessageListing] = useState<Listing | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingListingId, setEditingListingId] = useState<number | null>(null)

  const [itemName, setItemName] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [condition, setCondition] = useState<Condition>('GOOD')
  const [category, setCategory] = useState<Category>('OTHER')
  const [photos, setPhotos] = useState<ListingPhoto[]>([])
  const [formStatus, setFormStatus] = useState<'idle' | 'submitting' | 'error'>(
    'idle'
  )
  const [formError, setFormError] = useState<string | null>(null)
  const formRef = useRef<HTMLDivElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const [formFocusRequest, setFormFocusRequest] = useState(0)

  useEffect(() => {
    getCategories()
      .then(setCategoryOptions)
      .catch(() => {
        // Category dropdown falls back to an empty list; the create/edit form
        // still works, it just has no options until this succeeds on retry.
      })
  }, [])

  function updateParams(patch: Record<string, string | null>) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [key, value] of Object.entries(patch)) {
          if (value === null) next.delete(key)
          else next.set(key, value)
        }
        if (!('page' in patch)) next.delete('page')
        return next
      },
      { replace: true }
    )
  }

  function handlePageChange(page: number) {
    updateParams({ page: page > 1 ? String(page) : null })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleSearch(term: string) {
    updateParams({ q: term || null })
  }

  function handleClearAll() {
    setClearVersion((version) => version + 1)
    setSearchParams({}, { replace: true })
  }

  function rememberFocus() {
    const active = document.activeElement
    returnFocusRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null
  }

  function openCreateForm() {
    rememberFocus()
    // An open create form keeps what has been typed.
    if (!showForm || editingListingId !== null) {
      const defaults = resetFormDefaults()
      setEditingListingId(null)
      setItemName(defaults.itemName)
      setDescription(defaults.description)
      setPrice(defaults.price)
      setCondition(defaults.condition)
      setCategory(defaults.category)
      setPhotos([])
      setFormError(null)
      setFormStatus('idle')
      setShowForm(true)
    }
    setFormFocusRequest((request) => request + 1)
  }

  function closeForm() {
    setShowForm(false)
    setEditingListingId(null)
    setFormError(null)
    setFormStatus('idle')
    setPhotos([])
    const opener = returnFocusRef.current
    returnFocusRef.current = null
    if (opener?.isConnected) opener.focus()
  }

  function openEditForm(listing: Listing) {
    rememberFocus()
    setEditingListingId(listing.id)
    setItemName(listing.itemName)
    setDescription(listing.description)
    setPrice(String(listing.price))
    setCondition(listing.condition)
    setCategory(listing.category)
    setPhotos(
      (listing.imageUrls ?? (listing.imageUrl ? [listing.imageUrl] : [])).map(
        (url, index) => ({
          id: `${listing.id}-${index}`,
          url,
          previewUrl: url,
          status: 'ready',
        })
      )
    )
    setFormError(null)
    setFormStatus('idle')
    setShowForm(true)
    setFormFocusRequest((request) => request + 1)
  }

  const composeRequested = searchParams.has(COMPOSE_PARAM)
  useEffect(() => {
    if (!composeRequested) return
    openCreateForm()
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete(COMPOSE_PARAM)
        return next
      },
      { replace: true }
    )
    // Runs once per request; the handlers read the latest render.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [composeRequested])

  useEffect(() => {
    if (formFocusRequest === 0) return
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    formRef.current
      ?.querySelector<HTMLElement>('input, textarea, select')
      ?.focus({ preventScroll: true })
  }, [formFocusRequest])

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const parsedPrice = Number(price)
    if (
      !itemName.trim() ||
      !description.trim() ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice <= 0
    ) {
      setFormError(
        'Fill in an item name, description, and a price greater than $0.'
      )
      setFormStatus('error')
      return
    }

    setFormStatus('submitting')
    setFormError(null)

    const input = {
      itemName,
      description,
      price: parsedPrice,
      condition,
      category,
      imageUrls: photos
        .filter((photo) => photo.status === 'ready')
        .map((photo) => photo.url!),
    }

    try {
      if (editingListingId !== null) {
        await updateListing(editingListingId, input)
      } else {
        await createListing(input)
      }
      reload()
      closeForm()
    } catch (error) {
      setFormError(
        getErrorMessage(error, 'Something went wrong. Please try again.')
      )
      setFormStatus('error')
    }
  }

  async function handleDelete(id: number) {
    await deleteListing(id)
    reload()
  }

  return (
    <div className="min-h-dvh bg-zinc-50">
      <AppHeader />

      <main className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="mb-6 text-xl font-semibold text-zinc-900">
          Campus Marketplace
        </h1>

        <SearchBar
          key={`search-${clearVersion}`}
          value={filters.q}
          onSearch={handleSearch}
          onSelectProfile={(profile) =>
            navigate(`/students/${profile.studentId}`)
          }
        />
        <FilterBar
          key={`filter-${clearVersion}`}
          filters={filters}
          onChange={updateParams}
          onClear={handleClearAll}
        />

        {showForm && (
          <div ref={formRef} className="scroll-mt-4">
            <ListingForm
              heading={
                editingListingId !== null ? 'Edit listing' : 'Post a listing'
              }
              onCancel={closeForm}
              itemName={itemName}
              onItemNameChange={setItemName}
              description={description}
              onDescriptionChange={setDescription}
              price={price}
              onPriceChange={setPrice}
              condition={condition}
              onConditionChange={setCondition}
              category={category}
              onCategoryChange={setCategory}
              categoryOptions={categoryOptions}
              photos={photos}
              onPhotosChange={setPhotos}
              status={formStatus}
              error={formError}
              submitLabel={
                editingListingId !== null ? 'Save changes' : 'Post listing'
              }
              onSubmit={handleFormSubmit}
            />
          </div>
        )}

        {feedState.status === 'loading' && <ListingGridSkeleton />}
        {feedState.status === 'error' && <FeedError onRetry={reload} />}
        {feedState.status === 'ready' && feedState.data.items.length === 0 && (
          <ListingsEmptyState />
        )}
        {feedState.status === 'ready' && feedState.data.items.length > 0 && (
          <>
            <ListingGrid>
              {feedState.data.items.map((listing) => (
                <ListingCard
                  key={listing.id}
                  listing={listing}
                  onEdit={
                    listing.sellerId === student?.id
                      ? () => openEditForm(listing)
                      : undefined
                  }
                  onDelete={
                    listing.sellerId === student?.id
                      ? () => handleDelete(listing.id)
                      : undefined
                  }
                  onMessage={
                    listing.sellerId !== student?.id &&
                    (listing.status ?? 'ACTIVE') !== 'SOLD'
                      ? () => setMessageListing(listing)
                      : undefined
                  }
                />
              ))}
            </ListingGrid>
            <Pagination
              currentPage={feedState.data.meta.currentPage}
              totalPages={feedState.data.meta.totalPages}
              totalItems={feedState.data.meta.totalItems}
              onPageChange={handlePageChange}
            />
          </>
        )}
        {messageListing && (
          <MessageSellerModal
            listing={messageListing}
            onClose={() => setMessageListing(null)}
          />
        )}
      </main>
    </div>
  )
}
