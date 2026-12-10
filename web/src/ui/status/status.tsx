import { MAX_STAT, type Profile } from "../../core-engine";
import { ButtonLink, Card, StatValue } from "../primitives";
import { MysteryCard } from "./mystery-card";
import { OctagonStage } from "./OctagonStage";
import { decimal, levelNumber, starterProfile, summarizeStats } from "./status-data";

type Summary = ReturnType<typeof summarizeStats>;

function Radar({ axes, lowest, ready, sum }: Summary) {
  return (
    <Card className="status-radar">
      <header>
        <h2 className="paper-kicker">8-Axis <span className="desktop-only">Universal </span>Octagon</h2>
        <StatValue>Sum {decimal(sum)}<span className="desktop-only"> &middot; Min {decimal(lowest.value)} ({lowest.key})</span>
          {ready.length > 0 && <> &middot; <a href="#rankup">*{ready.map(({ key }) => key).join(", ")} Rank-Up Ready</a></>}
        </StatValue>
      </header>
      <OctagonStage axes={axes} lowest={lowest} ready={ready} />
    </Card>
  );
}

function Gate({ label, value, target, floor = false }: { label: string; value: number; target: number; floor?: boolean }) {
  return (
    <div className={floor ? "status-gate status-floor" : "status-gate"}>
      <label>
        <span>{label} (&ge; {decimal(target)})</span>
        <StatValue>{decimal(value)} / {decimal(target)}</StatValue>
        <progress value={Math.min(value, target)} max={target} />
      </label>
    </div>
  );
}

export function Status({ profile, local, tempo = "Normal", vaultOpen, vaultDisabled }: { profile: Profile; local: string; tempo?: string; vaultOpen?: boolean; vaultDisabled?: boolean }) {
  const stats = summarizeStats(profile);
  const { lowest, ready, sum, nextLevel, targetSum } = stats;
  const maxLevel = targetSum > stats.axes.length * MAX_STAT;
  return (
    <div className="status-stack">
      <Card className="status-hero">
        <span className="status-avatar" aria-hidden="true">K</span>
        <div>
          <h1>Kai <span className="mobile-only">&middot; Lv. {levelNumber(profile.level)}</span><span className="desktop-only">&middot; Game Developer</span></h1>
          <p>Peak Lv.{profile.peakLevel} &middot; Tempo: {tempo}</p>
        </div>
        <div className="status-hero-meta">
          <ButtonLink href="#reports" className="paper-button mobile-only">Reports</ButtonLink>
          <span className="paper-pill desktop-only">LV. {levelNumber(profile.level)}</span>
          <span className="status-local" role="status">&#9679; {local}</span>
        </div>
      </Card>
      <Radar {...stats} />
      <Card className="status-gates">
        <h2 className="paper-kicker">{maxLevel ? "Maximum Level Reached" : <>Level {nextLevel} Gates <span className="mobile-only">(8 Stats &middot; Anti-Imbalance)</span><span className="desktop-only">(8 Stats &middot; True Demotion Active at Lv.3+)</span></>}</h2>
        {!maxLevel && <>
          <Gate label="Total Sum" value={sum} target={targetSum} />
          <Gate label="Min Stat Floor" value={lowest.value} target={nextLevel} floor />
          <p className="status-bottleneck">
            {lowest.value < nextLevel ? <>Bottleneck: {lowest.key} {decimal(lowest.value)} (+{decimal(nextLevel - lowest.value)} needed for Lv.{nextLevel})</> : "Minimum stat floor met."}
            {ready.length > 0 && <span className="desktop-only"> &middot; {ready[0].key} awaiting Rank-Up Test</span>}
          </p>
        </>}
      </Card>
      <div className="status-extras">
        <MysteryCard />
        <div className="status-buffs" aria-label="Buffs and rank-up">
          {profile === starterProfile && <span className="paper-pill paper-sage">&#9650; Well-Rested (+10%)</span>}
          <a className="paper-pill paper-indigo" href="#rankup">&#9733; {ready.length ? `${ready[0].key} Rank-Up Ready` : "Rank-Up & Comeback"}</a>
          <a className="paper-pill" href="#settings">Skins &amp; Settings</a>
          {profile === starterProfile && <span className="paper-pill desktop-only">Rest Day Left: 1/2</span>}
        </div>
      </div>
      <Card className="status-vault mobile-only">
        <div><h2>SOUL Chronicle &amp; PROF Portfolio</h2><p>{vaultDisabled ? "Vault Off \u00b7 Local Storage \u00b7 Tap to open" : "Personal Vault Protected \u00b7 Tap to open"}</p></div>
        <div className="status-vault-actions">
          <ButtonLink href={vaultOpen ? "#soul" : "#vault"} aria-label={vaultOpen ? "Open SOUL Chronicle" : "Open Personal Vault for SOUL Chronicle"} className="paper-button">SOUL</ButtonLink>
          <ButtonLink href="#prof" aria-label="Open PROF Portfolio" className="paper-button">PROF</ButtonLink>
        </div>
      </Card>
    </div>
  );
}
