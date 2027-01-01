# Security, Server Authority & Personal Vault Specification

## 1. Non-Negotiable Security Principles
1. **Server Authority for All RPG Progression:**
   - Client-side `core-engine` exists strictly for `0ms` optimistic UX.
   - Go backend **never trusts** client-submitted `stats`, `statXp`, `level`, `mana`, or `shards`.
   - `POST /api/v1/actions` validates each **action intent** (`clientEventId`, `kind`, `questId`/`sessionId`, `occurredAt`), works out the XP in `server/internal/engine`, enforces idempotency (`PRIMARY KEY (user_id, client_event_id)`), and writes the whole batch atomically.
   - **What it cannot know:** quests, Focus minutes, proofs, quiz scores and the time of an action are what the player reports. The server only bounds what a report is worth: a quest pays once, the SOUL check-in once per UTC day, the daily XP caps hold across devices, one UTC day takes at most 100 quests, 1,440 Focus minutes and 100 other actions, and a time in the future counts as now.
2. **Authentication & Transport:**
   - Session tokens live exclusively in **`HttpOnly`, `Secure`, `SameSite=Lax`** cookies. **Never** store auth JWTs or session tokens in `localStorage`, `sessionStorage`, or `IndexedDB`.
   - A session lasts 7 days and is not extended. There is no password reset yet.
   - Strict **Content Security Policy (CSP)** headers in `web/src/proxy.ts` (Next.js 16 proxy entry, using `web/src/csp.ts`: `default-src 'self'`, strict `frame-src` / `sandbox` policy for external Game Hub iframes, `object-src 'none'`).
   - Sliding one-minute **Rate Limits**: sign-in, registration and sign-out 10 per address, plus 10 sign-ins or registrations per email; every other API group 60 per user; the health webhook 60 per user ID it names; WebSocket upgrades 30 per address. The address is read from `X-Forwarded-For` only when the request comes from a proxy named in `LIFEOS_TRUSTED_PROXIES` ([setup](./self-host-and-monetization.md#4-run-web-and-server-yourself)).
   - The service worker never stores a reply from `/api/` (`web/src/app/sw.ts`).
   - **WebSocket upgrades** need the session cookie and an `Origin` that matches the page's own host, so another site cannot open one with the player's cookie (`browserHost` in `server/internal/realtime/hub.go`). The session is checked again every 30 seconds.
   - Strict **`https://`-only URL validation** on all Friends profile links (`fb.com`, `instagram.com`, etc.) and `PROF` portfolio links — reject `javascript:`, `data:`, `vbscript:`. Render all user text safely without `dangerouslySetInnerHTML`.
3. **What Others Can See:**
   - **Co-op party:** Anyone with the invite link can join. Members see each other's chosen name, who is online, the start and the stat of a running Focus session, and who finished one today. Account IDs and email addresses are never sent. The code in the link is random (at least 128 bits) and stays the same; a new link needs a new party.
   - **Daily reminder:** The push service of the browser (Google, Mozilla, Apple or Microsoft) learns the address of the app and when a reminder comes. The message itself is empty, and the device writes the text. The server sends only to these known services, so a saved address cannot make it call another host.
   - **Steam:** The player signs in on Steam's own page, so LifeOS never sees the password. It gets the ID of the account and reads only what the profile shows to everyone. A cookie ties the sign-in to the browser that began it (`__Host-steam`, `HttpOnly`, `SameSite=Lax`, 15 minutes), and the server asks Steam whether the sign-in is real, which Steam confirms only once. Steam learns the address of the app and which accounts this server asks about. A server that was not told its public address (`-webauthn-origin`) cannot rule out that somebody links an account whose owner signed in on another site of theirs; they would still see only the public profile. The key for Steam stays on the server and is kept out of its log.
   - **AI in the Rank-Up Test:** Off until the player turns it on, on each device by itself. Settings says what is sent before that. To write a test, the server sends the stat, its level and the language to the Claude API of Anthropic. To mark a written answer, it sends the stat, the question, the answer and the language. It never sends who the player is: no name, email address, account ID, plan or progress. Anthropic sees the address of the server, not the player's. Its rules on what it keeps, and for how long, depend on the model ([data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)). Written answers in `CHA` and `SOUL` tests never leave the device, because they are about people and values, like the Vault: the app does not send them, and the server refuses them. The server stores neither questions nor answers, and its log holds only the reason of a failure.
   - The database holds the ID and name of a linked Steam account, this week's playtime and the latest achievements until the player unlinks it. It also holds the party names, the push address, time and time zone of each device, and the key that signs reminders. So does every copy of it.

---

## 2. Personal Vault (Zero-Knowledge Session Lock for `CHA` & `SOUL`)

Because **`CHA` (Friends Relationship Diary)** contains private sentiments (`Warmth`, `Respect`, `Friction`, personal notes) and **`SOUL` (Way of Life, Life Goals, Bucket List)** contains deeply personal life dreams, both modules can be protected by one unified **Personal Vault** (`web/src/vault/`).

### 2.1 Session Lifecycle Rules
- **Unlock once per active session:** Unlocking opens both `CHA` Diary and `SOUL` Chronicle seamlessly until locked.
- **The password is a choice:** `Friends` (`CHA`) and `SOUL` open without a password at first (`loadVaultAccountState` in `web/src/ui/vault/storage.ts`). Players who want one turn on **Personal Vault** in **Settings → Password**, and from then on both gate behind the vault screen. Whoever made a password earlier keeps it. When disabled, `CHA` and `SOUL` documents are stored unencrypted in local IndexedDB (`plain`) without requiring a session unlock; toggling Vault back on encrypts existing local documents with `AES-256-GCM` into `entries`, and disabling an already-configured Vault requires unlocking first to decrypt existing documents back to `plain`.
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
   - When Personal Vault is enabled, both Dexie IndexedDB (`lifeos-vault` v2 `entries` table in `web/src/ui/vault/storage.ts`) and Go Server store **only `VaultEnvelope` ciphertext** (`ciphertextB64`, `ivB64`, `version`).
   - Without a password (the default), local-only plaintext lives in Dexie's `plain` table and is never sent in plaintext to the server.
   - A backup file (`Settings → Backup`) holds the wrapped keys and ciphertext while the Vault has a password. Without a password it holds readable `CHA` & `SOUL` text, and the screen says so.
   - Server **never** receives friend names, social URLs, sentiment tags, Way of Life text, or Bucket List text.
   - The web does not send the Vault to the server yet, not even as ciphertext. It belongs to the device, so it stays in place when another account signs in there.

### 2.3 Preserving Server Authority Without Breaking Privacy
To compute `CHA` and `SOUL` XP, caps, and decay on the server without seeing private text:
- Client sends **opaque metadata intents** only:
  - `SOUL` check-in: `{ clientEventId, kind: 'soul_step_meta', score, occurredAt }`. The device works out the score; the text never leaves it.
  - `CHA` *(not built)*: `{ clientEventId, kind: 'contact_interaction', contactHashId: sha256(salt + contactId), interactionType: 'warmup' | 'resolve_friction' | 'new_bond', occurredAt }`. Today `CHA` XP comes from quests only.
  - `SOUL` Bucket List *(not built)*: `{ clientEventId, kind: 'bucket_crossed', itemHashId, occurredAt }`.
- Shareable Paper Cards (`S9`) and Public Social (`Focusing Now`, `Boss Raid`) **never access Vault state** and work even while the Personal Vault is locked.
