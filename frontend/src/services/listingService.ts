import { request } from './httpClient'

export type Condition = 'NEW' | 'LIKE_NEW' | 'GOOD' | 'FAIR' | 'WORN'
export type Category =
  'FURNITURE' | 'ELECTRONICS' | 'KITCHEN' | 'DECOR' | 'CLOTHING' | 'OTHER'

/** The statuses a seller can choose. A missing status means ACTIVE. */
export type ListingStatus = 'ACTIVE' | 'PENDING' | 'SOLD'

export type Listing = {
  id: number
  itemName: string
  description: string
  price: number
  condition: Condition
  category: Category
  sellerId: number
  sellerName: string
  sellerVerified?: boolean | null
  createdAt: string
  /** Absent or null means ACTIVE. */
  status?: ListingStatus | null
  imageUrl?: string | null
  imageUrls?: string[]
}

export type ListingPage = {
  items: Listing[]
  meta: {
    totalItems: number
    currentPage: number
    totalPages: number
    pageSize: number
  }
}

export type SearchListingsParams = {
  q?: string
  category?: Category
  minPrice?: number
  maxPrice?: number
  sortBy?: 'createdAt' | 'price' | 'itemName'
  sortOrder?: 'asc' | 'desc'
  page?: number
  limit?: number
}

export function searchListings(
  params: SearchListingsParams
): Promise<ListingPage> {
  const query = new URLSearchParams()
  if (params.q !== undefined) query.set('q', params.q)
  if (params.category !== undefined) query.set('category', params.category)
  if (params.minPrice !== undefined)
    query.set('minPrice', String(params.minPrice))
  if (params.maxPrice !== undefined)
    query.set('maxPrice', String(params.maxPrice))
  if (params.sortBy !== undefined) query.set('sortBy', params.sortBy)
  if (params.sortOrder !== undefined) query.set('sortOrder', params.sortOrder)
  if (params.page !== undefined) query.set('page', String(params.page))
  if (params.limit !== undefined) query.set('limit', String(params.limit))
  return request<ListingPage>(`/api/listings?${query}`)
}

export function getListings(): Promise<Listing[]> {
  return request<Listing[]>('/api/listings/feed')
}

export function getListing(id: number): Promise<Listing> {
  return request<Listing>(`/api/listings/${id}`)
}

export function getCategories(): Promise<Category[]> {
  return request<Category[]>('/api/listings/categories')
}

export function createListing(input: {
  itemName: string
  description: string
  price: number
  condition: Condition
  category: Category
  imageUrls: string[]
}): Promise<Listing> {
  return request<Listing>('/api/listings', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateListing(
  id: number,
  input: {
    itemName: string
    description: string
    price: number
    condition: Condition
    category: Category
    imageUrls: string[]
  }
): Promise<Listing> {
  return request<Listing>(`/api/listings/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export function updateListingStatus(
  id: number,
  status: ListingStatus
): Promise<Listing> {
  return request<Listing>(`/api/listings/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

export function deleteListing(id: number): Promise<void> {
  return request<void>(`/api/listings/${id}`, { method: 'DELETE' })
}

export function uploadListingImage(file: Blob): Promise<{ url: string }> {
  const body = new FormData()
  body.append('file', file, 'photo.jpg')
  return request<{ url: string }>('/api/listings/images', {
    method: 'POST',
    body,
  })
}
