# Refactoring Log

Entries for User Story 1 — Refactor Toward Clean Code. Each entry records the smell, the refactoring mechanic, before/after code, and the commit that applied it.

---

## SSP1-95 — Extract duplicated PIN verification step from Login and Signup pages

**Commit:** [`4d7191a`](https://github.com/khoaboa1/SoftwareStudioProject1/commit/4d7191a2c8da78f208393d88babd21b502f28ebf)

### Code smell

**Duplicated Code**, which leads to **Shotgun Surgery**.

`LoginPage.tsx` and `SignupPage.tsx` each had a near-identical copy of the 6-digit PIN verification step, about 100 lines per file. The copied parts were:
- the `pin` and `resendStatus` state
- the 6-digit validation
- `handleResendPin` and its 4-second reset timer
- the digit-stripping PIN field
- the "Didn't receive it? / Resend PIN" row

| Duplicated piece | `LoginPage.tsx` (before) | `SignupPage.tsx` (before) |
|---|---|---|
| PIN validation + verify submit | lines 64–87 | lines 64–89 |
| `handleResendPin` | lines 89–102 | lines 91–104 |
| PIN form JSX (alerts, field, button, resend row) | lines 127–163 | lines 147–183 |

Changing the PIN length, the resend behavior or any of the copy meant editing both files and keeping them in sync by hand. The copies had already started to drift:
- The helper text and error fallbacks were worded differently.
- Login verified through `authFacade`, while Signup called `verifyPin` directly.
- `SignupPage` had no tests, so its copy was unprotected.

### Mechanic

**Extract Component.** The shared step now lives in `frontend/src/components/PinVerificationStep.tsx`. It owns all PIN, resend, loading and error state. Each page passes in only what really differs:
- the copy: `title`, `subtitle`, `helperText`, `submitLabel` and `verifyErrorFallback`
- its `footer`
- an `onVerify(pin)` callback for what happens on success. Login signs in through `authFacade` and navigates to `/feed`. Signup verifies the device and shows the completion card.

### Before

This block appeared in **both** pages. The Signup copy is shown here; the Login copy differs only in the strings and in what happens after `verifyPin`.

```tsx
const [pin, setPin] = useState('')
const [resendStatus, setResendStatus] = useState<'idle' | 'sending' | 'sent'>('idle')

async function handleVerifyPin(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()

  if (!pin.trim() || pin.trim().length !== 6) {
    setErrors({ pin: 'Enter the 6-digit PIN' })
    return
  }

  setStatus('submitting')
  setServerError(null)

  try {
    await verifyPin({ email, pin: pin.trim(), deviceId: getOrCreateDeviceId() })
    setStatus('idle')
    setStep('complete')
  } catch (error) {
    setServerError(
      error instanceof ApiError ? error.message : 'Failed to verify PIN. Please try again.',
    )
    setStatus('error')
  }
}

async function handleResendPin() {
  setResendStatus('sending')
  setServerError(null)
  try {
    await resendPin({ email })
    setResendStatus('sent')
    setTimeout(() => setResendStatus('idle'), 4000)
  } catch (error) {
    setServerError(error instanceof ApiError ? error.message : 'Failed to resend PIN.')
    setResendStatus('idle')
  }
}

// ...and ~40 lines of identical JSX: error/success alerts, the PIN TextField
// with digit stripping, the submit Button, and the "Resend PIN" row.
```

### After

Each page now renders the step with only its own differences (`SignupPage.tsx`):

```tsx
if (step === 'verify_pin') {
  return (
    <PinVerificationStep
      email={email}
      title="Verify your school email"
      subtitle={`We generated a 6-digit PIN for ${email}`}
      helperText="Check your university email (or the backend console during dev/demo)"
      submitLabel="Verify PIN & Activate Account"
      verifyErrorFallback="Failed to verify PIN. Please try again."
      onVerify={async (pin) => {
        await verifyPin({ email, pin, deviceId: getOrCreateDeviceId() })
        setStatus('idle')
        setStep('complete')
      }}
      footer={/* "Entered the wrong email? Start over" */}
    />
  )
}
```

The validation, resend and form markup exist once, in `PinVerificationStep`:

```tsx
async function handleVerifyPin(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()

  if (!pin.trim() || pin.trim().length !== 6) {
    setPinError('Enter the 6-digit PIN')
    return
  }

  setStatus('submitting')
  setServerError(null)

  try {
    await onVerify(pin.trim())
  } catch (error) {
    setServerError(error instanceof ApiError ? error.message : verifyErrorFallback)
    setStatus('error')
  }
}
```

**Result:**
- `LoginPage.tsx` went from 214 to 142 lines and `SignupPage.tsx` from 255 to 182.
- The PIN logic went from 2 copies to 1.
- Every string a user sees is unchanged.

### Behavior preserved: how it was verified

1. **Characterization tests first.**
   - New `SignupPage.test.tsx` (9 tests): PIN step entry, short-PIN validation, digit stripping, verify success, API and fallback errors, resend success and error, Start over.
   - 4 new `LoginPage.test.tsx` tests: short-PIN validation, resend, fallback error, Back to login clears the password.
   - All 17 page tests passed against the **original** pages and pass unchanged against the refactored pages.
2. **Boundary tests.** `PinVerificationStep.test.tsx` (6 tests) covers:
   - rendering the copy it is given
   - validation
   - passing a trimmed PIN, with a loading state while pending
   - ApiError and fallback messages
   - resend, with the `Sending...` state while pending
3. **Full suite.**
   - Tests: 174/174 pass, up from 155.
   - `oxlint`: unchanged, one existing warning.
   - `tsc -b`: clean.
4. **In the browser, against the real Spring Boot backend and Postgres.** PINs were read from the backend console log. These flows were checked:
   - signup → PIN validation → resend (new PIN issued) → wrong PIN ("Incorrect verification PIN") → correct PIN → "Account Verified!"
   - login with an unverified account → PIN step showing the backend's prompt → Back to login (password cleared) → log in again → verify → `/feed`, which redirects to profile setup because the account has no profile

**One accepted difference:** the step is now its own component, so it starts fresh each time it is shown. If you leave the PIN step ("Back to login" / "Start over") and return, the PIN field is empty and no earlier resend or error message remains. Before, the old PIN was still in the field. No existing test or requirement relied on the old behavior.

**Left as-is on purpose, to keep this a pure refactor:**
- the resend timer is still not cleared when the step unmounts
- Signup still calls `verifyPin` directly rather than going through `authFacade`

Both are now one-place fixes for a follow-up.

---

## SSP1-98 — Extract shared university email validation policy

- **Date:** 2026-10-26
- **Code smell:** `AuthService` and `VerificationService` each owned the same university email regex. Four validation checks repeated its null handling and matching logic.
- **Mechanic:** Extract Class/Policy. Move the regex and null check into a stateless Spring `UniversityEmailValidator` component, constructor-inject it into both services, and delegate all four checks to `isValid(String email)`.
- **Implementation commit:** [5cf1836 — extract shared university email validation policy](https://github.com/khoaboa1/SoftwareStudioProject1/commit/5cf183670b55e98124f9b26b9a721c81ab78440c)

### Before

Both services declared this policy independently:

```java
private static final Pattern EDU_EMAIL_PATTERN =
    Pattern.compile("^[^\\s@]+@[^\\s@]+\\.edu$", Pattern.CASE_INSENSITIVE);
```

For example, signup checked the pattern directly:

```java
if (email == null || !EDU_EMAIL_PATTERN.matcher(email).matches()) {
  throw new InvalidSignupException("Use a valid .edu school email");
}
```

### After

One component owns the rule:

```java
@Component
public class UniversityEmailValidator {
  private static final Pattern EDU_EMAIL_PATTERN =
      Pattern.compile("^[^\\s@]+@[^\\s@]+\\.edu$", Pattern.CASE_INSENSITIVE);

  public boolean isValid(String email) {
    return email != null && EDU_EMAIL_PATTERN.matcher(email).matches();
  }
}
```

Services delegate validation while retaining their existing exceptions and messages:

```java
if (!universityEmailValidator.isValid(email)) {
  throw new InvalidSignupException("Use a valid .edu school email");
}
```

### Compatibility

- Signup, PIN verification, PIN resend, and direct PIN generation use the shared policy. Each retains its original exception type, message, and validation order.
- The exact case-insensitive regex is preserved. Input is neither trimmed nor normalized; uppercase domains, subdomains, plus addressing, and previously accepted permissive forms retain their behavior.
- Repository lookups, PIN expiry, email-sender fallback, and sessions retain their existing behavior. HTTP endpoints, response shapes/statuses, and the database schema are unchanged; no frontend integration changes are needed.
- All existing test files and test cases are retained. Only the four constructor calls in `VerificationServicePinDispatchTest` were updated to pass the validator as the third argument.

### Verification

Executed under Temurin JDK 21.0.13:

- **New coverage:** 170 test invocations across `UniversityEmailValidatorTest`, `AuthServiceEmailValidationTest`, `VerificationServiceEmailValidationTest`, and `AuthEmailValidationControllerTest`. Shared cases cover accepted and rejected forms through the policy and every flow. Tests also check exact errors, validation order, rejection before repository/sender interactions, PIN state, success responses, and session creation.
- **Focused run:** 187 tests passed, including the existing authentication, verification, and sender-dispatch tests.
- **Full backend suite:** 315 tests across 24 classes passed; zero failures, errors, or skips.
- **Whitespace check:** `git diff --check` passed.

From `backend/`, with `JAVA_HOME` pointing to JDK 21:

```bash
./mvnw -q -Dtest=UniversityEmailValidatorTest,AuthServiceEmailValidationTest,VerificationServiceEmailValidationTest,AuthEmailValidationControllerTest,VerificationServicePinDispatchTest,AuthControllerTest,VerificationServiceTest test
./mvnw -q test
```

## SSP1-96 — Consolidate repeated async request state and error mapping

**Commits:**
- [`5dfdf0e`](https://github.com/khoaboa1/SoftwareStudioProject1/commit/5dfdf0e7e55b5b0852b7b4be65c9dce31a016708) migrates the four views onto the hook. This is the main refactoring commit.
- [`d248121`](https://github.com/khoaboa1/SoftwareStudioProject1/commit/d2481218d668030b499fbbe8c8e06c3bb23b40b8) adds the `useAsyncResource` hook.
- [`24630d1`](https://github.com/khoaboa1/SoftwareStudioProject1/commit/24630d1ebe8a4049830b17a4a0ecad4d97b9cc05) extracts `getErrorMessage` / `hasApiStatus`.

### Code smell

**Duplicated Code.** Four views that load data on mount each hand-rolled the same request lifecycle:
- a local `'loading' | 'error' | 'ready'` state union
- `setState` calls for each transition
- a `let cancelled = false` guard against responses arriving after unmount or after a newer request

| View (before, `develop` @ `0a8c11b`) | State union | Lifecycle effect |
|---|---|---|
| `components/MyListings.tsx` | lines 10–13 | lines 21–42 |
| `pages/ListingDetailPage.tsx` | lines 10–14 | lines 20–39 |
| `pages/ProfilePage.tsx` | lines 11–14 | lines 19, 42–60 |
| `pages/FeedPage.tsx` | lines 40–43 | lines 50–51, 75–94 |

The API-error-to-message check `error instanceof ApiError ? error.message : '<fallback>'` was copied **11 times across 8 files**:
- the four views above
- `LoginPage`, `SignupPage` and `ProfileSetupPage`
- `PinVerificationStep`

`ApiError` was also imported from three different modules.

### Mechanic

**Extract Function** came first: `frontend/src/lib/apiError.ts`.
- `getErrorMessage(error, fallback)` replaces all 11 copies, with every fallback string unchanged.
- `hasApiStatus(error, status)` replaces the 404/401 status checks in the pages and in `getMyProfileOrNull` / `getCurrentStudent`.

**Extract Hook** came next: `frontend/src/lib/useAsyncResource.ts`. It owns:
- the loading → ready/error transitions
- ignoring stale and post-unmount responses
- `reload()`
- `setData()` for local updates

Page-specific rules stay in the pages:
- **ListingDetailPage** passes `enabled: validId`, so an invalid id never calls the API. At render time it maps a 404 to "Listing not found".
- **ProfilePage** passes its existing `redirectOnAuthError` as `onError`. It returns `true` after navigating to `/login` (401) or `/profile-setup` (404), which leaves the state as loading.
- **FeedPage** passes an `onSuccess` that jumps to the last page when the requested page is out of range, again leaving the state as loading so the empty state never flashes. Retry and post-delete refresh call `reload()` instead of bumping a local `reloadToken`.
- **MyListings** keeps its seller filter inside `load`.

The hook stores the raw error, and each view picks its own fallback message at render time.

### Before

`MyListings.tsx`. The other three views repeated this shape, with their own state union and fallback:

```tsx
type ListingsState =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'ready'; listings: Listing[] }

const [state, setState] = useState<ListingsState>({ status: 'loading' })

useEffect(() => {
  let cancelled = false
  getListings()
    .then((listings) => {
      if (!cancelled) {
        setState({ status: 'ready', listings: listings.filter((listing) => listing.sellerId === sellerId) })
      }
    })
    .catch((error: unknown) => {
      if (!cancelled) {
        setState({
          status: 'error',
          error: error instanceof ApiError ? error.message : 'Could not load your listings.',
        })
      }
    })
  return () => {
    cancelled = true
  }
}, [sellerId])
```

### After

```tsx
const { state } = useAsyncResource(
  () => getListings().then((listings) => listings.filter((listing) => listing.sellerId === sellerId)),
  [sellerId],
)
// render: getErrorMessage(state.error, 'Could not load your listings.')
```

The shared hook signature is:

```ts
export function useAsyncResource<T>(
  load: () => Promise<T>,
  deps: DependencyList,
  options?: {
    enabled?: boolean
    onSuccess?: (data: T) => boolean | void   // true = handled (e.g. navigated); stay loading
    onError?: (error: unknown) => boolean | void
  },
): { state: AsyncState<T>; reload: () => void; setData: (data: T) => void }
```

The 4 views lost 141 lines and gained 56.

### Behavior preserved: how it was verified

1. **Existing tests unchanged.** No existing test file was edited; `git diff develop -- 'frontend/src/**/*.test.*'` lists only the two new test files. Every existing test passes against the refactored views, including:
   - the profile 401/404 redirects
   - the detail page's 404 and "invalid id without calling the API" cases
   - the feed's out-of-range jump, Retry, and reload after delete
   - MyListings' API and fallback errors
2. **New focused tests.**
   - `apiError.test.ts` (4 tests): API message, network-error fallback, non-Error fallback, status matching.
   - `useAsyncResource.test.tsx` (12 tests):
     - success
     - API failure
     - network failure
     - a response after unmount is ignored
     - a response from a superseded request is ignored
     - loading on dependency change
     - `reload`
     - disabled (`enabled: false`)
     - `onSuccess`/`onError` "handled" keeps loading
     - the latest `onError` closure is used
     - `setData`
3. **Full suite.**
   - Tests: 190/190 pass, up from 174.
   - `tsc -b`: clean.
   - `oxlint`: unchanged, one existing warning.
   - `npm run build`: succeeds.
4. **Browser run.** Headless Chromium drove the Vite dev server against the Spring Boot backend running on in-memory H2. All 15 checks passed, with no uncaught page errors:
   - Feed: renders; `?q=` filters; `?page=99` jumps back to the last page.
   - Feed with a failing search API: shows "We couldn't load listings" with Retry, and Retry loads the listings.
   - Listing detail: renders; a missing id (404) and `/listings/abc` both show "Listing not found", and `/listings/abc` makes no API call.
   - Profile: renders with "My listings (3)"; editing the major and saving shows the update.
   - Logged out: `/profile` redirects to `/login`.

**One accepted difference:** if the route id changes while `ListingDetailPage` stays mounted, the page now shows the loading skeleton until the new listing arrives. Before, it kept showing the previous listing. The feed already behaved this way, and no test or requirement relied on the old behavior.

**Out of scope:**
- `auth-context.tsx` keeps its own cancellation guard, because it bootstraps the session rather than loading page data.
- **Remaining smell, left for a follow-up ticket:** form *submit* state is still duplicated. The `'idle' | 'submitting' | 'error'` union and its `submitting → try → error` transitions appear in six places:
  - `LoginPage`
  - `SignupPage`
  - `ProfileSetupPage`
  - the `ProfilePage` save
  - the `FeedPage` listing form
  - `PinVerificationStep`

  These now share `getErrorMessage`, but their state handling is still copied. This ticket covers load-on-mount requests only; a `useSubmitState` hook would be the matching extraction for submits.

---

## SSP1-155 — Coverage threshold as a named property, and structure-aware CI checks

**Commit:** [`a0ba7f6`](https://github.com/khoaboa1/SoftwareStudioProject1/commit/a0ba7f683da49782248e8c7f9eacc4675b443264)

### 1. Replace Magic Number with Symbolic Constant: `coverage.line.minimum`

**Code smell:** **Magic Number.** A coverage gate written as `<minimum>0.75</minimum>` inside the JaCoCo rule hides the project's coverage rule deep in plugin XML, and it can't be changed for a single run.

**Mechanic:** **Replace Magic Number with Symbolic Constant.** The pom's `<properties>` defines `<coverage.line.minimum>0.75</coverage.line.minimum>`, and the rule uses `${coverage.line.minimum}`. The same property lets `check-ci-config.sh` prove the gate works: it runs `-Dcoverage.line.minimum=0.99` and expects "Coverage checks have not been met".

### 2. Extract Function: `has_line` in `check-ci-config.sh`

**Code smell:** **Duplicated Code** and a **weak test**. The first version of the script repeated `grep -q '<text>' $workflow` for every check. It passed even when the coder's edit had dropped the indentation of the `on:` block, which turned `push:` and `pull_request:` into top-level keys and made the workflow invalid.

**Mechanic:** **Extract Function.** `has_line` matches a whole line exactly, including its leading spaces (`grep -qxF`). Every structural check now goes through it, so a key at the wrong depth fails the check.

```bash
# Before: text anywhere in the file
check "the JaCoCo report is uploaded" "grep -q 'name: jacoco-report' $workflow"

# After: the exact line at the exact depth
has_line() {
  grep -qxF -- "$1" "$workflow"
}
check "the JaCoCo report is uploaded" \
  "has_line '      uses: actions/upload-artifact@v4' && has_line '        name: jacoco-report' && has_line '        path: backend/target/site/jacoco/'"
```

**Also tidied:** the coder flattened the script and moved the workflow comments to column 0, so both were re-indented to match the blocks they belong to.

### Verified

- `bash .github/scripts/check-ci-config.sh` passes all 8 structure checks.
- With a 0.99 minimum, the coverage gate fails the build as expected.
- `./mvnw verify -Dformatter.skip=true` passes at the 75% minimum. Backend line coverage on develop is about 92%.

---

## SSP1-159 — PIN limits: state moved onto the student, and the limit arithmetic extracted

**Commit:** [`dc32823`](https://github.com/khoaboa1/SoftwareStudioProject1/commit/dc32823cb9e9d6501f175d447d23283641605fd4)

### 1. Move Field: the failed-attempt counter from memory to `Student`

**Code smell:** **Temporary Field / misplaced state.** `VerificationService` held a `ConcurrentHashMap<String, Integer> failedAttempts` keyed by lower-cased email. The count lived apart from the PIN it described, it reset on every restart, and with more than one backend instance each instance would have kept its own count.

**Mechanic:** **Move Field.** `Student.pinFailedAttempts` (column `pin_failed_attempts`, migration V12) now sits next to `verificationPin` and `verificationPinExpiry`, and is saved with them.

```java
// Before (VerificationService)
private final ConcurrentHashMap<String, Integer> failedAttempts = new ConcurrentHashMap<>();
int attempts = failedAttempts.merge(email.toLowerCase(), 1, Integer::sum);

// After
int attempts = student.getPinFailedAttempts() + 1;
student.setPinFailedAttempts(attempts);
studentRepository.save(student);
```

### 2. Introduce Parameter: inject a `Clock` instead of calling `LocalDateTime.now()`

**Code smell:** **Hidden dependency on the system clock.** Cooldowns and hourly windows can't be tested reliably when the code reads the wall clock directly.

**Mechanic:** **Introduce Parameter / Parameterize Constructor.** A package-private constructor takes `Duration resendCooldown, int maxSendsPerHour, Clock clock`. The `@Autowired` constructor reads the two limits from properties and passes `Clock.systemDefaultZone()`. The existing 3- and 4-argument constructors still work, so no existing test changed. `VerificationServicePinLimitsTest` moves a `MovableClock` forward instead of sleeping.

### 3. Extract Method: `secondsUntil`, and read the clock once in `generateAndSendPin`

**Code smell:** **Duplicated Code.** The cooldown branch and the hourly-cap branch of `sendLimit` both computed `(Duration.between(now, deadline).toMillis() + 999) / 1000`. That round-up is itself a fix the review asked for: with `toSeconds()`, a request a few milliseconds after a PIN was sent reported "59 seconds" and `Retry-After: 59`. `generateAndSendPin` also called `LocalDateTime.now(clock)` twice for one event.

**Mechanic:** **Extract Method** and **Replace Temp with Query, inverted**: the clock is read into one local.

```java
/** Whole seconds from now until the deadline, rounded up so a wait is never reported as shorter than it is. */
private static long secondsUntil(LocalDateTime now, LocalDateTime deadline) {
    return (Duration.between(now, deadline).toMillis() + 999) / 1000;
}
```

### 4. Consolidate the PIN-sending paths behind `sendPinUnlessLimited`

**Code smell:** **Shotgun Surgery waiting to happen.** Sign-up and the three login paths each called `generateAndSendPin` directly. The review found that sign-up therefore bypassed the limits: signing up again with the same unverified email emailed a fresh PIN every time.

**Mechanic:** **Substitute Algorithm** at each call site. `AuthService` now only calls `sendPinUnlessLimited`, which checks `sendLimit` first and keeps the current PIN when a limit applies. `resendPin` reports the same `sendLimit` result as a 429.

### Verified

- `./mvnw verify`: 639 tests, 0 failures. Line coverage is 92.7%, and every changed line is covered.
- New tests:
  - `VerificationServicePinLimitsTest` (10 tests)
  - `PinRequestLimitControllerTest` (3 tests, including sign-up not bypassing the cooldown)
  - `PinLimitMigrationContractTest`
- Existing auth tests still pass. The test profile sets the cooldown to 0 for tests that resend right after sign-up.
- Playwright on the sign-up PIN step with a mocked API passed 5/5:
  - the cooldown message
  - the hourly-cap message
  - "Incorrect verification PIN" for wrong guesses
  - the 5th-guess lockout message
  - no page errors

---

## SSP1-157 — Refactors made while adding @ student search

**Commit:** [`7f43352`](https://github.com/khoaboa1/SoftwareStudioProject1/commit/7f4335280ea46ad2f9269d141dbfb950a850afb1)

The feature was built test-first by a local model (Qwen3-Coder) and the review fixes by Nemotron through OpenCode. These are the refactors made in that change, including the ones the final review asked for.

### 1. Extract Component: `ProfileSuggestionList` out of `SearchBar`

**Code smell:** **Large Class / Long Method.** The first plan put the dropdown markup (loading, error, empty and option states, about 60 lines of JSX) straight into `SearchBar.tsx`, next to its debounce, URL sync and keyboard logic. The unit was too large for the local model's 64k context, and the component would have mixed two jobs: deciding *what* to show and *how* to draw it.

**Mechanic:** **Extract Component.** `frontend/src/components/ProfileSuggestionList.tsx` only renders. It takes `listId`, `status`, `suggestions`, `activeIndex` and `onSelect`. `SearchBar` keeps all state and keyboard handling and renders `<ProfileSuggestionList ... />`.

```tsx
// After, in SearchBar.tsx
{listOpen && (
  <ProfileSuggestionList
    listId={listId}
    status={suggestStatus}
    suggestions={suggestions}
    activeIndex={activeIndex}
    onSelect={select}
  />
)}
```

### 2. Move Function: `suggestionOptionId` to `src/lib/suggestionIds.ts`

**Code smell:** **Misplaced function.** `ProfileSuggestionList.tsx` exported a plain helper next to its component, so oxlint reported `react(only-export-components)`: Fast Refresh can't hot-reload a module that mixes components and other exports. The helper is shared by the list (each option's `id`) and `SearchBar` (the input's `aria-activedescendant`), so it belongs to neither component.

**Mechanic:** **Move Function.**

```ts
// Before: frontend/src/components/ProfileSuggestionList.tsx
export function suggestionOptionId(listId: string, index: number): string {
  return `${listId}-option-${index}`
}

// After: frontend/src/lib/suggestionIds.ts (both components import it)
export function suggestionOptionId(listId: string, index: number): string {
  return `${listId}-option-${index}`
}
```

### 3. Parameterize `MyListings` instead of copying it for other students

**Code smell:** **Duplicated Code (avoided).** The new student profile page needs the same listing grid, loading skeleton and error handling as "My listings". A second component would have copied all of it.

**Mechanic:** **Parameterize Function.** `MyListings` takes an optional `ownerName`. Without it, nothing changes. With it, the heading reads `"{name}'s listings (n)"`, SOLD listings are hidden, and the empty state drops the "Post one in the marketplace" link.

```tsx
// Before
export function MyListings({ sellerId }: { sellerId: number })

// After
export function MyListings({ sellerId, ownerName }: { sellerId: number; ownerName?: string })
```

### 4. Replace the derived query method with one named JPQL query

**Code smell:** **Long method name that encodes the query.** `findBySchoolDomainAndStudent_IdNotAndNameContainingIgnoreCase` could not express "name OR email", and each result's email would have needed a lazy load per row.

**Mechanic:** **Rename Method + Substitute Algorithm.** `ProfileRepository.searchSameSchool(schoolDomain, requesterId, query, pageable)` is an explicit `@Query` that `join fetch`es the student, following the existing `findAdminStudents` query.

### Behavior preserved: how it was verified

- Existing tests were kept. The SSP1-105 test that asserted `schoolDomain` was absent now asserts its value, because the contract changed on purpose.
- Backend `./mvnw verify`: 635 tests, 0 failures. Line coverage is 92.5%, and every new method has 0 missed lines.
- Frontend: Vitest 426/426, `tsc -b` clean, and oxlint shows only the existing `auth-context.tsx` warning. All changed files pass Prettier.
- Playwright against the Vite dev server with a mocked API passed 18/18 checks on desktop and at 390 px:
  - the `@` dropdown;
  - picking a student by mouse and by keyboard;
  - Escape;
  - opening a listing from the profile;
  - the own-id redirect;
  - the not-found case;
  - no page errors.

---

## SSP1-154 — Design patterns documentation (no production code changed)

**Commit:** [`81e13b1`](https://github.com/khoaboa1/SoftwareStudioProject1/commit/81e13b1456b4288ab89102d049557b2d82cf0612)

This ticket only adds documentation: `README.md ## Design patterns` and `scripts/check-readme-patterns.sh`. No Java or TypeScript was refactored.

The review did restore formatting that the coder agent had dropped:
- **README section:** the blank lines between paragraphs, lists and code fences, and the indentation of the JPQL text block in the Repository example.
- **Check script:** its indentation. The section was then compared line by line with the reviewed text.

### Verified

- `bash scripts/check-readme-patterns.sh` passes all 7 checks.
- The check fails as it should on a copy with a renamed file reference and with lost code indentation.
- Playwright on the README as rendered by GitHub's Markdown API passed 5/5:
  - the section heading;
  - four pattern headings;
  - a **Where:** and a **Why:** label for every pattern;
  - code blocks with their indentation;
  - the refactoring log link.

---

## SSP1-151 — Coverage summary generator: extract the shared counter parsing

**Commit:** [`c91a0fe`](https://github.com/khoaboa1/SoftwareStudioProject1/commit/c91a0fee99e573d6f5d60b3e0ffaa60bb3708db1)

### Extract Function: `_counters(element)` in `scripts/coverage_summary.py`

**Code smell:** **Duplicated Code.** `totals()` reads the report-level `<counter>` elements and `package_rows()` reads each package's. Both repeated the same loop: read `covered` and `missed`, then store `(covered, covered + missed)` by counter type. A change to how counters are read, for example how missing attributes are handled, would have needed the same edit in both places.

**Mechanic:** **Extract Function.**

```python
# Before: in totals(), and again inside package_rows()
result = {}
for counter in root.findall("counter"):
    covered = int(counter.get("covered", 0))
    missed = int(counter.get("missed", 0))
    result[counter.get("type")] = (covered, covered + missed)

# After
def _counters(element):
    """Return {counter type: (covered, total)} for the <counter> children of *element*."""
    ...

def totals(path):
    return _counters(ElementTree.parse(path).getroot())

# in package_rows():
counters = _counters(package)
```

**Also fixed in review (behavior, not a refactor):** the generated Markdown had no blank lines between blocks, so GitHub showed both tables as plain text. A test now checks the blank lines, and `main()` and its exit code are tested too.

### Verified

- `python3 -m unittest scripts/test_coverage_summary.py`: 7 tests pass. The file now holds a single `findall("counter")`.
- `bash scripts/coverage-report.sh` regenerates `docs/coverage/README.md` identically, with PASS at 92.4% line coverage.
- Playwright on `docs/coverage/README.md` as rendered by GitHub's Markdown API passed 6/6:
  - the title;
  - the bold PASS verdict;
  - both tables as real `<table>` elements;
  - all five counters;
  - line coverage of at least 70%;
  - the package rows.

---

## SSP1-161 — One way to close the listing form

**Commit:** [`03da325`](https://github.com/khoaboa1/SoftwareStudioProject1/commit/03da32596b232059f8193b874406a85f59abf87a)

### Code smell

**Duplicated Code.** In `frontend/src/pages/FeedPage.tsx` the form was torn down in two places: the Cancel branch of `toggleCreateForm` and the success path of `handleFormSubmit`. The two copies had drifted: the submit copy also reset every field, which is not needed because opening the create form resets them.

### Mechanic

**Extract Function**, as part of splitting `toggleCreateForm` into `openCreateForm` and `closeForm`. Cancel and a successful submit now share `closeForm`.

### Before

```tsx
reload()
setShowForm(false)
setEditingListingId(null)
const defaults = resetFormDefaults()
setItemName(defaults.itemName)
// ...four more field setters
setPhotos([])
setFormStatus('idle')
```

### After

```tsx
reload()
closeForm()
```

**Changed with it (behavior, not a refactor):** closing the form returns focus to the button that opened it, and opening it scrolls to it and focuses Item name.

### Verified

- `npm test`, `tsc -b`, `vite build` and `oxlint` pass, including new tests for reopening after Cancel and returning focus.

---

## SSP1-164 — One way to fetch newer chat messages

**Commit:** [`67479d8`](https://github.com/khoaboa1/SoftwareStudioProject1/commit/67479d8766592bec500e35191b1a2a6a4a822f84)

### Code smell

**Long Function**, which was about to become **Duplicated Code**. In `frontend/src/pages/ConversationPage.tsx` the request for messages newer than the cursor was written inline inside the 5-second poll's `setInterval` callback. Message notifications need the same fetch to run as soon as a new-message event arrives for the open chat, so it would otherwise have been copied a second time.

### Mechanic

**Extract Function.** The poll body moved into a `fetchNewer` callback. The poll and the live-event subscription both call it, so new messages are merged, errors cleared and a 401 sent to `/login` in one place.

### Before

```tsx
const timer = setInterval(() => {
  if (document.visibilityState === 'hidden') return
  getMessages(conversationId, cursorRef.current)
    .then((data) => {
      setMessagesError(null)
      setMessages((prev) => {
        const known = new Set(prev.map((m) => m.id))
        const fresh = data.filter((m) => !known.has(m.id))
        return fresh.length > 0 ? [...prev, ...fresh] : prev
      })
    })
    .catch((error: unknown) => {
      if (hasApiStatus(error, 401)) navigate('/login')
    })
}, POLL_MS)
```

### After

```tsx
const timer = setInterval(() => {
  if (document.visibilityState === 'hidden') return
  fetchNewer()
}, POLL_MS)

// and in the live-event subscription:
const unsubscribe = subscribe((n) => {
  if (n.conversationId === conversationId) fetchNewer()
})
```

**Changed with it (behavior, not a refactor):** `fetchNewer` also marks the chat read when it finds a message it has not seen before.

### Verified

- `./mvnw verify`, `vitest run` (549 tests), `tsc -b` and `oxlint` pass, including new `ConversationPage` tests for the immediate fetch on a live event and for marking the chat read.

---
