# Task 01: Finalize Auth Proxy Fallback and Signup/Forgot Error Copy

- **Wave**: 1
- **Depends On**: None
- **Status**: Todo

## Objective

Consolidate the existing local Service Binding `503 text/plain` fallback, `503` classification, and neutral/signup error copy fixes on a clean feature branch, and align `apps/web/src/routes/signup.tsx` and `apps/web/src/routes/forgot-password.tsx`.

## Context & Constraints

- Uncommitted local edits already exist in `apps/web/src/lib/{api,auth-client,login}*.ts` from the `/signup` bug investigation; move them onto a feature branch branched from `staging` and align route components.
- Ensure genuine JSON `503` responses from `apps/api` pass through unchanged without triggering the local HTTP fallback.

## Owned Files

Only create or modify files listed here to keep parallel execution conflict-free:

- `apps/web/src/lib/api.ts`
- `apps/web/src/lib/auth-client.ts`
- `apps/web/src/lib/login.ts`
- `apps/web/src/routes/signup.tsx`
- `apps/web/src/routes/forgot-password.tsx`
- `apps/web/src/lib/api.proxy.test.ts`
- `apps/web/src/lib/auth-client.test.ts`
- `apps/web/src/lib/login.test.ts`

## Implementation Steps

1. Review and finalize `isMissingLocalServiceBindingResponse()` in `apps/web/src/lib/api.ts` so `503 text/plain` (`Worker "..." not found.`) falls back to `API_ORIGIN` / `http://localhost:3761`.
2. Review and finalize `authErrorKind()`, `signUp()`, and `requestPasswordReset()` in `apps/web/src/lib/auth-client.ts` so non-JSON `503` maps to `'network'` and JSON `{ code: 'config' }` maps to `'config'`.
3. Update `apps/web/src/routes/signup.tsx` and `apps/web/src/routes/forgot-password.tsx` to use context-appropriate fallback copy from `apps/web/src/lib/login.ts` (`authFlowCopy.signupFailed` / forgot fallback) instead of `loginCopy.unknown`.
4. Verify unit tests in `api.proxy.test.ts`, `auth-client.test.ts`, and `login.test.ts`.

## Acceptance Criteria

- [ ] `fetchApiUpstream()` falls back to local API origin only on Miniflare `503 text/plain` stub errors.
- [ ] `/signup` and `/forgot-password` never display login-specific copy (`"Tidak bisa masuk. Coba lagi."`) on failures.
- [ ] All targeted unit tests and web typechecks pass.

## Verification

```bash
bun run test apps/web/src/lib/api.proxy.test.ts apps/web/src/lib/auth-client.test.ts apps/web/src/lib/login.test.ts && bun run --filter '@babehwash-laundry-beta/web' typecheck
```
