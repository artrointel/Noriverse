import type { Box } from './outpost.ts';
import type { ShadowDraw } from './shadow.ts';
import { usesSoftwareWebGL } from './webgl-context.ts';

const vertexSource = `
attribute vec2 aCorner;
attribute vec2 aOrigin;
attribute vec4 aAxes;
attribute vec3 aDistance;
attribute vec4 aDrawBounds;
attribute vec4 aBounds;
attribute vec4 aBrush;
attribute vec3 aCrossfade;
attribute vec4 aAttachmentBounds;
attribute vec4 aAttachmentX;
attribute vec4 aAttachmentY;
uniform vec2 uScreen;
varying mediump vec2 vLocal;
varying mediump float vDistance;
varying mediump vec4 vBounds;
varying mediump vec4 vBrush;
varying mediump vec3 vCrossfade;
varying mediump vec4 vAttachmentBounds;
varying mediump vec4 vAttachmentX;
varying mediump vec4 vAttachmentY;

void main() {
  vec2 local = aDrawBounds.xy + aCorner * aDrawBounds.zw;
  vec2 floor = aOrigin + aAxes.xy * local.x + aAxes.zw * local.y;
  vec2 clip = (floor / uScreen) * vec2(2.0, -2.0) + vec2(-1.0, 1.0);
  gl_Position = vec4(clip, 0.0, 1.0);
  vLocal = local;
  vDistance = clamp(dot(local, aDistance.xy) + aDistance.z, 0.0, 1.0);
  vBounds = aBounds;
  vBrush = aBrush;
  vCrossfade = aCrossfade;
  vAttachmentBounds = aAttachmentBounds;
  vAttachmentX = aAttachmentX;
  vAttachmentY = aAttachmentY;
}`;

const fragmentSource = `
precision mediump float;
uniform sampler2D uAtlas;
varying vec4 vBounds;
varying vec4 vBrush;
varying vec3 vCrossfade;
varying vec4 vAttachmentBounds;
varying vec4 vAttachmentX;
varying vec4 vAttachmentY;
varying vec2 vLocal;
varying float vDistance;

float alphaAt(vec2 uv, vec4 bounds) {
  vec2 halfTexel = vBrush.xy * 0.5;
  vec2 lo = bounds.xy;
  vec2 hi = lo + bounds.zw;
  vec2 inside = step(lo, uv) * step(uv, hi);
  return texture2D(uAtlas, clamp(uv, lo + halfTexel, hi - halfTexel)).a * inside.x * inside.y;
}

float shadowAlpha(vec2 local, vec2 radius, vec4 bounds) {
  if (min(local.x, local.y) < 0.0 || max(local.x, local.y) > 1.0) return 0.0;
  vec2 uv = bounds.xy + local * bounds.zw;
  float alpha = alphaAt(uv, bounds) * 0.56;
  alpha += alphaAt(uv + vec2(radius.x, 0.0), bounds) * 0.11;
  alpha += alphaAt(uv - vec2(radius.x, 0.0), bounds) * 0.11;
  alpha += alphaAt(uv + vec2(0.0, radius.y), bounds) * 0.11;
  alpha += alphaAt(uv - vec2(0.0, radius.y), bounds) * 0.11;
  return alpha;
}

float attachedAlpha(float base, vec2 local, vec2 radius, float reflected) {
  if (vAttachmentBounds.z == 0.0) return base;
  vec3 samplePoint = vec3(local, 1.0);
  vec2 part = vec2(dot(samplePoint, vAttachmentX.xyz), dot(samplePoint, vAttachmentY.xyz));
  part += reflected * vec2(vAttachmentX.w, vAttachmentY.w);
  return base + (1.0 - base) * shadowAlpha(part, radius, vAttachmentBounds);
}

void main() {
  vec2 radius = vBrush.xy * vBrush.z * (0.6 + vDistance * 1.05);
  float alpha = attachedAlpha(shadowAlpha(vLocal, radius, vBounds), vLocal, radius, 0.0);
  if (vCrossfade.z > 0.0) {
    float across = vLocal.x - vCrossfade.x;
    vec2 reflected = vec2(vCrossfade.x - across, vLocal.y - vCrossfade.y * across);
    float mirror = attachedAlpha(shadowAlpha(reflected, radius, vBounds), vLocal, radius, 1.0);
    alpha = mix(alpha, mirror, vCrossfade.z);
  }
  alpha *= vBrush.w;
  gl_FragColor = vec4(vec3(0.008, 0.035, 0.086) * alpha, alpha);
}`;

const instanceLayout = [['aOrigin', 2], ['aAxes', 4], ['aDistance', 3], ['aDrawBounds', 4], ['aBounds', 4], ['aBrush', 4],
  ['aCrossfade', 3], ['aAttachmentBounds', 4], ['aAttachmentX', 4], ['aAttachmentY', 4]] as const;
const instanceSize = instanceLayout.reduce((size, [, count]) => size + count, 0);
const fullDrawBounds = [0, 0, 1, 1] as const;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
}

function prepare(gl: WebGLRenderingContext) {
  const instanced = gl.getExtension('ANGLE_instanced_arrays');
  if (!instanced || gl.getParameter(gl.MAX_VERTEX_ATTRIBS) < instanceLayout.length + 1) return;
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = vertex && fragment ? gl.createProgram() : null;
  if (program && vertex && fragment) {
    gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program);
  }
  if (vertex) gl.deleteShader(vertex);
  if (fragment) gl.deleteShader(fragment);
  if (!program) return;
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return; }
  const quad = gl.createBuffer();
  const instances = gl.createBuffer();
  if (!quad || !instances) { gl.deleteBuffer(quad); gl.deleteBuffer(instances); gl.deleteProgram(program); return; }
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  let offset = 0;
  const attributes = instanceLayout.map(([name, count]) => {
    const attribute = { location: gl.getAttribLocation(program, name), count, offset };
    offset += count;
    return attribute;
  });
  return { program, quad, instances, instanced, attributes, corner: gl.getAttribLocation(program, 'aCorner'),
    screen: gl.getUniformLocation(program, 'uScreen'), sampler: gl.getUniformLocation(program, 'uAtlas'),
    atlas: new WeakMap<ShadowDraw['source'], { texture: WebGLTexture; w: number; h: number }>(),
    textures: new Set<WebGLTexture>() };
}

export function createShadowShader() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true,
    failIfMajorPerformanceCaveat: true, powerPreference: 'low-power' });
  if (!gl) return;
  if (usesSoftwareWebGL(gl)) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return; }
  const context = gl;
  let resources = prepare(context);
  if (!resources) { context.getExtension('WEBGL_lose_context')?.loseContext(); return; }
  let instanceData = new Float32Array(0);
  const lost = (event: Event) => { event.preventDefault(); resources = undefined; };
  const restored = () => { resources = prepare(context); };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);

  function textureFor(source: ShadowDraw['source'], state: NonNullable<typeof resources>) {
    const cached = state.atlas.get(source);
    if (cached) { context.bindTexture(context.TEXTURE_2D, cached.texture); return cached; }
    const w = 'naturalWidth' in source ? source.naturalWidth : source.width;
    const h = 'naturalHeight' in source ? source.naturalHeight : source.height;
    const texture = w > 0 && h > 0 ? context.createTexture() : null;
    if (!texture) return;
    context.bindTexture(context.TEXTURE_2D, texture);
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.LINEAR);
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.LINEAR);
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
    try { context.texImage2D(context.TEXTURE_2D, 0, context.RGBA, context.RGBA, context.UNSIGNED_BYTE, source); }
    catch { context.deleteTexture(texture); return; }
    const atlas = { texture, w, h };
    state.atlas.set(source, atlas);
    state.textures.add(texture);
    return atlas;
  }

  return {
    paint(draws: ShadowDraw[], width: number, height: number, view: Box) {
      const state = resources;
      if (!state || context.isContextLost() || !width || !height) return;
      // A single small GPU layer is enough for soft edges even at high display density.
      const density = Math.min(1, 768 / width);
      const w = Math.max(1, Math.round(width * density)), h = Math.max(1, Math.round(height * density));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      const gl = context;
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(state.program); gl.bindBuffer(gl.ARRAY_BUFFER, state.quad);
      gl.enableVertexAttribArray(state.corner); gl.vertexAttribPointer(state.corner, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0); gl.uniform1i(state.sampler, 0); gl.uniform2f(state.screen, view.width, view.height);
      // Every instance has the same shadow color, so source-over alpha can be grouped by atlas.
      const groups = new Map<ShadowDraw['source'], ShadowDraw[]>();
      for (const draw of draws) {
        const group = groups.get(draw.source);
        if (group) group.push(draw);
        else groups.set(draw.source, [draw]);
      }
      const bytes = Float32Array.BYTES_PER_ELEMENT;
      if (instanceData.length < draws.length * instanceSize) instanceData = new Float32Array(Math.ceil(draws.length / 64) * 64 * instanceSize);
      const batches: { texture: WebGLTexture; start: number; count: number }[] = [];
      let index = 0;
      for (const [source, group] of groups) {
        const texture = textureFor(source, state);
        if (!texture) return;
        const invWidth = 1 / texture.w, invHeight = 1 / texture.h;
        batches.push({ texture: texture.texture, start: index, count: group.length });
        for (const draw of group) {
          const { frame, attachment, footprint: { origin, horizontal, vertical, distance, crossfade } } = draw;
          instanceData.set([
            origin.x, origin.y, horizontal.x, horizontal.y, vertical.x, vertical.y, ...distance,
            ...(attachment?.placement.bounds ?? crossfade?.bounds ?? fullDrawBounds),
            frame.x * invWidth, frame.y * invHeight, frame.w * invWidth, frame.h * invHeight,
            invWidth, invHeight, draw.softness, draw.opacity,
            crossfade?.anchorX ?? 0, crossfade?.shear ?? 0, crossfade?.weight ?? 0,
          ], index);
          const attachmentOffset = index + instanceSize - 12;
          if (attachment) {
            const { frame, placement: { origin: a, reflectedOrigin: b, horizontal: h, vertical: v } } = attachment;
            const det = h.x * v.y - h.y * v.x;
            const x = v.y / det, xy = -v.x / det, yx = -h.y / det, y = h.x / det;
            instanceData.set([
              frame.x * invWidth, frame.y * invHeight, frame.w * invWidth, frame.h * invHeight,
              x, xy, -x * a.x - xy * a.y, x * (a.x - b.x) + xy * (a.y - b.y),
              yx, y, -yx * a.x - y * a.y, yx * (a.x - b.x) + y * (a.y - b.y),
            ], attachmentOffset);
          } else instanceData.fill(0, attachmentOffset, index + instanceSize);
          index += instanceSize;
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, state.instances);
      gl.bufferData(gl.ARRAY_BUFFER, instanceData.subarray(0, index), gl.STREAM_DRAW);
      for (const attribute of state.attributes) {
        gl.enableVertexAttribArray(attribute.location);
        state.instanced.vertexAttribDivisorANGLE(attribute.location, 1);
      }
      for (const batch of batches) {
        gl.bindTexture(gl.TEXTURE_2D, batch.texture);
        for (const { location, count, offset } of state.attributes) {
          gl.vertexAttribPointer(location, count, gl.FLOAT, false, instanceSize * bytes, (batch.start + offset) * bytes);
        }
        state.instanced.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, batch.count);
      }
      return gl.isContextLost() ? undefined : canvas;
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      if (resources) {
        for (const texture of resources.textures) context.deleteTexture(texture);
        context.deleteProgram(resources.program);
        context.deleteBuffer(resources.quad);
        context.deleteBuffer(resources.instances);
        resources = undefined;
      }
      context.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.width = canvas.height = 0;
    },
  };
}
