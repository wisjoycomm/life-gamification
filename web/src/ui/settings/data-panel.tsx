"use client";

import { useEffect, useState } from "react";
import { createBackup } from "../../store/backup";
import { playerNameLimit, usePlanStore } from "../../store/plan";
import { Button, Card, TextField } from "../primitives";
import { RestoreBackup } from "./restore-backup";

export function DataPanel({ readableNotes }: { readableNotes: boolean }) {
  const playerName = usePlanStore((state) => state.plan?.playerName ?? "");
  const setPlayer = usePlanStore((state) => state.setPlayer);
  const [persisted, setPersisted] = useState<boolean>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted, () => {});
  }, []);

  async function keepData() {
    const kept = await navigator.storage.persist().catch(() => false);
    setPersisted(kept);
    setNotice(kept ? "" : "The browser refused. Installing the app or visiting more often can help. Keep a backup file.");
  }

  async function download() {
    setError("");
    try {
      const backup = await createBackup();
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `lifeos-backup-${backup.exportedAt.slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setNotice("Backup file created. Keep it somewhere outside this browser.");
    } catch {
      setError("Could not create the backup. Try again.");
    }
  }

  return (
    <>
      <Card>
        <form className="paper-flow" key={playerName} onSubmit={(event) => {
          event.preventDefault();
          setPlayer({ name: (event.currentTarget.elements.namedItem("name") as HTMLInputElement).value });
          setNotice("Name saved.");
        }}>
          <TextField name="name" label="Player name" defaultValue={playerName} maxLength={playerNameLimit} autoComplete="nickname" />
          <div className="paper-actions"><Button type="submit">Save name</Button></div>
        </form>
      </Card>
      <Card className="paper-flow">
        <h2 className="paper-kicker">Backup</h2>
        <p className="paper-meta">
          Plan, garden, journal, vault and player name live only in this browser. So does your character, unless you are signed in.
          Clearing site data deletes them, so download a backup from time to time.
        </p>
        <p className={readableNotes ? "paper-ochre" : "paper-meta"}>
          {readableNotes
            ? "Personal Vault has no password: Friends and SOUL notes will be readable by anyone who opens the file."
            : "Friends and SOUL stay encrypted in the file. You need your Vault password or recovery key to open them after a restore."}
        </p>
        <div className="paper-actions"><Button onClick={() => void download()}>Download backup</Button></div>
        <RestoreBackup />
      </Card>
      {persisted !== undefined && (
        <Card className="paper-flow">
          <div className="paper-row">
            <h2 className="paper-kicker">Browser storage</h2>
            <span className={persisted ? "paper-pill paper-sage" : "paper-pill"}>{persisted ? "Protected" : "May be cleared"}</span>
          </div>
          {!persisted && <>
            <p className="paper-meta">Browsers can delete site data when disk space runs low. Ask this one to keep yours.</p>
            <div className="paper-actions"><Button className="paper-secondary" onClick={() => void keepData()}>Keep my data</Button></div>
          </>}
        </Card>
      )}
      <p role="status">{notice}</p>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
