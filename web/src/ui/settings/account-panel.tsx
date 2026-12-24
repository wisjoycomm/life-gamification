"use client";

import { useState, type FormEvent } from "react";
import { creditedXp, STAT_KEYS, type EngineState } from "../../core-engine";
import type { Intent } from "../../core-engine/intents";
import { findQuest } from "../../core-engine/quest-generator";
import { resolveChoice, signIn, signOut, type Choice, type SignInError } from "../../store/account";
import { useStore } from "../../store/store";
import { sync, syncLabel, updateLink, useSync } from "../../store/syncWorker";
import { Button, Card, TextField } from "../primitives";
import { decimal } from "../status/status-data";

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
  },
} satisfies Record<string, { errors: Record<SignInError, string>; [key: string]: unknown }>;

/** `onChoice` runs when this device and the account both have progress. That cannot happen before onboarding. */
export function SignInForm({ lang = "en", onChoice }: { lang?: keyof typeof text; onChoice?: (choice: Choice) => void }) {
  const t = text[lang];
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

const actions = (count: number) => `${count} ${count === 1 ? "action" : "actions"}`;

function ChoiceCard({ choice, onDone }: { choice: Choice; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SignInError>();
  const { account, owner, local, server, merged, waiting } = choice;
  const canMerge = !owner && waiting > 0;
  const columns: [string, EngineState][] = [["This device", local], ["Account", server.base]];
  if (canMerge) columns.push(["Combined", merged]);
  const rows: [string, (state: EngineState) => number | string][] = [
    ["Level", ({ profile }) => profile.level],
    ["Sum of 8 stats", ({ profile }) => decimal(STAT_KEYS.reduce((sum, key) => sum + profile.stats[key].value, 0))],
    ["XP earned", creditedXp],
    ["Mana", ({ profile }) => profile.mana],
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
      <h2 className="paper-kicker">Which character should this device use?</h2>
      <p role="status">
        {owner
          ? <>This device holds the character of <strong>{owner}</strong>. Signing in as <strong>{account.email}</strong> replaces it here.
            {waiting > 0 && ` ${actions(waiting)} not sent to ${owner} yet will be lost.`}</>
          : <>This device and <strong>{account.email}</strong> have different progress.</>}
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
        {owner
          ? "The plan, garden, journal and vault on this device stay as they are. "
          : `The server counts actions, not totals: ${actions(waiting)} on this device can still be sent. `}
        To keep a copy of this device&rsquo;s character, cancel and download a backup first (Data tab).
      </p>
      {error && <p role="alert">{text.en.errors[error]}</p>}
      <div className="paper-actions">
        {canMerge && <Button disabled={busy} onClick={() => void answer("merge")}>Combine both</Button>}
        <Button className={canMerge ? "paper-secondary" : ""} disabled={busy} onClick={() => void answer("replace")}>Use the account&rsquo;s character</Button>
        <Button className="paper-secondary" disabled={busy} onClick={() => void answer("cancel")}>Cancel</Button>
      </div>
    </Card>
  );
}

function describe(intent: Intent) {
  switch (intent.kind) {
    case "quest_complete": {
      const quest = findQuest(intent.questId);
      return quest ? `${quest.title} \u00b7 ${quest.statKey}` : "Quest";
    }
    case "focus_complete": return `Focus ${intent.durationMinutes} min \u00b7 ${intent.statKey}`;
    case "soul_step_meta": return "SOUL check-in";
    case "rank_up_attempt": return `Rank-Up \u00b7 ${intent.statKey}`;
  }
}
const reasons: Record<string, string> = {
  already_claimed: "Already rewarded, for example on another device.",
  daily_limit: "Over the daily limit.",
  not_locked: "On the server, this stat was not waiting for a Rank-Up.",
  unknown_quest: "The server does not know this quest. It may need an update.",
  invalid: "The server could not use it.",
};

export function AccountPanel() {
  const { link, busy, problem } = useSync();
  const waiting = useStore((state) => state.pending.length);
  const [choice, setChoice] = useState<Choice>();
  const [error, setError] = useState("");
  if (choice) return <ChoiceCard choice={choice} onDone={() => setChoice(undefined)} />;

  async function leave() {
    setError("");
    if (!await signOut()) setError("Could not reach the server, so you are still signed in. Try again.");
  }

  return (
    <>
      <Card className="paper-flow">
        <div className="paper-row">
          <h2 className="paper-kicker">Account</h2>
          <span className={!link?.signedIn ? "paper-pill" : problem ? "paper-pill paper-ochre" : "paper-pill paper-sage"} role="status">
            {link ? syncLabel({ link, problem }, waiting) : "Not signed in"}
          </span>
        </div>
        {link?.signedIn ? (
          <>
            <p><strong>{link.account.email}</strong></p>
            {link.lastSyncAt && <p className="paper-meta">Last synced {new Date(link.lastSyncAt).toLocaleString("en")}</p>}
            {problem && <p className="paper-meta">
              {problem === "offline"
                ? "Could not reach the server. Your actions wait on this device and are sent later."
                : "The server did not accept the last request. Your actions stay on this device. Reload the app; if this stays, tell the person who runs the server."}
            </p>}
            {error && <p role="alert">{error}</p>}
            <div className="paper-actions">
              <Button onClick={() => void sync(true)}>{busy ? "Syncing\u2026" : "Sync now"}</Button>
              <Button className="paper-secondary" onClick={() => void leave()}>Sign out</Button>
            </div>
          </>
        ) : (
          <>
            <p className="paper-meta">
              {!link
                ? "Optional. An account keeps your character on the server, so you can use it on more than one device."
                : waiting > 0
                  ? `${actions(waiting)} on this device will be sent when you sign in again.`
                  : "Your character stays on this device. Sign in again to keep it in sync."}
            </p>
            <SignInForm onChoice={setChoice} />
          </>
        )}
      </Card>
      {link && link.rejected.length > 0 && (
        <Card className="paper-flow">
          <h2 className="paper-kicker">Not accepted by the server</h2>
          <p className="paper-meta">These actions gave no XP. The rest of your progress is not affected.</p>
          <ul>
            {link.rejected.map(({ intent, reason }) => (
              <li key={intent.clientEventId}>
                {describe(intent)} <span className="paper-meta">({new Date(intent.occurredAt).toLocaleString("en")})</span><br />
                <span className="paper-meta">{reasons[reason] ?? reason}</span>
              </li>
            ))}
          </ul>
          <div className="paper-actions"><Button className="paper-secondary" onClick={() => void updateLink({ rejected: [] })}>Clear list</Button></div>
        </Card>
      )}
      <Card className="paper-flow">
        <h2 className="paper-kicker">What an account keeps</h2>
        <p className="paper-meta">On the server: stats, XP, level, Mana and the PROF portfolio.</p>
        <p className="paper-meta">Only on this device: weekly plan, focus garden, journal, vault and player name. A backup file (Data tab) holds those.</p>
      </Card>
    </>
  );
}
