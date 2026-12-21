import { useEffect, useState } from "react";
import { isTouchDevice } from "../core/input";
import { markModeSeen, nearbyExhibitId, nearbyPitchId, nearbyToyId, useGame } from "../core/store";
import { pitchById } from "../world/pitches";
import { PLAN, exhibitById } from "../world/plan";
import { bestTime, climbClock, climbSeconds } from "../controllers/Climber";
import type { ClimbNote } from "../core/store";
import { STRINGS, type Strings } from "./strings";

const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

/**
 * Just-in-time teaching (D8): a spawn hint that fades after the first move, a context
 * prompt near things you can use, a one-time controls line per mode, and a Back chip.
 */
export function Prompts() {
  const { mode, nearby, hasMoved, seenModes, lang, toys: toysOn, fightWins, shredder, climbNote, orderNote, trays, carrying, smash } = useGame();
  const snakeOut = PLAN.toys.some((toy) => toy.display === "snake" && toysOn[toy.id]);
  const t = STRINGS[lang];
  const touch = isTouchDevice();
  const firstVisit = !seenModes.has(mode.kind);
  const [, tick] = useState(0);

  useEffect(() => {
    if (mode.kind !== "climb") return;
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [mode.kind]);

  // A bloc park note (sent / fell) fades on its own.
  useEffect(() => {
    if (!climbNote) return;
    const id = setTimeout(() => useGame.getState().setClimbNote(null), 5000);
    return () => clearTimeout(id);
  }, [climbNote]);

  // The ticket from the burger joint fades on its own, too.
  useEffect(() => {
    if (!orderNote) return;
    const id = setTimeout(() => useGame.getState().setOrderNote(null), 7000);
    return () => clearTimeout(id);
  }, [orderNote]);

  // The controls line stays for this visit to the mode; it is gone next time.
  useEffect(() => () => markModeSeen(mode.kind), [mode.kind]);

  let context: React.ReactNode = null;
  if (mode.kind === "walk" && nearby) {
    const exhibit = exhibitById.get(nearbyExhibitId(nearby) ?? "");
    const title = exhibit && (typeof exhibit.title === "string" ? exhibit.title : exhibit.title[lang]);
    // Secrets keep their name until opened: the prompt only says there's something here.
    const pitch = pitchById.get(nearbyPitchId(nearby) ?? "");
    const toyId = nearbyToyId(nearby);
    const toy = toyId ? exhibitById.get(toyId) : null;
    const toyTitle = toy && (typeof toy.title === "string" ? toy.title : toy.title[lang]);
    const footage = PLAN.toys.some((tb) => tb.id === toyId && tb.display === "video");
    const barrier = PLAN.toys.some((tb) => tb.id === toyId && tb.display === "barrier");
    const gauntlet = PLAN.toys.some((tb) => tb.id === toyId && tb.display === "gauntlet");
    const machine = PLAN.toys.some((tb) => tb.id === toyId && tb.display === "shredder");
    const smashPad = PLAN.toys.some((tb) => tb.id === toyId && tb.display === "smash");
    const marathonPad = PLAN.toys.some((tb) => tb.id === toyId && tb.display === "marathon");
    const riftPad = PLAN.toys.some((tb) => tb.id === toyId && tb.display === "rift");
    const till = PLAN.toys.some((tb) => tb.id === toyId && tb.display === "order");
    const seat = PLAN.toys.some((tb) => tb.id === toyId && tb.display === "seat");
    const bin = PLAN.toys.some((tb) => tb.id === toyId && tb.display === "bin");
    const gymSpot = PLAN.toys.some((tb) => tb.id === toyId && tb.display === "gym");
    const gymKind = PLAN.gym?.stations.find((st) => st.id === toyId)?.kind;
    const parkourPad = PLAN.toys.some((tb) => tb.id === toyId && tb.display === "parkour");
    const label =
      toyId
        ? parkourPad
          ? t.runParkour
          : gymSpot
          ? gymKind === "pullup"
            ? t.pullUps
            : gymKind === "squat"
            ? t.squats
            : gymKind === "treadmill"
            ? t.runTreadmill
            : t.benchPress
          : seat
          ? carrying
            ? t.setDownTray
            : t.finishMeal
          : bin
          ? t.binTray
          : till
          ? trays[toyId] && !carrying
            ? t.pickUpTray
            : t.orderFood
          : riftPad
          ? t.dodgeSkillshots
          : marathonPad
          ? t.runMarathon
          : smashPad
          ? t.fightPainter
          : machine
          ? shredder?.phase === "full"
            ? t.emptyBasket
            : shredder?.phase === "idle" || !shredder
              ? t.feedSheet
              : t.working
          : gauntlet
          ? toysOn[toyId]
            ? t.takeOffGauntlet
            : t.putOnGauntlet
          : barrier
          ? fightWins > 0
            ? t.fightAgain
            : t.fightBarrier
          : footage
          ? `${toysOn[toyId] ? t.backToSlides : t.playEverywhere} · ${toyTitle}`
          : `${toysOn[toyId] ? t.stop : t.start} · ${toyTitle}`
        : nearby === "car"
        ? t.drive
        : pitch
          ? pitch.grade
            ? [`${t.climb} · ${pitch.label[lang]}`, ...(bestTime(pitch.id) !== null ? [`${t.yourBest} ${fmt(bestTime(pitch.id)!)}`] : [])].join(" · ")
            : `${t.climb} · ${pitch.label[lang]}`
          : exhibit?.kind === "secret"
            ? `${t.inspect} · ?`
            : `${t.read} · ${title}`;
    context = touch ? label : <><kbd>E</kbd> {label}</>;
  } else if (mode.kind === "walk" && snakeOut) {
    context = touch ? t.dropApple : <><kbd>E</kbd> {t.dropApple}</>;
  }

  // In a fight you're locked on: A/D strafe round the opponent instead of turning.
  const lockedOn = smash?.phase === "fight";

  return (
    <>
      {mode.kind !== "walk" && (
        <button type="button" className="chip back-chip" onClick={() => useGame.getState().dispatch({ type: "BACK" })}>
          {touch ? "←" : <kbd>Esc</kbd>}&nbsp;{mode.kind === "drive" ? t.exitCar : mode.kind === "climb" ? t.drop : t.back}
        </button>
      )}
      <div className="prompts" aria-live="polite">
        {mode.kind === "walk" && (
          <div className="prompt" style={{ opacity: hasMoved && !lockedOn ? 0 : 1 }}>
            {touch ? t.moveTouch : <><kbd>W/S</kbd> <kbd>A/D</kbd> {lockedOn ? t.moveLockOn : t.moveKeys}</>}
          </div>
        )}
        {context && <div className="prompt">{context}</div>}
        {mode.kind === "drive" && firstVisit && !touch && (
          <div className="prompt"><kbd>W/S</kbd> <kbd>A/D</kbd> <kbd>R</kbd> {t.driveHelp}</div>
        )}
        {climbNote && mode.kind === "walk" && <div className="prompt climb-note">{noteText(climbNote, t)}</div>}
        {orderNote && mode.kind === "walk" && <div className="prompt climb-note">{orderNote.text}</div>}
        {mode.kind === "climb" && (
          <div className="prompt">
            {climbClock.finishedAt !== null ? `${t.topped} ` : ""}
            <span className="time">{fmt(climbSeconds(performance.now()))}</span>
            {climbClock.grip !== null && (
              // The grip meter (graded boulders): drains as you hang, jugs give it back.
              <span className="grip" aria-label={`${t.grip} ${Math.round(climbClock.grip * 100)}%`}>
                {t.grip}
                <span className="grip-bar">
                  <span style={{ width: `${climbClock.grip * 100}%`, background: climbClock.grip < 0.3 ? "#e5392f" : climbClock.grip < 0.6 ? "#f2d32c" : "#4cc46a" }} />
                </span>
              </span>
            )}
            {firstVisit && <> · {touch ? t.climbHelpTouch : t.climbHelpKeys}</>}
          </div>
        )}
      </div>
    </>
  );
}

/** What just happened on a graded boulder, with Nathan's grade for scale (he sent his first N5 on 2026-09-28). */
function noteText(note: ClimbNote, t: Strings): string {
  if (note.kind === "fell") return t.fellOff.replace("{grade}", note.grade);
  const best = note.improved ? t.newBest : `${t.yourBest} ${fmt(note.best)}`;
  return [t.sent.replace("{grade}", note.grade).replace("{time}", fmt(note.seconds)), best].join(" · ");
}
