import { Application, Graphics } from "pixi.js";
import "pixi.js/unsafe-eval";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../ui/primitives";
import type { GameHostSnapshot, GameRunResult } from "../../game-hub";
import type { StatKey } from "../../core-engine";
import { gameId, minimumRunMs, resolveCheck, rooms } from "./rules";

function DungeonStage({ cleared, room }: { cleared: readonly StatKey[]; room: number }) {
  const mount = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<{ app: Application; art: Graphics }>();
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const node = mount.current!;
    const app = new Application();
    let disposed = false;
    let ready = false;
    const destroy = () => app.destroy({ removeView: true }, { children: true });
    void app.init({ width: 640, height: 240, background: 0x23272a, antialias: true, autoStart: false })
      .then(() => {
        if (disposed) { destroy(); return; }
        ready = true;
        const art = app.stage.addChild(new Graphics());
        node.appendChild(app.canvas);
        setStage({ app, art });
      }).catch(() => { if (!disposed) setUnavailable(true); });
    return () => { disposed = true; if (ready) destroy(); };
  }, []);

  useEffect(() => {
    if (!stage) return;
    const { art, app } = stage;
    art.clear().poly([0, 240, 200, 132, 440, 132, 640, 240]).fill(0x303438);
    art.poly([0, 0, 208, 52, 432, 52, 640, 0, 640, 240, 432, 162, 208, 162, 0, 240])
      .stroke({ color: 0x54524d, width: 2 });
    art.roundRect(261, 45, 118, 118, 55).fill(0x17191b).stroke({ color: 0xbba584, width: 3 });
    art.poly([320, 68, 348, 104, 320, 140, 292, 104]).fill(room === rooms.length ? 0x85ba9f : 0xc99a59)
      .stroke({ color: 0xfaf8f4, width: 2 });
    rooms.forEach(([key], i) => {
      art.circle(187 + i * 38, 204, 7).fill(i === room ? 0xc99a59 : cleared.includes(key) ? 0x85ba9f : 0x3f3f46)
        .stroke({ color: 0xbba584, width: 1 });
    });
    app.render();
  }, [stage, cleared, room]);

  return <><div className="dungeon-stage" ref={mount} aria-hidden="true" hidden={unavailable} />
    {unavailable && <p role="status">Dungeon artwork is unavailable. You can still play with the controls below.</p>}</>;
}

export default function InkDungeon({ snapshot, startedAt, busy, onResult }: {
  snapshot: GameHostSnapshot;
  startedAt: number;
  busy: boolean;
  onResult: (result: GameRunResult) => void;
}) {
  const [room, setRoom] = useState(0);
  const [cleared, setCleared] = useState<StatKey[]>([]);
  const [check, setCheck] = useState<ReturnType<typeof resolveCheck>>();
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(minimumRunMs / 1000));
  const title = useRef<HTMLHeadingElement>(null);
  const encounter = room < rooms.length ? rooms[room] : undefined;

  useEffect(() => { title.current?.focus(); }, [room]);
  useEffect(() => {
    if (encounter) return;
    const update = () => setSecondsLeft(Math.max(0, Math.ceil((startedAt + minimumRunMs - performance.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [encounter, startedAt]);

  function finish(outcome: GameRunResult["outcome"]) {
    onResult({
      gameId, runToken: snapshot.runToken, outcome, score: cleared.length,
      durationMs: Math.floor(performance.now() - startedAt), statChecksPassed: cleared,
    });
  }

  return <article className="dungeon" aria-labelledby="dungeon-title">
    <p className="hub-kicker">Ink Dungeon / {encounter ? `Room ${room + 1} of ${rooms.length}` : "Run complete"}</p>
    <h1 id="dungeon-title" tabIndex={-1} ref={title}>{encounter?.[1] ?? "Back to daylight"}</h1>
    <DungeonStage cleared={cleared} room={room} />
    {encounter ? <>
      <p>{encounter[2]}</p>
      <p>{encounter[0]} check: d20 + {Math.floor(snapshot.stats[encounter[0]])} vs DC {encounter[3]}</p>
      <p role="status">{check && `Rolled ${check.roll} + ${check.modifier} = ${check.roll + check.modifier}. ${check.passed ? "Passed." : "Failed."}`}</p>
      <div className="dungeon-actions">
        {!check ? <Button disabled={busy} onClick={() => {
          const result = resolveCheck(snapshot.stats[encounter[0]], encounter[3]);
          setCheck(result);
          if (result.passed) setCleared([...cleared, encounter[0]]);
        }}>Roll d20</Button> : <Button autoFocus disabled={busy} onClick={() => { setCheck(undefined); setRoom(room + 1); }}>Continue</Button>}
        <Button disabled={busy} onClick={() => finish("abort")}>Abandon run</Button>
      </div>
    </> : <>
      <p>{cleared.length} of {rooms.length} checks passed. {cleared.length >= 5 ? "You escaped with the ink heart." : "The ink heart slipped away."}</p>
      {secondsLeft > 0 && <p>Runs settle after one minute. {secondsLeft}s remaining.</p>}
      <div className="dungeon-actions">
        <Button disabled={busy || secondsLeft > 0} onClick={() => finish(cleared.length >= 5 ? "win" : "loss")}>Finish run</Button>
        <Button disabled={busy} onClick={() => finish("abort")}>Abandon run</Button>
      </div>
    </>}
  </article>;
}
