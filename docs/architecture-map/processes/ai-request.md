---
type: process
status: verified
verified-at: 2026-12-09
source-revision: 92b732fbdcd6c4cd2630b5055ac5e1ec12f28c1d
---
# Authorised AI request — live inference boundary

## Input
An authenticated tutor operation with bounded, validated request data. Offline study is a separate path.

## Movement
1. The [host workspace](../../../src/routes/index.tsx#L40) owns the current tutor frame and per-user cooldown/daily-cap guard.
2. The [server function](../../../src/lib/exam-tutor.functions.ts#L365) applies Supabase authentication and input validation.
3. The [allowlist, daily cap and private key checks](../../../src/lib/exam-tutor.functions.ts#L369) run on the server.
4. Only then can the [gateway request](../../../src/lib/exam-tutor.functions.ts#L390) perform live inference. The browser must not receive server credentials.

## Output
An authorised validated result or an explicit failure. Live inference is not guaranteed merely because a local mock passes.

## Check
Security and gateway boundary tests plus build asset credential scanning; real authenticated hosted AI remains separately unverified.

## If you change this
- **Hits:** server authentication, allowlist, prompt/response validation, gateway error/cooldown handling and host bridge.
- **Does not hit:** offline [frozen submissions](../objects/frozen-submission.md) or the existing local MCQ grading path.
