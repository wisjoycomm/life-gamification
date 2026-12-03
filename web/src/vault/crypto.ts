const utf8 = new TextEncoder();
export const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
export function b64(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
export const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const aes = (key: Uint8Array<ArrayBuffer>) => crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt', 'decrypt']);
export type Wrapped = { ivB64: string; ciphertextB64: string };
export async function seal(key: CryptoKey, data: Uint8Array<ArrayBuffer>, label: string): Promise<Wrapped> {
  const iv = random(12);
  const result = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8.encode(label) }, key, data);
  return { ivB64: b64(iv), ciphertextB64: b64(new Uint8Array(result)) };
}
export async function open(key: CryptoKey, box: Wrapped, label: string) {
  const iv = bytes(box.ivB64);
  if (iv.length !== 12) throw new Error('Invalid vault IV');
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: utf8.encode(label) }, key, bytes(box.ciphertextB64)));
}
async function passwordKey(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (!password || salt.length !== 16) throw new Error('Invalid password or salt');
  const secret = utf8.encode(password);
  try {
    const material = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey']);
    return await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, material,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  } finally { secret.fill(0); }
}
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function phrase(raw: Uint8Array) {
  const bits = Array.from(raw, n => n.toString(2).padStart(8, '0')).join('').padEnd(260, '0');
  return bits.match(/.{5}/g)!.map(s => alphabet[parseInt(s, 2)]).join('');
}
export async function recoveryKey(input: string) {
  const text = input.toUpperCase();
  if (!/^[A-Z2-7]{51}[AQ]$/.test(text)) throw new Error('Invalid recovery key');
  const bits = Array.from(text, c => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('');
  const raw = Uint8Array.from(bits.match(/.{8}/g)!, s => parseInt(s, 2));
  try { return await aes(raw); } finally { raw.fill(0); }
}
export type VaultSetup = { version: 1; saltB64: string; password: Wrapped; recovery: Wrapped };
export async function createVault(password: string) {
  const raw = random(32), recovery = random(32), salt = random(16);
  try {
    const setup: VaultSetup = { version: 1, saltB64: b64(salt),
      password: await seal(await passwordKey(password, salt), raw, 'vault:1:password'),
      recovery: await seal(await aes(recovery), raw, 'vault:1:recovery') };
    return { setup, recoveryPhrase: phrase(recovery) };
  } finally { raw.fill(0); recovery.fill(0); }
}
export async function fromPassword(setup: VaultSetup, password: string) {
  if (setup.version !== 1) throw new Error('Unknown vault version');
  return open(await passwordKey(password, bytes(setup.saltB64)), setup.password, 'vault:1:password');
}
