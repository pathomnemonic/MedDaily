
import { useMemo, useState } from "react";
import type { PlayerData } from "../storage";
import { savePlayer } from "../storage";
import {
  dueItems,
  applyReviewOutcome,
  remainingToday,
  servedToday,
  incrementServed,
  FREE_DAILY_LIMIT,
  type ReviewEntry,
  type ReviewServed,
} from "../review";
import { diagnosisCases } from "../data";
import { triviaQuestions } from "../dataArcade";
import { S } from "../strings";

interface Props {
  player: PlayerData;
  pro: boolean | null;
  today: string;
  onUpdatePlayer: (player: PlayerData) => void;
  onSeePro: () => void;
}

type Phase = "question" | "revealed";

interface DiagnosisItem {
  type: "diagnosis";
  clues: string[];
  options: string[];
  answer: string;
  explanation: string;
  source: string;
  title: string;
}

interface TriviaItem {
  type: "trivia";
  question: string;
  options: [string, string, string, string];
  answer: number;
  explanation: string;
}

type LookedUpItem = DiagnosisItem | TriviaItem;

/** Look up the bank item for a review entry. Returns null if the item no longer exists. */
function lookupItem(entry: ReviewEntry): LookedUpItem | null {
  if (entry.game === "diagnosis") {
    const item = diagnosisCases.find((c) => c.id === entry.itemId);
    if (!item) return null;
    return { type: "diagnosis", clues: item.clues, options: item.options, answer: item.answer, explanation: item.explanation, source: item.source, title: item.title };
  }
  if (entry.game === "trivia") {
    const item = triviaQuestions.find((q) => q.id === entry.itemId);
    if (!item) return null;
    return { type: "trivia", question: item.question, options: item.options, answer: item.answer, explanation: item.explanation };
  }
  return null;
}

export default function ReviewScreen({ player, pro, today, onUpdatePlayer, onSeePro }: Props) {
  const isPro = pro === true;
  const queue = player.review ?? [];
  const served: ReviewServed = player.reviewServed ?? {};
  const due = dueItems(queue, today);
  const usedToday = servedToday(served, today);

  // Snapshot the session list at mount so that queue mutations from answers
  // never shrink or reorder the list being walked. The session list is the
  // due items at the moment the screen opens, capped to the free allowance.
  const [sessionList] = useState<readonly ReviewEntry[]>(() => {
    const all = dueItems(player.review ?? [], today);
    return isPro ? all : all.slice(0, Math.max(0, FREE_DAILY_LIMIT - servedToday(player.reviewServed ?? {}, today)));
  });

  const [currentIndex, setCurrentIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("question");
  const [wasCorrect, setWasCorrect] = useState(false);
  const [sessionCount, setSessionCount] = useState(0);

  // Defect 3 fix (prior round): pin the answered item so the reveal cannot shift.
  const [activeEntry, setActiveEntry] = useState<ReviewEntry | null>(null);
  const [activeItem, setActiveItem] = useState<LookedUpItem | null>(null);
  // Defect 1 fix (this round): activePicked is read in the reveal to mark the player's choice.
  const [activePicked, setActivePicked] = useState<number | string | null>(null);

  // Current entry from the snapshotted session list.
  const nextEntry = sessionList[currentIndex] ?? null;
  const nextItem = useMemo(() => nextEntry ? lookupItem(nextEntry) : null, [nextEntry]);

  // Which entry/item to show: the pinned one during reveal, the next one during question.
  const showEntry = phase === "revealed" ? activeEntry : nextEntry;
  const showItem = phase === "revealed" ? activeItem : nextItem;

  // --- Empty states ---
  if (queue.length === 0) {
    return (
      <div className="review-page page-enter" role="region" aria-label={S.review.eyebrow}>
        <div className="friends-hero">
          <span className="eyebrow">{S.review.eyebrow}</span>
          <h1>{S.review.emptyTitle}</h1>
          <p>{S.review.emptyBody}</p>
        </div>
      </div>
    );
  }

  if (due.length === 0 && sessionCount === 0) {
    // Items exist but none due today (and no session in progress).
    const nextDue = [...queue].sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))[0];
    return (
      <div className="review-page page-enter" role="region" aria-label={S.review.eyebrow}>
        <div className="friends-hero">
          <span className="eyebrow">{S.review.eyebrow}</span>
          <h1>{S.review.caughtUpTitle}</h1>
          <p>
            {queue.length} {queue.length === 1 ? "question" : "questions"} in your queue, but
            none are due yet.{nextDue ? " Next review: " + nextDue.due + "." : ""}
          </p>
        </div>
      </div>
    );
  }

  if (!isPro && remainingToday(served, today, false) <= 0 && phase === "question" && currentIndex >= sessionList.length) {
    return (
      <div className="review-page page-enter" role="region" aria-label={S.review.eyebrow}>
        <div className="friends-hero">
          <span className="eyebrow">{S.review.eyebrow}</span>
          <h1>{S.review.limitTitle}</h1>
          <p>
            You reviewed {usedToday} of {FREE_DAILY_LIMIT} free reviews today.
            Upgrade to Pro for unlimited reviews.
          </p>
        </div>
        <section className="settings-card archive-lock">
          <span className="eyebrow">{S.review.proEyebrow}</span>
          <h2>{S.review.proTitle}</h2>
          <p>{S.review.proBody}</p>
          <button className="button button-primary" onClick={onSeePro}>
            {S.review.seeProButton}
          </button>
        </section>
      </div>
    );
  }

  // No more items in this session (walked past the end of the snapshot).
  if (phase === "question" && (!nextEntry || !nextItem)) {
    return (
      <div className="review-page page-enter" role="region" aria-label={S.review.eyebrow}>
        <div className="friends-hero">
          <span className="eyebrow">{S.review.eyebrow}</span>
          <h1>{S.review.sessionTitle}</h1>
          <p>
            You reviewed {sessionCount} {sessionCount === 1 ? "question" : "questions"} this session.
            {!isPro && " " + usedToday + " of " + FREE_DAILY_LIMIT + " free reviews used today."}
          </p>
        </div>
      </div>
    );
  }

  // --- Active review ---
  const handleAnswer = (value: number | string) => {
    if (phase !== "question" || !nextEntry || !nextItem) return;

    // Pin the entry, item and the player's pick NOW, before we mutate the queue.
    setActiveEntry(nextEntry);
    setActiveItem(nextItem);
    setActivePicked(value);

    let correct = false;
    if (nextItem.type === "diagnosis") {
      correct = value === nextItem.answer;
    } else if (nextItem.type === "trivia") {
      correct = value === nextItem.answer;
    }
    setWasCorrect(correct);

    // Apply outcome to queue.
    const updatedQueue = applyReviewOutcome(queue, nextEntry, correct, today);
    // Increment served counter and persist it.
    const nextServed = incrementServed(served, today);
    const updatedPlayer = { ...player, review: updatedQueue, reviewServed: nextServed };
    savePlayer(updatedPlayer);
    onUpdatePlayer(updatedPlayer);

    setSessionCount((c) => c + 1);
    setPhase("revealed");
  };

  const handleNext = () => {
    // The session list is a snapshot taken at mount, so its length and order
    // never change. Simply advance the index by one.
    setCurrentIndex((i) => i + 1);
    setPhase("question");
    setActiveEntry(null);
    setActiveItem(null);
    setActivePicked(null);
    setWasCorrect(false);
  };

  // During reveal, show the pinned item; during question, show the next item.
  if (!showEntry || !showItem) {
    return (
      <div className="review-page page-enter" role="region" aria-label={S.review.eyebrow}>
        <div className="friends-hero">
          <span className="eyebrow">{S.review.eyebrow}</span>
          <h1>{S.review.sessionTitle}</h1>
        </div>
      </div>
    );
  }

  return (
    <div className="review-page page-enter" role="region" aria-label={S.review.eyebrow}>
      <div className="friends-hero">
        <span className="eyebrow">{S.review.eyebrow}</span>
        <h1>{S.review.spacedReview}</h1>
        <p aria-live="polite">
          {sessionList.length - currentIndex} of {sessionList.length} remaining
          {!isPro && " · " + usedToday + " of " + FREE_DAILY_LIMIT + " used today"}
        </p>
      </div>

      <section className="settings-card review-card">
        {showItem.type === "diagnosis" && (
          <div className="review-question">
            <span className="eyebrow">{S.review.diagnosisEyebrow}</span>
            <div className="clue-stack review-clues">
              {showItem.clues.map((clue, i) => (
                <div className="clue-card" key={i}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <p>{clue}</p>
                </div>
              ))}
            </div>
            {phase === "question" && (
              <div className="review-options">
                {showItem.options.map((opt) => (
                  <button
                    key={opt}
                    className="button button-soft"
                    onClick={() => handleAnswer(opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
            {phase === "revealed" && (
              <div className="review-reveal" aria-live="assertive">
                <p className={wasCorrect ? "review-correct" : "review-wrong"}>
                  {wasCorrect
                    ? S.review.correct
                    : "✗ You chose " + String(activePicked) + ". The answer was " + showItem.answer + "."}
                </p>
                <p className="review-explanation">{showItem.explanation}</p>
                <p className="source-note">Source: {showItem.source}</p>
                <button className="button button-primary" onClick={handleNext}>
                  {S.review.nextButton}
                </button>
              </div>
            )}
          </div>
        )}

        {showItem.type === "trivia" && (
          <div className="review-question">
            <span className="eyebrow">{S.review.triviaEyebrow}</span>
            <h3>{showItem.question}</h3>
            {phase === "question" && (
              <div className="review-options">
                {showItem.options.map((opt, i) => (
                  <button
                    key={i}
                    className="button button-soft"
                    onClick={() => handleAnswer(i)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
            {phase === "revealed" && (
              <div className="review-reveal" aria-live="assertive">
                <p className={wasCorrect ? "review-correct" : "review-wrong"}>
                  {wasCorrect
                    ? S.review.correct
                    : "✗ You chose " + showItem.options[activePicked as number] + ". The answer was " + showItem.options[showItem.answer] + "."}
                </p>
                <p className="review-explanation">{showItem.explanation}</p>
                <button className="button button-primary" onClick={handleNext}>
                  {S.review.nextButton}
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
