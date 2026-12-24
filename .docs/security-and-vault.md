# Security, Server Authority & Personal Vault Specification

## 1. Non-Negotiable Security Principles
1. **Server Authority for All RPG Progression:**
   - Client-side `core-engine` exists strictly for `0ms` optimistic UX.
   - Go backend **never trusts** client-submitted `stats`, `statXp`, `level`, `mana`, or `shards`.
   - Every mutation endpoint validates an **action intent** (`clientEventId`, `actionType`, `questId`/`sessionId`, `occurredAt`), replays it through `server/internal/engine`, enforces idempotency (`UNIQUE(user_id, client_event_id)`), and writes atomically.
2. **Authentication & Transport:**
   - Session tokens live exclusively in **`HttpOnly`, `Secure`, `SameSite=Lax`** cookies. **Never** store auth JWTs or session tokens in `localStorage`, `sessionStorage`, or `IndexedDB`.
   - Strict **Content Security Policy (CSP)** headers in `web/src/proxy.ts` (Next.js 16 proxy entry, using `web/src/csp.ts`: `default-src 'self'`, strict `frame-src` / `sandbox` policy for external Game Hub iframes, `object-src 'none'`).
   - Per-user sliding-window **Rate Limiting** on Auth, Actions, Vault, Health webhooks, and Game Hub endpoints.
   - Strict **`https://`-only URL validation** on all Friends profile links (`fb.com`, `instagram.com`, etc.) and `PROF` portfolio links — reject `javascript:`, `data:`, `vbscript:`. Render all user text safely without `dangerouslySetInnerHTML`.

---

## 2. Personal Vault (Zero-Knowledge Session Lock for `CHA` & `SOUL`)

Because **`CHA` (Friends Relationship Diary)** contains private sentiments (`Warmth`, `Respect`, `Friction`, personal notes) and **`SOUL` (Way of Life, Life Goals, Bucket List)** contains deeply personal life dreams, both modules are protected by one unified **Personal Vault** (`web/src/vault/`).

### 2.1 Session Lifecycle Rules
- **Unlock once per active session:** Unlocking opens both `CHA` Diary and `SOUL` Chronicle seamlessly until locked.
- **First-Visit Lock & Optional Opt-Out:** Both `Friends` (`CHA`) and `SOUL` gate behind the `Personal Vault` screen by default. Users who prefer no password can choose **Skip Vault** on first setup (or toggle **Personal Vault** on/off anytime in **Settings**). When disabled, `CHA` and `SOUL` documents are stored unencrypted in local IndexedDB (`plain`) without requiring a session unlock; toggling Vault back on encrypts existing local documents with `AES-256-GCM` into `entries`, and disabling an already-configured Vault requires unlocking first to decrypt existing documents back to `plain`.
- **Mandatory Re-Auth on Exit:**
  - Leaving/closing the app (`pagehide`, `beforeunload`), switching tab/backgrounding (`visibilitychange` after short configurable grace `0s–30s`), idle timeout (`5 min`), or clicking **Lock Vault** immediately **zeroes and drops the `CryptoKey` from memory** and clears decrypted `CHA`/`SOUL` slices from Zustand.
  - Next visit requires unlocking again.

### 2.2 Biometrics + Password Cryptographic Design (Web Crypto API + WebAuthn)
1. **Encryption Algorithm:** **`AES-256-GCM`** with fresh random `96-bit` IV per encrypted envelope (`VaultEnvelope`).
2. **Key Derivation & Biometric Unlock (Face ID / Touch ID / Windows Hello):**
   - **Primary (Password):** `PBKDF2-SHA256` (`>= 600,000` iterations, random `16-byte` salt) derives Key Encryption Key (**KEK**) which unwraps the randomly generated `256-bit` Vault Data Key (**DEK**).
   - **Biometric (WebAuthn Platform Authenticator):**
     - Supports `navigator.credentials.get({ publicKey: { authenticatorAttachment: 'platform', userVerification: 'required' } })`.
     - On browsers supporting the **WebAuthn `prf` extension**, the PRF output directly derives a biometric KEK to unwrap the DEK locally in `<1s` without storing the DEK in plaintext.
     - On devices without `prf`, biometric verification gates a server-assisted wrapped key share (`HttpOnly` authenticated endpoint returning only the wrapped blob after WebAuthn assertion verification) — never storing raw keys in `localStorage`/`IndexedDB`.
3. **Recovery Key:** Generated once at Vault creation (`256-bit` Base32 phrase) wrapping a backup copy of the DEK so users can recover if they forget their Vault password.
4. **Zero-Knowledge Storage:**
   - When Personal Vault is enabled (default), both Dexie IndexedDB (`lifeos-vault` v2 `entries` table in `web/src/ui/vault/storage.ts`) and Go Server store **only `VaultEnvelope` ciphertext** (`ciphertextB64`, `ivB64`, `version`).
   - If the user opts out via **Skip Vault** or **Settings**, local-only plaintext lives in Dexie's `plain` table and is never sent in plaintext to the server.
   - A backup file (`Settings → Data`) holds the wrapped keys and ciphertext while the Vault has a password. Without a password it holds readable `CHA` & `SOUL` text, and the screen says so.
   - Server **never** receives friend names, social URLs, sentiment tags, Way of Life text, or Bucket List text.

### 2.3 Preserving Server Authority Without Breaking Privacy
To compute `CHA` and `SOUL` XP, caps, and decay on the server without seeing private text:
- Client sends **opaque metadata intents** only:
  - `CHA`: `{ clientEventId, kind: 'contact_interaction', contactHashId: sha256(salt + contactId), interactionType: 'warmup' | 'resolve_friction' | 'new_bond', occurredAt }`.
  - `SOUL`: `{ clientEventId, kind: 'soul_step' | 'bucket_crossed', itemHashId, occurredAt }`.
- Shareable Paper Cards (`S9`) and Public Social (`Focusing Now`, `Boss Raid`) **never access Vault state** and work even while the Personal Vault is locked.
