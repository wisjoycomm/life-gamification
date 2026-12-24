"use client";

import { useEffect, useState } from "react";
import { useLang } from "../../config/language";
import { createBackup } from "../../store/backup";
import { playerNameLimit, usePlanStore } from "../../store/plan";
import { Button, Card, TextField } from "../primitives";
import { RestoreBackup } from "./restore-backup";

const text = {
  en: {
    refused: "The browser refused. Installing the app or visiting more often can help. Keep a backup file.",
    created: "Backup file created. Keep it somewhere outside this browser.",
    failed: "Could not create the backup. Try again.",
    saved: "Name saved.",
    name: "Player name", saveName: "Save name",
    backup: "Backup",
    onlyHere: "Plan, garden, journal, vault and player name live only in this browser. So does your character, unless you are signed in. Clearing site data deletes them, so download a backup from time to time.",
    readable: "Personal Vault has no password: Friends and SOUL notes will be readable by anyone who opens the file.",
    encrypted: "Friends and SOUL stay encrypted in the file. You need your Vault password or recovery key to open them after a restore.",
    download: "Download backup",
    storage: "Browser storage", kept: "Protected", atRisk: "May be cleared",
    ask: "Browsers can delete site data when disk space runs low. Ask this one to keep yours.", keep: "Keep my data",
  },
  vi: {
    refused: "Trình duyệt từ chối. Cài app hoặc mở app thường xuyên hơn có thể giúp được. Hãy giữ một file sao lưu.",
    created: "Đã tạo file sao lưu. Hãy cất file ở nơi khác, ngoài trình duyệt này.",
    failed: "Không tạo được bản sao lưu. Hãy thử lại.",
    saved: "Đã lưu tên.",
    name: "Tên nhân vật", saveName: "Lưu tên",
    backup: "Sao lưu",
    onlyHere: "Kế hoạch, khu vườn, nhật ký, kho và tên nhân vật chỉ nằm trong trình duyệt này. Nhân vật cũng vậy, trừ khi bạn đăng nhập. Xóa dữ liệu trang web sẽ xóa hết, nên thỉnh thoảng hãy tải bản sao lưu.",
    readable: "Kho cá nhân chưa có mật khẩu: ai mở file cũng đọc được ghi chú Bạn bè và SOUL.",
    encrypted: "Bạn bè và SOUL vẫn được mã hóa trong file. Sau khi khôi phục, bạn cần mật khẩu kho hoặc khóa khôi phục để mở.",
    download: "Tải bản sao lưu",
    storage: "Bộ nhớ trình duyệt", kept: "Được giữ lại", atRisk: "Có thể bị xóa",
    ask: "Trình duyệt có thể xóa dữ liệu trang web khi máy gần hết bộ nhớ. Hãy yêu cầu trình duyệt này giữ dữ liệu của bạn.", keep: "Giữ dữ liệu của tôi",
  },
};

export function DataPanel({ readableNotes }: { readableNotes: boolean }) {
  const t = text[useLang()];
  const playerName = usePlanStore((state) => state.plan?.playerName ?? "");
  const setPlayer = usePlanStore((state) => state.setPlayer);
  const [persisted, setPersisted] = useState<boolean>();
  const [notice, setNotice] = useState<"refused" | "created" | "saved">();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted, () => {});
  }, []);

  async function keepData() {
    const kept = await navigator.storage.persist().catch(() => false);
    setPersisted(kept);
    setNotice(kept ? undefined : "refused");
  }

  async function download() {
    setFailed(false);
    try {
      const backup = await createBackup();
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `lifeos-backup-${backup.exportedAt.slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setNotice("created");
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <Card>
        <form className="paper-flow" key={playerName} onSubmit={(event) => {
          event.preventDefault();
          setPlayer({ name: (event.currentTarget.elements.namedItem("name") as HTMLInputElement).value });
          setNotice("saved");
        }}>
          <TextField name="name" label={t.name} defaultValue={playerName} maxLength={playerNameLimit} autoComplete="nickname" />
          <div className="paper-actions"><Button type="submit">{t.saveName}</Button></div>
        </form>
      </Card>
      <Card className="paper-flow">
        <h2 className="paper-kicker">{t.backup}</h2>
        <p className="paper-meta">{t.onlyHere}</p>
        <p className={readableNotes ? "paper-ochre" : "paper-meta"}>{readableNotes ? t.readable : t.encrypted}</p>
        <div className="paper-actions"><Button onClick={() => void download()}>{t.download}</Button></div>
        <RestoreBackup />
      </Card>
      {persisted !== undefined && (
        <Card className="paper-flow">
          <div className="paper-row">
            <h2 className="paper-kicker">{t.storage}</h2>
            <span className={persisted ? "paper-pill paper-sage" : "paper-pill"}>{persisted ? t.kept : t.atRisk}</span>
          </div>
          {!persisted && <>
            <p className="paper-meta">{t.ask}</p>
            <div className="paper-actions"><Button className="paper-secondary" onClick={() => void keepData()}>{t.keep}</Button></div>
          </>}
        </Card>
      )}
      <p role="status">{notice && t[notice]}</p>
      {failed && <p role="alert">{t.failed}</p>}
    </>
  );
}
