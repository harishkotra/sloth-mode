import { BYLINE_1, BYLINE_1_URL, BYLINE_2, BYLINE_2_URL, humanDuration, reclaimedMinutes, type Session } from './types';
import { census } from './ledger';

const W = 1200;
const H = 630;
const PAPER = '#F2EEE3';
const CARD = '#FBF8F0';
const INK = '#1D2A22';
const MUTED = '#5F6B5E';
const ACCENT = '#2F6B4F';
const BORDER = '#DFD7C6';
const FUR = '#8C7A63';
const DARK = '#2A241E';
const PATCH = '#4A4137';

function mono(ctx: CanvasRenderingContext2D, size: number, weight = 600) {
  ctx.font = `${weight} ${size}px ui-monospace, "SF Mono", Menlo, monospace`;
}
function serif(ctx: CanvasRenderingContext2D, size: number, weight = 600) {
  ctx.font = `${weight} ${size}px "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`;
}
function sans(ctx: CanvasRenderingContext2D, size: number, weight = 400) {
  ctx.font = `${weight} ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;
}

function drawSloth(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // vine
  ctx.strokeStyle = BORDER;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-120, 0);
  ctx.quadraticCurveTo(60, 14, 210, -4);
  ctx.stroke();

  ctx.lineCap = 'round';
  // arms
  ctx.strokeStyle = FUR;
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(-26, 66);
  ctx.quadraticCurveTo(-48, 22, -34, 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(34, 66);
  ctx.quadraticCurveTo(52, 26, 40, 6);
  ctx.stroke();

  // claws
  ctx.strokeStyle = DARK;
  ctx.lineWidth = 3.5;
  [-34, 40].forEach((hx) => {
    [-8, 0, 8].forEach((off) => {
      ctx.beginPath();
      ctx.moveTo(hx + off * 0.3, 6);
      ctx.lineTo(hx + off, -8);
      ctx.stroke();
    });
  });

  // body
  ctx.fillStyle = FUR;
  ctx.beginPath();
  ctx.ellipse(0, 92, 52, 36, 0, 0, Math.PI * 2);
  ctx.fill();

  // legs
  ctx.strokeStyle = FUR;
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(-22, 120);
  ctx.quadraticCurveTo(-30, 150, -22, 168);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(24, 120);
  ctx.quadraticCurveTo(32, 150, 26, 168);
  ctx.stroke();

  // head
  ctx.fillStyle = FUR;
  ctx.beginPath();
  ctx.arc(-52, 78, 30, 0, Math.PI * 2);
  ctx.fill();

  // eye patches
  ctx.fillStyle = PATCH;
  ctx.beginPath();
  ctx.ellipse(-62, 72, 13, 11, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-38, 72, 12, 11, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // eyes
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.arc(-63, 71, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-38, 71, 3, 0, Math.PI * 2);
  ctx.fill();

  // nose + smile
  ctx.fillStyle = DARK;
  ctx.beginPath();
  ctx.ellipse(-51, 86, 5, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = DARK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-51, 90, 7, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  ctx.restore();
}

export function renderShareCard(session: Session, weeklyMinutes: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = CARD;
  ctx.strokeStyle = BORDER;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(36, 36, W - 72, H - 72, 20);
  ctx.fill();
  ctx.stroke();

  // header
  mono(ctx, 15, 700);
  ctx.fillStyle = ACCENT;
  ctx.fillText('S L O T H   M O D E', 84, 104);

  const counts = census(session.items);
  const today = session.items.filter((i) => i.verdict === 'do' && !i.later).length;
  const saved = reclaimedMinutes(session.items);
  const when = new Date(session.createdAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  mono(ctx, 14, 400);
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'right';
  ctx.fillText(when.toUpperCase(), W - 84, 104);
  ctx.textAlign = 'left';

  // hero number
  serif(ctx, 124, 600);
  ctx.fillStyle = INK;
  ctx.fillText(humanDuration(saved), 80, 262);

  sans(ctx, 19, 500);
  ctx.fillStyle = MUTED;
  ctx.fillText('attention reclaimed in one sitting', 84, 302);

  // stat column
  const stats: Array<[string, string]> = [
    [String(session.items.length), 'items handed over'],
    [String(session.items.filter((i) => i.verdict === 'sloth' && i.draftState === 'done').length), 'drafted for me'],
    [String(counts.dump.length), 'dropped for good'],
    [String(today), 'left for me today'],
  ];
  stats.forEach(([value, label], i) => {
    const x = 84;
    const y = 372 + i * 44;
    serif(ctx, 27, 600);
    ctx.fillStyle = i === 3 ? ACCENT : INK;
    ctx.fillText(value, x, y);
    sans(ctx, 16, 400);
    ctx.fillStyle = MUTED;
    ctx.fillText(label, x + 46, y - 2);
  });

  // sloth
  drawSloth(ctx, 760, 176, 1.05);

  // quote
  serif(ctx, 24, 500);
  ctx.fillStyle = INK;
  const quote = today <= 1 ? 'Only one thing needs you today.' : `Only ${today} things need you today.`;
  ctx.fillText(quote, 640, 400);
  sans(ctx, 15, 400);
  ctx.fillStyle = MUTED;
  ctx.fillText(`local ${session.model} · ${session.pace} tok/s · offline by design`, 640, 428);

  // weekly line
  if (weeklyMinutes > saved) {
    mono(ctx, 13, 500);
    ctx.fillStyle = ACCENT;
    ctx.fillText(`THIS WEEK  ${humanDuration(weeklyMinutes)} RECLAIMED`, 640, 460);
  }

  // footer byline
  ctx.fillStyle = BORDER;
  ctx.fillRect(84, H - 108, W - 168, 1);

  sans(ctx, 15, 600);
  ctx.fillStyle = INK;
  ctx.fillText(BYLINE_1, 84, H - 74);
  sans(ctx, 15, 400);
  ctx.fillStyle = MUTED;
  ctx.fillText(`→ ${BYLINE_1_URL}`, 84, H - 52);

  ctx.textAlign = 'right';
  sans(ctx, 15, 600);
  ctx.fillStyle = INK;
  ctx.fillText(BYLINE_2, W - 84, H - 74);
  sans(ctx, 15, 400);
  ctx.fillStyle = MUTED;
  ctx.fillText(`→ ${BYLINE_2_URL}`, W - 84, H - 52);
  ctx.textAlign = 'left';

  return canvas;
}

export function downloadCard(session: Session, weeklyMinutes: number): void {
  const canvas = renderShareCard(session, weeklyMinutes);
  const link = document.createElement('a');
  link.download = `sloth-mode-${new Date(session.createdAt).toISOString().slice(0, 10)}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
