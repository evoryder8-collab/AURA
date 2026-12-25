// The figure as it is printed in a doctor's report: light, matte, clear on white paper. Loaded by render_views.mjs only.
import { GLSL3, Mesh, OrthographicCamera, Scene, ShaderMaterial, WebGLRenderer } from 'three'
import { loadBodyModel } from '/src/features/body/model.ts'

const vertexShader = /* glsl */ `
in vec4 tangent;
in vec4 body;
uniform float uFace;
out vec3 vN;
out vec3 vT;
out vec3 vB;
out vec2 vMap;
out float vCloth;
out float vHem;
void main() {
  vec3 flip = vec3(uFace, 1.0, uFace);
  vN = normal * flip;
  vT = tangent.xyz * flip;
  vB = cross(vN, vT) * tangent.w;
  vMap = uv;
  vCloth = body.z;
  vHem = body.w;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position * flip, 1.0);
}`

const fragmentShader = /* glsl */ `
precision highp float;
in vec3 vN;
in vec3 vT;
in vec3 vB;
in vec2 vMap;
in float vCloth;
in float vHem;
uniform sampler2D uNormalMap;
uniform sampler2D uDataMap;
out vec4 outColor;
void main() {
  vec3 map = texture(uNormalMap, vMap).xyz * 2.0 - 1.0;
  vec3 smoothN = normalize(vN);
  vec3 n = normalize(mix(mat3(normalize(vT), normalize(vB), smoothN) * map, smoothN, vHem));
  vec3 data = texture(uDataMap, vMap).rgb;
  float cloth = step(0.5, vCloth);
  vec3 base = mix(mix(vec3(0.80, 0.755, 0.715) * mix(vec3(1.0), vec3(0.90, 0.72, 0.72), data.b), vec3(0.30, 0.285, 0.29), data.g * (1.0 - cloth)), vec3(0.40, 0.45, 0.54), cloth);
  float key = dot(n, normalize(vec3(-0.55, 0.62, 0.56))) * 0.5 + 0.5;
  float light = 0.30 + 0.92 * key * key;
  float ao = mix(1.0, mix(data.r, 0.85, vHem), 0.9);
  // The outline darkens softly so pale skin separates from white paper.
  float edge = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.2);
  vec3 color = base * light * ao * ao * (1.0 - 0.50 * edge);
  outColor = vec4(pow(min(color, 1.0), vec3(1.0 / 2.2)), 1.0);
}`

/** A PNG data URL of one view, drawn at twice its size and scaled down. */
export async function printView(figure, face, views) {
  const model = await loadBodyModel(figure)
  const { top, bottom, right } = views.front
  const camera = new OrthographicCamera(-right, right, top, bottom, 0.1, 20)
  camera.position.z = 6
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setClearColor(0, 0)
  renderer.setSize(views.width * 2, views.height * 2, false)
  const scene = new Scene()
  // Turning about the vertical flips x and z together, which keeps the mesh right side out.
  const uniforms = { uNormalMap: { value: model.normalMap }, uDataMap: { value: model.dataMap }, uFace: { value: face === 'front' ? 1 : -1 } }
  const mesh = new Mesh(model.geometry, new ShaderMaterial({ glslVersion: GLSL3, vertexShader, fragmentShader, uniforms }))
  mesh.frustumCulled = false
  scene.add(mesh)
  renderer.render(scene, camera)
  const out = document.createElement('canvas')
  out.width = views.width
  out.height = views.height
  const context = out.getContext('2d')
  context.imageSmoothingQuality = 'high'
  context.drawImage(renderer.domElement, 0, 0, out.width, out.height)
  renderer.dispose()
  renderer.forceContextLoss()
  return out.toDataURL('image/png')
}
