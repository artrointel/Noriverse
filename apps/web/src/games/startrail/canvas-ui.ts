import type { Box, Point } from './outpost.ts';

export type CanvasTheme = { accent: string; text: string; muted: string; upper: string; lower: string; border: string };
export type CanvasPress = { point: Point; at: number };

export function containsPoint(box: Box, point: Point) {
  return point.x >= box.x && point.x <= box.x + box.width && point.y >= box.y && point.y <= box.y + box.height;
}

export function uiText(ctx: CanvasRenderingContext2D, label: string, x: number, y: number, size: number,
    color: string, align: CanvasTextAlign = 'left', maxWidth?: number) {
  ctx.font = size + 'px "Sketch Jua", "Malgun Gothic", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(label, x, y, maxWidth);
}

export function uiParagraph(ctx: CanvasRenderingContext2D, label: string, box: Box, size: number, color: string) {
  ctx.font = size + 'px "Sketch Jua", "Malgun Gothic", sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = color;
  let line = '', y = box.y;
  for (const word of label.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > box.width) {
      ctx.fillText(line, box.x, y, box.width);
      y += size + 3;
      line = word;
    } else line = next;
  }
  if (line && y < box.y + box.height) ctx.fillText(line, box.x, y, box.width);
}

export function uiSurface(ctx: CanvasRenderingContext2D, box: Box, theme: CanvasTheme, active = false, radius = 8) {
  const { x, y, width, height } = box;
  const fill = ctx.createLinearGradient(x, y, x + width * .5, y + height);
  fill.addColorStop(0, theme.upper);
  fill.addColorStop(1, theme.lower);
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = active ? 1.1 : .7;
  ctx.strokeStyle = active ? theme.accent : theme.border;
  ctx.stroke();
}

export function uiButton(ctx: CanvasRenderingContext2D, box: Box, theme: CanvasTheme, active: boolean,
    feedback: CanvasPress | undefined, draw: () => void) {
  const epoch = performance.now();
  const t = feedback && containsPoint(box, feedback.point) ? (epoch - feedback.at) / 255 : 1;
  ctx.save();
  if (t < 1) {
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    const scale = 1 - .07 * Math.sin((1 - t) * Math.PI * .68) * (1 - t);
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.translate(-x, -y);
  }
  uiSurface(ctx, box, theme, active, 5);
  if (t < 1) {
    ctx.save();
    ctx.clip();
    const center = feedback!.point;
    const radius = Math.max(box.width, box.height) * (.04 + t);
    const glow = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, radius);
    glow.addColorStop(0, theme.accent);
    glow.addColorStop(1, '#ffffff00');
    ctx.globalAlpha = .44 * (1 - t);
    ctx.fillStyle = glow;
    ctx.fillRect(box.x, box.y, box.width, box.height);
    ctx.restore();
  }
  draw();
  ctx.restore();
}
