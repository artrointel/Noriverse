import { balance, tileSize } from './outpost.ts';
import type { Box, Point } from './outpost.ts';
import type { IndirectField } from './gi.ts';
import { usesSoftwareWebGL } from './webgl-context.ts';
import { fullscreenTriangle, linkWebGL2Program } from './webgl2-program.ts';

export const fogPattern = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const fogCell = 2;

const shared = `#version 300 es
precision highp float;
precision highp int;
const int threshold[16] = int[16](${fogPattern.join(',')});
out vec4 result;
`;

const visibility = shared + `
uniform sampler2D uRays;
uniform ivec2 uSize;
uniform ivec2 uOrigin;
uniform vec2 uObserver;
uniform vec2 uRange;

float alphaAt(ivec2 at, ivec2 offset, float fallback) {
  ivec2 p = at + offset;
  if (any(lessThan(p, ivec2(0))) || any(greaterThanEqual(p, uSize))) return fallback;
  return texelFetch(uRays, p, 0).a;
}

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  ivec2 world = at + uOrigin;
  vec4 center = texelFetch(uRays, at, 0);
  float value = 0.0;
  if (center.a > 0.0) {
    float edges = (center.a * 2.0 + alphaAt(at, ivec2(-2, 0), center.a) + alphaAt(at, ivec2(2, 0), center.a) +
      alphaAt(at, ivec2(0, -2), center.a) + alphaAt(at, ivec2(0, 2), center.a)) / 6.0;
    float distanceToObserver = length(vec2(world) * ${fogCell}.0 + 1.0 - uObserver);
    value = max(edges * min(1.0, (uRange.x - distanceToObserver) / uRange.y), center.a - center.g);
  }
  float seen = value > (float(threshold[(world.y & 3) * 4 + (world.x & 3)]) + 0.5) / 16.0 ? 1.0 : 0.0;
  result = vec4(floor(clamp(value, 0.0, 1.0) * 16.0 + 0.5) / 16.0, seen, 0.0, 1.0);
}`;

const remember = shared + `
uniform sampler2D uCoverage;
uniform ivec2 uOrigin;

void main() {
  float seen = texelFetch(uCoverage, ivec2(gl_FragCoord.xy) - uOrigin, 0).g;
  result = vec4(seen, 0.0, 0.0, 1.0);
}`;

const composite = shared + `
uniform sampler2D uCoverage;
uniform sampler2D uHistory;
uniform sampler2D uGround;
uniform sampler2D uPulse;
uniform sampler2D uIndirect;
uniform ivec2 uOrigin;
uniform ivec2 uProbeSize;
uniform vec2 uDisplay;
uniform vec2 uLocal;
uniform vec2 uDot;
uniform vec4 uGroundView;
uniform vec4 uIndirectView;
uniform int uRows;
uniform int uHeight;
uniform bool uHasPulse;
uniform float uMemoryLight;

void main() {
  int line = uHeight - 1 - int(gl_FragCoord.y);
  ivec2 pixel = ivec2(int(gl_FragCoord.x), line % uRows);
  vec2 center = min(vec2(pixel) + 0.5, (uDisplay + vec2(pixel)) * 0.5);
  vec2 local = uLocal + center * uDot;
  ivec2 probe = clamp(ivec2(floor(local)), ivec2(0), uProbeSize - 1);
  int coverage = int(texelFetch(uCoverage, probe, 0).r * 16.0 + 0.5);
  float hidden = coverage <= threshold[(pixel.y & 3) * 4 + (pixel.x & 3)] ? 1.0 : 0.0;
  if (uHasPulse) hidden *= 1.0 - texture(uPulse, center / uDisplay).a;
  vec2 world = (vec2(uOrigin) + local) * ${fogCell}.0;
  if (line < uRows) {
    ivec2 at = uOrigin + probe;
    vec3 color = vec3(0.0);
    if (hidden > 0.0 && all(lessThan(at, textureSize(uHistory, 0))) && texelFetch(uHistory, at, 0).r > 0.0) {
      vec2 uv = (world - uGroundView.xy) / uGroundView.zw;
      color = texture(uGround, uv).rgb * uMemoryLight;
    }
    result = vec4(color * hidden, hidden);
    return;
  }
  vec2 uv = (world - uIndirectView.xy) / uIndirectView.zw;
  float inside = float(all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0))));
  float amount = (1.0 - hidden) * inside;
  result = vec4(texture(uIndirect, uv).rgb * amount, amount);
}`;

type FogFrame = {
  rays: HTMLCanvasElement;
  version: number;
  cellOrigin: Point;
  observer: Point;
  camera: Box;
  display: Point;
  pulse?: HTMLCanvasElement;
  indirect?: IndirectField;
};
type Snapshot = { buffer: WebGLBuffer; fence?: WebGLSync; bytes?: Uint8Array; area?: Box };

export function createFogRenderer(history: Uint8Array, columns: number, rows: number, terrainScale: number,
  paintGround: (ctx: CanvasRenderingContext2D, camera: Box) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const gl = canvas.getContext('webgl2', {
    antialias: false, depth: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return;
  const context = gl;
  if (usesSoftwareWebGL(context)) { context.getExtension('WEBGL_lose_context')?.loseContext(); return; }
  const maxSize = context.getParameter(context.MAX_TEXTURE_SIZE) as number;
  const staging = document.createElement('canvas').getContext('2d')!;
  const encodedHistory = () => history.includes(1) ? Uint8Array.from(history, value => value ? 255 : 0) : history;

  function initialize() {
    const textures: WebGLTexture[] = [];
    const targets: WebGLFramebuffer[] = [];
    const programs: WebGLProgram[] = [];
    const snapshots: Snapshot[] = [];
    function dispose() {
      for (const texture of textures) context.deleteTexture(texture);
      for (const target of targets) context.deleteFramebuffer(target);
      for (const program of programs) context.deleteProgram(program);
      for (const item of snapshots) {
        if (item.fence) context.deleteSync(item.fence);
        context.deleteBuffer(item.buffer);
      }
    }
    function program(source: string) {
      const linked = linkWebGL2Program(context, fullscreenTriangle, source);
      programs.push(linked.program);
      return linked;
    }
    function texture(filter: number = context.NEAREST) {
      const image = context.createTexture();
      if (!image) throw Error('Fog texture unavailable');
      textures.push(image);
      context.bindTexture(context.TEXTURE_2D, image);
      context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, filter);
      context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, filter);
      context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
      context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
      context.texImage2D(context.TEXTURE_2D, 0, context.RGBA8, 1, 1, 0, context.RGBA, context.UNSIGNED_BYTE, null);
      return image;
    }
    function target(image: WebGLTexture) {
      const buffer = context.createFramebuffer();
      if (!buffer) throw Error('Fog framebuffer unavailable');
      targets.push(buffer);
      context.bindFramebuffer(context.FRAMEBUFFER, buffer);
      context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT0, context.TEXTURE_2D, image, 0);
      if (context.checkFramebufferStatus(context.FRAMEBUFFER) !== context.FRAMEBUFFER_COMPLETE) throw Error('Fog framebuffer incomplete');
      return buffer;
    }
    try {
      if (columns > maxSize || rows > maxSize) return;
      const cover = program(visibility), mark = program(remember), present = program(composite);
      const rays = texture(), coverage = texture(), explored = texture();
      context.pixelStorei(context.UNPACK_ALIGNMENT, 1);
      // Normalize restored cells so Canvas fallback and GPU history use the same values.
      context.texImage2D(context.TEXTURE_2D, 0, context.R8, columns, rows, 0, context.RED, context.UNSIGNED_BYTE, encodedHistory());
      const visibleTarget = target(coverage), historyTarget = target(explored);
      const readRed = context.getParameter(context.IMPLEMENTATION_COLOR_READ_FORMAT) === context.RED;
      for (let i = 0; i < 2; i++) {
        const buffer = context.createBuffer();
        if (!buffer) throw Error('Fog history buffer unavailable');
        snapshots.push({ buffer });
      }
      return { cover, mark, present, rays, coverage, explored, visibleTarget, historyTarget, snapshots, readRed,
        ground: texture(), pulse: texture(context.LINEAR), indirect: texture(context.LINEAR), dispose };
    } catch {
      dispose();
    }
  }

  let state = initialize();
  if (!state) { context.getExtension('WEBGL_lose_context')?.loseContext(); return; }
  let lastVersion = -1, probeWidth = 0, probeHeight = 0;
  let pulseWidth = 0, pulseHeight = 0, lastSnapshotAt = -Infinity, historyDirty = false;
  let groundView: Box | undefined, indirectField: IndirectField | undefined, presentKey = '';
  let cpuHistoryChanged = false;
  const lost = (event: Event) => { event.preventDefault(); state = undefined; };
  const restored = () => {
    state = initialize();
    lastVersion = -1; probeWidth = probeHeight = 0; groundView = indirectField = undefined; presentKey = '';
    pulseWidth = pulseHeight = 0; lastSnapshotAt = -Infinity; historyDirty = false;
    cpuHistoryChanged = false;
  };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);

  function bind(slot: number, texture: WebGLTexture) {
    context.activeTexture(context.TEXTURE0 + slot);
    context.bindTexture(context.TEXTURE_2D, texture);
  }

  function capture(texture: WebGLTexture, image: HTMLCanvasElement, reuse = false) {
    bind(0, texture);
    if (reuse) context.texSubImage2D(context.TEXTURE_2D, 0, 0, 0, context.RGBA, context.UNSIGNED_BYTE, image);
    else context.texImage2D(context.TEXTURE_2D, 0, context.RGBA, context.RGBA, context.UNSIGNED_BYTE, image);
  }

  function readHistory(s: NonNullable<typeof state>, area?: Box) {
    const channels = s.readRed ? 1 : 4;
    for (const item of s.snapshots) {
      const { fence, bytes, area: saved } = item;
      if (!fence || !bytes || !saved) continue;
      const status = context.clientWaitSync(fence, 0, 0);
      if (status === context.TIMEOUT_EXPIRED) continue;
      if (status !== context.WAIT_FAILED) {
        context.bindBuffer(context.PIXEL_PACK_BUFFER, item.buffer);
        context.getBufferSubData(context.PIXEL_PACK_BUFFER, 0, bytes, 0, saved.width * saved.height * channels);
        for (let y = 0; y < saved.height; y++) {
          const row = (saved.y + y) * columns + saved.x;
          const source = y * saved.width * channels;
          if (s.readRed) {
            // An older pending snapshot may be read after a newer one. Never erase explored cells.
            for (let x = 0; x < saved.width; x++) history[row + x] |= bytes[source + x];
          } else {
            for (let x = 0; x < saved.width; x++) history[row + x] |= bytes[source + x * 4];
          }
        }
      }
      context.deleteSync(fence); item.fence = undefined;
    }
    const item = area && s.snapshots.find(probe => !probe.fence);
    if (item && area && area.width > 0 && area.height > 0) {
      const length = area.width * area.height * channels;
      context.bindBuffer(context.PIXEL_PACK_BUFFER, item.buffer);
      if (!item.bytes || item.bytes.length < length) {
        context.bufferData(context.PIXEL_PACK_BUFFER, length, context.STREAM_READ);
        item.bytes = new Uint8Array(length);
      }
      context.pixelStorei(context.PACK_ALIGNMENT, 1);
      context.readPixels(area.x, area.y, area.width, area.height, s.readRed ? context.RED : context.RGBA, context.UNSIGNED_BYTE, 0);
      item.area = area;
      item.fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0) ?? undefined;
      context.flush();
    }
    context.bindBuffer(context.PIXEL_PACK_BUFFER, null);
    return !!item?.fence;
  }

  function captureGround(s: NonNullable<typeof state>, camera: Box) {
    if (groundView && camera.x >= groundView.x && camera.y >= groundView.y &&
      camera.x + camera.width <= groundView.x + groundView.width && camera.y + camera.height <= groundView.y + groundView.height) return groundView;
    const padding = tileSize * 2;
    const left = Math.max(0, Math.floor(camera.x - padding));
    const top = Math.max(0, Math.floor(camera.y - padding));
    const width = Math.min(columns * fogCell, Math.ceil(camera.x + camera.width + padding)) - left;
    const height = Math.min(rows * fogCell, Math.ceil(camera.y + camera.height + padding)) - top;
    const w = Math.ceil(width * terrainScale), h = Math.ceil(height * terrainScale);
    const sameSize = staging.canvas.width === w && staging.canvas.height === h && !!groundView;
    groundView = { x: left, y: top, width, height };
    if (staging.canvas.width !== w) staging.canvas.width = w;
    if (staging.canvas.height !== h) staging.canvas.height = h;
    staging.resetTransform();
    staging.clearRect(0, 0, w, h);
    staging.scale(staging.canvas.width / width, staging.canvas.height / height);
    staging.imageSmoothingEnabled = false;
    staging.globalCompositeOperation = 'destination-over';
    paintGround(staging, groundView);
    capture(s.ground, staging.canvas, sameSize);
    return groundView;
  }

  return {
    paint(frame: FogFrame) {
      const s = state;
      if (!s || context.isContextLost()) return;
      const { display, rays, version, cellOrigin, observer, camera, pulse, indirect } = frame;
      const width = Math.ceil(display.x), viewRows = Math.ceil(display.y), height = viewRows * (indirect ? 2 : 1);
      if (width > maxSize || height > maxSize) return;
      if (cpuHistoryChanged) {
        bind(0, s.explored);
        context.texSubImage2D(context.TEXTURE_2D, 0, 0, 0, columns, rows, context.RED, context.UNSIGNED_BYTE, encodedHistory());
        presentKey = '';
        cpuHistoryChanged = false;
      }
      const updated = version !== lastVersion;
      if (updated) {
        const resized = probeWidth !== rays.width || probeHeight !== rays.height;
        capture(s.rays, rays, !resized);
        if (resized) {
          probeWidth = rays.width; probeHeight = rays.height;
          bind(1, s.coverage);
          context.texImage2D(context.TEXTURE_2D, 0, context.RGBA8, probeWidth, probeHeight, 0, context.RGBA, context.UNSIGNED_BYTE, null);
        }
        context.bindFramebuffer(context.FRAMEBUFFER, s.visibleTarget);
        context.viewport(0, 0, probeWidth, probeHeight);
        const { cover } = s;
        context.useProgram(cover.program);
        context.uniform1i(cover.uniform('uRays'), 0);
        context.uniform2i(cover.uniform('uSize'), probeWidth, probeHeight);
        context.uniform2i(cover.uniform('uOrigin'), cellOrigin.x, cellOrigin.y);
        context.uniform2f(cover.uniform('uObserver'), observer.x, observer.y);
        context.uniform2f(cover.uniform('uRange'), balance.sight.range, balance.sight.feather);
        context.drawArrays(context.TRIANGLES, 0, 3);

        context.bindFramebuffer(context.FRAMEBUFFER, s.historyTarget);
        const area = { ...cellOrigin, width: Math.min(columns - cellOrigin.x, probeWidth), height: Math.min(rows - cellOrigin.y, probeHeight) };
        context.viewport(area.x, area.y, area.width, area.height);
        bind(0, s.coverage);
        context.useProgram(s.mark.program);
        context.uniform1i(s.mark.uniform('uCoverage'), 0);
        context.uniform2i(s.mark.uniform('uOrigin'), area.x, area.y);
        context.enable(context.BLEND); context.blendEquation(context.MAX);
        context.drawArrays(context.TRIANGLES, 0, 3);
        context.disable(context.BLEND);
        lastVersion = version;
        historyDirty = true;
      }
      const now = performance.now();
      if (historyDirty && now - lastSnapshotAt >= 1000 / 15) {
        // Read the explored map asynchronously, with padding to cover the last visible edge between snapshots.
        const padding = 24;
        const x = Math.max(0, cellOrigin.x - padding), y = Math.max(0, cellOrigin.y - padding);
        const width = Math.min(columns, cellOrigin.x + probeWidth + padding) - x;
        const height = Math.min(rows, cellOrigin.y + probeHeight + padding) - y;
        context.bindFramebuffer(context.FRAMEBUFFER, s.historyTarget);
        if (readHistory(s, { x, y, width, height })) {
          lastSnapshotAt = now;
          historyDirty = false;
        }
      } else readHistory(s);

      const changedLight = indirect !== indirectField;
      const key = `${version}/${camera.x}/${camera.y}/${camera.width}/${camera.height}/${display.x}/${display.y}`;
      if (!pulse && key === presentKey && !changedLight) return canvas;
      const ground = captureGround(s, camera);
      if (pulse) {
        capture(s.pulse, pulse, pulseWidth === pulse.width && pulseHeight === pulse.height);
        pulseWidth = pulse.width; pulseHeight = pulse.height;
      }
      if (indirect && changedLight) capture(s.indirect, indirect.image,
        indirect.image.width === indirectField?.image.width && indirect.image.height === indirectField.image.height);
      indirectField = indirect;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      if (context.drawingBufferWidth !== width || context.drawingBufferHeight !== height) return;
      context.bindFramebuffer(context.FRAMEBUFFER, null);
      context.viewport(0, 0, width, height);
      const { program, uniform } = s.present;
      context.useProgram(program);
      const input = (slot: number, texture: WebGLTexture, name: string) => {
        bind(slot, texture); context.uniform1i(uniform(name), slot);
      };
      input(0, s.coverage, 'uCoverage'); input(1, s.explored, 'uHistory'); input(2, s.ground, 'uGround');
      input(3, s.pulse, 'uPulse'); input(4, s.indirect, 'uIndirect');
      context.uniform2i(uniform('uOrigin'), cellOrigin.x, cellOrigin.y);
      context.uniform2i(uniform('uProbeSize'), probeWidth, probeHeight);
      context.uniform2f(uniform('uLocal'), camera.x / fogCell - cellOrigin.x, camera.y / fogCell - cellOrigin.y);
      context.uniform2f(uniform('uDisplay'), display.x, display.y);
      context.uniform2f(uniform('uDot'), camera.width / (display.x * fogCell), camera.height / (display.y * fogCell));
      context.uniform1i(uniform('uRows'), viewRows); context.uniform1i(uniform('uHeight'), height);
      context.uniform1i(uniform('uHasPulse'), Number(!!pulse));
      context.uniform4f(uniform('uGroundView'), ground.x, ground.y, ground.width, ground.height);
      const view = indirect?.view;
      context.uniform4f(uniform('uIndirectView'), view?.x ?? 0, view?.y ?? 0, view?.width ?? 1, view?.height ?? 1);
      context.uniform1f(uniform('uMemoryLight'), .27 * balance.sight.rememberedLight / balance.sight.visibleLight);
      context.drawArrays(context.TRIANGLES, 0, 3);
      presentKey = pulse ? '' : key;
      return canvas;
    },
    syncCpuHistory() { cpuHistoryChanged = true; },
    dispose() {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      state?.dispose();
      context.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.width = canvas.height = staging.canvas.width = staging.canvas.height = 0;
    },
  };
}
