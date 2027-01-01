"use client";

import { cheats, isCheatEnabled, setCheatEnabled, subscribeCheat } from "../../config/cheats";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { useLang } from "../../config/language";
import { isApp } from "../../platform";
import { useAiHelp } from "../../store/ai";
import { usePlanStore } from "../../store/plan";
import { useReminder } from "../../store/reminder";
import { useStore } from "../../store/store";
import { syncLabel, useSync } from "../../store/syncWorker";
import { Button, ButtonLink, Card } from "../primitives";
import type { SettingsPage } from "../shell/navigation";
import { usePremium } from "../use-premium";
import { useVault } from "../vault";
import { AccountPanel, NamePanel } from "./account-panel";
import { AiPanel } from "./ai-panel";
import { BackupPanel } from "./backup-panel";
import { LanguageList, languageNames } from "./language-switch";
import { SettingsBack, SettingsGroup, SettingsIcon, SettingsRow } from "./parts";
import { PrivacyPanel, useVaultStatus } from "./privacy-panel";
import { ReminderPanel } from "./reminder-panel";

const text = {
  en: {
    title: "Settings", groups: { app: "App", data: "Data and privacy", more: "Activities", dev: "For developers" },
    pages: { account: "Profile and account", language: "Language", reminder: "Daily reminder", ai: "AI for tests", privacy: "Personal Vault", backup: "Backup", dev: "Dev tools" },
    plan: "Weekly plan", friends: "Friends", free: "Free", active: "Active", premium: "Premium",
    noName: "No name yet", noAccount: "Not signed in", onPhone: "Only on this phone", on: "On", off: "Off",
  },
  vi: {
    title: "Cài đặt", groups: { app: "Ứng dụng", data: "Dữ liệu và riêng tư", more: "Hoạt động", dev: "Cho người phát triển" },
    pages: { account: "Hồ sơ và tài khoản", language: "Ngôn ngữ", reminder: "Nhắc mỗi ngày", ai: "AI cho bài thi", privacy: "Kho cá nhân", backup: "Sao lưu", dev: "Công cụ Dev" },
    plan: "Kế hoạch tuần", friends: "Bạn bè", free: "Miễn phí", active: "Đang dùng", premium: "Premium",
    noName: "Chưa có tên", noAccount: "Chưa đăng nhập", onPhone: "Chỉ trên máy này", on: "Bật", off: "Tắt",
  },
};

/** A list in groups. Each line opens a page of its own; on a wide screen the page stands beside the list. */
export function SettingsScreen({ page: asked }: { page?: SettingsPage }) {
  const lang = useLang();
  const t = text[lang];
  // The phone app has no account yet (.docs/mobile-app.md, stage 4), and the reminder and AI need one.
  const missing = (isApp && (asked === "reminder" || asked === "ai")) || (!cheats && asked === "dev");
  const page = missing ? undefined : asked;

  // The list goes away when a page opens, and the focus would go with it.
  const screen = useRef<HTMLElement>(null);
  const before = useRef(page);
  useEffect(() => {
    const last = before.current;
    before.current = page;
    if (last === page) return;
    if (page) window.scrollTo(0, 0);
    screen.current?.querySelector<HTMLElement>(page ? "h1" : `[data-page="${last}"]`)?.focus();
  }, [page]);

  const cheatOn = useSyncExternalStore(subscribeCheat, isCheatEnabled, () => false);
  const vault = useVault();
  const vaultStatus = useVaultStatus();
  const premium = usePremium();
  const name = usePlanStore((state) => state.plan?.playerName);
  const link = useSync((state) => state.link);
  const problem = useSync((state) => state.problem);
  const waiting = useStore((state) => state.pending.length);
  const reminder = useReminder((state) => state.time);
  const aiOn = useAiHelp();
  const stopped = link !== null && (!link.signedIn || problem !== null);
  const row = (id: SettingsPage) => ({ page: id, label: t.pages[id] });

  return (
    <section className="paper-screen settings-screen" aria-label={t.title} ref={screen}>
      {!page ? <nav className="settings-list" aria-label={t.title}>
        <h1 className="settings-title">{t.title}</h1>
        <a className="ui-card settings-profile" href="#account" data-page="account">
          <span className="settings-avatar" aria-hidden="true">{[...(name || "L")][0].toUpperCase()}</span>
          <span>
            <strong>{name || t.noName}</strong>
            <span className={stopped ? "paper-meta settings-stopped" : "paper-meta"}>
              {isApp ? t.onPhone : !link ? t.noAccount : stopped ? syncLabel({ link, problem }, waiting, lang) : link.account.email}
            </span>
          </span>
          <SettingsIcon name="next" />
        </a>
        <SettingsGroup tone="settings-premium">
          <SettingsRow page="premium" icon="premium" label={t.premium} value={premium ? t.active : t.free} />
        </SettingsGroup>
        <SettingsGroup title={t.groups.app}>
          <SettingsRow {...row("language")} icon="language" value={languageNames[lang]} />
          {!isApp && <>
            <SettingsRow {...row("reminder")} icon="reminder" value={reminder === undefined ? undefined : reminder ?? t.off} />
            <SettingsRow {...row("ai")} icon="ai" value={aiOn ? t.on : t.off} />
          </>}
        </SettingsGroup>
        <SettingsGroup title={t.groups.data}>
          <SettingsRow {...row("privacy")} icon="privacy" value={vaultStatus.label} />
          <SettingsRow {...row("backup")} icon="backup" />
        </SettingsGroup>
        <SettingsGroup title={t.groups.more}>
          <SettingsRow page="plan" icon="plan" label={t.plan} />
          <SettingsRow page="friends" icon="friends" label={t.friends} />
        </SettingsGroup>
        {cheats && (
          <SettingsGroup title={t.groups.dev}>
            <SettingsRow {...row("dev")} icon="dev" />
          </SettingsGroup>
        )}
      </nav> : <div className="settings-page">
        <SettingsBack />
        <h1 className="settings-title" tabIndex={-1}>{t.pages[page]}</h1>
        {page === "account" && <><NamePanel />{!isApp && <AccountPanel />}</>}
        {page === "language" && <LanguageList title={t.pages.language} />}
        {page === "reminder" && <ReminderPanel />}
        {page === "ai" && <AiPanel />}
        {page === "privacy" && <PrivacyPanel />}
        {page === "backup" && <BackupPanel readableNotes={!vault?.setup} />}
        {page === "dev" && cheats && (
          <Card className="paper-flow">
            <p className="paper-meta">Show or hide the floating DEV button for testing stats, Rank-Up, and Focus Garden growth.</p>
            <div className="paper-actions">
              <Button className="paper-secondary" aria-pressed={cheatOn} onClick={() => setCheatEnabled(!cheatOn)}>
                {cheatOn ? "Hide Cheat Panel" : "Show Cheat Panel"}
              </Button>
              <ButtonLink href="#dev-trees" className="paper-secondary">Open Tree Catalog &rarr;</ButtonLink>
            </div>
          </Card>
        )}
      </div>}
    </section>
  );
}

export default SettingsScreen;
