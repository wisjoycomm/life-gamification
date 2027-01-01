"use client";

import { useEffect, useRef, useState } from "react";
import { useLang } from "../../config/language";
import { isApp } from "../../platform";
import { initialState, newProfile } from "../../core-engine";
import { generateCalibrationQuiz, type CalibrationResult } from "../../core-engine/question-engine";
import { playerNameLimit, usePlanStore } from "../../store/plan";
import { useStore } from "../../store/store";
import { useSync } from "../../store/syncWorker";
import { Button, Card, TextField } from "../primitives";
import { CalibrationForm } from "../rankup/calibration";
import { SignInForm } from "../settings/account-panel";
import { LanguageSwitch } from "../settings/language-switch";
import { RestoreBackup } from "../settings/restore-backup";

const text = {
  en: {
    ready: "You are ready", quiz: "8 quick questions", welcome: "Turn real life into a role-playing game",
    first: "3 stats to train first:", plan: "Daily quests put these three first. Every stat starts at 1.0 and only grows when you really do things.",
    start: "Start at Level 1", skip: "Skip and start",
    intro: [
      "You have 8 stats: body, mind, skills, relationships and life goals.",
      "Do quests or focus with Focus Garden to earn XP.",
      "Your data stays on your device. Download a backup in Settings \u2192 Backup, or sign in to keep your character on the server.",
    ],
    introApp: "Your data stays on this phone. Played on the website? Download a backup there and restore it below.",
    name: "Player name (optional)", takeQuiz: "Answer 8 quick questions",
    signedIn: (email: string) => <>Signed in as <strong>{email}</strong>. This account has no character yet. Create one above.</>,
    haveAccount: "Have an account? Sign in",
  },
  vi: {
    ready: "Bạn đã sẵn sàng", quiz: "8 câu hỏi nhanh", welcome: "Biến đời thật thành game nhập vai",
    first: "3 trục nên luyện trước:", plan: "Nhiệm vụ mỗi ngày sẽ ưu tiên ba trục này. Mọi chỉ số bắt đầu từ 1.0 và chỉ tăng khi bạn làm thật.",
    start: "Bắt đầu ở Level 1", skip: "Bỏ qua, vào luôn",
    intro: [
      "Bạn có 8 chỉ số: thể lực, trí tuệ, kỹ năng, quan hệ và mục tiêu sống.",
      "Làm nhiệm vụ hoặc tập trung với Focus Garden để nhận XP.",
      "Dữ liệu nằm trên máy của bạn. Hãy tải bản sao lưu trong Cài đặt \u2192 Sao lưu, hoặc đăng nhập để giữ nhân vật trên máy chủ.",
    ],
    introApp: "Dữ liệu chỉ nằm trên máy này. Đã chơi trên web? Tải bản sao lưu ở đó rồi khôi phục bên dưới.",
    name: "Tên nhân vật (tùy chọn)", takeQuiz: "Làm bài đánh giá 8 câu",
    signedIn: (email: string) => <>Đã đăng nhập <strong>{email}</strong>. Tài khoản này chưa có nhân vật, hãy tạo ở phía trên.</>,
    haveAccount: "Đã có tài khoản? Đăng nhập",
  },
};

/** First visit: name, optional 8-axis quiz, then a Lv.1 character. The quiz picks what to train first; it never grants stats. */
export function Onboarding() {
  const t = text[useLang()];
  const setPlayer = usePlanStore((state) => state.setPlayer);
  const setEngine = useStore((state) => state.setEngine);
  const account = useSync((state) => state.link?.signedIn ? state.link.account.email : undefined);
  const [step, setStep] = useState<"welcome" | "quiz">("welcome");
  const [name, setName] = useState("");
  const [quiz] = useState(() => generateCalibrationQuiz());
  const [result, setResult] = useState<CalibrationResult | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
    window.scrollTo(0, 0);
  }, [step, result]);

  function start() {
    setPlayer({ name, focusAxes: result?.recommendedFocusAxes });
    void navigator.storage?.persist?.().catch(() => {});
    // Memory is updated first, so play continues even if this save fails; the next action saves again.
    void setEngine(initialState(newProfile(new Date().toISOString()))).catch(() => {});
  }

  return (
    <main className="onboarding paper-screen">
      <LanguageSwitch />
      <header>
        <p className="paper-kicker">LifeOS RPG</p>
        <h1 tabIndex={-1} ref={heading}>
          {result ? t.ready : t[step]}
        </h1>
      </header>
      {result ? (
        <Card className="paper-flow">
          <p>{t.first} <strong>{result.recommendedFocusAxes.join(" \u00b7 ")}</strong></p>
          <p>{t.plan}</p>
          <Button onClick={start}>{t.start}</Button>
        </Card>
      ) : step === "quiz" ? (
        <Card>
          <CalibrationForm quiz={quiz} onResult={setResult} />
          <Button className="paper-secondary" onClick={start}>{t.skip}</Button>
        </Card>
      ) : (
        <>
          <Card className="paper-flow">
            <ul>{(isApp ? [...t.intro.slice(0, 2), t.introApp] : t.intro).map((line) => <li key={line}>{line}</li>)}</ul>
            <TextField label={t.name} value={name} maxLength={playerNameLimit} autoComplete="nickname" onChange={(event) => setName(event.target.value)} />
            <div className="paper-actions">
              <Button onClick={() => setStep("quiz")}>{t.takeQuiz}</Button>
              <Button className="paper-secondary" onClick={start}>{t.skip}</Button>
            </div>
          </Card>
          {!isApp && <Card>
            {account
              ? <p role="status">{t.signedIn(account)}</p>
              : <details><summary>{t.haveAccount}</summary><SignInForm /></details>}
          </Card>}
          <Card><RestoreBackup /></Card>
        </>
      )}
    </main>
  );
}
