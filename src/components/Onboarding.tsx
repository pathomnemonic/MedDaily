import { useState } from "react";
import { SLIDES } from "../onboarding";
import { S } from "../strings";

/**
 * Three-screen onboarding carousel shown once for genuinely new players.
 *
 * Each slide shows the plan's verbatim line. Navigation: Next, Back, Skip,
 * and a position indicator. Finishing the third slide or pressing Skip at
 * any point calls `onDone` so App can record the seen state and land on
 * the home screen.
 *
 * No Pro gate, no account step, no purchase content.
 */
export default function Onboarding({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];
  const isLast = index === SLIDES.length - 1;

  return (
    <div
      className="onboarding-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={S.onboarding.dialog}
    >
      <div className="onboarding-card">
        <div className="onboarding-slide" key={index}>
          <span className="onboarding-icon" aria-hidden="true">
            {slide.icon}
          </span>
          <p className="onboarding-line">{slide.line}</p>
        </div>

        {/* Position indicator */}
        <div className="onboarding-dots" aria-label={"Slide " + (index + 1) + " of " + SLIDES.length} role="status">
          {SLIDES.map((_, i) => (
            <span
              key={i}
              className={"onboarding-dot" + (i === index ? " active" : "")}
            />
          ))}
        </div>

        {/* Controls */}
        <div className="onboarding-controls">
          {index > 0 ? (
            <button
              className="button button-quiet onboarding-back"
              onClick={() => setIndex(index - 1)}
            >
              {S.onboarding.back}
            </button>
          ) : (
            <span />
          )}

          {isLast ? (
            <button
              className="button button-primary onboarding-next"
              onClick={onDone}
            >
              {S.onboarding.getStarted}
            </button>
          ) : (
            <button
              className="button button-primary onboarding-next"
              onClick={() => setIndex(index + 1)}
            >
              {S.onboarding.next}
            </button>
          )}
        </div>

        <button className="onboarding-skip" onClick={onDone}>
          {S.onboarding.skip}
        </button>
      </div>
    </div>
  );
}
