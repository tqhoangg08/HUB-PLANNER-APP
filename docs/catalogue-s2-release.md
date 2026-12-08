# S2 · PowerShell runbook

## Catalogue limiter and D1 budget

The candidate uses one per-account 96-request/60-second Workers Rate Limiting
binding for both catalogue aliases, after Better Auth and before the cache or
Public D1. Both aliases and list, facets, details, refresh, and import share
one counter. This admits the measured 88-request import burst plus eight
ordinary operations (list, facets, detail and refresh in each of two tabs).
Previous replay used the 11-course repository fixture. One import made 44 GETs.
Two tabs or a two-page-per-code replay made 88 GETs. This is the candidate's
supported burst envelope. Larger imports and different browser behavior have
not been characterized in production. Namespace 45871915 is dedicated to
this limiter. The earlier candidate used 45871913, which the 2026-12-08 live
inventory found on the Public Preview Worker. Verify that 45871915 is still
unused elsewhere in the live account before requesting the Public release.

The Cloudflare account snapshot on 2026-12-07 at about 16:58 UTC+7 was 2.32M of
5M reads consumed and 32.77k of 100k writes. The remaining 2.68M reads was below
the 3M reserve. This snapshot does not authorize or prohibit a later window.

The synthetic cold averages per catalogue GET from the prior S2 lab were
about 8,221 Public reads for HK1, 10,278 for HK2 CLOSED, and 15,588 for HK2
OPEN. A successful session lookup contributed four Auth reads in that lab,
including on a Public-cache hit. Expiry can add a write. A 96-request window
at the HK2 OPEN cold average would cost about 1.50M combined reads for one
account. This is an illustration using a fixture average, not a worst-case
bound. The limiter is approximate per Cloudflare location and 429 can still
cost Auth reads. A production recovery window requires its own approved
scope and current account read/write headroom.

Before release or any separately approved recovery pilot, reserve 3M reads
and subtract conservative background usage, Analytics lag margin, guards
and smoke budget from the remaining account reads. Estimate admitted cold
Public reads by operation/HK/cache and Auth reads on all session checks.
Check writes separately. Lack of real per-account workload under the block
means the configured limit cannot justify a general WAF reopening.

## Exact validation and approval

- Preserve the existing exact-tree verification, owner/Witness signature
  roles, independent HEAD status from App 6038390 and the GitHub Actions
  check from App 15368. Keep trusted policy and signing keys outside the PR.
  The release workflow stays Public-only. Neither candidate CI nor merge
  authorizes a release.
- Record the S2 main SHA after owner merge and verify the successful
  first-attempt exact-main validation before taking any release action.
- Keep both catalogue WAF blocks on. Verify both Public and Auth secondary
  hostnames are disabled, no concurrent release is underway, and the legacy
  backup is still the single writer. Verify quota, current Worker UUIDs,
  Cloudflare role permissions, bindings, secrets by name, and the target.
- For Public packaging, prepare the reviewed derivative on the exact S2 main
  via the existing preparation workflow and pin run, artifact ID, raw ZIP
  SHA-256 and manifest SHA-256. The earlier S1 artifact is from a different
  SHA. Complete packaging before the change window when possible.

## Auth first, after specific owner approval

Use the named Auth worker config with the existing Auth deployment authority.
Use an isolated, clean, exact main checkout, the lockfile, and only the
approved Auth credential. Confirm the auth deployment approval explicitly
names the main SHA, Cloudflare account, Auth target, current serving rollback
UUID, and D1 reserve. Record the former serving UUID at 100%. Check that the
config keeps the Auth D1 binding, secret names, existing identifier limiter
and both hostnames disabled. Confirm Wrangler dry-run first. The approved
production invocation is documented here for review, not for execution
during PR preparation:

    npx --no-install wrangler deploy --config cloudflare/wrangler.auth-production.jsonc --keep-vars --tag "s2-$sha"

Here "$sha" is the verified full protected S2 main SHA. Match the deploy
output UUID to the sole serving version at 100%, inspect the exact
s2-<SHA> tag and Auth D1 binding on that version, and record the receipt.
The tag is an operator-supplied release identifier checked through read-only
metadata and is not a code signature. Before Public, confirm current login,
session and logout with the approved test account on the existing ingress.
Before Public, the new catalogue handler is covered by local Service Binding
tests and the live tagged-version gate. Live end-to-end verification of the
new handler belongs to a separately approved pilot after Public, under WAF
containment. Absence of the expected tag, D1 binding, or Auth smoke evidence
stops Public. No migration is part of S2.

## Public second, after specific owner approval

Use the existing Public-only workflow, exact main SHA, exact prepared
artifact and protected public-production environment. The state guard reads
Auth traffic in both phases, requires the tagged version at 100% and the
correct Auth D1 binding, and checks Auth secondary hostnames. The serving
Public version must start at S1 906622a0-ca31-49dd-8a4d-27bcda817c70 without
the new catalogue binding. Postdeploy requires the exact new limiter, both
hostname flags disabled and every existing Public guard. Compare the Auth
UUID in the Public logs with the reviewed Auth receipt in both phases.
Record the Public UUID only after it is verified at 100%.

With WAF on, an edge 403 is not evidence of Worker authentication. Use
approved test evidence for 401 guest, 403 role, 429 rate limit, 503 outage,
HK1/HK2 and authentication before cache. Opening either alias requires a
separate owner decision with updated budget and a concrete stop condition.

## Containment and rollback

Keep WAF enabled throughout. If Auth changes but Public does not, review a
rollback only to the exact Auth UUID recorded before the release. If both
changed and recovery needs both, roll Public back to the recorded S1 version
under the WAF block, then roll Auth back to its pre-release UUID. Verify 100%
traffic, WAF, hostname state, login and the backup writer. Do not reopen
catalogue on the S1 fallback. Preserve all historical receipts and HK2
publication checks. Re-pin only after a separate transition based on live
evidence.
