import { useState, type FormEvent } from "react";
import { useLang } from "../../config/language";
import { cheer, enterParty, inviteLink, leaveParty, usePartyStore, type Member, type PartyError } from "../../store/party";
import { playerNameLimit, usePlanStore } from "../../store/plan";
import { useSync } from "../../store/syncWorker";
import { Button, ButtonLink, Card, TextField } from "../primitives";
import { useNow } from "../use-now";

const text = {
  en: {
    party: "Co-op party", streakHint: "The streak grows on each day when two of you finish a Focus session.",
    signIn: "Sign in", account: "Focus with friends: see who is focusing right now, cheer each other on and keep a streak. This needs an account, because the server has to know who belongs together.",
    invited: "You are invited to a party.", invitedOut: "You are invited to a party. Sign in or create an account, then come back to this screen.",
    leavesOther: "You leave your current party for it.", notNow: "Not now",
    none: "Focus with friends: see who is focusing right now, cheer each other on and keep a streak.",
    name: "Name your friends see", shows: "Members see this name, whether you are online, your running Focus session and whether you finished one today.",
    create: "Create a party", join: "Join the party", connecting: "Asking the server\u2026", reconnecting: "Connecting\u2026", busy: "One moment\u2026",
    you: "you", online: "Online", offline: "Offline", today: "Focused today", focusing: (minutes: number, stat = "") => `Focusing ${minutes}m \u00b7 ${stat}`,
    cheer: "Cheer",
    alone: "You are the only one here. Send a friend the invite link.",
    copy: "Copy invite link", copied: "Link copied. Anyone who has it can join.", link: "Copy this link",
    leave: "Leave the party", leaveLast: "You are the last one, so the party and its streak are gone after this.", stay: "Stay",
    errors: {
      name: "Enter a name.", gone: "This invitation no longer works. Ask your friend for a new link.",
      full: "This party is full: it has 8 members.", offline: "Could not reach the server. Try again later.",
    },
  },
  vi: {
    party: "Nhóm Co-op", streakHint: "Chuỗi dài thêm mỗi ngày có hai người trong nhóm hoàn thành phiên tập trung.",
    signIn: "Đăng nhập", account: "Tập trung cùng bạn bè: thấy ai đang tập trung, cổ vũ nhau và giữ chuỗi ngày. Phần này cần tài khoản, vì máy chủ phải biết ai thuộc nhóm nào.",
    invited: "Bạn được mời vào một nhóm.", invitedOut: "Bạn được mời vào một nhóm. Hãy đăng nhập hoặc tạo tài khoản, rồi quay lại màn hình này.",
    leavesOther: "Bạn sẽ rời nhóm hiện tại.", notNow: "Để sau",
    none: "Tập trung cùng bạn bè: thấy ai đang tập trung, cổ vũ nhau và giữ chuỗi ngày.",
    name: "Tên bạn bè sẽ thấy", shows: "Cả nhóm thấy tên này, bạn có online không, phiên tập trung đang chạy và hôm nay bạn đã hoàn thành phiên nào chưa.",
    create: "Tạo nhóm", join: "Vào nhóm", connecting: "Đang hỏi máy chủ\u2026", reconnecting: "Đang kết nối\u2026", busy: "Chờ một chút\u2026",
    you: "bạn", online: "Online", offline: "Không online", today: "Đã tập trung hôm nay", focusing: (minutes: number, stat = "") => `Đang tập trung ${minutes} phút \u00b7 ${stat}`,
    cheer: "Cổ vũ",
    alone: "Nhóm mới có mình bạn. Hãy gửi liên kết mời cho một người bạn.",
    copy: "Chép liên kết mời", copied: "Đã chép liên kết. Ai có liên kết này đều vào được nhóm.", link: "Hãy chép liên kết này",
    leave: "Rời nhóm", leaveLast: "Bạn là người cuối cùng, nên nhóm và chuỗi ngày sẽ mất.", stay: "Ở lại",
    errors: {
      name: "Hãy nhập tên.", gone: "Lời mời này không còn dùng được. Hãy xin bạn của bạn một liên kết mới.",
      full: "Nhóm đã đủ 8 người.", offline: "Không kết nối được máy chủ. Hãy thử lại sau.",
    },
  },
} satisfies Record<string, { errors: Record<PartyError, string>; [key: string]: unknown }>;

/** Asks for the name, then creates a party or joins the one of the invitation. */
function EnterForm({ invite }: { invite: string | null }) {
  const t = text[useLang()];
  const inParty = usePartyStore(({ party }) => Boolean(party));
  const playerName = usePlanStore((state) => state.plan?.playerName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PartyError>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const name = String(new FormData(event.currentTarget).get("name")).trim();
    setBusy(true);
    setError(await enterParty(name, invite ?? undefined));
    setBusy(false);
  }

  return (
    <Card>
      <form className="paper-form" onSubmit={(event) => void submit(event)}>
        <p>{invite ? <strong>{t.invited}</strong> : t.none} {invite && inParty && t.leavesOther}</p>
        <TextField key={playerName} label={t.name} name="name" defaultValue={playerName} maxLength={playerNameLimit} autoComplete="nickname" required />
        <p className="paper-meta">{t.shows}</p>
        {error && <p role="alert">{t.errors[error]}</p>}
        <div className="paper-actions">
          <Button type="submit" disabled={busy}>{busy ? t.busy : invite ? t.join : t.create}</Button>
          {invite && <Button className="paper-secondary" onClick={() => usePartyStore.setState({ invite: null })}>{t.notNow}</Button>}
        </div>
      </form>
    </Card>
  );
}

/** Who is in the party and what they are doing now. The invite link and the way out are here as well. */
export function PartyPanel() {
  const lang = useLang();
  const t = text[lang];
  const now = useNow();
  const signedIn = useSync(({ link }) => link?.signedIn === true);
  const { party, invite } = usePartyStore();
  const [notice, setNotice] = useState<"copied" | { link: string }>();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<PartyError>();

  if (!signedIn) return (
    <Card className="paper-flow">
      <p>{invite ? <strong>{t.invitedOut}</strong> : t.account}</p>
      <div className="paper-actions"><ButtonLink href="#account">{t.signIn}</ButtonLink></div>
    </Card>
  );
  if (invite) return <EnterForm invite={invite} />;
  if (party === undefined) return <Card><p role="status">{t.connecting}</p></Card>;
  if (party === null) return <EnterForm invite={null} />;

  const doing = ({ online, focusSince, target }: Member) => focusSince !== undefined
    ? t.focusing(Math.max(0, Math.floor((now.getTime() - focusSince) / 60_000)), target) : online ? t.online : t.offline;
  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setNotice("copied");
    } catch { // Not allowed, or not a secure page.
      setNotice({ link });
    }
  }
  async function leave() {
    setError(await leaveParty());
    setLeaving(false);
  }

  return (
    <Card className="paper-list paper-party">
      <h2 className="paper-kicker">{t.party}</h2>
      <ul>
        {party.members.map((member) => (
          <li className="paper-identity" key={member.id}>
            <span className={`paper-avatar ${member.focusSince !== undefined ? "sage" : ""}`} aria-hidden="true">{member.name.slice(0, 1).toUpperCase()}</span>
            <div>
              <h3>{member.name}{member.id === party.me && ` (${t.you})`}</h3>
              <p className="paper-meta">{doing(member)}{member.today && ` \u00b7 ${t.today} \u2713`}{member.damage > 0 && ` \u00b7 Boss Raid: ${member.damage.toLocaleString(lang)}`}</p>
            </div>
            {member.id !== party.me && member.online && (
              <Button className="paper-secondary" onClick={() => cheer(member)}>
                {t.cheer}<span className="sr-only"> {member.name}</span>
              </Button>
            )}
          </li>
        ))}
      </ul>
      {!party.members.some(({ id, online }) => online && id === party.me) && <p className="paper-meta">{t.reconnecting}</p>}
      {party.members.length === 1 && <p>{t.alone}</p>}
      <p className="paper-meta">{t.streakHint}</p>
      {leaving ? (
        <div className="paper-actions">
          {party.members.length === 1 && <p>{t.leaveLast}</p>}
          <Button onClick={() => void leave()}>{t.leave}</Button>
          <Button className="paper-secondary" onClick={() => setLeaving(false)}>{t.stay}</Button>
        </div>
      ) : (
        <div className="paper-actions">
          <Button onClick={() => void copy(inviteLink(party))}>{t.copy}</Button>
          <Button className="paper-secondary" onClick={() => { setError(undefined); setLeaving(true); }}>{t.leave}</Button>
        </div>
      )}
      {typeof notice === "object" && <TextField label={t.link} value={notice.link} readOnly onFocus={(event) => event.target.select()} />}
      <p className="paper-meta" role="status">{notice === "copied" && t.copied}</p>
      {error && <p role="alert">{t.errors[error]}</p>}
    </Card>
  );
}
