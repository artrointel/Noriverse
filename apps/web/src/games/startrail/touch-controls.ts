import { pilotKeys } from './coop.ts';
import type { PilotInput } from './coop.ts';
import type { Slot } from './gear.ts';
import { screen } from './outpost.ts';
import type { Point } from './outpost.ts';

type TouchLayer = 'field' | 'map';
type TouchAction = number | 'map' | 'swap';
const stick = { x: 53, y: 174 };
const stickRadius = 34, actionRadius = 15;
const actions: ReadonlyArray<Point & { id: TouchAction; ko: string; en: string }> = [
  { x: 455, y: 51, id: 'map', ko: '지도', en: 'Map' },
  { x: 418, y: 51, id: pilotKeys.light, ko: '조명', en: 'Lamp' },
  { x: 455, y: 86, id: pilotKeys.knife, ko: '근접', en: 'Melee' },
  { x: 418, y: 86, id: pilotKeys.reload, ko: '장전', en: 'Load' },
  { x: 455, y: 121, id: 'swap', ko: '', en: '' },
  { x: 418, y: 121, id: pilotKeys.support, ko: '장비', en: 'Gear' },
  { x: 455, y: 156, id: pilotKeys.interact, ko: '사용', en: 'Use' },
  { x: 418, y: 156, id: pilotKeys.roll, ko: '회피', en: 'Roll' },
];

function visible(id: TouchAction, layer: TouchLayer) {
  return layer === 'field' || id === 'map';
}

function circle(ctx: CanvasRenderingContext2D, at: Point, radius: number, active: boolean) {
  ctx.beginPath();
  ctx.arc(at.x, at.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = active ? '#307a84c9' : '#142639a9';
  ctx.strokeStyle = active ? '#adffeb' : '#aac8db91';
  ctx.lineWidth = 1.1;
  ctx.fill(); ctx.stroke();
}

export class StartrailTouchControls {
  private move?: { id: number; offset: Point };
  private fire?: number;
  private heldActions = new Map<number, number>();
  private pressed = 0;
  private mapPressed = false;
  private lastAim?: Point;
  slot: Slot = 'primary';

  get aim() { return this.lastAim; }
  get aiming() { return this.fire !== undefined; }
  get x(): PilotInput['x'] { return this.axis(this.move?.offset.x); }
  get y(): PilotInput['y'] { return this.axis(this.move?.offset.y); }
  get held() {
    let bits = 0;
    for (const button of this.heldActions.values()) bits |= button;
    return bits;
  }

  start(id: number, point: Point, layer: TouchLayer) {
    const button = actions.find(action => visible(action.id, layer) && Math.hypot(point.x - action.x, point.y - action.y) < actionRadius + 2);
    if (button) {
      if (button.id === 'map') this.mapPressed = true;
      else if (button.id === 'swap') this.slot = this.slot === 'primary' ? 'sidearm' : 'primary';
      else { this.heldActions.set(id, button.id); this.pressed |= button.id; }
      return true;
    }
    if (layer !== 'map' && !this.move && Math.hypot(point.x - stick.x, point.y - stick.y) <= 47) {
      this.move = { id, offset: { x: 0, y: 0 } };
      this.drag(id, point);
      return true;
    }
    return false;
  }

  startAim(id: number, point: Point) {
    if (this.fire !== undefined) return false;
    this.fire = id;
    this.lastAim = point;
    return true;
  }

  drag(id: number, point: Point) {
    if (this.move?.id === id) {
      const x = point.x - stick.x, y = point.y - stick.y;
      const scale = Math.min(1, stickRadius / Math.max(1, Math.hypot(x, y)));
      this.move.offset = { x: x * scale, y: y * scale };
    }
    if (this.fire === id) this.lastAim = point;
  }

  release(id: number) {
    if (this.move?.id === id) this.move = undefined;
    this.heldActions.delete(id);
    if (this.fire !== id) return false;
    this.fire = undefined;
    return true;
  }

  consumeActions() { const pressed = this.pressed; this.pressed = 0; return pressed; }
  consumeMap() { const pressed = this.mapPressed; this.mapPressed = false; return pressed; }

  clear() {
    this.move = undefined;
    this.fire = undefined;
    this.lastAim = undefined;
    this.pressed = 0;
    this.mapPressed = false;
    this.heldActions.clear();
  }

  paint(ctx: CanvasRenderingContext2D, language: 'ko' | 'en', layer: TouchLayer) {
    ctx.save();
    ctx.setTransform(ctx.canvas.width / screen.width, 0, 0, ctx.canvas.height / screen.height, 0, 0);
    if (layer !== 'map') {
      circle(ctx, stick, stickRadius, false);
      const offset = this.move?.offset ?? { x: 0, y: 0 };
      circle(ctx, { x: stick.x + offset.x * .65, y: stick.y + offset.y * .65 }, 15, Boolean(this.move));
    }
    ctx.font = '10px "Sketch Jua", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const held = this.held;
    for (const action of actions) {
      if (!visible(action.id, layer)) continue;
      circle(ctx, action, actionRadius, typeof action.id === 'number' && Boolean(held & action.id) || action.id === 'map' && layer === 'map');
      ctx.fillStyle = '#f1fcff';
      const label = action.id === 'swap' ? this.slot === 'primary' ? '1' : '2' : action[language];
      ctx.fillText(label, action.x, action.y);
    }
    ctx.restore();
  }

  private axis(value = 0): PilotInput['x'] { return value < -8 ? -1 : value > 8 ? 1 : 0; }
}
