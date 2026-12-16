# Security Model — Startup Operations

Local-first means there is no server to breach and no account to
hijack; the security questions are about the device and the files
the user exports. This document states honestly what is protected,
what is not, and why.

## What is encrypted

The **document vault** (Documents tab, per startup):

- File bytes **and** file metadata (name, category, size, type,
  dates) are encrypted with AES-256-GCM under a random 256-bit
  data-encryption key (DEK), fresh IV per record, stored in
  IndexedDB.
- The DEK is never stored in plaintext. Two wrapped copies exist:
  one under a key derived from the **master password**, one under a
  key derived from a one-time **recovery code**. Derivation is
  PBKDF2-HMAC-SHA-256 with 600,000 iterations and per-copy 256-bit
  salts (current OWASP guidance). Wrapping is AES-256-GCM.
- Unlocking holds the DEK in memory only; locking (manual, startup
  switch, or 15 minutes of vault inactivity) drops it. Password
  change and recovery-code regeneration re-wrap the same DEK, so
  files are not re-encrypted and the old secret stops working.
- **Protected vault backup**: an export containing only ciphertext
  records and wrapped keys — safe to move to another device, opens
  with the same password/recovery code.
- **Protected workspace backup**: the planner+5S backup JSON
  encrypted under a user-chosen password (same KDF + AES-GCM).

Implementation: `vault-crypto.ts` (WebCrypto only, no dependencies),
`vault-store.ts` (IndexedDB). Parameters live in `VAULT` in
`src/config/app-config.ts`.

## What is NOT encrypted

Planner, 5S, profile, and product data in localStorage are **not**
encrypted at rest, and normal (unprotected) backup files are plain
JSON. Anyone with access to the unlocked device/browser profile can
read them. Use the protected workspace backup when moving data
through untrusted channels, and keep sensitive files in the vault.

## Threat model

| Threat                                                               | Protected?                                                                                                  |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Device/browser profile stolen, vault locked                          | Vault files + metadata: yes (AES-GCM, password-derived wrapping). Planner data: no.                         |
| Protected backup file intercepted                                    | Yes, while the password is strong and secret.                                                               |
| Weak master password, attacker has the device/backup                 | Only by PBKDF2 cost (600k iterations). Choose a long password.                                              |
| Malware / malicious extension / XSS in the app origin while unlocked | No. Code running in the page can read memory and storage. Keep the browser clean; lock the vault when done. |
| Shoulder-surfing, unlocked device left open                          | No (auto-lock limits the window).                                                                           |
| Forgotten password + lost recovery code                              | Unrecoverable by design. There is no reset, no server, no backdoor.                                         |
| Tampered vault records/backup                                        | Detected: AES-GCM authentication fails, decryption refuses.                                                 |

## Password loss

Losing the master password **and** the recovery code permanently
loses the vault documents. This is stated in the UI at setup. The
recovery code is shown once and never stored; regenerating it
invalidates the old one immediately.

## Device transfer / recovery

1. Export a protected vault backup + a protected workspace backup.
2. On the new device, import the protected workspace backup
   (Documents tab) and restore it into the startup.
3. Import the protected vault backup; unlock with the same master
   password or recovery code.

Unprotected backups also work for transfer but must be treated as
plaintext business data.
