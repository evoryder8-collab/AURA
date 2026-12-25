import { Color, GLSL3, Matrix3, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three'
import { MAX_SPOTS } from './heat'
import type { BodyModel } from './model'

/**
 * The figure's own shader: satin porcelain skin, ink cloth and dark hair under one fixed studio rig, with
 * pain glowing inside the surface. Lighting is analytic (soft key, fill, aqua and violet rims, two softbox
 * reflections), so it costs no environment map and looks the same on every device. Light directions are in
 * the figure's upright frame: they follow the table turn and stay put when the figure turns over.
 */

const VERTEX = /* glsl */ `
in vec4 tangent;
in vec4 body;
uniform mat3 uTurn;
#ifdef JOINTS
in vec4 skinIndex;
in vec4 skinWeight;
uniform vec4 uJoints[JOINTS * 3];       // three rows per joint
uniform vec4 uLit[(JOINTS + 3) / 4];     // four joints each
in vec4 fromShift;        // how skin and cloth have settled at the angles before and after this one: metres / uReach, and shade
in vec3 fromNormal;
in vec4 toShift;
in vec3 toNormal;
uniform vec2 uSettled;    // how much of each
uniform float uReach;
out float vLit;
out float vShade;
#endif
out vec3 vPos;
out vec3 vNormalR;
out vec3 vTangentR;
out vec3 vBitangentR;
out vec3 vSurface;
out vec2 vMap;
out vec4 vBody;
out float vAcross;
void main() {
  vPos = position;
  vMap = uv;
  vBody = body;
  vSurface = normal;
#ifdef JOINTS
  vec4 rows[3] = vec4[3](vec4(0.0), vec4(0.0), vec4(0.0));
  vLit = 0.0;
  for (int i = 0; i < 4; i++) {
    int joint = int(skinIndex[i]);
    for (int row = 0; row < 3; row++) rows[row] += skinWeight[i] * uJoints[joint * 3 + row];
    vLit += skinWeight[i] * uLit[joint / 4][joint % 4];
  }
  mat3 bone = transpose(mat3(rows[0].xyz, rows[1].xyz, rows[2].xyz));
  vec4 shift = fromShift * uSettled.x + toShift * uSettled.y;
  vShade = shift.w;
  vec3 at = uTurn * (bone * (position + shift.xyz * uReach) + vec3(rows[0].w, rows[1].w, rows[2].w));
  vNormalR = uTurn * bone * (normal + fromNormal * uSettled.x + toNormal * uSettled.y);
  vTangentR = uTurn * bone * tangent.xyz;
  vAcross = at.x;
  // A mirrored figure also turns its bitangents over.
  vBitangentR = cross(vNormalR, vTangentR) * tangent.w * determinant(uTurn);
  gl_Position = projectionMatrix * vec4(at, 1.0);
#else
  vAcross = (uTurn * position).x;
  vNormalR = uTurn * normal;
  vTangentR = uTurn * tangent.xyz;
  vBitangentR = cross(vNormalR, vTangentR) * tangent.w;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#endif
}`

const FRAGMENT = /* glsl */ `
precision highp float;
in vec3 vPos;
in vec3 vNormalR;
in vec3 vTangentR;
in vec3 vBitangentR;
in vec3 vSurface;
in vec2 vMap;
in vec4 vBody;      // arm, leg, cloth, rounded garment edge
in float vAcross;   // metres from the figure's middle, towards the cool light
uniform sampler2D uNormalMap;
uniform sampler2D uDataMap;
uniform int uCount;
uniform vec4 uSpot[${MAX_SPOTS}];       // centre, radius
uniform vec4 uSpotNormal[${MAX_SPOTS}]; // outward normal, intensity
uniform vec4 uSpotLimb[${MAX_SPOTS}];   // arm, leg, selected, muted
uniform vec3 uSpotColor[${MAX_SPOTS}];
uniform float uBreath;
uniform vec4 uRipple;                   // centre, progress 0..1 (negative: none)
uniform vec4 uHover;                    // centre, strength
uniform vec3 uHoverNormal;
#ifdef JOINTS
in float vLit;      // 1 on the part that moves
in float vShade;    // how much lighter or darker than at rest
#endif
out vec4 outColor;

const vec3 SKIN = vec3(0.560, 0.348, 0.240);
const vec3 CLOTH = vec3(0.026, 0.040, 0.092);
const vec3 HAIR = vec3(0.036, 0.022, 0.018);
const vec3 LIPS = vec3(0.84, 0.56, 0.58);

#ifdef JOINTS
uniform mat3 uLamps;      // the lamps stay over the figure when it is watched from above
#define KEY (uLamps * normalize(vec3(-0.64, 0.66, 0.44)))
#define FILL (uLamps * normalize(vec3(0.55, 0.05, 0.80)))
#else
const vec3 KEY = normalize(vec3(-0.64, 0.66, 0.44));
const vec3 FILL = normalize(vec3(0.55, 0.05, 0.80));
#endif

// Light bleeds past the terminator, red furthest: the cheap half of subsurface scattering.
vec3 wrapped(float nl, vec3 wrap) {
  vec3 d = clamp((nl + wrap) / (1.0 + wrap), 0.0, 1.0);
  return d * d * (3.0 - 2.0 * d) * 0.45 + d * 0.55;
}

float gloss(vec3 n, vec3 l, float rough) {
  vec3 h = normalize(l + vec3(0.0, 0.0, 1.0));
  float a = rough * rough;
  float nh = max(dot(n, h), 0.0);
  float d = nh * nh * (a * a - 1.0) + 1.0;
  float vh = max(h.z, 0.0);
  return a * a / (3.14159 * d * d) * (0.04 + 0.96 * pow(1.0 - vh, 5.0)) * max(dot(n, l), 0.0) * 0.25 / max(vh * vh, 0.1);
}

// A tall softbox seen in the reflection, blurred by the roughness.
float softbox(vec3 r, float azimuth, float width, float blur) {
  float x = atan(r.x, r.z) - azimuth;
  return smoothstep(width + blur, max(width - blur, 0.0), abs(x)) * smoothstep(-0.95, -0.1, r.y) * smoothstep(1.0, 0.55, r.y);
}

// Straight through the mid tones, then a soft shoulder towards white.
vec3 film(vec3 c) {
  c = max(c, 0.0);
  vec3 over = max(c - 0.55, 0.0);
  return min(c, 0.55) + 0.45 * over / (over + 0.45);
}

void main() {
  vec3 map = texture(uNormalMap, vMap).xyz * 2.0 - 1.0;
  vec3 smoothN = normalize(vNormalR);
  vec3 n = normalize(mix(mat3(normalize(vTangentR), normalize(vBitangentR), smoothN) * map, smoothN, vBody.w));
  vec3 data = texture(uDataMap, vMap).rgb;
  float cloth = step(0.5, vBody.z);
  float hair = data.g * (1.0 - cloth);
  float skin = (1.0 - cloth) * (1.0 - hair);
  float ao = mix(data.r, 0.85, vBody.w);
#ifdef JOINTS
  ao = clamp(ao + vShade, 0.0, 1.0);
#endif

  vec3 base = mix(mix(SKIN * mix(vec3(1.0), LIPS, data.b), HAIR, hair), CLOTH, cloth);
  vec3 wrap = mix(vec3(0.12), vec3(0.30, 0.13, 0.07), skin);

  // Occlusion tinted by the skin it bounces off; direct light also fades in the deepest folds.
  vec3 open = pow(vec3(ao), mix(vec3(1.0), vec3(1.05, 1.45, 1.65), skin));
  float reach = smoothstep(0.05, 0.85, ao);

  vec3 light = wrapped(dot(n, KEY), wrap) * vec3(1.00, 0.89, 0.76) * 1.58 * mix(0.3, 1.0, reach);
  light += wrapped(dot(n, FILL), wrap) * vec3(0.74, 0.62, 0.62) * 0.20 * reach;
  light += mix(vec3(0.062, 0.042, 0.046), vec3(0.160, 0.130, 0.140), n.y * 0.5 + 0.5) * open;
  vec3 color = base * light * open;

  float turned = 1.0 - clamp(n.z, 0.0, 1.0);
  // Coloured light only along the outer outline, taken from the broad form and kept out of every hollow: on a
  // groove of the back, the throat or a knee it would read as a bruise.
  float outline = smoothstep(0.62, 1.0, 1.0 - smoothN.z) * smoothstep(0.55, 1.0, 1.0 - n.z) * smoothstep(0.70, 0.96, ao);
  // The fold where an arm meets the trunk belongs to neither outline.
  float arm = abs(vBody.x);
  outline *= 1.0 - smoothstep(0.02, 0.2, arm) * smoothstep(0.98, 0.8, arm) * smoothstep(0.45, 0.1, smoothN.y);
  vec3 rimCool = vec3(0.30, 0.82, 0.80) * smoothstep(0.35, 0.95, smoothN.x) * smoothstep(0.02, 0.09, vAcross);
  vec3 rimWarm = vec3(0.86, 0.56, 0.86) * smoothstep(0.35, 0.95, -smoothN.x) * smoothstep(0.02, 0.09, -vAcross) * 0.65;
  color += (rimCool + rimWarm) * outline * mix(mix(base, vec3(0.30), 0.40), vec3(0.075), cloth);

  // Satin skin and hair catch two tall softboxes; the knit is matte and only lifts where it turns away.
  // Brows and the edge of the hair are too sparse to shine; a sheen would turn them grey.
  float bare = (1.0 - cloth) * (1.0 - 3.2 * hair * (1.0 - hair));
  // Hair shines as one mass in its own brown, with the strands only breaking the sheen up a little.
  vec3 sheenN = normalize(mix(n, smoothN, 0.62 * hair));
  vec3 sheen = mix(vec3(1.0), vec3(0.78, 0.56, 0.44), hair) * reach * bare;
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), sheenN);
  float shine = mix(0.034, 0.070, hair);
  float fresnel = shine + (1.0 - shine) * pow(turned, 5.0) * 0.45;
  vec3 mirror = vec3(1.00, 0.90, 0.80) * softbox(r, -1.05, 0.34, 0.70) * 1.35
              + vec3(0.92, 0.88, 0.90) * softbox(r, 1.45, 0.20, 0.55) * 0.55;
  color += mirror * fresnel * sheen;
  color += vec3(1.00, 0.91, 0.82) * gloss(sheenN, KEY, 0.50) * 0.46 * sheen;
  color += cloth * vec3(0.10, 0.15, 0.30) * pow(turned, 1.8) * 0.34 * reach;

  // Pain: every area is a soft pool on its own side of its own limb, glowing from inside the surface. A higher
  // score has a fuller, brighter heart, so it reads as hotter and not only as wider.
  vec3 tint = vec3(0.0);
  float heat = 0.0;
  float core = 0.0;
  for (int i = 0; i < ${MAX_SPOTS}; i++) {
    if (i >= uCount) break;
    vec3 away = vPos - uSpot[i].xyz;
    float radius = uSpot[i].w * (1.0 + uBreath * (0.035 + 0.05 * uSpotLimb[i].z));
    float d2 = dot(away, away) / (radius * radius);
    if (d2 > 8.0) continue;
    float facing = smoothstep(-0.25, 0.45, dot(normalize(vSurface), uSpotNormal[i].xyz));
    vec2 limb = abs(vBody.xy - uSpotLimb[i].xy);
    float same = 1.0 - smoothstep(0.55, 0.92, max(limb.x, limb.y));
    float power = uSpotNormal[i].w * (1.0 + uBreath * 0.10);
    float own = smoothstep(8.0, 2.0, d2) * facing * same;
    float w = exp(-d2 * 0.88) * own;
    vec3 hue = mix(uSpotColor[i], vec3(dot(uSpotColor[i], vec3(0.3, 0.5, 0.2))), 0.12 * uSpotLimb[i].w);
    tint += hue * w * power;
    heat += w * power;
    // The score sets how bright the heart is, never its slope: levelled off after the falloff it would turn into a disc.
    float heart = 0.85 * (1.0 - exp(-1.15 * power * power * (0.85 + 0.45 * uSpotLimb[i].z) * (1.0 - 0.6 * uSpotLimb[i].w)));
    core += (1.0 - core) * heart * exp(-d2 * 1.7) * own;
  }
  // The film curve would pull the glow towards yellow, so the glow is laid over the finished surface.
  color = film(color);
  if (heat > 0.001) {
    vec3 hue = tint / heat;
    float cover = 1.0 - exp(-heat * 1.9);
    // The surface keeps its form under the glow, on skin and on dark cloth alike.
    float form = 0.70 + 0.30 * smoothstep(0.0, 1.0, dot(light, vec3(0.3, 0.45, 0.25)));
    vec3 deep = pow(hue, vec3(1.75));
    vec3 ember = mix(deep * 0.72, mix(deep, hue, 0.35), smoothstep(0.15, 0.85, cover));
    ember = mix(ember, hue * 0.60 + vec3(0.42, 0.33, 0.20), core);
    color = mix(color, ember * mix(form, 1.0, core), cover * 0.94);
  }

  if (uHover.w > 0.001) {
    vec3 away = vPos - uHover.xyz;
    float h = exp(-dot(away, away) / 0.0042) * smoothstep(-0.2, 0.4, dot(normalize(vSurface), uHoverNormal)) * uHover.w;
    color += (color * 0.55 + vec3(0.085, 0.075, 0.060)) * h;
  }
  if (uRipple.w >= 0.0) {
    float d = distance(vPos, uRipple.xyz);
    float t = uRipple.w;
    float front = 0.012 + 0.105 * (1.0 - pow(1.0 - t, 2.2));
    float wave = exp(-pow((d - front) / (0.010 + 0.022 * t), 2.0)) * 0.55 + exp(-d * d / (front * front * 0.6)) * 0.45;
    color += vec3(1.0, 0.86, 0.66) * wave * pow(1.0 - t, 1.5) * 0.42;
  }

#ifdef JOINTS
  color *= vLit;
#endif
  color = min(color, 1.0);
  color = mix(color * 12.92, 1.055 * pow(max(color, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, color));
  // A half-step of noise hides 8-bit banding in the slow gradients.
  color += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  outColor = vec4(color, 1.0);
}`

/** With `joints` the figure is posed: three rows per joint in `uJoints`, and how much light each joint's skin keeps in `uLit`. */
export function createSkin(model: BodyModel, joints = 0) {
  const uniforms = {
    uJoints: { value: new Float32Array(joints * 12) },
    uLit: { value: new Float32Array(Math.ceil(joints / 4) * 4).fill(1) },
    uSettled: { value: new Vector2() },
    uReach: { value: 0 },
    uLamps: { value: new Matrix3() },
    uNormalMap: { value: model.normalMap },
    uDataMap: { value: model.dataMap },
    uTurn: { value: new Matrix3() },
    uCount: { value: 0 },
    uSpot: { value: Array.from({ length: MAX_SPOTS }, () => new Vector4()) },
    uSpotNormal: { value: Array.from({ length: MAX_SPOTS }, () => new Vector4()) },
    uSpotLimb: { value: Array.from({ length: MAX_SPOTS }, () => new Vector4()) },
    uSpotColor: { value: Array.from({ length: MAX_SPOTS }, () => new Color()) },
    uBreath: { value: 0 },
    uRipple: { value: new Vector4(0, 0, 0, -1) },
    uHover: { value: new Vector4(0, 0, 0, 0) },
    uHoverNormal: { value: new Vector3(0, 0, 1) },
  }
  const defines = joints ? { JOINTS: joints } : {}
  const material = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, defines })
  return { material, uniforms }
}
