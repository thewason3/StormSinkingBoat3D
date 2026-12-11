import * as THREE from 'three';

const TWO_PI = Math.PI * 2;
const GRAVITY = 9.81;

/**
 * 6 steep, non-repeating Gerstner wave components tuned for a violent
 * North Atlantic night/twilight storm.
 *
 * At stormIntensity = 1.0, constructive peaks reach ~3.2 - 4.1 world units
 * while keeping total horizontal Jacobian positive (no self-intersection)
 * all the way up to stormIntensity = 1.4.
 */
const RAW_WAVES = [
  // Primary towering Atlantic swell (WNW -> ESE)
  { dx: 0.88, dz: 0.475, wavelength: 47.3, amplitude: 1.50, steepness: 0.95, speed: 1.06 },
  // Heavy oblique cross-swell
  { dx: 0.62, dz: -0.785, wavelength: 31.7, amplitude: 1.05, steepness: 0.88, speed: 1.12 },
  // Secondary steep storm roller
  { dx: 0.96, dz: -0.28, wavelength: 21.1, amplitude: 0.72, steepness: 0.75, speed: 1.18 },
  // Steep wind-driven mid wave
  { dx: 0.34, dz: 0.94, wavelength: 13.7, amplitude: 0.44, steepness: 0.65, speed: 1.24 },
  // Counter-directional choppy wave
  { dx: -0.52, dz: 0.854, wavelength: 8.9, amplitude: 0.24, steepness: 0.55, speed: 1.30 },
  // Short razor-sharp surface chop
  { dx: 0.79, dz: 0.613, wavelength: 5.3, amplitude: 0.13, steepness: 0.48, speed: 1.38 },
];

export const OCEAN_WAVES = Object.freeze(
  RAW_WAVES.map((w) => {
    const len = Math.hypot(w.dx, w.dz) || 1;
    const dx = w.dx / len;
    const dz = w.dz / len;
    const k = TWO_PI / w.wavelength;
    const omega = Math.sqrt(GRAVITY * k) * w.speed;
    return Object.freeze({
      dx,
      dz,
      wavelength: w.wavelength,
      k,
      omega,
      amplitude: w.amplitude,
      steepness: w.steepness,
      speed: w.speed,
    });
  })
);

/**
 * Shared amplitude & steepness scaling curves (matched identically in GLSL).
 * Horizontal steepness saturates softly above stormIntensity = 1.0 so crests
 * stay razor-sharp without ever looping or inverting normals at 1.4.
 */
function getStormScales(stormIntensity) {
  const s = Math.max(0.05, Number.isFinite(stormIntensity) ? stormIntensity : 1.0);
  const ampScale = s;
  const steepScale = s / (1.0 + 0.45 * Math.max(0.0, s - 1.0));
  return { ampScale, steepScale };
}

// Reusable scratch struct for zero-allocation CPU wave sampling
const _sampleScratch = {
  x0: 0,
  z0: 0,
  ampScale: 1,
  steepScale: 1,
};

/**
 * Solves rest coordinates (x0, z0) such that Gerstner(x0, z0).xz ≈ (worldX, worldZ)
 * using 3 fixed-point iterations (contraction mapping since sum(k * H) < 1).
 */
function solveRestCoords(worldX, worldZ, time, stormIntensity) {
  const { ampScale, steepScale } = getStormScales(stormIntensity);
  let x0 = worldX;
  let z0 = worldZ;

  for (let iter = 0; iter < 3; iter++) {
    let dispX = 0;
    let dispZ = 0;
    for (let i = 0; i < OCEAN_WAVES.length; i++) {
      const w = OCEAN_WAVES[i];
      const phase = w.k * (w.dx * x0 + w.dz * z0) - w.omega * time;
      const horiz = w.steepness * w.amplitude * steepScale;
      const c = Math.cos(phase);
      dispX += horiz * w.dx * c;
      dispZ += horiz * w.dz * c;
    }
    x0 = worldX - dispX;
    z0 = worldZ - dispZ;
  }

  _sampleScratch.x0 = x0;
  _sampleScratch.z0 = z0;
  _sampleScratch.ampScale = ampScale;
  _sampleScratch.steepScale = steepScale;
}

/**
 * Exact world Y height of the 6-wave Gerstner ocean surface at (x, z).
 * Matches the vertex shader displacement with horizontal inverse-mapping.
 */
export function sampleWaveHeight(x, z, time, stormIntensity = 1.0) {
  solveRestCoords(x, z, time, stormIntensity);
  const { x0, z0, ampScale } = _sampleScratch;

  let y = 0;
  for (let i = 0; i < OCEAN_WAVES.length; i++) {
    const w = OCEAN_WAVES[i];
    const phase = w.k * (w.dx * x0 + w.dz * z0) - w.omega * time;
    y += w.amplitude * ampScale * Math.sin(phase);
  }
  return y;
}

/**
 * Exact normalized analytical surface normal at (x, z) matching the vertex shader.
 * Zero per-call allocations when `outVec` is supplied.
 */
export function sampleWaveNormal(x, z, time, stormIntensity = 1.0, outVec = new THREE.Vector3()) {
  solveRestCoords(x, z, time, stormIntensity);
  const { x0, z0, ampScale, steepScale } = _sampleScratch;

  let tx = 1.0;
  let ty = 0.0;
  let tz = 0.0;

  let bx = 0.0;
  let by = 0.0;
  let bz = 1.0;

  for (let i = 0; i < OCEAN_WAVES.length; i++) {
    const w = OCEAN_WAVES[i];
    const phase = w.k * (w.dx * x0 + w.dz * z0) - w.omega * time;
    const s = Math.sin(phase);
    const c = Math.cos(phase);

    const kA = w.k * w.amplitude * ampScale;
    const kH = w.k * w.steepness * w.amplitude * steepScale;

    tx -= kH * w.dx * w.dx * s;
    ty += kA * w.dx * c;
    tz -= kH * w.dx * w.dz * s;

    bx -= kH * w.dx * w.dz * s;
    by += kA * w.dz * c;
    bz -= kH * w.dz * w.dz * s;
  }

  // Right-handed upward normal: N = normalize(B x T)
  let nx = by * tz - bz * ty;
  let ny = bz * tx - bx * tz;
  let nz = bx * ty - by * tx;

  const invLen = 1.0 / (Math.hypot(nx, ny, nz) || 1.0);
  outVec.set(nx * invLen, ny * invLen, nz * invLen);
  return outVec;
}

function buildGlslWaveConstants() {
  return OCEAN_WAVES.map(
    (w, idx) =>
      `const vec4 WAVE_${idx}_A = vec4(${w.dx.toFixed(8)}, ${w.dz.toFixed(8)}, ${w.k.toFixed(8)}, ${w.omega.toFixed(8)});\n` +
      `const vec2 WAVE_${idx}_B = vec2(${w.amplitude.toFixed(8)}, ${w.steepness.toFixed(8)});`
  ).join('\n');
}

const VERTEX_SHADER = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uStormIntensity;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vFoam;
varying float vWaveHeight;
varying float vCrestThinness;

${buildGlslWaveConstants()}

void evalWave(
  vec4 wA,
  vec2 wB,
  vec2 restXZ,
  float time,
  float ampScale,
  float steepScale,
  inout vec3 disp,
  inout vec3 tangent,
  inout vec3 binormal
) {
  vec2 d = wA.xy;
  float k = wA.z;
  float omega = wA.w;
  float amp = wB.x * ampScale;
  float horiz = wB.y * wB.x * steepScale;

  float phase = k * dot(d, restXZ) - omega * time;
  float s = sin(phase);
  float c = cos(phase);

  disp.x += horiz * d.x * c;
  disp.z += horiz * d.y * c;
  disp.y += amp * s;

  float kA = k * amp;
  float kH = k * horiz;

  tangent.x -= kH * d.x * d.x * s;
  tangent.y += kA * d.x * c;
  tangent.z -= kH * d.x * d.y * s;

  binormal.x -= kH * d.x * d.y * s;
  binormal.y += kA * d.y * c;
  binormal.z -= kH * d.y * d.y * s;
}

void main() {
  vec4 baseWorld = modelMatrix * vec4(position, 1.0);
  vec2 restXZ = baseWorld.xz;

  float s = max(0.05, uStormIntensity);
  float ampScale = s;
  float steepScale = s / (1.0 + 0.45 * max(0.0, s - 1.0));

  vec3 disp = vec3(0.0);
  vec3 tangent = vec3(1.0, 0.0, 0.0);
  vec3 binormal = vec3(0.0, 0.0, 1.0);

  evalWave(WAVE_0_A, WAVE_0_B, restXZ, uTime, ampScale, steepScale, disp, tangent, binormal);
  evalWave(WAVE_1_A, WAVE_1_B, restXZ, uTime, ampScale, steepScale, disp, tangent, binormal);
  evalWave(WAVE_2_A, WAVE_2_B, restXZ, uTime, ampScale, steepScale, disp, tangent, binormal);
  evalWave(WAVE_3_A, WAVE_3_B, restXZ, uTime, ampScale, steepScale, disp, tangent, binormal);
  evalWave(WAVE_4_A, WAVE_4_B, restXZ, uTime, ampScale, steepScale, disp, tangent, binormal);
  evalWave(WAVE_5_A, WAVE_5_B, restXZ, uTime, ampScale, steepScale, disp, tangent, binormal);

  vec3 worldPos = baseWorld.xyz + disp;
  vec3 normal = normalize(cross(binormal, tangent));

  // Horizontal Jacobian determinant: drops sharply on pinched breaking crests
  float jacobian = tangent.x * binormal.z - tangent.z * binormal.x;
  float pinch = clamp(1.0 - jacobian, 0.0, 1.0);
  float heightNorm = clamp((disp.y / max(0.5, ampScale) + 2.2) / 5.4, 0.0, 1.0);
  float crestElev = smoothstep(0.45, 2.75, disp.y / max(0.35, ampScale));

  vWorldPos = worldPos;
  vNormal = normal;
  vWaveHeight = disp.y;
  vFoam = clamp(pinch * 0.95 + crestElev * 0.55 + pinch * crestElev * 0.65, 0.0, 1.4);
  vCrestThinness = clamp(heightNorm * 0.55 + pinch * 0.65 + (1.0 - normal.y) * 0.45, 0.0, 1.0);

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uStormIntensity;
uniform float uLightningFlash;
uniform vec3 uLightningDir;
uniform vec3 uLanternPos;
uniform float uLanternIntensity;
uniform vec3 uFogColor;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vFoam;
varying float vWaveHeight;
varying float vCrestThinness;

// Fast hash without sin() precision artifacts on large coordinates
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// 2D value noise returning vec3(value, dValue/dx, dValue/dy)
vec3 noiseD(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);

  // Quintic Hermite interpolation & analytical derivative
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);

  float a = hash21(i + vec2(0.0, 0.0));
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));

  float k0 = a;
  float k1 = b - a;
  float k2 = c - a;
  float k3 = a - b - c + d;

  float val = k0 + k1 * u.x + k2 * u.y + k3 * u.x * u.y;
  vec2 grad = du * vec2(k1 + k3 * u.y, k2 + k3 * u.x);
  return vec3(val, grad);
}

// 3-octave animated micro-ripple gradient for choppy wet ocean slopes
vec2 sampleRippleGrad(vec2 xz, float time) {
  const mat2 rot1 = mat2(0.80, -0.60, 0.60, 0.80);
  const mat2 rot2 = mat2(-0.54, -0.84, 0.84, -0.54);

  vec2 p1 = xz * 0.36 + vec2(time * 0.58, time * 0.31);
  vec3 n1 = noiseD(p1);

  vec2 p2 = (rot1 * xz) * 0.88 + vec2(-time * 0.92, time * 0.67);
  vec3 n2 = noiseD(p2);

  vec2 p3 = (rot2 * xz) * 2.15 + vec2(time * 1.45, -time * 1.18);
  vec3 n3 = noiseD(p3);

  vec2 g1 = n1.yz * 0.36;
  vec2 g2 = (n2.yz * rot1) * 0.88 * 0.52;
  vec2 g3 = (n3.yz * rot2) * 2.15 * 0.24;

  return g1 + g2 + g3;
}

// Organic lacy breaking foam + wind-blown streaks
float sampleFoamPattern(vec2 xz, float time) {
  // Primary wind direction aligned with dominant Atlantic swell
  vec2 windDir = vec2(0.88, 0.475);
  vec2 windPerp = vec2(-0.475, 0.88);
  vec2 windCoord = vec2(dot(xz, windDir), dot(xz, windPerp));

  // Fine frothy cellular breakup on crests
  float f1 = noiseD(xz * 0.75 + vec2(time * 0.32, time * 0.18)).x;
  float f2 = noiseD(xz * 2.10 + vec2(-time * 0.48, time * 0.41)).x;
  float f3 = noiseD(xz * 4.80 + vec2(time * 0.72, -time * 0.55)).x;
  float lacy = f1 * 0.5 + f2 * 0.33 + f3 * 0.17;

  // Elongated wind-driven foam streaks across wave faces
  vec2 streakUV = vec2(windCoord.x * 0.16 - time * 0.22, windCoord.y * 0.95);
  float s1 = noiseD(streakUV).x;
  float s2 = noiseD(streakUV * 2.3 + vec2(3.7, 1.9)).x;
  float streaks = smoothstep(0.56, 0.86, s1 * 0.65 + s2 * 0.35);

  return clamp(lacy * 0.78 + streaks * 0.42, 0.0, 1.0);
}

void main() {
  vec3 viewVec = cameraPosition - vWorldPos;
  float dist = length(viewVec);
  vec3 V = viewVec / max(dist, 0.0001);

  float storm = max(0.05, uStormIntensity);
  float flash = max(0.0, uLightningFlash);

  // 1. Multi-octave animated micro-ripple normal perturbation
  float rippleAtten = smoothstep(138.0, 14.0, dist);
  vec2 rippleGrad = sampleRippleGrad(vWorldPos.xz, uTime);
  float rippleStrength = (0.16 + 0.08 * min(storm, 1.4)) * rippleAtten;

  vec3 baseN = normalize(vNormal);
  vec3 N = normalize(vec3(
    baseN.x - rippleGrad.x * rippleStrength,
    baseN.y,
    baseN.z - rippleGrad.y * rippleStrength
  ));

  float NdotV = max(dot(N, V), 0.0);

  // 2. Deep moody North Atlantic storm water palette
  vec3 troughColor = vec3(0.0235, 0.0627, 0.0941);   // #061018
  vec3 slopeColor  = vec3(0.0510, 0.1333, 0.1725);   // #0d222c
  vec3 sssColor    = vec3(0.0784, 0.3608, 0.3882);   // #145c63

  float heightGrad = smoothstep(-2.4 * storm, 2.2 * storm, vWaveHeight);
  vec3 waterBody = mix(troughColor, slopeColor, heightGrad);

  // Subsurface scattering through thin steep wave crests (sky + lightning backlit)
  vec3 skyLightDir = normalize(vec3(0.32, 0.56, -0.76));
  vec3 lightDir = normalize(uLightningDir);

  float backSky = pow(clamp(dot(V, -skyLightDir + N * 0.42), 0.0, 1.0), 3.0);
  float backBolt = pow(clamp(dot(V, -lightDir + N * 0.48), 0.0, 1.0), 2.5);
  float edgeGlow = pow(1.0 - NdotV, 2.2) * 0.45;
  float sssFactor = vCrestThinness * (0.28 + backSky * 0.65 + edgeGlow + backBolt * flash * 1.45);
  waterBody += sssColor * sssFactor * (0.55 + 0.65 * flash);

  // 3. Fresnel reflection of dark overcast storm sky -> bright silver-blue on lightning
  float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);
  vec3 R = reflect(-V, N);
  float skyElev = clamp(R.y * 0.85 + 0.15, 0.0, 1.0);

  vec3 overcastHorizon = vec3(0.082, 0.130, 0.172);
  vec3 overcastZenith  = vec3(0.1255, 0.1882, 0.2392); // #20303d
  vec3 stormSky = mix(overcastHorizon, overcastZenith, skyElev);

  vec3 lightningSky = vec3(0.6588, 0.7843, 0.9098);    // #a8c8e8
  vec3 reflectedSky = mix(stormSky, lightningSky, clamp(flash * 0.88, 0.0, 1.0));

  vec3 color = mix(waterBody, reflectedSky, clamp(fresnel * 0.92, 0.0, 0.95));

  // 4. Crisp specular highlights
  // 4a. Storm sky / dim moonlight cool silver glints
  vec3 H_sky = normalize(skyLightDir + V);
  float specSky = pow(max(dot(N, H_sky), 0.0), 120.0);
  float sheenSky = pow(max(dot(N, H_sky), 0.0), 24.0);
  color += vec3(0.55, 0.68, 0.80) * (specSky * 0.55 + sheenSky * 0.08);

  // 4b. Dramatic silver-white lightning flash specular across wet waves
  vec3 H_bolt = normalize(lightDir + V);
  float specBolt = pow(max(dot(N, H_bolt), 0.0), 120.0);
  float broadBolt = pow(max(dot(N, H_bolt), 0.0), 28.0);
  float diffBolt = max(dot(N, lightDir), 0.0);
  color += vec3(0.86, 0.94, 1.0) * flash * (specBolt * 2.8 + broadBolt * 0.42 + diffBolt * 0.14);

  // 4c. Warm golden-amber lantern reflection (#ff9430) localized around the boat
  vec3 lanternVec = uLanternPos - vWorldPos;
  float lanternDist = length(lanternVec);
  vec3 L_lantern = lanternVec / max(lanternDist, 0.001);
  vec3 H_lantern = normalize(L_lantern + V);

  float lanternAtten = 1.0 / (1.0 + 0.16 * lanternDist + 0.055 * lanternDist * lanternDist);
  float specLantern = pow(max(dot(N, H_lantern), 0.0), 110.0);
  float sheenLantern = pow(max(dot(N, H_lantern), 0.0), 22.0);
  float diffLantern = max(dot(N, L_lantern), 0.0);

  vec3 lanternCol = vec3(1.0, 0.54, 0.16); // warm oil-lantern amber
  float lanternPower = clamp(max(0.0, uLanternIntensity) * 0.20, 0.0, 1.35) * lanternAtten;
  color += lanternCol * lanternPower * (specLantern * 1.45 + sheenLantern * 0.34 + diffLantern * 0.18);

  // 5. Frothy breaking sea foam & wind-blown streaks
  float foamNoise = sampleFoamPattern(vWorldPos.xz, uTime);
  float stormFoamBoost = 0.55 + 0.55 * clamp(storm, 0.3, 1.4);

  // Crest breaking foam
  float crestFoam = smoothstep(0.45, 0.98, vFoam * stormFoamBoost * (0.58 + 0.68 * foamNoise));
  // Subtle wind-blown foam streaks across wave slopes
  float windStreaks = smoothstep(0.70, 0.94, foamNoise) * smoothstep(0.20, 0.72, vFoam) * 0.36 * stormFoamBoost;
  float foamMask = clamp((crestFoam + windStreaks) * smoothstep(138.0, 22.0, dist), 0.0, 0.88);

  vec3 foamBase = vec3(0.48, 0.58, 0.66);
  vec3 foamLit = foamBase * (0.56 + 0.44 * max(N.y, 0.0));
  foamLit += vec3(0.38, 0.44, 0.50) * flash;
  foamLit += vec3(1.0, 0.62, 0.28) * lanternPower * 0.55;
  color = mix(color, foamLit, foamMask);

  // 6. Smooth exponential distance storm mist fog blending into horizon
  float fogDensity = 0.0112;
  float expFog = 1.0 - exp(-pow(dist * fogDensity, 2.0));
  float edgeFade = smoothstep(92.0, 136.0, length(vWorldPos.xz));
  float fogFactor = clamp(max(expFog, edgeFade), 0.0, 1.0);

  vec3 finalColor = mix(color, uFogColor, fogFactor);
  gl_FragColor = vec4(finalColor, 1.0);
}
`;

/**
 * Smooth non-uniform axis warp keeping [-1, 1] -> [-1, 1] with high vertex density
 * near the center (boat area) and smooth stretching toward the ±140 horizon.
 */
function warpAxis(u) {
  const absU = Math.abs(u);
  return Math.sign(u) * (0.28 * absU + 0.72 * Math.pow(absU, 2.15));
}

/**
 * Creates the high-detail stormy North Atlantic ocean mesh with custom GLSL shader.
 * Returns { mesh, update(dt, elapsed, state), dispose() }.
 */
export function createStormOcean() {
  const halfExtent = 140;
  const geometry = new THREE.PlaneGeometry(halfExtent * 2, halfExtent * 2, 170, 170);
  geometry.rotateX(-Math.PI / 2);

  // Apply non-uniform radial/axial density warp: razor-sharp near (0,0), stretching to ±140
  const posAttr = geometry.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const nx = posAttr.getX(i) / halfExtent;
    const nz = posAttr.getZ(i) / halfExtent;
    posAttr.setX(i, warpAxis(nx) * halfExtent);
    posAttr.setZ(i, warpAxis(nz) * halfExtent);
  }
  posAttr.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 215);

  const uniforms = {
    uTime: { value: 0.0 },
    uStormIntensity: { value: 1.0 },
    uLightningFlash: { value: 0.0 },
    uLightningDir: { value: new THREE.Vector3(-0.45, 0.78, -0.42).normalize() },
    uLanternPos: { value: new THREE.Vector3(0.0, 3.0, 0.0) },
    uLanternIntensity: { value: 1.0 },
    uFogColor: { value: new THREE.Color(0x09131c) },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms,
    side: THREE.FrontSide,
    depthWrite: true,
    transparent: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'StormOcean';
  mesh.frustumCulled = false;

  let internalTime = 0;

  function update(dt, elapsed, state) {
    if (typeof elapsed === 'number' && Number.isFinite(elapsed)) {
      internalTime = elapsed;
    } else if (typeof dt === 'number' && Number.isFinite(dt)) {
      internalTime += dt;
    }
    uniforms.uTime.value = internalTime;

    if (!state) return;

    if (typeof state.stormIntensity === 'number') {
      uniforms.uStormIntensity.value = state.stormIntensity;
    }
    if (typeof state.lightningFlash === 'number') {
      uniforms.uLightningFlash.value = state.lightningFlash;
    }
    if (state.lightningDir) {
      const ld = state.lightningDir;
      const target = uniforms.uLightningDir.value;
      target.set(ld.x, ld.y, ld.z);
      if (target.lengthSq() > 1e-6) {
        target.normalize();
      } else {
        target.set(-0.45, 0.78, -0.42).normalize();
      }
    }
    if (state.lanternPos) {
      const lp = state.lanternPos;
      uniforms.uLanternPos.value.set(lp.x, lp.y, lp.z);
    }
    if (typeof state.lanternIntensity === 'number') {
      uniforms.uLanternIntensity.value = state.lanternIntensity;
    }
    if (state.fogColor !== undefined && state.fogColor !== null) {
      if (state.fogColor.isColor) {
        uniforms.uFogColor.value.copy(state.fogColor);
      } else {
        uniforms.uFogColor.value.set(state.fogColor);
      }
    }
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
  }

  return { mesh, update, dispose };
}
