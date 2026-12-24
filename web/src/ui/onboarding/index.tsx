"use client";

import { useEffect, useRef, useState } from "react";
import { initialState, newProfile } from "../../core-engine";
import { generateCalibrationQuiz, type CalibrationResult } from "../../core-engine/question-engine";
import { playerNameLimit, usePlanStore } from "../../store/plan";
import { useStore } from "../../store/store";
import { useSync } from "../../store/syncWorker";
import { Button, Card, TextField } from "../primitives";
import { CalibrationForm } from "../rankup/calibration";
import { SignInForm } from "../settings/account-panel";
import { RestoreBackup } from "../settings/restore-backup";

/** First visit: name, optional 8-axis quiz, then a Lv.1 character. The quiz picks what to train first; it never grants stats. */
export function Onboarding() {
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
    <main className="onboarding paper-screen" lang="vi">
      <header>
        <p className="paper-kicker">LifeOS RPG</p>
        <h1 tabIndex={-1} ref={heading}>
          {result ? "Bạn đã sẵn sàng" : step === "quiz" ? "8 câu hỏi nhanh" : "Biến đời thật thành game nhập vai"}
        </h1>
      </header>
      {result ? (
        <Card className="paper-flow">
          <p>3 trục nên luyện trước: <strong>{result.recommendedFocusAxes.join(" \u00b7 ")}</strong></p>
          <p>Nhiệm vụ mỗi ngày sẽ ưu tiên ba trục này. Mọi chỉ số bắt đầu từ 1.0 và chỉ tăng khi bạn làm thật.</p>
          <Button onClick={start}>Bắt đầu ở Level 1</Button>
        </Card>
      ) : step === "quiz" ? (
        <Card>
          <CalibrationForm quiz={quiz} onResult={setResult} />
          <Button className="paper-secondary" onClick={start}>Bỏ qua, vào luôn</Button>
        </Card>
      ) : (
        <>
          <Card className="paper-flow">
            <ul>
              <li>Bạn có 8 chỉ số: thể lực, trí tuệ, kỹ năng, quan hệ và mục tiêu sống.</li>
              <li>Làm nhiệm vụ hoặc tập trung với Focus Garden để nhận XP.</li>
              <li>Dữ liệu nằm trên máy của bạn. Hãy tải bản sao lưu trong Settings &rarr; Data, hoặc đăng nhập để giữ nhân vật trên máy chủ.</li>
            </ul>
            <TextField label="Tên nhân vật (tùy chọn)" value={name} maxLength={playerNameLimit} autoComplete="nickname" onChange={(event) => setName(event.target.value)} />
            <div className="paper-actions">
              <Button onClick={() => setStep("quiz")}>Làm bài đánh giá 8 câu</Button>
              <Button className="paper-secondary" onClick={start}>Bỏ qua, vào luôn</Button>
            </div>
          </Card>
          <Card>
            {account
              ? <p role="status">Đã đăng nhập <strong>{account}</strong>. Tài khoản này chưa có nhân vật, hãy tạo ở phía trên.</p>
              : <details><summary>Đã có tài khoản? Đăng nhập</summary><SignInForm lang="vi" /></details>}
          </Card>
          <Card><RestoreBackup lang="vi" /></Card>
        </>
      )}
    </main>
  );
}
