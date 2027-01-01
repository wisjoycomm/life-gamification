import { useState, type FormEvent } from "react";
import { useLang } from "../../config/language";
import { saveFile } from "../../platform";
import { calendarFile, canRemind, removeReminder, setReminder, useReminder, type ReminderProblem } from "../../store/reminder";
import { useSync } from "../../store/syncWorker";
import { Button, ButtonLink, Card, TextField } from "../primitives";
import { Switch } from "./parts";

const text = {
  en: {
    title: "Send a notification",
    how: "Only on days when you have done nothing yet.", more: "It comes while the app is closed too, never on a Rest Day, and stops by itself after two weeks away.",
    time: "Time", on: (time: string) => `On: every day at ${time} on this device.`, off: "Off on this device.",
    change: "Save new time", busy: "One moment\u2026",
    account: "The server sends the reminder, so it also comes while the app is closed. This needs an account.", signIn: "Sign in",
    cannot: "This browser cannot take notifications for a closed app. On an iPhone or iPad, first add the app to the Home Screen, then open it from there.",
    calendar: "In your calendar", calendarHow: "Works without an account: a daily event with an alert for the calendar of this device. It comes every day, whatever you have done.",
    download: "Download calendar file", event: "LifeOS RPG: one quest for today",
    problems: {
      denied: "Notifications are blocked for this page. Allow them in the settings of the browser, then try again.",
      offline: "Could not reach the server. Try again later.",
      blocked: "This browser refused the notifications. Some browsers have them switched off. Try another one, or use the calendar file below.",
    },
  },
  vi: {
    title: "Gửi thông báo",
    how: "Chỉ nhắc vào hôm bạn chưa làm gì.", more: "Nhắc cả khi app đang đóng, không nhắc vào Ngày nghỉ, và tự ngừng khi bạn vắng hai tuần.",
    time: "Giờ nhắc", on: (time: string) => `Đang bật: mỗi ngày lúc ${time} trên máy này.`, off: "Đang tắt trên máy này.",
    change: "Lưu giờ mới", busy: "Chờ một chút\u2026",
    account: "Máy chủ gửi lời nhắc, nên thông báo đến cả khi app đang đóng. Vì vậy phần này cần tài khoản.", signIn: "Đăng nhập",
    cannot: "Trình duyệt này không nhận được thông báo khi app đang đóng. Trên iPhone hoặc iPad, hãy thêm app vào Màn hình chính trước, rồi mở app từ đó.",
    calendar: "Trong lịch của bạn", calendarHow: "Không cần tài khoản: một sự kiện lặp lại mỗi ngày có chuông báo, dùng cho ứng dụng lịch trên máy này. Lịch nhắc mỗi ngày, dù bạn đã làm gì hay chưa.",
    download: "Tải file lịch", event: "LifeOS RPG: một nhiệm vụ cho hôm nay",
    problems: {
      denied: "Thông báo của trang này đang bị chặn. Hãy cho phép trong cài đặt của trình duyệt rồi thử lại.",
      offline: "Không kết nối được máy chủ. Hãy thử lại sau.",
      blocked: "Trình duyệt này từ chối thông báo. Một số trình duyệt tắt sẵn phần này. Hãy thử trình duyệt khác, hoặc dùng file lịch bên dưới.",
    },
  },
} satisfies Record<string, { problems: Record<ReminderProblem, string>; [key: string]: unknown }>;

export function ReminderPanel() {
  const lang = useLang();
  const t = text[lang];
  const time = useReminder((state) => state.time);
  const signedIn = useSync(({ link }) => link?.signedIn === true);
  const [draft, setDraft] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ReminderProblem>();
  const able = canRemind();

  const chosen = draft ?? time ?? "20:00";

  async function run(work: () => Promise<ReminderProblem | void>) {
    if (busy) return;
    setBusy(true);
    setProblem(undefined);
    try {
      setProblem(await work() ?? undefined);
    } finally {
      setBusy(false);
    }
  }
  function download(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void saveFile("lifeos-reminder.ics", new Blob([calendarFile(chosen, t.event)], { type: "text/calendar" }));
  }
  const field = <TextField type="time" name="time" label={t.time} value={chosen} onChange={(event) => setDraft(event.target.value)} required />;

  return (
    <>
      <Card className="paper-flow">
        <Switch label={t.title} hint={t.how} checked={Boolean(time)} disabled={busy || (!time && (!able || !signedIn || !chosen))}
          onChange={(on) => void run(on ? () => setReminder(chosen, lang) : removeReminder)} />
        {!able ? <p className="settings-note paper-ochre">{t.cannot}</p> : !signedIn ? (
          <>
            <p className="settings-note paper-ochre">{t.account}</p>
            <div className="paper-actions"><ButtonLink href="#account">{t.signIn}</ButtonLink></div>
          </>
        ) : (
          <form className="settings-name" onSubmit={(event) => { event.preventDefault(); void run(() => setReminder(chosen, lang)); }}>
            {field}
            {time && chosen !== time && <Button type="submit" disabled={busy}>{t.change}</Button>}
          </form>
        )}
        {problem && <p role="alert">{t.problems[problem]}</p>}
        {able && signedIn && <p role="status">{busy ? t.busy : time === undefined ? "" : time ? t.on(time) : t.off}</p>}
        {able && <p className="paper-meta">{t.more}</p>}
      </Card>
      {(!able || !signedIn || problem === "blocked") && (
        <Card className="paper-flow">
          <h2 className="settings-label">{t.calendar}</h2>
          <p className="paper-meta">{t.calendarHow}</p>
          <form className="paper-form" onSubmit={download}>
            {field}
            <div className="paper-actions"><Button type="submit" className="paper-secondary">{t.download}</Button></div>
          </form>
        </Card>
      )}
    </>
  );
}
