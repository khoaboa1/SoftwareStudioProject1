import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Plus } from '@phosphor-icons/react'
import { Logo } from './Logo'
import { MessagesMenu } from './MessagesMenu'
import { composeListingHref } from '../lib/browseParams'
import { useAuth } from '../lib/auth-context'
import { createAuthFacade } from '../services/authFacade'
import { isAdmin } from '../lib/roles'
import { useAsyncResource } from '../lib/useAsyncResource'
import { getOpenReports } from '../services/adminService'
import { CountBadge } from './ui/CountBadge'

function navLinkClass({ isActive }: { isActive: boolean }) {
  return `whitespace-nowrap text-sm font-medium ${isActive ? 'text-accent-700' : 'text-zinc-600 hover:text-zinc-900'}`
}

type AppHeaderProps = {
  /**
   * Live open-report count from a page that already loads reports (the admin page). When omitted, an admin's
   * header loads the count itself; `null` means "still loading, don't fetch".
   */
  openReportCount?: number | null
}

export function AppHeader({ openReportCount }: AppHeaderProps = {}) {
  const navigate = useNavigate()
  const location = useLocation()
  const { student, setStudent } = useAuth()
  const admin = isAdmin(student)
  const ownCount = useAsyncResource(getOpenReports, [], {
    enabled: admin && openReportCount === undefined,
  })
  const reportCount =
    openReportCount !== undefined
      ? openReportCount
      : ownCount.state.status === 'ready'
        ? ownCount.state.data.length
        : null
  const auth = createAuthFacade(setStudent)

  async function handleLogout() {
    await auth.signOut()
    navigate('/login')
  }

  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 lg:flex-nowrap lg:py-4">
        <div className="flex shrink-0 items-center gap-2">
          <Logo className="h-8 w-8" />
          <span className="hidden text-lg font-semibold text-zinc-900 sm:inline">
            Handoff
          </span>
        </div>
        <nav
          aria-label="Main"
          className="order-last flex w-full items-center gap-5 lg:order-none lg:w-auto lg:gap-4"
        >
          <NavLink to="/feed" className={navLinkClass}>
            Marketplace
          </NavLink>
          <NavLink to="/profile" className={navLinkClass}>
            My profile
          </NavLink>
          {admin && (
            <NavLink to="/admin" className={navLinkClass}>
              Admin
              <CountBadge count={reportCount} noun="open reports" />
            </NavLink>
          )}
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
          <Link
            to={composeListingHref(location.pathname, location.search)}
            replace={location.pathname === '/feed'}
            aria-label="Post a listing"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-accent-700 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500"
          >
            <Plus aria-hidden="true" weight="bold" className="h-4 w-4" />
            <span>
              Post<span className="sr-only sm:not-sr-only"> a listing</span>
            </span>
          </Link>
          <MessagesMenu />
          <span
            title={student?.studentName}
            className="hidden min-w-0 max-w-48 truncate text-sm text-zinc-600 lg:block"
          >
            Logged in as {student?.studentName}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="shrink-0 whitespace-nowrap rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500 sm:px-4"
          >
            Log out
          </button>
        </div>
      </div>
    </header>
  )
}
