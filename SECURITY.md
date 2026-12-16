# Security Policy

Startup Operations is a local-first app: it has no backend, no accounts,
no tracking, and stores your data only in your browser's (or the desktop
app's) local storage on your device. The desktop build is fully offline,
ships a Content Security Policy, and grants the frontend no Tauri
permissions. Exported JSON backup files contain your full workspace —
protect them like any other document. Desktop installers are currently
unsigned; verify downloads against `SHA256SUMS.txt` in the release.

## Reporting a vulnerability

Please do **not** open a public issue for security problems. Use
GitHub's private vulnerability reporting instead:
**Security → Report a vulnerability** on this repository
(https://github.com/aboudeif/startup-operations/security/advisories/new).

You can expect an acknowledgement within a few days. Fixes ship in the
next release; the advisory is published once a fixed version is
available.

## Supported versions

Only the latest release (currently the 1.1.x line) receives security
fixes. Older versions are not patched; updating preserves your data
(stored data migrates automatically — download a backup first).
