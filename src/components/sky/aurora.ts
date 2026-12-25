import { isSoftwareRenderer } from '@/lib/webgl/renderer'

/**
 * The living sky: broad, soft light that seems to come from beyond the top of the screen and
 * drifts slowly over deep indigo. It has no crest lines and no bands, so type can sit anywhere.
 * Drawn at low resolution (soft light needs few pixels) and upscaled.
 */
const vertexSource = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`

const fragmentSource = `
// 16-bit mediump (Apple GPUs) overflows the hash and noise maths into NaN, which paints white.
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime;
uniform float uScroll;
uniform float uCalm;
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.55;
  for (int i = 0; i < 3; i++) {
    value += amplitude * noise(p);
    p = p * 2.02 + 17.3;
    amplitude *= 0.45;
  }
  return value;
}

/* A wide pool of light with a very long falloff. */
float pool(vec2 p, vec2 at, vec2 spread) {
  vec2 d = (p - at) / spread;
  return exp(-dot(d, d));
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / uRes.y;
  float wide = max(aspect, 0.62);
  float t = uTime * mix(1.0, 0.45, uCalm);
  vec2 p = vec2((uv.x - 0.5) * wide, uv.y + uScroll * 0.05);

  vec2 warp = vec2(fbm(p * 1.1 + vec2(t * 0.022, 0.0)), fbm(p * 1.1 + vec2(4.7, -t * 0.019)));
  vec2 q = p + (warp - 0.5) * 0.55;

  vec3 colour = mix(vec3(0.018, 0.021, 0.055), vec3(0.036, 0.046, 0.125), smoothstep(0.0, 1.0, uv.y));

  // Three sources above the screen, each wandering on its own slow path.
  float s1 = pool(q, vec2(wide * (-0.42 + 0.10 * sin(t * 0.11)), 1.20 + 0.05 * sin(t * 0.17)), vec2(0.62 * wide + 0.12, 0.56));
  float s2 = pool(q, vec2(wide * (0.10 + 0.14 * sin(t * 0.083 + 1.7)), 1.26), vec2(0.60 * wide + 0.12, 0.66));
  float s3 = pool(q, vec2(wide * (0.52 + 0.09 * cos(t * 0.097)), 1.14 + 0.06 * cos(t * 0.13)), vec2(0.52 * wide + 0.12, 0.50));
  colour += vec3(0.060, 0.560, 0.520) * s1 * 0.50;
  colour += vec3(0.130, 0.230, 0.780) * s2 * 0.40;
  colour += vec3(0.440, 0.260, 0.920) * s3 * 0.40;

  // Broad shafts falling from far above: the angle to a point high over the screen, softly mottled.
  vec2 v = p - vec2(0.12 * wide, 2.1);
  float angle = atan(v.x, -v.y);
  float shafts = smoothstep(0.30, 0.86, fbm(vec2(angle * 5.5 + t * 0.028, t * 0.036)));
  float reach = smoothstep(0.05, 1.05, uv.y + (warp.x - 0.5) * 0.35);
  colour += mix(vec3(0.16, 0.50, 0.78), vec3(0.40, 0.42, 0.98), warp.y) * shafts * reach * reach * 0.21;

  // The last of dusk, low and far away: rose-violet, never orange (orange over indigo turns brown).
  colour += vec3(0.330, 0.130, 0.420) * pool(q, vec2(wide * (0.30 + 0.12 * sin(t * 0.07)), -0.22), vec2(0.70 * wide + 0.1, 0.40)) * 0.42;

  colour *= mix(1.0, 0.5, uCalm);
  colour = 1.0 - exp(-colour * 1.08);
  colour += (hash(mod(gl_FragCoord.xy, 64.0) + fract(t)) - 0.5) * (2.6 / 255.0);
  gl_FragColor = vec4(colour, 1.0);
}
`

export type AuroraRenderer = {
  draw: (input: { time: number; scroll: number; calm: number }) => void
  resize: (width: number, height: number) => void
  dispose: () => void
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

/** Returns null without usable WebGL (or on a software renderer); the CSS sky stays visible. */
export function createAuroraRenderer(canvas: HTMLCanvasElement): AuroraRenderer | null {
  let gl: WebGLRenderingContext | null = null
  try {
    gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' })
  } catch {
    return null
  }
  if (!gl || gl.isContextLost()) return null
  if (isSoftwareRenderer(gl)) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource)
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource)
  const program = gl.createProgram()
  if (!vertex || !fragment || !program) return null
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)

  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const position = gl.getAttribLocation(program, 'aPosition')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)

  const uniforms = {
    res: gl.getUniformLocation(program, 'uRes'),
    time: gl.getUniformLocation(program, 'uTime'),
    scroll: gl.getUniformLocation(program, 'uScroll'),
    calm: gl.getUniformLocation(program, 'uCalm'),
  }
  const context = gl

  return {
    resize(width, height) {
      canvas.width = Math.max(1, Math.round(width))
      canvas.height = Math.max(1, Math.round(height))
      context.viewport(0, 0, canvas.width, canvas.height)
    },
    draw({ time, scroll, calm }) {
      context.uniform2f(uniforms.res, canvas.width, canvas.height)
      context.uniform1f(uniforms.time, time)
      context.uniform1f(uniforms.scroll, scroll)
      context.uniform1f(uniforms.calm, calm)
      context.drawArrays(context.TRIANGLE_STRIP, 0, 4)
    },
    dispose() {
      context.deleteBuffer(buffer)
      context.deleteProgram(program)
      context.deleteShader(vertex)
      // No loseContext(): a canvas keeps one context for life, and a remount (React StrictMode,
      // fast refresh) would get that lost context back and paint white.
      context.deleteShader(fragment)
    },
  }
}
