# Executive Arena

[Local Setup](#local-setup) · [Environment](#environment) · [MCP Research](#mcp-research) · [Portrait Backfill](#portrait-backfill) · [Authentication Setup](#authentication-setup) · [Coolify Deployment](#coolify-deployment) · [AGENTS.md][agents]

Executive Arena is a private, single-owner experiment that ranks active US-listed public companies through repeated choices between their leadership slates. A frozen, cited executive dataset feeds pair selection and a Bradley–Terry leaderboard, managed through the web app and a hosted MCP server.

## Local Setup

Requirements: Node.js 26, pnpm 12.26.0, and PostgreSQL.

```sh
pnpm install --frozen-lockfile
cp .env.example .env
pnpm db:migrate
pnpm dev
```

Build and run the production server with `pnpm build` followed by `pnpm start`.

## Environment

| Variable             | Required | Description                                                                                     |
| -------------------- | -------- | ----------------------------------------------------------------------------------------------- |
| `DATABASE_URL`       | Yes      | PostgreSQL connection URL                                                                       |
| `ORIGIN`             | Yes      | Public origin with scheme and no path (needed at build time and runtime for CSRF checks)        |
| `OIDC_ISSUER`        | Yes      | Pocket ID / OIDC provider issuer URL                                                            |
| `OIDC_CLIENT_ID`     | Yes      | Confidential OIDC client identifier                                                             |
| `OIDC_CLIENT_SECRET` | Yes      | Confidential OIDC client secret                                                                 |
| `BETTER_AUTH_SECRET` | Yes      | Session and OAuth key secret, at least 32 random characters (`openssl rand -base64 32`)         |
| `MASSIVE_API_KEY`    | For sync | Massive API key used by `sync_massive_universe`                                                 |
| `BODY_SIZE_LIMIT`    | No       | `adapter-node` request-limit override (`pnpm start` defaults to `25M`; app accepts up to 20 MB) |

## MCP Research

The app exposes a stateless Streamable HTTP MCP server at `https://<your-domain>/mcp` using OAuth 2.1 (Pocket ID consent). The authenticated **MCP** page (`/admin/mcp`) shows the URL to add as a remote MCP server in your AI agent and manages **Connected apps**.

### Scopes

| Scope            | Tools                                                                                                                                               |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `research:read`  | `get_cohort_status`, `list_companies`, `get_company_profile`, `get_company_profiles`, `validate_portrait_candidate`, `validate_portrait_candidates` |
| `research:write` | `claim_companies`, `renew_company_claim`, `release_company_claim`, `publish_executive_profile`, `publish_executive_profiles`                        |
| `cohort:manage`  | `sync_massive_universe`, `exclude_companies`, `freeze_cohort`                                                                                       |

### Research Workflow

1. Call `sync_massive_universe` (omit `asOf` for the current UTC date) to checkpoint and atomically import the Massive snapshot.
2. If it returns `needs_alias_review`, map share-class tickers for the same issuer to a stable `alias:issuer-name` via `reviewedAliases` and re-run.
3. Call `claim_companies` for up to 10 unclaimed not-ready companies with 45-minute claim tokens (extend with `renew_company_claim`, drop with `release_company_claim`), or inspect directly with `list_companies` and `get_company_profile` / `get_company_profiles`.
4. Validate direct image URLs with `validate_portrait_candidate` / `validate_portrait_candidates`, then submit sourced profiles with `publish_executive_profile` / `publish_executive_profiles` (up to 25 per batch, passing matching `claimToken` values).
5. Use `exclude_companies` (up to 25 per atomic batch) for verified blank-check/non-operating shells, uncompletable profiles, or overlapping executive coverage.
6. Check `get_cohort_status` and call `freeze_cohort` once universe sync has finished and every included company is ready.

Key constraints:

- **Profiles (schema version 4):** each executive needs a current top-executive role, a 50–100 word summary, and at least one shared HTTP(S) source; facts and portrait provenance are optional.
- **Portraits:** `image_url` must be a direct downloadable HTTPS image asset (JPEG, PNG, WebP, AVIF/HEIF, GIF, or TIFF; at least 100px per side and 15,000 pixels total; no duplicates). Invalid portraits are discarded without blocking a valid text profile, leaving the company out of comparisons until all active leaders have portraits.
- **Claims & exclusions:** active claims block other MCP publishers until they expire, are released, or are consumed by publication/exclusion; manual exclusions preserve research and can be reversed in company admin.

## Portrait Backfill

The authenticated **Portraits** page (`/admin/portrait-backfill`) supports assisted manual backfill one company at a time:

- **Queues:** **No images** targets executives without portraits, **Fewer than 3** targets open portrait slots, and **Skipped** holds deferred companies.
- **Upload:** open the generated Google Images search link and paste copied results or drop/select local files (up to 3 portraits per executive, 20 MB batch limit, normalized to metadata-free WebP).
- **Exclusion:** when any active leader has no portrait, **Exclude & show next** records a reversible **Executive profile incomplete** exclusion while preserving existing research.

## Authentication Setup

Browser sign-in uses Better Auth's generic OAuth provider against Pocket ID with a confidential Authorization Code + PKCE S256 client; the provider's access policy is the sole admission control. Sessions expire after 24 hours of inactivity and 7 days maximum, and signing out ends the Pocket ID session.

| Setting             | Value                          |
| ------------------- | ------------------------------ |
| Public Client       | Off                            |
| Callback URL        | `/api/auth/callback/pocket-id` |
| Logout Callback URL | `/auth/logged-out`             |
| Scopes              | `openid`, `email`, `profile`   |

Requires `ORIGIN`, `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, and `BETTER_AUTH_SECRET` (see [Environment](#environment)); startup fails if Pocket ID discovery fails.

## Coolify Deployment

- **Build Pack:** Railpack (installs the `packageManager` pnpm version and runs `start`; no `railpack.json` needed).
- **Base Directory:** `/` (do not enable static-site mode or set a Publish Directory).
- **Migrations:** no pre- or post-deployment command required; the server applies checked-in Drizzle migrations on startup.
- **Environment variables:** set `DATABASE_URL`, `ORIGIN` (available at both build time and runtime), `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `BETTER_AUTH_SECRET`, `MASSIVE_API_KEY` (secret), and optionally `BODY_SIZE_LIMIT`.
- **MCP clients:** authorize through OAuth in the browser; no MCP credential is configured in Coolify.

[agents]: AGENTS.md
