import { useState, type FormEvent } from "react";
import { useLang } from "../../config/language";
import { calendarFile, canRemind, removeReminder, setReminder, useReminder, type ReminderProblem } from "../../store/reminder";
import { useSync } from "../../store/syncWorker";
import { Button, ButtonLink, Card, TextField } from "../primitives";

const text = {
  en: {
    title: "Daily reminder",
    how: "One notification a day at this time, also while the app is closed. It comes only if you have done nothing yet that day, and never on a Rest Day. It stops by itself when you have been away for two weeks.",
    time: "Time", on: (time: string) => `On: every day at ${time} on this device.`, off: "Off on this device.",
    turnOn: "Turn on", change: "Save new time", turnOff: "Turn off", busy: "One moment\u2026",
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
    title: "Nhắc mỗi ngày",
    how: "Mỗi ngày một thông báo vào giờ này, kể cả khi app đang đóng. Chỉ nhắc nếu hôm đó bạn chưa làm gì, và không nhắc vào Ngày nghỉ. Khi bạn vắng hai tuần, lời nhắc tự ngừng.",
    time: "Giờ nhắc", on: (time: string) => `Đang bật: mỗi ngày lúc ${time} trên máy này.`, off: "Đang tắt trên máy này.",
    turnOn: "Bật nhắc", change: "Lưu giờ mới", turnOff: "Tắt nhắc", busy: "Chờ một chút\u2026",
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

const timeOf = (form: HTMLFormElement) => String(new FormData(form).get("time"));

export function ReminderPanel() {
  const lang = useLang();
  const t = text[lang];
  const time = useReminder((state) => state.time);
  const signedIn = useSync(({ link }) => link?.signedIn === true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ReminderProblem>();
  const able = canRemind();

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
    const url = URL.createObjectURL(new Blob([calendarFile(timeOf(event.currentTarget), t.event)], { type: "text/calendar" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "lifeos-reminder.ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  const field = <TextField key={time} type="time" name="time" label={t.time} defaultValue={time ?? "20:00"} required />;

  return (
    <>
      <Card className="paper-flow">
        <h2 className="paper-kicker">{t.title}</h2>
        <p className="paper-meta">{able ? t.how : t.cannot}</p>
        {able && !signedIn && <p>{t.account}</p>}
        {able && signedIn && (
          <form className="paper-form" onSubmit={(event) => {
            event.preventDefault();
            const next = timeOf(event.currentTarget);
            void run(() => setReminder(next, lang));
          }}>
            {field}
            <div className="paper-actions">
              <Button type="submit" disabled={busy}>{busy ? t.busy : time ? t.change : t.turnOn}</Button>
            </div>
          </form>
        )}
        {problem && <p role="alert">{t.problems[problem]}</p>}
        {able && time !== undefined && <p role="status">{time ? t.on(time) : t.off}</p>}
        <div className="paper-actions">
          {able && !signedIn && <ButtonLink href="#account">{t.signIn}</ButtonLink>}
          {time && <Button className="paper-secondary" disabled={busy} onClick={() => void run(removeReminder)}>{t.turnOff}</Button>}
        </div>
      </Card>
      {(!able || !signedIn || problem === "blocked") && (
        <Card className="paper-flow">
          <h2 className="paper-kicker">{t.calendar}</h2>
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
