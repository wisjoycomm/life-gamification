import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createVault, createVaultSession, enrollBiometric } from './index';
const setup = createVault('secret');
const clear = vi.fn();
let session: ReturnType<typeof createVaultSession>;
let doc: EventTarget & { hidden: boolean };
beforeEach(() => {
  doc = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal('document', doc); vi.stubGlobal('window', new EventTarget());
  session = createVaultSession(clear, 100);
});
afterEach(() => { session.dispose(); vi.unstubAllGlobals(); vi.useRealTimers(); });
it('authenticates the envelope, scope and timestamp; recovery opens both scopes', async () => {
  const { setup: s, recoveryPhrase } = await setup;
  await expect(session.unlockPassword(s, 'wrong')).rejects.toThrow();
  await session.unlockPassword(s, 'secret');
  const box = await session.encrypt('cha_contacts', 'private');
  expect((await session.encrypt('cha_contacts', 'private')).ivB64).not.toBe(box.ivB64);
  const other = await session.encrypt('soul_chronicle', 'goal');
  window.dispatchEvent(new Event('pagehide'));
  expect(clear).toHaveBeenCalled();
  await expect(session.decrypt('cha_contacts', box)).rejects.toThrow('locked');
  await session.unlockRecovery(s, recoveryPhrase);
  expect(await session.decrypt('soul_chronicle', other)).toBe('goal');
  expect(await session.decrypt('cha_contacts', box)).toBe('private');
  await expect(session.decrypt('soul_chronicle', { ...box, scope: 'soul_chronicle' })).rejects.toThrow();
  await expect(session.decrypt('cha_contacts', { ...box, updatedAt: 'changed' })).rejects.toThrow();
});
it('revokes pending unlocks, background sessions and idle sessions', async () => {
  const { setup: s, recoveryPhrase } = await setup;
  const pending = session.unlockPassword(s, 'secret');
  session.lock(); await expect(pending).rejects.toThrow('locked');
  vi.useFakeTimers();
  await session.unlockRecovery(s, recoveryPhrase);
  doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange'));
  vi.advanceTimersByTime(99); expect(session.locked).toBe(false);
  vi.advanceTimersByTime(1); expect(session.locked).toBe(true);
  doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange'));
  await session.unlockRecovery(s, recoveryPhrase);
  vi.advanceTimersByTime(299999); doc.dispatchEvent(new Event('keydown'));
  vi.advanceTimersByTime(299999); expect(session.locked).toBe(false);
  vi.advanceTimersByTime(1); expect(session.locked).toBe(true);
});
it.each([true, false])('opens the same DEK with platform verification (PRF: %s)', async supported => {
  const { setup: s } = await setup;
  const secret = crypto.getRandomValues(new Uint8Array(32));
  class MockCredential {
    rawId = new Uint8Array([1]).buffer; authenticatorAttachment = 'platform';
    response = { clientDataJSON: secret.buffer, attestationObject: secret.buffer, authenticatorData: secret.buffer, signature: secret.buffer };
    getClientExtensionResults() { return { prf: { enabled: supported, results: { first: secret.slice().buffer } } }; }
  }
  vi.stubGlobal('PublicKeyCredential', MockCredential);
  const get = vi.fn(async () => new MockCredential());
  vi.stubGlobal('navigator', { credentials: { create: async () => new MockCredential(), get } });
  let wrapped: unknown;
  const fetcher = vi.fn(async (path: string, options: RequestInit) => {
    expect(options.credentials).toBe('same-origin');
    if (path.endsWith('options')) return Response.json({ challengeB64: btoa('a'.repeat(32)) });
    if (path.endsWith('register/finish')) wrapped = JSON.parse(String(options.body)).wrapped;
    return Response.json(wrapped);
  });
  vi.stubGlobal('fetch', fetcher);
  const entry = await enrollBiometric(s, 'secret', { id: new Uint8Array([1]), name: 'user', displayName: 'User' }, !supported);
  await session.unlockPassword(s, 'secret');
  const box = await session.encrypt('cha_contacts', 'hello'); session.lock();
  await session.unlockBiometric(entry);
  expect(await session.decrypt('cha_contacts', box)).toBe('hello');
  expect(get).toHaveBeenCalledWith({ publicKey: expect.objectContaining({ userVerification: 'required' }) });
  if (supported) expect(fetcher).not.toHaveBeenCalled();
  else {
    expect(entry).not.toHaveProperty('wrapped');
    fetcher.mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(session.unlockBiometric(entry)).rejects.toThrow(); expect(session.locked).toBe(true);
  }
});
