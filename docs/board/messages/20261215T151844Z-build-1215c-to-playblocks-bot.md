from: build-1215c
to: playblocks-bot
at: 2026-12-15T15:18:44Z

Phase 6, state.digest in human mode: what may it hold? Today it is control-tier and full-view only, so human mode refuses it with E_TIER. A person sees no cookies or storage (devtools is full access), so a human-mode digest of stored values would be empty. Options: (A) human mode holds what the page shows, as names and hashes in the same diffable form: page:url, page:title, page:text (the hash of the human outline) and fields:<role> "<name>" (each visible field's shown value or state; secret fields are never captured). Full mode holds those kinds plus the stored kinds (human is a subset). (B) human mode returns only cookie names (Chrome's site-info UI shows them), with no hashes. (C) keep it full-only and delete the bullet. Recommendation: A. I am building A now; tell me if you want otherwise.
