"use client";

import { useId, useState } from "react";
import { backupMaxBytes, parseBackup, restoreBackup, type Backup } from "../../store/backup";
import { Button } from "../primitives";

const text = {
  en: {
    pick: "Restore from a backup file",
    found: (date: string, level: number | undefined) => `Backup from ${date}${level ? ` \u00b7 Lv.${level}` : ""}. Restoring replaces everything on this device.`,
    confirm: "Replace & Restore", cancel: "Cancel", busy: "Restoring\u2026",
    invalid: "This file is not a valid LifeOS backup. Nothing was changed.",
    failed: "Restore failed. Your previous data was kept.",
  },
  vi: {
    pick: "Khôi phục từ file sao lưu",
    found: (date: string, level: number | undefined) => `Bản sao lưu ngày ${date}${level ? ` \u00b7 Lv.${level}` : ""}. Khôi phục sẽ thay toàn bộ dữ liệu trên máy này.`,
    confirm: "Thay và khôi phục", cancel: "Hủy", busy: "Đang khôi phục\u2026",
    invalid: "File này không phải bản sao lưu LifeOS hợp lệ. Dữ liệu chưa bị thay đổi.",
    failed: "Khôi phục không thành công. Dữ liệu cũ vẫn được giữ.",
  },
};

export function RestoreBackup({ lang = "en" }: { lang?: keyof typeof text }) {
  const t = text[lang];
  const inputId = useId();
  const [backup, setBackup] = useState<Backup | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pick(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ""; // Let the same file be picked again.
    if (!file) return;
    setError("");
    setBackup(null);
    try {
      if (file.size > backupMaxBytes) throw new Error("Too large");
      setBackup(parseBackup(await file.text()));
    } catch {
      setError(t.invalid);
    }
  }

  async function restore() {
    if (!backup || busy) return;
    setBusy(true);
    try {
      await restoreBackup(backup);
      window.location.hash = "status";
      window.location.reload();
    } catch {
      setError(t.failed);
      setBackup(null);
      setBusy(false);
    }
  }

  return (
    <div className="paper-flow">
      <label htmlFor={inputId}>{t.pick}</label>
      <input id={inputId} className="ui-input" type="file" accept="application/json,.json" disabled={busy}
        onChange={(event) => void pick(event.currentTarget)} />
      {backup && (
        <div className="settings-vault-confirm" role="group">
          <p role="status">{t.found(new Date(backup.exportedAt).toLocaleString(lang), backup.snapshot?.profile.level)}</p>
          <div className="paper-actions">
            <Button disabled={busy} onClick={() => void restore()}>{busy ? t.busy : t.confirm}</Button>
            <Button className="paper-secondary" disabled={busy} onClick={() => setBackup(null)}>{t.cancel}</Button>
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
