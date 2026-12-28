# Phase 20 — safe local storage recovery and updates

## Scope
- Fix the observed IndexedDB "database connection is closing" failure without deleting the database, clearing browser storage, changing the schema, or changing encrypted data formats.
- Deduplicate concurrent database opens; invalidate closed connections on close/versionchange, and retry one synchronous InvalidStateError when starting a transaction. Do not replay transactions after they have started. Keep CAS checks and credential-device-key atomicity intact; if data is missing, fail safe instead of replacing the journal.
- Apply the same connection acquisition to encrypted GitHub/OneDrive credential operations. The GitHub diagnostic is read-only and confirms private repository access, not write access; it does not revoke or replace the token.
- Separate local durability acknowledgments from remote sync, offer explicit local recovery and GitHub read-access check in settings. Keep offline operation.
- Before applying an update in an unlocked session, checkpoint and create a separate encrypted archive; authenticate and read the archive back, verify its digest and session/generation, and block if it fails. Never activate or reload just because a service worker is waiting. Keep other tabs on their loaded version.
- Emergency encrypted download works from the current in-memory snapshot independently of IndexedDB. It does not mark the journal as saved or claim cloud synchronization. A browser download request does not guarantee a file was saved; retain the existing open tab until a backup is verified.
- Version 20 title and PWA cache. The already deployed v19 cannot retroactively run the new recovery code while it is still open; if v19 cannot checkpoint, preserve an encrypted download (Settings → backup) and confirm a recoverable copy before restarting/updating. Don't clear site data or delete the private repository.
- Synthetic only. No real customer data, tokens or data repos in commits or tests.

## Test plan
Unit tests: close/versionchange, concurrent opens, single bounded reopen, failed/blocked opens, no replay after a transaction starts, credential protection, read-only private repository check, archive readback failure, emergency export despite unavailable journal.
Real browser tests: close an actual IndexedDB connection before credential read and checkpoint; recover journal, verify encrypted offline data; verify failed checkpoint and failed archive block activation; multiple tabs and explicit upgrade with archive readback and offline restart.
