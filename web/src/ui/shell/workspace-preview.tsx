import { ButtonLink, Card } from "../primitives";
import { useVault } from "../vault";

const quests = [
  ["50m Deep Work: Core Engine (Must-Do)", "+150 INT-XP \u00b7 +35 Mana \u00b7 Promise kept", "+150 XP", "sage"],
  ["5km Morning Run (Strava Health Sync)", "Verified Telemetry \u00b7 +200 END-XP \u00b7 Auto-logged", "Synced \u2713", "sage"],
  ["Message Tuan (CHA Cooling 16d)", "Bottleneck CHA \u00b7 +80 CHA-XP \u00b7 Vault Locked", "+80 XP", "ochre"],
  ["INT 3.0 \u2192 4.0 Rank-Up Test", "Proof: Summary / Project / Logic Trial", "Rank-Up", "indigo"],
];

// ponytail: D1 example panels until Plan, Focus and Friends supply live widgets.
export function WorkspacePreview() {
  const vault = useVault();
  const vaultDisabled = vault?.disabled === true;
  const vaultOpen = Boolean(vault?.unlocked && !vault.recoveryPhrase);
  const vaultLabel = vaultDisabled ? "VAULT OFF (Local)" : vaultOpen ? "VAULT OPEN (Session)" : "VAULT LOCKED (Session)";
  return (
    <aside className="workspace-preview desktop-only" aria-label="Workspace preview">
      <Card className="workspace-plan">
        <header><div><h2>Flexible Weekly Plan</h2></div>
          <span className="paper-pill paper-ochre">Cheat Day (0/1)</span>
          <ButtonLink href="#plan">View Plan</ButtonLink>
        </header>
        <p className="workspace-quota">WEEKLY QUOTA: STR 2/3 &middot; Focus 6.5/8h &middot; Friends 2/3 &middot; Tempo: Normal</p>
        <ul>{quests.map(([title, text, badge, tone], index) => (
          <li className={`workspace-quest paper-${tone}`} key={title}>
            <span className="workspace-dot" aria-hidden="true">{index === 0 && "\u2713"}</span>
            <div><h3>{title}</h3><p>{text}</p></div>
            {index === 3 ? <a href="#rankup" className="paper-pill paper-indigo">{badge}</a> : <span className="paper-pill">{badge}</span>}
          </li>
        ))}</ul>
        <p className="workspace-log">Quick log and reschedule coming with Plan.</p>
      </Card>
      <div className="workspace-widgets">
        <Card className="workspace-widget">
          <h2 className="paper-kicker">Focus Garden</h2>
          <div className="workspace-stage"><span aria-hidden="true" /><p>Strict Lock ON &middot; Co-op 2</p></div>
          <p className="workspace-clock">49:58</p>
          <ButtonLink href="#focus">Open Focus</ButtonLink>
        </Card>
        <Card className="workspace-widget">
          <h2 className="paper-kicker">Friends &amp; Vault</h2>
          <ul className="workspace-party">
            <li><strong>Minh &middot; Co-op Garden (42:10)</strong><p>Target: INT &middot; Lv.3</p></li>
            <li><strong>Linh &middot; Skill Lab (18:45)</strong><p>Target: PROF &middot; Lv.3</p></li>
            <li className="paper-indigo"><strong>{vaultLabel}</strong><p>CHA Diary &amp; SOUL Chronicle</p></li>
          </ul>
          <ButtonLink href={vaultDisabled ? "#friends" : "#vault"} className="paper-button">
            {vaultDisabled ? "Open Friends Diary" : "Open Personal Vault"}
          </ButtonLink>
        </Card>
      </div>
    </aside>
  );
}
