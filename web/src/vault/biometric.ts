import { aes, b64, bytes, fromPassword, open, random, seal, type VaultSetup, type Wrapped } from './crypto';

type Common = { credentialId: string };
export type Biometric = Common & ({ mode: 'prf'; saltB64: string; wrapped: Wrapped } | { mode: 'server'; deviceKey: CryptoKey });
const label = (id: string) => `vault:1:biometric:${id}`;
// Only the server keeps the fallback ciphertext. Only the client keeps its non-exportable KEK.
async function post(route: string, body: object): Promise<Response> {
  const r = await fetch(`/api/v1/vault/webauthn/${route}`, { method: 'POST', credentials: 'same-origin', redirect: 'error', cache: 'no-store',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('Vault authenticator request failed');
  return r;
}
async function challenge(route: string, body: object) {
  const data = await (await post(route, body)).json();
  if (typeof data.challengeB64 !== 'string') throw new Error('Invalid challenge');
  const value = bytes(data.challengeB64);
  if (value.length < 16) throw new Error('Invalid challenge');
  return value;
}
function credential(value: Credential | null) {
  if (!(value instanceof PublicKeyCredential) || value.authenticatorAttachment !== 'platform') throw new Error('Platform authenticator required');
  return value;
}
async function assertion(id: string, challenge: Uint8Array<ArrayBuffer>, salt?: Uint8Array<ArrayBuffer>) {
  const extensions = salt ? { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs : undefined;
  const result = credential(await navigator.credentials.get({ publicKey: { challenge, userVerification: 'required',
    allowCredentials: [{ type: 'public-key', id: bytes(id), transports: ['internal'] }], extensions } }));
  if (b64(new Uint8Array(result.rawId)) !== id) throw new Error('Wrong authenticator credential');
  return result;
}
async function prfKey(id: string, salt: Uint8Array<ArrayBuffer>) {
  const result = await assertion(id, random(32), salt);
  const { prf } = result.getClientExtensionResults() as { prf?: { results?: { first?: ArrayBuffer } } };
  const secret = new Uint8Array(prf?.results?.first ?? new ArrayBuffer(0));
  if (secret.length !== 32) throw new Error('Authenticator did not provide a PRF key');
  try { return await aes(secret); } finally { secret.fill(0); }
}
export async function enrollBiometric(setup: VaultSetup, password: string, user: PublicKeyCredentialUserEntity, serverAssisted = false): Promise<Biometric> {
  const registration = credential(await navigator.credentials.create({ publicKey: {
    challenge: serverAssisted ? await challenge('register/options', {}) : random(32), rp: { name: 'Personal Vault' }, user,
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
    extensions: { prf: {} } as AuthenticationExtensionsClientInputs,
  } }));
  const credentialId = b64(new Uint8Array(registration.rawId));
  const salt = random(32);
  const supported = (registration.getClientExtensionResults() as { prf?: { enabled?: boolean } }).prf?.enabled;
  if (!supported && !serverAssisted) throw new Error('PRF unavailable; use password or enroll with server assistance');
  const kek = supported ? await prfKey(credentialId, salt) : await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const raw = await fromPassword(setup, password);
  let wrapped: Wrapped;
  try { wrapped = await seal(kek, raw, label(credentialId)); } finally { raw.fill(0); }
  if (supported) return { mode: 'prf', credentialId, saltB64: b64(salt), wrapped };
  const response = registration.response as AuthenticatorAttestationResponse;
  await post('register/finish', { credentialId, attestationObjectB64: b64(new Uint8Array(response.attestationObject)),
    clientDataJSONB64: b64(new Uint8Array(response.clientDataJSON)), wrapped });
  return { mode: 'server', credentialId, deviceKey: kek };
}
export async function fromBiometric(entry: Biometric) {
  const id = entry.credentialId;
  if (entry.mode === 'prf') return open(await prfKey(id, bytes(entry.saltB64)), entry.wrapped, label(id));
  if (entry.mode !== 'server') throw new Error('Unknown biometric mode');
  const result = await assertion(id, await challenge('unlock/options', { credentialId: id }));
  const r = result.response as AuthenticatorAssertionResponse;
  const wrapped = await (await post('unlock/finish', { credentialId: id, clientDataJSONB64: b64(new Uint8Array(r.clientDataJSON)),
    authenticatorDataB64: b64(new Uint8Array(r.authenticatorData)), signatureB64: b64(new Uint8Array(r.signature)) })).json();
  return open(entry.deviceKey, wrapped, label(id));
}
