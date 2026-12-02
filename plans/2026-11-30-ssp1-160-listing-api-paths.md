# SSP1-160: Listings missing on a student's profile (move listing endpoints under `/api`)

Branch: `SSP1-160-does-not-show-listing-in-student-profile-view` (from `develop` @ `a75c517`).
Scope: **Both** (backend + frontend), approved by the user on 2026-11-30.

## Root cause (verified on the live site, 2026-11-30)

The deployed site `https://handoff-t3ng.onrender.com` is built with `VITE_API_URL` set to its own address. Render
rewrite rules forward `/api/*` and `/auth/*` to the API (`https://handoff-api-15ze.onrender.com`). Nothing forwards
`/listings…`, so the static-site catch-all rewrites it to `index.html`:

| Path on the site            | Result                               |
|-----------------------------|--------------------------------------|
| `/api/profiles/students/1`  | 401 JSON from the API (forwarded)    |
| `/api/listings`             | 401 JSON from the API (forwarded)    |
| `/listings`                 | 200 `index.html` (not forwarded)     |
| `/listings/1`               | 200 `index.html` (not forwarded)     |
| `/listings/categories`      | 200 `index.html` (not forwarded)     |
| `/listings/images`          | 200 `index.html` (not forwarded)     |

`StudentProfilePage` → `MyListings` loads `GET /listings`, gets HTML instead of JSON and shows "Could not load
listings." The profile card works because `/api/profiles/students/{id}` is forwarded. The same cause breaks every
other `/listings…` call on the live site.

A rewrite rule for `/listings/*` is not an option: `/listings/:id` is also a React page, so a page refresh would get
JSON. The fix is to give every listing endpoint a path under `/api`, which no page uses.

## Path changes (old → new)

| Method | Old path                        | New path                            | Controller                |
|--------|---------------------------------|-------------------------------------|---------------------------|
| GET    | `/listings`                     | `/api/listings/feed`                | `ListingController`       |
| GET    | `/listings/{id}`                | `/api/listings/{id}`                | `ListingController`       |
| GET    | `/listings/categories`          | `/api/listings/categories`          | `ListingController`       |
| POST   | `/listings`                     | `/api/listings`                     | `ListingController`       |
| PUT    | `/listings/{id}`                | `/api/listings/{id}`                | `ListingController`       |
| PATCH  | `/listings/{id}/status`         | `/api/listings/{id}/status`         | `ListingController`       |
| DELETE | `/listings/{id}`                | `/api/listings/{id}`                | `ListingController`       |
| POST   | `/listings/images`              | `/api/listings/images`              | `ListingImageController`  |
| POST   | `/listings/{id}/reports`        | `/api/listings/{id}/reports`        | `ReportController`        |
| POST   | `/listings/{id}/conversation`   | `/api/listings/{id}/conversation`   | `ConversationController`  |

- `GET /api/listings` (paginated browse, `ListingBrowseController`) is unchanged. The old list `GET /listings` cannot
  take that path, so it becomes `GET /api/listings/feed`, with the same behaviour and response (a plain array).
- `POST /api/listings` does not clash with the browse `GET /api/listings` (different method).
- Old paths are removed, not kept as aliases: the frontend and backend deploy together from `main`, and nothing else
  calls them.
- Request/response bodies, status codes and error messages do not change.
- Frontend **page** routes (`/listings/:id`, `/feed`, `/students/:id`, …) do not change.

## Steps (in order)

### Backend (`backend/`)

1. `controller/ListingController.java`: `@RequestMapping("/api/listings")`; change the feed `@GetMapping` to
   `@GetMapping("/feed")`. Leave the other method mappings as they are (they are relative).
2. `controller/ListingImageController.java`: `@RequestMapping("/api/listings/images")`.
3. `controller/ReportController.java`: `@RequestMapping("/api/listings")`.
4. `controller/ConversationController.java`: `@PostMapping("/api/listings/{id}/conversation")`.
5. Update Javadoc/comments that name the old paths, e.g. `dto/UpdateListingStatusRequest.java`
   (`PATCH /api/listings/{id}/status`). `grep -rn '/listings' backend/src/main` must show only `/api/listings…`.
6. Update test request paths to the new ones (no assertion changes besides paths):
   `ListingControllerTest`, `ListingDomainScopingTest`, `ListingImageControllerTest`, `ReportControllerTest`,
   `ConversationControllerTest`, and any `"/listings` path in `AdminControllerTest`. Feed calls
   (`get("/listings")`) become `get("/api/listings/feed")`.
7. New test `controller/ApiPathPrefixTest.java` (`@SpringBootTest`, same setup style as the other controller tests):
   - reads every handler from `RequestMappingHandlerMapping` and asserts every path starts with `/api/` or
     `/auth/`, except the legacy `/students/**` routes (documented known gap). This is the regression guard for the
     root cause: any new endpoint outside `/api` fails the build.
   - asserts the old paths are gone: `GET /listings` and `GET /listings/1` (with a valid session cookie) return 404.

### Frontend (`frontend/`)

8. `src/services/listingService.ts`: `getListings` → `/api/listings/feed`; `getListing`, `updateListing`,
   `deleteListing` → `/api/listings/${id}`; `getCategories` → `/api/listings/categories`; `createListing` →
   `/api/listings`; status → `/api/listings/${id}/status`; `uploadListingImage` → `/api/listings/images`.
9. `src/services/reportService.ts` → `/api/listings/${listingId}/reports`.
10. `src/services/conversationService.ts` → `/api/listings/${listingId}/conversation`.
11. Tests: update the path regexes in `listingService.test.ts` and `reportService.test.ts`; add assertions in
    `listingService.test.ts` that `getListings` requests a path ending `/api/listings/feed` and `getListing(5)` one
    ending `/api/listings/5`; add (or update) a `conversationService` test for the conversation path. Leave
    `httpClient.test.ts` alone (it uses `/listings` only as an arbitrary path) and leave page-route strings such as
    `'/listings/1'` in page/card tests alone.
12. Update the comment at the top of `src/components/MyListings.tsx` only if it names an API path.

### Docs

13. `docs/feature-handoff.md`: add a "Handoff Note: SSP1-160 Listing Endpoints Moved Under /api (Backend + Frontend)"
    at the top: the cause, the path table above, that bodies/statuses are unchanged, the `/api/*` + `/auth/*` rule
    for all future endpoints, and the known gap (legacy `/students` routes still outside `/api`). Do not edit older
    notes.

Out of scope: Render settings, `render.yaml`, the legacy `/students` controller, any behaviour change.

## Success criteria and how each is tested

Backend commands use the bundled JDK (VS Code Java extension):
`export JAVA_HOME="/c/Users/Khoa Le/.vscode/extensions/redhat.java-1.58.0-win32-x64/jre/25.0.4.1-win32-x86_64"`

| # | Criterion | Command | Passing output |
|---|-----------|---------|----------------|
| 1 | Backend builds, all tests pass, coverage ≥ 75% (same command as CI) | `cd backend && ./mvnw -B verify -Dformatter.skip=true` | `Tests run: N, Failures: 0, Errors: 0` with N ≥ 655 (baseline) + new tests, `All coverage checks have been met.`, `BUILD SUCCESS` |
| 2 | Every endpoint except `/auth/**` and legacy `/students/**` is under `/api/`; old listing paths return 404 | `./mvnw -B test -Dformatter.skip=true -Dtest=ApiPathPrefixTest` | all pass; temporarily changing `ListingController` back to `/listings` makes it fail (checked once during verify) |
| 3 | Listing endpoints answer at the new paths with unchanged bodies and errors | covered by the updated `ListingControllerTest`, `ListingDomainScopingTest`, `ListingImageControllerTest`, `ReportControllerTest`, `ConversationControllerTest` in #1 | 0 failures |
| 4 | No backend source or frontend service calls a bare `/listings` API path | `grep -rn "\"/listings\|'/listings\|\`/listings" backend/src/main frontend/src/services --include=*.java --include=*.ts \| grep -v test` | no output |
| 5 | Frontend tests pass | `cd frontend && npx vitest run` | `Tests` all passed, ≥ 426 (baseline) |
| 6 | Frontend type-checks, lints and is formatted | `cd frontend && npx tsc -b && npx oxlint && npx prettier --check .` | no errors |
| 7 | A production build sends listing calls under `/api` | `cd frontend && VITE_API_URL=https://example.test npx vite build && grep -o "/api/listings[a-z/]*" dist/assets/*.js \| sort -u` and `grep -c '"/listings' dist/assets/*.js` | `/api/listings/feed`, `/api/listings/categories`, `/api/listings/images` appear; no bare `"/listings"` request string |
| 8 | Handoff note added | read `docs/feature-handoff.md` | SSP1-160 note at the top with the path table |
| 9 | Live site works after merge to `main` and deploy (done by the user/after shipping, not on this branch) | on `handoff-t3ng.onrender.com`, log in, `@`-search a student with listings | their listings show; listing detail, post, edit, status, report and Message seller work |

Criterion 9 can only be checked once this is merged and deployed; it is reported as pending, not passed.
