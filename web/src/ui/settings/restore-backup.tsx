"use client";

import { useId, useState } from "react";
import { useLang } from "../../config/language";
import { backupMaxBytes, parseBackup, restoreBackup, type Backup } from "../../store/backup";
import { pauseSync, reloadOtherTabs, useSync } from "../../store/syncWorker";
import { Button } from "../primitives";
import "./settings.css";

const text = {
  en: {
    pick: "Restore from a backup file", hint: "Replaces everything on this device.", choose: "Choose file",
    found: (date: string, level: number | undefined) => `Backup from ${date}${level ? ` \u00b7 Lv.${level}` : ""}. Restoring replaces everything on this device.`,
    signIn: "You will have to sign in to your account again.",
    confirm: "Replace & Restore", cancel: "Cancel", busy: "Restoring\u2026",
    invalid: "This file is not a valid LifeOS backup. Nothing was changed.",
    failed: "Restore failed. Your previous data was kept.",
  },
  vi: {
    pick: "Khôi phục từ file sao lưu", hint: "Thay toàn bộ dữ liệu trên máy này.", choose: "Chọn file",
    found: (date: string, level: number | undefined) => `Bản sao lưu lúc ${date}${level ? ` \u00b7 Lv.${level}` : ""}. Khôi phục sẽ thay toàn bộ dữ liệu trên máy này.`,
    signIn: "Sau đó bạn cần đăng nhập lại tài khoản.",
    confirm: "Thay và khôi phục", cancel: "Hủy", busy: "Đang khôi phục\u2026",
    invalid: "File này không phải bản sao lưu LifeOS hợp lệ. Dữ liệu chưa bị thay đổi.",
    failed: "Khôi phục không thành công. Dữ liệu cũ vẫn được giữ.",
  },
};

export function RestoreBackup() {
  const lang = useLang();
  const t = text[lang];
  const inputId = useId();
  const linked = useSync((state) => state.link !== null);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"invalid" | "failed">();

  async function pick(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ""; // Let the same file be picked again.
    if (!file) return;
    setError(undefined);
    setBackup(null);
    try {
      if (file.size > backupMaxBytes) throw new Error("Too large");
      setBackup(parseBackup(await file.text()));
    } catch {
      setError("invalid");
    }
  }

  async function restore() {
    if (!backup || busy) return;
    setBusy(true);
    const resumeSync = pauseSync();
    try {
      await restoreBackup(backup);
      reloadOtherTabs();
      window.location.hash = "focus";
      window.location.reload();
    } catch {
      resumeSync();
      setError("failed");
      setBackup(null);
      setBusy(false);
    }
  }

  return (
    <div className="paper-flow">
      <div className="paper-row">
        <div>
          <label className="settings-label" htmlFor={inputId}>{t.pick}</label>
          <p className="paper-meta">{t.hint}</p>
        </div>
        {/* The button of the browser speaks the language of the browser, so this one stands in for it. */}
        <label className="ui-button paper-secondary settings-file">
          <span aria-hidden="true">{t.choose}</span>
          <input id={inputId} className="sr-only" type="file" accept="application/json,.json" aria-label={t.pick} disabled={busy}
            onChange={(event) => void pick(event.currentTarget)} />
        </label>
      </div>
      {backup && (
        <div className="settings-vault-confirm" role="group">
          <p role="status">{t.found(new Date(backup.exportedAt).toLocaleString(lang), backup.snapshot?.profile.level)} {linked && t.signIn}</p>
          <div className="paper-actions">
            <Button disabled={busy} onClick={() => void restore()}>{busy ? t.busy : t.confirm}</Button>
            <Button className="paper-secondary" disabled={busy} onClick={() => setBackup(null)}>{t.cancel}</Button>
          </div>
        </div>
      )}
      {error && <p role="alert">{t[error]}</p>}
    </div>
  );
}
