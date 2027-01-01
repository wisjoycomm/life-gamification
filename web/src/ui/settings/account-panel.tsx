"use client";

import { useState, type FormEvent } from "react";
import { useLang } from "../../config/language";
import { creditedXp, settle, STAT_KEYS, type EngineState } from "../../core-engine";
import type { Intent } from "../../core-engine/intents";
import { findQuest, TEMPO_LABELS } from "../../core-engine/quest-generator";
import type { Lang } from "../../core-engine/text";
import { resolveChoice, signIn, signOut, type Choice, type SignInError } from "../../store/account";
import { playerNameLimit, usePlanStore } from "../../store/plan";
import { useStore } from "../../store/store";
import { sync, syncLabel, updateLink, useSync } from "../../store/syncWorker";
import { Button, Card, TextField } from "../primitives";
import { decimal } from "../status/status-data";

const actions = (count: number) => `${count} ${count === 1 ? "action" : "actions"}`;

const text = {
  en: {
    email: "Email", password: "Password", newPassword: "Password (at least 12 characters)",
    login: "Sign in", register: "Create account", toLogin: "I have an account", toRegister: "New account",
    noReset: "There is no password reset yet. Keep this password somewhere safe.",
    busy: "Contacting the server\u2026",
    errors: {
      credentials: "Wrong email or password.",
      taken: "This email already has an account. Sign in instead.",
      invalid: "Check the email address, and use a password of at least 12 characters.",
      limited: "Too many tries. Wait a minute, then try again.",
      insecure: "The browser did not keep the sign-in. Open the app at an https:// address (or localhost) and allow cookies.",
      unavailable: "Could not reach the server. The app keeps working on this device; try again later.",
      storage: "Could not save on this device. Free some space, then try again.",
    },
    device: "This device", account: "Account", combined: "Combined",
    level: "Level", sum: "Sum of 8 stats", earned: "XP earned", mana: "Mana",
    which: "Which character should this device use?",
    replaces: (owner: string, email: string) => <>This device holds the character of <strong>{owner}</strong>. Signing in as <strong>{email}</strong> replaces it here.</>,
    lost: (count: number, owner: string) => `${actions(count)} not sent to ${owner} yet will be lost.`,
    differs: (email: string) => <>This device and <strong>{email}</strong> have different progress.</>,
    staysHere: "The plan, garden, journal and vault on this device stay as they are.",
    canSend: (count: number) => `The server counts actions, not totals: ${actions(count)} on this device can still be sent.`,
    copyFirst: "To keep a copy of this device\u2019s character, cancel and download a backup first (Settings, Backup).",
    combine: "Combine both", useAccount: "Use the account\u2019s character", cancel: "Cancel",
    quest: "Quest", focus: (minutes: number) => `Focus ${minutes} min`, checkIn: "SOUL check-in",
    left: "A Focus tree died", tempo: "Tempo", rest: "Rest Day", seed: "Mystery Seed planted",
    reasons: {
      already_claimed: "Already rewarded, for example on another device.",
      daily_limit: "Over the daily limit.",
      not_locked: "On the server, this stat was not waiting for a Rank-Up.",
      unknown_quest: "The server does not know this quest. It may need an update.",
      invalid: "The server could not use it.",
      no_effect: "It came too late, or another device had already used the last Rest Day or seed.",
    },
    notSignedIn: "Not signed in", lastSynced: "Last synced",
    offline: "Could not reach the server. Your actions wait on this device and are sent later.",
    refused: "The server did not accept the last request. Your actions stay on this device. Reload the app; if this stays, tell the person who runs the server.",
    syncing: "Syncing\u2026", syncNow: "Sync now", signOut: "Sign out",
    stillSignedIn: "Could not reach the server, so you are still signed in. Try again.",
    optional: "Optional. An account keeps your character on the server, so you can use it on more than one device.",
    sentLater: (count: number) => `${actions(count)} on this device will be sent when you sign in again.`,
    staysLocal: "Your character stays on this device. Sign in again to keep it in sync.",
    notAccepted: "Not accepted by the server", noXp: "These actions did not count. The rest of your progress is not affected.", clear: "Clear list",
    name: "Player name", saveName: "Save", saved: "Name saved.",
    keeps: "What an account keeps", onServer: "On the server: stats, XP, level, Mana, items, tempo, Rest Days, the PROF portfolio and your co-op party.",
    onDevice: "Only on this device: weekly plan, focus garden, journal, vault and player name. A backup file (Settings, Backup) holds those.",
  },
  vi: {
    email: "Email", password: "Mật khẩu", newPassword: "Mật khẩu (ít nhất 12 ký tự)",
    login: "Đăng nhập", register: "Tạo tài khoản", toLogin: "Tôi đã có tài khoản", toRegister: "Tài khoản mới",
    noReset: "Hiện chưa có cách đặt lại mật khẩu. Hãy cất mật khẩu này ở nơi an toàn.",
    busy: "Đang kết nối máy chủ\u2026",
    errors: {
      credentials: "Sai email hoặc mật khẩu.",
      taken: "Email này đã có tài khoản. Hãy đăng nhập.",
      invalid: "Hãy kiểm tra lại email, và dùng mật khẩu ít nhất 12 ký tự.",
      limited: "Thử quá nhiều lần. Hãy đợi một phút rồi thử lại.",
      insecure: "Trình duyệt không giữ được phiên đăng nhập. Hãy mở app bằng địa chỉ https:// (hoặc localhost) và cho phép cookie.",
      unavailable: "Không kết nối được máy chủ. App vẫn dùng được trên máy này; hãy thử lại sau.",
      storage: "Không lưu được trên máy này. Hãy giải phóng bộ nhớ rồi thử lại.",
    },
    device: "Máy này", account: "Tài khoản", combined: "Gộp lại",
    level: "Level", sum: "Tổng 8 chỉ số", earned: "XP đã nhận", mana: "Mana",
    which: "Máy này nên dùng nhân vật nào?",
    replaces: (owner: string, email: string) => <>Máy này đang giữ nhân vật của <strong>{owner}</strong>. Đăng nhập bằng <strong>{email}</strong> sẽ thay nhân vật đó trên máy này.</>,
    lost: (count: number, owner: string) => `${count} hành động chưa gửi cho ${owner} sẽ mất.`,
    differs: (email: string) => <>Máy này và <strong>{email}</strong> có tiến trình khác nhau.</>,
    staysHere: "Kế hoạch, khu vườn, nhật ký và kho trên máy này giữ nguyên.",
    canSend: (count: number) => `Máy chủ đếm hành động, không đếm tổng điểm: ${count} hành động trên máy này vẫn gửi được.`,
    copyFirst: "Để giữ một bản nhân vật của máy này, hãy hủy rồi tải bản sao lưu trước (Cài đặt, Sao lưu).",
    combine: "Gộp cả hai", useAccount: "Dùng nhân vật của tài khoản", cancel: "Hủy",
    quest: "Nhiệm vụ", focus: (minutes: number) => `Tập trung ${minutes} phút`, checkIn: "Check-in SOUL",
    left: "Một cây tập trung đã chết", tempo: "Nhịp độ", rest: "Ngày nghỉ", seed: "Trồng Hạt giống bí ẩn",
    reasons: {
      already_claimed: "Đã nhận thưởng rồi, ví dụ trên một máy khác.",
      daily_limit: "Vượt giới hạn trong ngày.",
      not_locked: "Trên máy chủ, chỉ số này chưa chờ bài thi Rank-Up.",
      unknown_quest: "Máy chủ không biết nhiệm vụ này. Có thể máy chủ cần được cập nhật.",
      invalid: "Máy chủ không dùng được mục này.",
      no_effect: "Mục này đến quá muộn, hoặc máy khác đã dùng Ngày nghỉ hay hạt giống cuối cùng.",
    },
    notSignedIn: "Chưa đăng nhập", lastSynced: "Đồng bộ lần cuối",
    offline: "Không kết nối được máy chủ. Hành động của bạn chờ trên máy này và sẽ được gửi sau.",
    refused: "Máy chủ không nhận yêu cầu vừa rồi. Hành động của bạn vẫn ở trên máy này. Hãy tải lại app; nếu vẫn vậy, hãy báo cho người quản lý máy chủ.",
    syncing: "Đang đồng bộ\u2026", syncNow: "Đồng bộ ngay", signOut: "Đăng xuất",
    stillSignedIn: "Không kết nối được máy chủ nên bạn vẫn đang đăng nhập. Hãy thử lại.",
    optional: "Không bắt buộc. Tài khoản giữ nhân vật của bạn trên máy chủ, nên bạn dùng được trên nhiều máy.",
    sentLater: (count: number) => `${count} hành động trên máy này sẽ được gửi khi bạn đăng nhập lại.`,
    staysLocal: "Nhân vật của bạn vẫn ở trên máy này. Đăng nhập lại để tiếp tục đồng bộ.",
    notAccepted: "Máy chủ không nhận", noXp: "Các hành động này không được tính. Phần còn lại của tiến trình không bị ảnh hưởng.", clear: "Xóa danh sách",
    name: "Tên nhân vật", saveName: "Lưu", saved: "Đã lưu tên.",
    keeps: "Tài khoản giữ những gì", onServer: "Trên máy chủ: chỉ số, XP, Level, Mana, vật phẩm, nhịp độ, Ngày nghỉ, hồ sơ PROF và nhóm Co-op.",
    onDevice: "Chỉ trên máy này: kế hoạch tuần, khu vườn, nhật ký, kho và tên nhân vật. File sao lưu (Cài đặt, Sao lưu) giữ những thứ này.",
  },
} satisfies Record<string, { errors: Record<SignInError, string>; [key: string]: unknown }>;

/** `onChoice` runs when this device and the account both have progress. That cannot happen before onboarding. */
export function SignInForm({ onChoice }: { onChoice?: (choice: Choice) => void }) {
  const t = text[useLang()];
  const known = useSync((state) => state.link?.account.email);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SignInError>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError(undefined);
    const result = await signIn(mode, String(fields.get("email")), String(fields.get("password")));
    setBusy(false);
    setError(result.error);
    if (result.choice) onChoice?.(result.choice);
  }

  return (
    <form className="paper-form" onSubmit={(event) => void submit(event)}>
      <TextField label={t.email} name="email" type="email" autoComplete="username" defaultValue={known} maxLength={254} required />
      <TextField key={mode} label={mode === "login" ? t.password : t.newPassword} name="password" type="password"
        autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "login" ? undefined : 12} maxLength={1024} required />
      {mode === "register" && <p className="paper-meta">{t.noReset}</p>}
      {error && <p role="alert">{t.errors[error]}</p>}
      <div className="paper-actions">
        <Button type="submit" disabled={busy}>{busy ? t.busy : t[mode]}</Button>
        <Button className="paper-secondary" disabled={busy} onClick={() => { setError(undefined); setMode(mode === "login" ? "register" : "login"); }}>
          {mode === "login" ? t.toRegister : t.toLogin}
        </Button>
      </div>
    </form>
  );
}

function ChoiceCard({ choice, onDone }: { choice: Choice; onDone: () => void }) {
  const t = text[useLang()];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SignInError>();
  const { account, owner, local, server, merged, waiting } = choice;
  const canMerge = !owner && waiting > 0;
  const columns: [string, EngineState][] = [[t.device, local], [t.account, settle(server.base, new Date().toISOString())]];
  if (canMerge) columns.push([t.combined, merged]);
  const rows: [string, (state: EngineState) => number | string][] = [
    [t.level, ({ profile }) => profile.level],
    [t.sum, ({ profile }) => decimal(STAT_KEYS.reduce((sum, key) => sum + profile.stats[key].value, 0))],
    [t.earned, creditedXp],
    [t.mana, ({ profile }) => profile.mana],
  ];

  async function answer(value: Parameters<typeof resolveChoice>[1]) {
    setBusy(true);
    const result = await resolveChoice(choice, value);
    setBusy(false);
    setError(result.error);
    if (!result.error) onDone();
  }

  return (
    <Card className="paper-flow">
      <h2 className="settings-label">{t.which}</h2>
      <p role="status">
        {owner ? <>{t.replaces(owner, account.email)}{waiting > 0 && ` ${t.lost(waiting, owner)}`}</> : t.differs(account.email)}
      </p>
      <table className="account-compare">
        <thead><tr><td />{columns.map(([name]) => <th key={name} scope="col">{name}</th>)}</tr></thead>
        <tbody>
          {rows.map(([name, value]) => (
            <tr key={name}><th scope="row">{name}</th>{columns.map(([column, state]) => <td key={column}>{value(state)}</td>)}</tr>
          ))}
        </tbody>
      </table>
      <p className="paper-meta">
        {owner ? t.staysHere : t.canSend(waiting)} {t.copyFirst}
      </p>
      {error && <p role="alert">{t.errors[error]}</p>}
      <div className="paper-actions">
        {canMerge && <Button disabled={busy} onClick={() => void answer("merge")}>{t.combine}</Button>}
        <Button className={canMerge ? "paper-secondary" : ""} disabled={busy} onClick={() => void answer("replace")}>{t.useAccount}</Button>
        <Button className="paper-secondary" disabled={busy} onClick={() => void answer("cancel")}>{t.cancel}</Button>
      </div>
    </Card>
  );
}

function describe(intent: Intent, lang: Lang) {
  const t = text[lang];
  switch (intent.kind) {
    case "quest_complete": {
      const quest = findQuest(intent.questId);
      return quest ? `${quest.title[lang]} \u00b7 ${quest.statKey}` : t.quest;
    }
    case "focus_complete": return `${t.focus(intent.durationMinutes)} \u00b7 ${intent.statKey}`;
    case "soul_step_meta": return t.checkIn;
    case "rank_up_attempt": return `Rank-Up \u00b7 ${intent.statKey}`;
    case "focus_abandon": return t.left;
    case "tempo_change": return `${t.tempo} \u00b7 ${TEMPO_LABELS[intent.tempoMode][lang]}`;
    case "rest_day_activate": return `${t.rest} \u00b7 ${intent.day}`;
    case "seed_plant": return t.seed;
  }
}

export function NamePanel() {
  const t = text[useLang()];
  const playerName = usePlanStore((state) => state.plan?.playerName ?? "");
  const setPlayer = usePlanStore((state) => state.setPlayer);
  const [saved, setSaved] = useState(false);
  return (
    <Card>
      <form className="settings-name" key={playerName} onChange={() => setSaved(false)} onSubmit={(event) => {
        event.preventDefault();
        setPlayer({ name: (event.currentTarget.elements.namedItem("name") as HTMLInputElement).value });
        setSaved(true);
      }}>
        <TextField name="name" label={t.name} defaultValue={playerName} maxLength={playerNameLimit} autoComplete="nickname" />
        <Button type="submit" className="paper-secondary">{t.saveName}</Button>
      </form>
      <p role="status">{saved && t.saved}</p>
    </Card>
  );
}

export function AccountPanel() {
  const lang = useLang();
  const t = text[lang];
  const reasons: Record<string, string> = t.reasons;
  const { link, busy, problem } = useSync();
  const waiting = useStore((state) => state.pending.length);
  const [choice, setChoice] = useState<Choice>();
  const [stillSignedIn, setStillSignedIn] = useState(false);
  if (choice) return <ChoiceCard choice={choice} onDone={() => setChoice(undefined)} />;

  async function leave() {
    setStillSignedIn(false);
    if (!await signOut()) setStillSignedIn(true);
  }

  return (
    <>
      <Card className="paper-flow">
        <div className="paper-row">
          <h2 className="settings-label">{t.account}</h2>
          <span className={!link?.signedIn ? "paper-pill" : problem ? "paper-pill paper-ochre" : "paper-pill paper-sage"} role="status">
            {link ? syncLabel({ link, problem }, waiting, lang) : t.notSignedIn}
          </span>
        </div>
        {link?.signedIn ? (
          <>
            <p><strong>{link.account.email}</strong></p>
            {link.lastSyncAt && <p className="paper-meta">{t.lastSynced} {new Date(link.lastSyncAt).toLocaleString(lang)}</p>}
            {problem && <p className="paper-meta">{t[problem]}</p>}
            {stillSignedIn && <p role="alert">{t.stillSignedIn}</p>}
            <div className="paper-actions">
              <Button onClick={() => void sync(true)}>{busy ? t.syncing : t.syncNow}</Button>
              <Button className="paper-secondary" onClick={() => void leave()}>{t.signOut}</Button>
            </div>
          </>
        ) : (
          <>
            <p className="paper-meta">{!link ? t.optional : waiting > 0 ? t.sentLater(waiting) : t.staysLocal}</p>
            <SignInForm onChoice={setChoice} />
          </>
        )}
      </Card>
      {link && link.rejected.length > 0 && (
        <Card className="paper-flow">
          <h2 className="settings-label">{t.notAccepted}</h2>
          <p className="paper-meta">{t.noXp}</p>
          <ul>
            {link.rejected.map(({ intent, reason }) => (
              <li key={intent.clientEventId}>
                {describe(intent, lang)} <span className="paper-meta">({new Date(intent.occurredAt).toLocaleString(lang)})</span><br />
                <span className="paper-meta">{reasons[reason] ?? reason}</span>
              </li>
            ))}
          </ul>
          <div className="paper-actions"><Button className="paper-secondary" onClick={() => void updateLink({ rejected: [] })}>{t.clear}</Button></div>
        </Card>
      )}
      <Card>
        <details>
          <summary className="settings-label">{t.keeps}</summary>
          <p className="paper-meta">{t.onServer}</p>
          <p className="paper-meta">{t.onDevice}</p>
        </details>
      </Card>
    </>
  );
}
