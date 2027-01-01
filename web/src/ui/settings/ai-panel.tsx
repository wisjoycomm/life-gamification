import { useEffect } from "react";
import { useLang } from "../../config/language";
import { loadAi, setAiHelp, useAiHelp, useAiStore, watchAi } from "../../store/ai";
import { useSync } from "../../store/syncWorker";
import { Button, ButtonLink, Card } from "../primitives";
import { Switch } from "./parts";

const text = {
  en: {
    title: "Use AI",
    how: "Writes new questions and reads your written answer. Without it, the app uses its own questions and rules.",
    on: (left: number, limit: number) => `On for this device. Left today: ${left} of ${limit} times.`, off: "Off for this device.",
    signIn: "Sign in", retry: "Try again",
    account: "Your server asks the AI for you, so this needs an account.",
    loading: "Asking the server\u2026", offline: "Could not reach the server.",
    unavailable: "This server has no AI yet. Whoever runs it can add a key.",
    sent: "What is sent", notSent: "What is never sent",
    sentItems: ["For new questions: the stat, its level and your language.", "To mark an answer: the stat, the question, your answer and your language."],
    notSentItems: ["Who you are: no name, no email, no account.", "Your Vault, your plan and your progress.", "Your written answers in CHA and SOUL tests. They are about people and values, so they stay on this device."],
    who: "Your server passes this on to Claude, an AI by Anthropic. Anthropic sees the address of the server, not yours.",
    wrong: "AI can be wrong. A test that you do not pass costs nothing, and you can take it again at any time.",
  },
  vi: {
    title: "Dùng AI",
    how: "Viết câu hỏi mới và đọc câu trả lời bạn viết. Không có AI, app dùng câu hỏi có sẵn và tự chấm theo luật riêng.",
    on: (left: number, limit: number) => `Đang bật trên máy này. Hôm nay còn ${left} trên ${limit} lần.`, off: "Đang tắt trên máy này.",
    signIn: "Đăng nhập", retry: "Thử lại",
    account: "Máy chủ của bạn hỏi AI giúp bạn, nên phần này cần tài khoản.",
    loading: "Đang hỏi máy chủ\u2026", offline: "Không kết nối được máy chủ.",
    unavailable: "Máy chủ này chưa có AI. Người quản lý máy chủ có thể thêm khóa.",
    sent: "Những gì được gửi đi", notSent: "Những gì không bao giờ gửi",
    sentItems: ["Để viết câu hỏi mới: chỉ số, bậc của chỉ số và ngôn ngữ của bạn.", "Để chấm câu trả lời: chỉ số, câu hỏi, câu trả lời và ngôn ngữ của bạn."],
    notSentItems: ["Bạn là ai: không có tên, email hay tài khoản.", "Kho cá nhân, kế hoạch và tiến độ của bạn.", "Câu trả lời bạn viết trong bài thi CHA và SOUL. Chúng nói về người quen và giá trị sống của bạn, nên ở lại trên máy này."],
    who: "Máy chủ của bạn chuyển những thứ đó cho Claude, một AI của Anthropic. Anthropic thấy địa chỉ của máy chủ, không thấy địa chỉ của bạn.",
    wrong: "AI có thể sai. Bài thi chưa đạt không làm bạn mất gì, và bạn thi lại lúc nào cũng được.",
  },
};

export function AiPanel() {
  const t = text[useLang()];
  const signedIn = useSync(({ link }) => link?.signedIn === true);
  const on = useAiHelp();
  const { data: ai, failed } = useAiStore();
  useEffect(() => signedIn ? watchAi() : undefined, [signedIn]);

  const state = !signedIn ? t.account : !ai ? (failed ? t.offline : t.loading) : !ai.available ? t.unavailable : on ? t.on(ai.left, ai.limit) : t.off;
  return (
    <>
      <Card className="paper-flow">
        <Switch label={t.title} hint={t.how} checked={on} disabled={!on && !(signedIn && ai?.available)} onChange={setAiHelp} />
        <p role="status" className={!signedIn || (ai ? !ai.available : failed) ? "settings-note paper-ochre" : undefined}>{state}</p>
        {!signedIn && <div className="paper-actions"><ButtonLink href="#account">{t.signIn}</ButtonLink></div>}
        {signedIn && !ai && failed && <div className="paper-actions"><Button onClick={loadAi}>{t.retry}</Button></div>}
      </Card>
      <Card className="paper-flow">
        <h2 className="settings-label">{t.sent}</h2>
        <ul>{t.sentItems.map((item) => <li key={item}>{item}</li>)}</ul>
        <p className="paper-meta">{t.who}</p>
      </Card>
      <Card className="paper-flow">
        <h2 className="settings-label">{t.notSent}</h2>
        <ul>{t.notSentItems.map((item) => <li key={item}>{item}</li>)}</ul>
      </Card>
      <p className="paper-meta">{t.wrong}</p>
    </>
  );
}
