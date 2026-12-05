import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmInline } from './ConfirmInline'
import { ApiError } from '../services/httpClient'

it('confirms once while pending and shows an inline backend error', async () => {
  const onConfirm = vi
    .fn()
    .mockRejectedValue(new ApiError(409, 'Cannot delete listing'))
  render(
    <ConfirmInline
      message="Delete this listing for everyone?"
      confirmLabel="Delete"
      onConfirm={onConfirm}
      onCancel={vi.fn()}
    />
  )
  await userEvent.setup().click(screen.getByRole('button', { name: 'Delete' }))
  expect(onConfirm).toHaveBeenCalledOnce()
  expect(await screen.findByText('Cannot delete listing')).toBeInTheDocument()
})

it('cancels without confirming', async () => {
  const onConfirm = vi.fn()
  const onCancel = vi.fn()
  render(
    <ConfirmInline
      message="Delete this listing for everyone?"
      confirmLabel="Delete"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
  await userEvent.setup().click(screen.getByRole('button', { name: 'Cancel' }))
  expect(onCancel).toHaveBeenCalledOnce()
  expect(onConfirm).not.toHaveBeenCalled()
})

function renderConfirm(
  onConfirm = vi.fn(() => new Promise<void>(() => {})),
  className?: string
) {
  const onCancel = vi.fn()
  render(
    <ConfirmInline
      message="Delete this listing?"
      confirmLabel="Delete"
      onConfirm={onConfirm}
      onCancel={onCancel}
      className={className}
    />
  )
  const group = screen.getByRole('group', { name: 'Delete this listing?' })
  return { group, onConfirm, onCancel }
}

describe('ConfirmInline keyboard and layout', () => {
  it('moves focus to Cancel when it opens', () => {
    renderConfirm()
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
  })

  it('cancels on Escape', async () => {
    const { onConfirm, onCancel } = renderConfirm()
    await userEvent.setup().keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('ignores Escape while confirming', async () => {
    const { group, onCancel } = renderConfirm()
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.keyDown(group, { key: 'Escape' })
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('ignores other keys', () => {
    const { group, onCancel } = renderConfirm()
    fireEvent.keyDown(group, { key: 'a' })
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('keeps its default accent border', () => {
    const { group } = renderConfirm()
    expect(group).toHaveClass('border-l-2')
  })

  it('uses the wrapper classes it is given', () => {
    const { group } = renderConfirm(undefined, 'p-0')
    expect(group).toHaveClass('p-0')
    expect(group).not.toHaveClass('border-l-2')
  })
})
