# S1 privacy derivative and release recovery

The sealed v478 capsule is private historical evidence. Preserve its bytes and original provenance.
Do not transfer it to a GitHub Release or Actions artifact. Use the separately reviewed privacy derivative
after the owner approves the exact transition and capsule. This transition does not authorize a deploy.

Run the derivation in the reviewed checkout with Node, locked dependencies and Python. Supply a private
location for the input and a new local output directory. The command does not contact a provider.

    python -B scripts/derive-v478-privacy-capsule.py <sealed-original-zip> <output-directory>

Compare the emitted pin to the committed privacy pin. Review the graph, ZIP and build locally.
The derivative has its own filename, capsule SHA-256, manifest SHA-256 and dependency graph SHA-256.
Unmodified assets and Workbox retain their bytes. Retired paths redirect to new content-addressed
modules which retain their import dependencies and exports. Reject retired filenames and redirect collisions.

After separate approval, use the owner preparation workflow on protected main with the exact ID of
the derived Release asset. Both release jobs check the artifact and run identity, outer ZIP digest,
inner capsule digest and manifest digest. Existing preflight, owner authorization, postflight and v478
pin still apply.

A legacy client can import sanitized modules after a cache miss. A previous worker may still return a
local copy. S1 waits for natural activation and removes specific retired Cache Storage entries when it
activates. Previously loaded modules, browser HTTP cache and offline clients can retain older copies.
The worker does not force a reload or modify drafts or IndexedDB. A failed cache or entry is skipped
so cleanup can continue on the others. Cache Storage cleanup is best effort. It cannot clear the
browser HTTP cache, edge caches, or copies on clients still running v478.

The five exact _redirects rules use 307. Local Miniflare returns no explicit Cache-Control on the
redirect and sends Cache-Control: public, max-age=0, must-revalidate and ETag on the JavaScript
destination. Workers evaluates redirects before _headers, so a _headers entry cannot set no-store
on these redirects. Check the deployed Location, status, MIME and cache response on all five old
URLs in the separately authorized rollout, including a revalidation request and a cache miss.
Stop before reopening catalogue on stale old bytes, an HTML fallback or an unexpected destination.

## Recovery and exposure review

Stop before deployment on any packaging or guard failure. After a future deployment, prepare a
separately approved forward recovery release with any desired behavior reversal while keeping the
privacy-safe build, capsule, redirects and cleanup. Test that recovery package against the same privacy
and PWA checks. No previously deployed privacy-reviewed rollback version is established here. Keep
v478 and the unfiltered S1 package ineligible as rollback targets.

Review production edge copies and older version URLs separately. A separately authorized plan can
retire affected URLs, purge appropriate caches and verify the resulting behavior. Historical Git blobs,
clones, service workers and downloaded copies have separate lifecycles. Scope any source history
cleanup separately with the owner.
