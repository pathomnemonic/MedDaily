/**
 * Card renderer: draws a ShareCardModel onto an HTML canvas and returns a Blob.
 * Also provides the share routine that tries image sharing first and falls back
 * to shareText with the card caption.
 *
 * Canvas size: 600 × 400 px — a 3:2 share-friendly card.
 *
 * This module depends on the DOM (canvas) and is NOT tested in node. The pure
 * model and caption are tested through shareCard.test.ts.
 */

import type { ShareCardModel } from "./shareCard";
import { buildCardCaption } from "./shareCard";
import { shareText, isNative } from "./native";

const CARD_W = 600;
const CARD_H = 400;

// Colours from the app's dark theme.
const BG_DARK = "#100b2e";
const BG_GRAD = "#1e1452";
const TEXT_WHITE = "#ffffff";
const TEXT_GOLD = "#ffd54a";
const TEXT_MUTED = "#b0a8d0";
const PERFECT_GLOW = "#ffd54a";

/**
 * Renders the card model onto an offscreen canvas and returns a PNG Blob.
 * Returns null when canvas is unavailable.
 */
export async function renderCardImage(model: ShareCardModel): Promise<Blob | null> {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = CARD_W;
    canvas.height = CARD_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
    grad.addColorStop(0, BG_GRAD);
    grad.addColorStop(1, BG_DARK);
    ctx.fillStyle = grad;
    ctx.beginPath();
    // Rounded rect (native roundRect may not exist everywhere; draw manually)
    const r = 24;
    ctx.moveTo(r, 0);
    ctx.lineTo(CARD_W - r, 0);
    ctx.quadraticCurveTo(CARD_W, 0, CARD_W, r);
    ctx.lineTo(CARD_W, CARD_H - r);
    ctx.quadraticCurveTo(CARD_W, CARD_H, CARD_W - r, CARD_H);
    ctx.lineTo(r, CARD_H);
    ctx.quadraticCurveTo(0, CARD_H, 0, CARD_H - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    ctx.fill();

    // Perfect border glow
    if (model.perfect) {
      ctx.strokeStyle = PERFECT_GLOW;
      ctx.lineWidth = 4;
      ctx.stroke();
    } else {
      ctx.strokeStyle = "rgba(255,255,255,0.15)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.textAlign = "center";
    let y = 56;

    // Brand
    ctx.fillStyle = TEXT_GOLD;
    ctx.font = "bold 28px sans-serif";
    ctx.fillText("Roundsy", CARD_W / 2, y);
    y += 44;

    // Game title
    ctx.fillStyle = TEXT_WHITE;
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(model.gameTitle, CARD_W / 2, y);
    y += 40;

    // Score
    const scoreText = model.score + " / " + model.maxScore;
    ctx.font = "bold 36px sans-serif";
    ctx.fillStyle = model.perfect ? TEXT_GOLD : TEXT_WHITE;
    ctx.fillText(scoreText, CARD_W / 2, y);
    if (model.perfect) {
      ctx.font = "20px sans-serif";
      ctx.fillText("✨ Perfect", CARD_W / 2, y + 28);
      y += 28;
    }
    y += 42;

    // Stars
    const starsStr = "★".repeat(model.stars) + "☆".repeat(3 - model.stars);
    ctx.font = "28px sans-serif";
    ctx.fillStyle = TEXT_GOLD;
    ctx.fillText(starsStr, CARD_W / 2, y);
    y += 36;

    // Streak
    if (model.streak > 0) {
      ctx.font = "bold 18px sans-serif";
      ctx.fillStyle = TEXT_WHITE;
      ctx.fillText("🔥 " + model.streak + " day streak", CARD_W / 2, y);
      y += 30;
    }

    // Mode label
    ctx.font = "14px sans-serif";
    ctx.fillStyle = TEXT_MUTED;
    ctx.fillText(model.modeLabel, CARD_W / 2, y);
    y += 28;

    // Printed link
    ctx.font = "12px sans-serif";
    ctx.fillStyle = TEXT_MUTED;
    ctx.fillText(model.printedLink, CARD_W / 2, CARD_H - 18);

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/png");
    });
  } catch {
    return null;
  }
}

/**
 * Shares the card image if possible, otherwise falls back to sharing the
 * caption text. The button never does nothing.
 *
 * On web: uses navigator.share with files when the browser supports it.
 * On native: @capacitor/share v8 supports text only (no files parameter in the
 * Share.share API), so native always gets the text fallback with the caption
 * that includes the streak and challenge link.
 *
 * NOT VERIFIED: native share sheet image support. The delivery uses what
 * @capacitor/share v8 supports (text). Image sharing works on web browsers
 * that implement navigator.share with files (e.g. Chrome on Android, Safari 16+).
 */
export async function shareCard(model: ShareCardModel): Promise<boolean> {
  const caption = buildCardCaption(model);

  // Try image sharing on web (native @capacitor/share v8 has no file support)
  if (!isNative() && typeof navigator !== "undefined" && navigator.share && navigator.canShare) {
    try {
      const blob = await renderCardImage(model);
      if (blob) {
        const file = new File([blob], "roundsy-result.png", { type: "image/png" });
        const shareData = { title: "Roundsy result", text: caption, files: [file] };
        if (navigator.canShare(shareData)) {
          await navigator.share(shareData);
          return true;
        }
      }
    } catch {
      // Fall through to text share
    }
  }

  // Always-available text fallback
  return shareText(caption, "Roundsy result");
}
