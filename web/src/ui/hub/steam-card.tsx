import { useEffect, useState } from "react";
import { useLang } from "../../config/language";
import {
  collectSteam, linkSteam, loadSteam, setSteamLimit, steamLimits, unlinkSteam, useSteamStore, watchSteam, type Steam,
} from "../../store/steam";
import { useSync } from "../../store/syncWorker";
import { Button, ButtonLink, Card } from "../primitives";

/** Like "3h 20m", never split over two lines. */
const time = (hour: string, minute: string) => (minutes: number) => {
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return [hours > 0 && `${hours}${hour}`, (rest > 0 || hours === 0) && `${rest}${minute}`].filter(Boolean).join("\u00a0");
};

const text = {
  en: {
    kicker: "STEAM BRIDGE", title: "Steam playtime & achievements", time: time("h", "m"),
    hint: "Set a weekly limit for your games. Each week within it gives you WIS XP. Your latest achievements show up here too.",
    privacy: "You sign in on Steam's own page. LifeOS only reads the name, playtime and achievements that your profile shows.",
    signIn: "Steam needs an account on this server.", toAccount: "Sign in", link: "Link Steam", linkFailed: "Steam did not confirm the sign-in. Please try again.",
    loading: "Asking the server\u2026", offline: "Could not reach the server.", retry: "Try again",
    unavailable: "This server cannot ask Steam yet. Whoever runs it can add a key.",
    hidden: "Steam hides your playtime. In your Steam profile, open Edit Profile, then Privacy Settings. Make your profile and Game details public, and switch off the option that keeps your playtime private.",
    again: "Check again",
    week: "This week", of: (played: string, limit: string) => `${played} of ${limit}`, looked: (when: string) => `as of ${when}`, since: (day: string) => `counted since ${day}`,
    over: (time: string, when: string) => `${time} over your limit. It costs you nothing, and a new week begins ${when}.`,
    limit: "Weekly limit", none: "No limit", hours: (hours: number) => `${hours}h`, rule: (xp: number) => `A week within your limit gives +${xp} WIS XP.`,
    from: (when: string, limit: string) => `From ${when}: ${limit}.`, later: (when: string) => `A new limit counts from ${when}.`, today: "Today a new limit still counts for this week.",
    kept: (played: string, limit: string) => `Last week you played ${played} of ${limit}. Well kept!`, collect: (xp: number) => `Collect +${xp} WIS XP`,
    paid: (xp: number) => `Last week was within your limit: +${xp} WIS XP.`, broken: (played: string, limit: string) => `Last week you played ${played} of ${limit}. This week is a new try.`,
    achievements: "Latest achievements", unlink: "Unlink Steam",
  },
  vi: {
    kicker: "CẦU NỐI STEAM", title: "Giờ chơi & thành tích Steam", time: time("\u00a0giờ", "\u00a0phút"),
    hint: "Đặt giới hạn giờ chơi mỗi tuần. Tuần nào giữ được, bạn nhận WIS XP. Thành tích mới nhất cũng hiện ở đây.",
    privacy: "Bạn đăng nhập trên trang của chính Steam. LifeOS chỉ đọc tên, giờ chơi và thành tích mà hồ sơ của bạn cho xem.",
    signIn: "Steam cần một tài khoản trên máy chủ này.", toAccount: "Đăng nhập", link: "Liên kết Steam", linkFailed: "Steam không xác nhận lần đăng nhập này. Bạn thử lại nhé.",
    loading: "Đang hỏi máy chủ\u2026", offline: "Không kết nối được máy chủ.", retry: "Thử lại",
    unavailable: "Máy chủ này chưa hỏi được Steam. Người quản lý máy chủ có thể thêm khóa.",
    hidden: "Steam đang ẩn giờ chơi của bạn. Trong hồ sơ Steam, mở Chỉnh sửa hồ sơ (Edit Profile), rồi Cài đặt riêng tư (Privacy Settings). Để hồ sơ và Chi tiết trò chơi (Game details) ở mức công khai, và tắt tùy chọn giữ kín giờ chơi.",
    again: "Kiểm tra lại",
    week: "Tuần này", of: (played: string, limit: string) => `${played} / ${limit}`, looked: (when: string) => `lúc ${when}`, since: (day: string) => `tính từ ${day}`,
    over: (time: string, when: string) => `Quá giới hạn ${time}. Bạn không mất gì, và tuần mới bắt đầu lúc ${when}.`,
    limit: "Giới hạn mỗi tuần", none: "Không giới hạn", hours: (hours: number) => `${hours}\u00a0giờ`, rule: (xp: number) => `Tuần nào trong giới hạn được +${xp} WIS XP.`,
    from: (when: string, limit: string) => `Từ ${when}: ${limit}.`, later: (when: string) => `Giới hạn mới tính từ ${when}.`, today: "Hôm nay giới hạn mới vẫn tính cho tuần này.",
    kept: (played: string, limit: string) => `Tuần trước bạn chơi ${played} / ${limit}. Giữ lời tốt lắm!`, collect: (xp: number) => `Nhận +${xp} WIS XP`,
    paid: (xp: number) => `Tuần trước bạn giữ được giới hạn: +${xp} WIS XP.`, broken: (played: string, limit: string) => `Tuần trước bạn chơi ${played} / ${limit}. Tuần này là một lần thử mới.`,
    achievements: "Thành tích mới nhất", unlink: "Hủy liên kết Steam",
  },
};
const day = 86_400_000;

/** The week of a linked account. */
function Week({ steam: { minutes, limit, next, last, since, looked, now, ends, games, achievements, xp }, busy }: { steam: Steam; busy: boolean }) {
  const lang = useLang();
  const t = text[lang];
  const date = (value: string, options: Intl.DateTimeFormatOptions) => new Date(value).toLocaleString(lang, options);
  const hours = (value: number) => (value ? t.hours(value) : t.none);
  const nextWeek = date(ends, { weekday: "long", hour: "2-digit", minute: "2-digit" });
  const over = limit > 0 && minutes > limit * 60;
  const details = [
    looked && t.looked(date(looked, { weekday: "short", hour: "2-digit", minute: "2-digit" })),
    since && Date.parse(ends) - Date.parse(since) < 6.5 * day && t.since(date(since, { weekday: "long", day: "numeric", month: "numeric" })), // Linked in the middle of it.
  ].filter(Boolean);
  return <>
    {last && <div className={`steam-last ${last.kept ? "steam-kept" : ""}`}>
      <p role="status">{last.paid ? t.paid(xp) : (last.kept ? t.kept : t.broken)(t.time(last.minutes), t.hours(last.limit))}</p>
      {last.kept && !last.paid && <Button disabled={busy} onClick={() => void collectSteam()}>{t.collect(xp)}</Button>}
    </div>}
    <div className="steam-columns">
      <div>
        <h4>{t.week}: {limit ? t.of(t.time(minutes), t.hours(limit)) : t.time(minutes)}</h4>
        {limit > 0 && <progress className={over ? "steam-over" : ""} aria-label={t.week} value={Math.min(minutes, limit * 60)} max={limit * 60} />}
        <p className="steam-details">{details.join(" \u00b7 ")}</p>
        {over && <p>{t.over(t.time(minutes - limit * 60), nextWeek)}</p>}
        {games.length > 0 && <ul>{games.map((game) => <li key={game.name}>{game.name} &middot; {t.time(game.minutes)}</li>)}</ul>}
      </div>
      <div>
        <label>
          {t.limit}
          <select className="ui-input" value={next} disabled={busy} onChange={(event) => void setSteamLimit(Number(event.target.value))}>
            {steamLimits.map((value) => <option key={value} value={value}>{hours(value)}</option>)}
          </select>
        </label>
        <p>{next !== limit && `${t.from(nextWeek, hours(next))} `}{t.rule(xp)}{next === limit && ` ${Date.parse(ends) - Date.parse(now) > 6 * day ? t.today : t.later(nextWeek)}`}</p>
      </div>
      {achievements.length > 0 && <div>
        <h4>{t.achievements}</h4>
        <ul>{achievements.map(({ game, name, at }) => <li key={game + name}>{name} &middot; {game} &middot; {date(at, { day: "numeric", month: "numeric", year: "numeric" })}</li>)}</ul>
      </div>}
    </div>
  </>;
}

export function SteamCard() {
  const lang = useLang();
  const t = text[lang];
  const signedIn = useSync(({ link }) => link?.signedIn === true);
  const { data: steam, busy, failed } = useSteamStore();
  const [leaving, setLeaving] = useState(false);
  const [linkFailed, setLinkFailed] = useState(false);
  useEffect(() => signedIn ? watchSteam() : undefined, [signedIn]);
  useEffect(() => {
    if (new URLSearchParams(location.search).get("steam") !== "failed") return;
    setLinkFailed(true);
    history.replaceState(history.state, "", location.pathname + location.hash);
  }, []);
  function link() {
    setLeaving(true);
    setLinkFailed(false);
    linkSteam().catch(() => {
      setLeaving(false);
      setLinkFailed(true);
    });
  }

  function state() {
    if (!signedIn) return <><p>{t.hint}</p><p>{t.signIn}</p><ButtonLink href="#account">{t.toAccount}</ButtonLink></>;
    if (!steam) return failed ? <><p role="alert">{t.offline}</p><Button onClick={loadSteam}>{t.retry}</Button></> : <p role="status">{t.loading}</p>;
    if (!steam.available) return <><p>{t.hint}</p><p>{t.unavailable}</p></>;
    if (!steam.account) return <><p>{t.hint}</p><p>{t.privacy}</p><Button disabled={leaving} onClick={link}>{t.link}</Button></>;
    return <>
      {steam.account.hidden ? <><p role="status">{t.hidden}</p><Button disabled={busy} onClick={loadSteam}>{t.again}</Button></> : <Week steam={steam} busy={busy} />}
      {failed && <p role="alert">{t.offline}</p>}
      <Button className="steam-unlink" disabled={busy} onClick={() => void unlinkSteam()}>{t.unlink}</Button>
    </>;
  }
  return (
    <Card className="hub-steam">
      <h2 className="hub-kicker">{t.kicker}</h2>
      <h3>{steam?.account?.name || t.title}</h3>
      {linkFailed && <p role="alert">{t.linkFailed}</p>}
      {state()}
    </Card>
  );
}
