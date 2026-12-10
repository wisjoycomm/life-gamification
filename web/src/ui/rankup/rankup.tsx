import type { Profile } from "../../core-engine";
import { ButtonLink, Card } from "../primitives";
import { decimal, levelNumber, summarizeStats } from "../status/status-data";

export function RankUp({ profile }: { profile: Profile }) {
  const { lowest, sum, ready } = summarizeStats(profile);
  const pact = profile.comebackPact;
  const recovery = pact?.active && Date.parse(pact.expiresAt) > Date.now() ? pact : null;
  const earned = !recovery && profile.level >= 3 && lowest.value >= profile.level && sum >= 18 + (profile.level - 2) * 8;
  const achieved = earned ? profile.level : 3;
  const target = recovery?.targetLevel ?? 3;
  const previous = recovery ? profile.level : 2;
  const multiplier = recovery?.multiplier ?? 1.5;

  return (
    <div className="rankup-screen">
      {(!recovery || recovery.targetLevel <= profile.level) && <Card className="rankup-cert">
        <p className="paper-kicker paper-pill paper-sage">{earned ? "Rank-Up & Level Up" : "Rank-Up Example"}</p>
        <div className="rankup-seal" aria-hidden="true">{levelNumber(achieved)}</div>
        <h1>Level {achieved} Reached</h1>
        <p className="rankup-sub">LV. {levelNumber(achieved - 1)} &rarr; LV. {levelNumber(achieved)}{!earned && " \u00b7 INT Ceiling \u2192 4.0"}</p>
        <ul className="rankup-checks">
          <li>&#10003; {earned ? "Anti-imbalance gates met" : "Rank-Up Test: INT 3.0 Passed"}</li>
          <li>&#10003; 8-Stat Sum: {earned ? `${decimal(sum)} / ${decimal(18 + (achieved - 2) * 8)}` : "26.4 / 26.0"}</li>
          <li>&#10003; Min Floor: {decimal(earned ? lowest.value : 3)} / {decimal(achieved)}</li>
        </ul>
        <p className="rankup-note">Lv.3+ Active: Weekly Quota enabled &middot; True Demotion ON</p>
        <ButtonLink href="#status" className="rankup-claim">{earned ? "Claim & Continue" : "Back to Status"}</ButtonLink>
      </Card>}
      {!earned && <Card className="rankup-demotion">
        <p className="paper-kicker paper-pill paper-brick">{recovery ? "True Demotion + Comeback Pact" : "Demotion + Comeback Example"}</p>
        <h2>{target > previous ? <>Demoted: Lv. {levelNumber(target)} &rarr; Lv. {levelNumber(previous)}</> : "Comeback Pact"}</h2>
        <p>{recovery ? `Lowest stat: ${lowest.key} at ${decimal(lowest.value)}. Recovery XP applies while the pact is active.` : "STR dropped to 2.7 (below Lv.3 floor 3.0) after missing weekly quota."}</p>
        <div className="rankup-pact paper-ochre">
          <p className="paper-kicker">{recovery ? "Comeback Pact Active" : "Comeback Pact Preview"} (Octalysis CD8&rarr;CD2)</p>
          <ul>
            <li>Muscle Memory: {multiplier}x Recovery XP {recovery ? `until ${new Date(recovery.expiresAt).toLocaleString()}` : "for 3 days"}</li>
            <li>{recovery ? `Reclaim Lv.${target} by meeting both level gates` : "Reclaim Lv.3 automatically at STR \u2265 3.0"}</li>
          </ul>
        </div>
        <ButtonLink href={recovery ? "#focus" : "#status"} className="rankup-recovery">{recovery ? `Start Recovery Session (${multiplier}x XP)` : "Return to Status"}</ButtonLink>
        {recovery && <ButtonLink href="#status" className="rankup-back">Back to Status</ButtonLink>}
      </Card>}
      {ready.length > 0 && <p className="rankup-ready" role="status">{ready.map(({ key }) => key).join(", ")} ready for a Rank-Up Test. Tests are not yet available here.</p>}
    </div>
  );
}
