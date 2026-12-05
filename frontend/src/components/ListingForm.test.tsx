import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ListingForm } from './ListingForm'
function renderForm(props: Partial<ComponentProps<typeof ListingForm>> = {}) {
  render(
    <ListingForm
      itemName="Lamp"
      onItemNameChange={() => {}}
      description="Works"
      onDescriptionChange={() => {}}
      price="10"
      onPriceChange={() => {}}
      condition="GOOD"
      onConditionChange={() => {}}
      category="FURNITURE"
      onCategoryChange={() => {}}
      categoryOptions={['FURNITURE']}
      status="idle"
      error={null}
      submitLabel="Post listing"
      onSubmit={() => {}}
      photos={[]}
      onPhotosChange={() => {}}
      {...props}
    />
  )
}
describe('ListingForm', () => {
  it('shows Cancel and calls onCancel', async () => {
    const onCancel = vi.fn()
    renderForm({ onCancel })
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })
  it('has no Cancel button without onCancel', () => {
    renderForm()
    expect(
      screen.queryByRole('button', { name: 'Cancel' })
    ).not.toBeInTheDocument()
  })
  it('disables Cancel while submitting', () => {
    renderForm({ onCancel: vi.fn(), status: 'submitting' })
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  })
  it('is named by its heading', () => {
    renderForm({ heading: 'Edit listing' })
    expect(
      screen.getByRole('form', { name: 'Edit listing' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 2, name: 'Edit listing' })
    ).toBeInTheDocument()
  })
  it('has no heading unless one is given', () => {
    renderForm()
    // The photo picker keeps its own "Photos" heading; an unnamed form has no form role.
    expect(
      screen.queryByRole('heading', { name: /listing/i })
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })
})
