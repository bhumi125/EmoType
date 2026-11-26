// Builds a 9:16 (1080×1920) story image from the CURRENT poster frame and
// opens the phone's share sheet (Instagram, Facebook, LINE …). Where the
// browser can't share files (most desktops, or http:// on a LAN IP), the
// story-size PNG is downloaded instead so it can be posted manually.

const STORY_W = 1080;
const STORY_H = 1920;
const LATIN = '"Jost Variable", "Noto Sans Thai Variable", sans-serif';
const THAI = '"Noto Sans Thai Variable", sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function buildStoryCanvas(poster) {
  const c = document.createElement("canvas");
  c.width = STORY_W;
  c.height = STORY_H;
  const ctx = c.getContext("2d");

  // background: the same frame, blown up, blurred and darkened
  ctx.fillStyle = "#0e0a24";
  ctx.fillRect(0, 0, STORY_W, STORY_H);
  const coverH = STORY_H * 1.1;
  const coverW = (coverH * poster.width) / poster.height;
  if ("filter" in ctx) ctx.filter = "blur(48px) saturate(1.2)";
  ctx.drawImage(poster, (STORY_W - coverW) / 2, (STORY_H - coverH) / 2, coverW, coverH);
  ctx.filter = "none";
  ctx.fillStyle = "rgba(10,7,28,0.45)";
  ctx.fillRect(0, 0, STORY_W, STORY_H);

  // the poster itself
  const pw = 940;
  const ph = (pw * poster.height) / poster.width;
  const px = (STORY_W - pw) / 2;
  const py = (STORY_H - ph) / 2 + 20;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 24;
  roundRect(ctx, px, py, pw, ph, 30);
  ctx.fillStyle = "#000";
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, px, py, pw, ph, 30);
  ctx.clip();
  ctx.drawImage(poster, px, py, pw, ph);
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 2;
  roundRect(ctx, px, py, pw, ph, 30);
  ctx.stroke();

  // brand lines
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `300 64px ${LATIN}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = "18px";
  ctx.fillText("EMOTYPE", STORY_W / 2 + 9, py / 2 + 10);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "6px";
  ctx.font = `400 24px ${LATIN}`;
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillText("EMOTION × TYPOGRAPHY", STORY_W / 2 + 3, py / 2 + 70);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
  ctx.font = `400 28px ${THAI}`;
  ctx.fillText("เมื่อความรู้สึกกลายเป็นศิลปะผ่านตัวอักษร", STORY_W / 2, py + ph + (STORY_H - py - ph) / 2);
  return c;
}

/** @returns {"shared"|"downloaded"|"cancelled"} */
export async function shareStory(poster, filename = "emotype-story.png") {
  const canvas = buildStoryCanvas(poster);
  const blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("capture failed"))), "image/png"));
  const file = new File([blob], filename, { type: "image/png" });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "EMOTYPE", text: "เมื่อความรู้สึกกลายเป็นศิลปะผ่านตัวอักษร" });
      return "shared";
    } catch (err) {
      if (err?.name === "AbortError") return "cancelled";
      // fall through to download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "downloaded";
}
