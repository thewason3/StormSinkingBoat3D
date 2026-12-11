import * as THREE from 'three';

const RAIN_COUNT = 900;
const RAIN_BOX_X = 38;
const RAIN_BOX_Y = 26;
const RAIN_BOX_Z = 38;

const SPRAY_COUNT = 320;
const LIGHTNING_MAX_SEGMENTS = 96;

function createDropletTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.32, 'rgba(235, 246, 255, 0.65)');
  grad.addColorStop(0.68, 'rgba(190, 218, 240, 0.22)');
  grad.addColorStop(1.0, 'rgba(160, 195, 225, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uStormIntensity;
  uniform float uLightningFlash;
  uniform vec3 uLightningDir;
  uniform vec3 uMoonDir;

  varying vec3 vWorldDir;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float valueNoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);

    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);

    float nxy0 = mix(nx00, nx10, f.y);
    float nxy1 = mix(nx01, nx11, f.y);

    return mix(nxy0, nxy1, f.z);
  }

  float fbm(vec3 p) {
    float value = 0.0;
    float amp = 0.52;
    for (int i = 0; i < 5; i++) {
      value += amp * valueNoise(p);
      p = p * 2.07 + vec3(13.1, -7.4, 9.7);
      amp *= 0.5;
    }
    return value;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float elev = clamp(dir.y, -0.25, 1.0);

    // Project dome onto a churning cloud deck with wind advection
    float deckScale = 2.4 / (max(elev, 0.04) + 0.34);
    vec3 cloudCoord = vec3(dir.x * deckScale, dir.y * 2.2, dir.z * deckScale);
    vec3 windDrift = vec3(uTime * 0.14, uTime * 0.03, uTime * 0.07) * (0.65 + 0.5 * uStormIntensity);

    float warp = fbm(cloudCoord * 0.55 + windDrift * 0.6);
    float clouds = fbm(cloudCoord + windDrift + vec3(warp * 1.15, 0.0, -warp * 0.85));
    float detail = fbm(cloudCoord * 2.1 - windDrift * 1.35);

    float density = smoothstep(0.28, 0.82, clouds * 0.78 + detail * 0.28);

    // Brooding slate-charcoal storm palette (#070d14 to #192734)
    vec3 deepSlate = vec3(0.027, 0.051, 0.078);   // #070d14
    vec3 midStorm  = vec3(0.062, 0.102, 0.142);
    vec3 cloudEdge = vec3(0.098, 0.153, 0.204);   // #192734
    vec3 skyCol = mix(deepSlate, midStorm, smoothstep(0.0, 0.65, elev));
    skyCol = mix(skyCol, cloudEdge, density * (0.55 + 0.35 * smoothstep(0.05, 0.55, elev)));

    // Subtle cold storm-moon glow behind cloud breaks
    float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
    float moonGlow = pow(moonDot, 7.0) * (1.0 - density * 0.65) * 0.28;
    skyCol += vec3(0.45, 0.60, 0.76) * moonGlow;

    // Dramatic internal cloud illumination radiating from uLightningDir
    if (uLightningFlash > 0.001) {
      vec3 lDir = normalize(uLightningDir);
      float lAlign = max(dot(dir, lDir), 0.0);
      float coreGlow = pow(lAlign, 9.0);
      float wideGlow = pow(lAlign, 2.2);
      float cloudScatter = mix(0.45, 1.35, 1.0 - abs(density - 0.52) * 1.4);
      vec3 electricCore = vec3(0.84, 0.93, 1.0);
      vec3 electricCloud = vec3(0.42, 0.64, 0.88);
      skyCol += electricCore * coreGlow * uLightningFlash * (1.25 * cloudScatter);
      skyCol += electricCloud * wideGlow * uLightningFlash * (0.52 * cloudScatter);
      skyCol += vec3(0.16, 0.24, 0.34) * uLightningFlash * (0.35 + 0.4 * density);
    }

    // Darker mist band along the sea horizon
    float horizonMist = 1.0 - smoothstep(-0.02, 0.24, elev);
    vec3 mistColor = vec3(0.032, 0.058, 0.084) + vec3(0.12, 0.19, 0.27) * uLightningFlash * 0.55;
    skyCol = mix(skyCol, mistColor, horizonMist * 0.92);

    // Below horizon blends into dark ocean shadow
    float belowSea = smoothstep(0.01, -0.08, elev);
    skyCol = mix(skyCol, vec3(0.02, 0.038, 0.056), belowSea);

    gl_FragColor = vec4(skyCol, 1.0);
  }
`;

export function createStormWeather() {
  const group = new THREE.Group();
  group.name = 'StormWeather';

  // --- 1. Churning Storm Sky Dome ---
  const skyGeo = new THREE.SphereGeometry(260, 32, 20);
  const moonDir = new THREE.Vector3(-0.35, 0.68, 0.64).normalize();
  const lightningDir = new THREE.Vector3(0.2, 0.38, -0.9).normalize();

  const skyUniforms = {
    uTime: { value: 0 },
    uStormIntensity: { value: 1.0 },
    uLightningFlash: { value: 0 },
    uLightningDir: { value: lightningDir.clone() },
    uMoonDir: { value: moonDir.clone() },
  };

  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -10;
  group.add(skyDome);

  // --- 2. Storm Lighting ---
  const hemiLight = new THREE.HemisphereLight(0x4a6680, 0x08131c, 0.95);
  group.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0x88a8c8, 0.9);
  moonLight.position.copy(moonDir).multiplyScalar(90);
  group.add(moonLight);

  const lightningLight = new THREE.DirectionalLight(0xdceeff, 0);
  lightningLight.position.copy(lightningDir).multiplyScalar(120);
  group.add(lightningLight);

  // --- 3. 3D Branching Lightning Bolts (preallocated LineSegments) ---
  const boltPositions = new Float32Array(LIGHTNING_MAX_SEGMENTS * 2 * 3);
  const boltColors = new Float32Array(LIGHTNING_MAX_SEGMENTS * 2 * 3);
  const boltGeo = new THREE.BufferGeometry();
  const boltPosAttr = new THREE.BufferAttribute(boltPositions, 3);
  const boltColAttr = new THREE.BufferAttribute(boltColors, 3);
  boltPosAttr.setUsage(THREE.DynamicDrawUsage);
  boltColAttr.setUsage(THREE.DynamicDrawUsage);
  boltGeo.setAttribute('position', boltPosAttr);
  boltGeo.setAttribute('color', boltColAttr);
  boltGeo.setDrawRange(0, 0);

  const boltMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const boltMesh = new THREE.LineSegments(boltGeo, boltMat);
  boltMesh.frustumCulled = false;
  boltMesh.visible = false;
  group.add(boltMesh);

  // Lightning state
  let lightningFlash = 0;
  let strikeElapsed = 99;
  let strikeDuration = 0.45;
  let strikeStrength = 1.0;
  let flickerPattern = 0;
  let nextStrikeTimer = 2.8 + Math.random() * 3.0;
  let pendingThunderCallback = false;
  let pendingStrikeIntensity = 1.0;

  // Track last camera position so manual triggerLightning() places a bolt in view
  const lastCameraPos = new THREE.Vector3(0, 5, 18);

  // Scratch vectors for zero-alloc lightning generation
  const _start = new THREE.Vector3();
  const _end = new THREE.Vector3();
  const _curr = new THREE.Vector3();
  const _next = new THREE.Vector3();
  const _branchCurr = new THREE.Vector3();
  const _branchNext = new THREE.Vector3();
  const _side = new THREE.Vector3();
  const _dirTmp = new THREE.Vector3();

  function writeBoltSegment(segIdx, ax, ay, az, bx, by, bz, r, g, b) {
    if (segIdx >= LIGHTNING_MAX_SEGMENTS) return segIdx;
    const i = segIdx * 6;
    boltPositions[i] = ax;
    boltPositions[i + 1] = ay;
    boltPositions[i + 2] = az;
    boltPositions[i + 3] = bx;
    boltPositions[i + 4] = by;
    boltPositions[i + 5] = bz;

    boltColors[i] = r;
    boltColors[i + 1] = g;
    boltColors[i + 2] = b;
    boltColors[i + 3] = r;
    boltColors[i + 4] = g;
    boltColors[i + 5] = b;
    return segIdx + 1;
  }

  function buildLightningBolt(preferCameraView) {
    let azimuth;
    if (preferCameraView) {
      // Place bolt across the horizon roughly opposite the camera so it frames the boat
      const camAz = Math.atan2(lastCameraPos.x, lastCameraPos.z);
      azimuth = camAz + Math.PI + (Math.random() - 0.5) * 1.15;
    } else {
      azimuth = Math.random() * Math.PI * 2;
    }

    const dist = 110 + Math.random() * 40;
    const topY = 74 + Math.random() * 14;
    const botY = 8 + Math.random() * 14;

    const baseX = Math.sin(azimuth) * dist;
    const baseZ = Math.cos(azimuth) * dist;

    _start.set(
      baseX + (Math.random() - 0.5) * 18,
      topY,
      baseZ + (Math.random() - 0.5) * 18
    );
    _end.set(
      baseX + (Math.random() - 0.5) * 28,
      botY,
      baseZ + (Math.random() - 0.5) * 28
    );

    // Direction toward upper-middle of bolt for cloud glow & directional light
    lightningDir
      .set(
        (_start.x + _end.x) * 0.5,
        topY * 0.68,
        (_start.z + _end.z) * 0.5
      )
      .normalize();

    skyUniforms.uLightningDir.value.copy(lightningDir);
    lightningLight.position.copy(lightningDir).multiplyScalar(120);

    // Tangent vector perpendicular to azimuth for jagged lateral displacement
    _side.set(Math.cos(azimuth), 0, -Math.sin(azimuth));

    const mainSteps = 18;
    let segCount = 0;
    _curr.copy(_start);

    // Pick 3–4 branch origin steps along the upper/middle bolt
    const branchCount = 3 + (Math.random() > 0.45 ? 1 : 0);
    const branchSteps = [];
    for (let b = 0; b < branchCount; b++) {
      branchSteps.push(3 + Math.floor(((b + 0.35 + Math.random() * 0.4) / branchCount) * (mainSteps - 6)));
    }

    for (let s = 1; s <= mainSteps; s++) {
      const t = s / mainSteps;
      _next.lerpVectors(_start, _end, t);
      if (s < mainSteps) {
        const jitter = (1.0 - Math.abs(t - 0.5) * 1.2) * 9.5;
        const sideJ = (Math.random() - 0.5) * jitter;
        const depthJ = (Math.random() - 0.5) * jitter * 0.45;
        _next.x += _side.x * sideJ + depthJ;
        _next.z += _side.z * sideJ + depthJ;
      }

      segCount = writeBoltSegment(
        segCount,
        _curr.x, _curr.y, _curr.z,
        _next.x, _next.y, _next.z,
        0.92, 0.97, 1.0
      );

      // Spawn forked sub-branch if this step matches
      for (let b = 0; b < branchSteps.length; b++) {
        if (branchSteps[b] === s && segCount < LIGHTNING_MAX_SEGMENTS - 8) {
          const bSteps = 5 + Math.floor(Math.random() * 4);
          const sign = Math.random() > 0.5 ? 1 : -1;
          const bSpread = (14 + Math.random() * 16) * sign;
          const bDrop = 16 + Math.random() * 20;

          _branchCurr.copy(_next);
          for (let k = 1; k <= bSteps; k++) {
            const bt = k / bSteps;
            _branchNext.set(
              _next.x + _side.x * bSpread * bt + (Math.random() - 0.5) * 4.5,
              _next.y - bDrop * bt + (Math.random() - 0.5) * 2.5,
              _next.z + _side.z * bSpread * bt + (Math.random() - 0.5) * 4.5
            );
            const fade = 1.0 - bt * 0.62;
            segCount = writeBoltSegment(
              segCount,
              _branchCurr.x, _branchCurr.y, _branchCurr.z,
              _branchNext.x, _branchNext.y, _branchNext.z,
              0.58 * fade, 0.78 * fade, 1.0 * fade
            );

            // Occasional tiny secondary fork
            if (k === 2 && Math.random() > 0.45 && segCount < LIGHTNING_MAX_SEGMENTS - 3) {
              const tx = _branchNext.x - _side.x * sign * (5 + Math.random() * 5);
              const ty = _branchNext.y - (5 + Math.random() * 6);
              const tz = _branchNext.z - _side.z * sign * (5 + Math.random() * 5);
              segCount = writeBoltSegment(
                segCount,
                _branchNext.x, _branchNext.y, _branchNext.z,
                tx, ty, tz,
                0.42, 0.64, 0.92
              );
            }

            _branchCurr.copy(_branchNext);
          }
        }
      }

      _curr.copy(_next);
    }

    boltGeo.setDrawRange(0, segCount * 2);
    boltPosAttr.needsUpdate = true;
    boltColAttr.needsUpdate = true;
    boltMesh.visible = true;
  }

  function triggerLightning(preferCameraView = true) {
    strikeElapsed = 0;
    strikeDuration = 0.36 + Math.random() * 0.2;
    strikeStrength = 0.78 + Math.random() * 0.28;
    flickerPattern = Math.floor(Math.random() * 3);
    buildLightningBolt(preferCameraView);
    pendingThunderCallback = true;
    pendingStrikeIntensity = strikeStrength;
    return strikeStrength;
  }

  function evalFlickerEnvelope(u, pattern) {
    if (u < 0 || u >= 1) return 0;
    // Double/triple flicker decay
    const p1 = Math.exp(-Math.pow((u - 0.05) / 0.055, 2));
    const p2 = 0.86 * Math.exp(-Math.pow((u - 0.26) / 0.075, 2));
    const p3 = pattern > 0 ? 0.56 * Math.exp(-Math.pow((u - 0.52) / 0.095, 2)) : 0;
    const tail = 0.35 * Math.pow(1.0 - u, 2.2);
    return Math.min(1.0, Math.max(p1, p2, p3) + tail * (1.0 - u));
  }

  // --- 4. Dense Wind-Slanted Rain Streaks (zero-alloc LineSegments) ---
  const rainX = new Float32Array(RAIN_COUNT);
  const rainY = new Float32Array(RAIN_COUNT);
  const rainZ = new Float32Array(RAIN_COUNT);
  const rainSpeed = new Float32Array(RAIN_COUNT);
  const rainLen = new Float32Array(RAIN_COUNT);

  const rainPositions = new Float32Array(RAIN_COUNT * 2 * 3);
  const rainColors = new Float32Array(RAIN_COUNT * 2 * 3);

  for (let i = 0; i < RAIN_COUNT; i++) {
    rainX[i] = (Math.random() - 0.5) * RAIN_BOX_X;
    rainY[i] = (Math.random() - 0.5) * RAIN_BOX_Y;
    rainZ[i] = (Math.random() - 0.5) * RAIN_BOX_Z;
    rainSpeed[i] = 24 + Math.random() * 11;
    rainLen[i] = 0.032 + Math.random() * 0.018;
  }

  const rainGeo = new THREE.BufferGeometry();
  const rainPosAttr = new THREE.BufferAttribute(rainPositions, 3);
  const rainColAttr = new THREE.BufferAttribute(rainColors, 3);
  rainPosAttr.setUsage(THREE.DynamicDrawUsage);
  rainColAttr.setUsage(THREE.DynamicDrawUsage);
  rainGeo.setAttribute('position', rainPosAttr);
  rainGeo.setAttribute('color', rainColAttr);

  const rainMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  group.add(rainLines);

  // --- 5. Bow Splash & Sea Spray Particle Pool (zero-alloc Points) ---
  const sprayPos = new Float32Array(SPRAY_COUNT * 3);
  const sprayCol = new Float32Array(SPRAY_COUNT * 3);
  const sprayVx = new Float32Array(SPRAY_COUNT);
  const sprayVy = new Float32Array(SPRAY_COUNT);
  const sprayVz = new Float32Array(SPRAY_COUNT);
  const sprayAge = new Float32Array(SPRAY_COUNT);
  const sprayMaxAge = new Float32Array(SPRAY_COUNT);

  for (let i = 0; i < SPRAY_COUNT; i++) {
    sprayPos[i * 3 + 1] = -999;
    sprayAge[i] = 1;
    sprayMaxAge[i] = 1;
  }

  const sprayGeo = new THREE.BufferGeometry();
  const sprayPosAttr = new THREE.BufferAttribute(sprayPos, 3);
  const sprayColAttr = new THREE.BufferAttribute(sprayCol, 3);
  sprayPosAttr.setUsage(THREE.DynamicDrawUsage);
  sprayColAttr.setUsage(THREE.DynamicDrawUsage);
  sprayGeo.setAttribute('position', sprayPosAttr);
  sprayGeo.setAttribute('color', sprayColAttr);

  const dropletTex = createDropletTexture();
  const sprayMat = new THREE.PointsMaterial({
    size: 0.72,
    map: dropletTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
  sprayPoints.frustumCulled = false;
  group.add(sprayPoints);

  let sprayCursor = 0;
  let mistAccum = 0;

  function spawnSprayParticle(bx, by, bz, isBurst, intensity, windX, windZ) {
    const idx = sprayCursor;
    sprayCursor = (sprayCursor + 1) % SPRAY_COUNT;

    const i3 = idx * 3;
    if (isBurst) {
      // Violent upward + aft eruption over the bow
      const spreadX = (Math.random() - 0.5) * 1.9;
      const spreadZ = (Math.random() - 0.5) * 1.6;
      sprayPos[i3] = bx + spreadX * 0.55;
      sprayPos[i3 + 1] = by + Math.random() * 0.65;
      sprayPos[i3 + 2] = bz + spreadZ * 0.55;

      sprayVx[idx] = spreadX * 2.8 + windX * 0.24 + (Math.random() - 0.5) * 1.8;
      sprayVy[idx] = (3.8 + Math.random() * 5.6) * (0.75 + 0.35 * intensity);
      sprayVz[idx] = -2.2 - Math.random() * 3.6 + windZ * 0.22;
      sprayAge[idx] = 0;
      sprayMaxAge[idx] = 0.75 + Math.random() * 0.85;
    } else {
      // Continuous fine wind-whipped sea mist
      sprayPos[i3] = bx + (Math.random() - 0.5) * 7.5;
      sprayPos[i3 + 1] = by - 0.3 + Math.random() * 1.8;
      sprayPos[i3 + 2] = bz + (Math.random() - 0.5) * 7.5;

      sprayVx[idx] = windX * (0.35 + Math.random() * 0.2);
      sprayVy[idx] = 0.6 + Math.random() * 1.8;
      sprayVz[idx] = windZ * (0.35 + Math.random() * 0.2) - 0.8;
      sprayAge[idx] = 0;
      sprayMaxAge[idx] = 0.9 + Math.random() * 0.95;
    }
  }

  function update(dt, elapsed, state = {}) {
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
    const stormIntensity = state.stormIntensity !== undefined ? state.stormIntensity : 1.0;
    const camPos = state.cameraPos;
    const bowPos = state.bowPos;
    const lanternPos = state.lanternPos;
    const bowImpact = state.bowImpact || 0;

    if (camPos) {
      lastCameraPos.set(camPos.x, camPos.y, camPos.z);
    }

    // --- Update sky time & intensity ---
    skyUniforms.uTime.value = elapsed;
    skyUniforms.uStormIntensity.value = stormIntensity;

    // --- Update sporadic automatic lightning ---
    nextStrikeTimer -= safeDt * (0.65 + 0.55 * stormIntensity);
    if (nextStrikeTimer <= 0) {
      triggerLightning(false);
      nextStrikeTimer = 4.5 + Math.random() * 5.0;
    }

    if (pendingThunderCallback) {
      pendingThunderCallback = false;
      if (typeof state.onLightningStrike === 'function') {
        state.onLightningStrike(pendingStrikeIntensity);
      }
      if (typeof state.onThunder === 'function') {
        state.onThunder(pendingStrikeIntensity);
      }
    }

    if (strikeElapsed < strikeDuration) {
      strikeElapsed += safeDt;
      const u = strikeElapsed / strikeDuration;
      lightningFlash = evalFlickerEnvelope(u, flickerPattern) * strikeStrength;
      boltMat.opacity = Math.min(1.0, lightningFlash * 1.35);
      boltMesh.visible = lightningFlash > 0.02;
    } else {
      lightningFlash = 0;
      boltMat.opacity = 0;
      boltMesh.visible = false;
    }

    skyUniforms.uLightningFlash.value = lightningFlash;
    lightningLight.intensity = lightningFlash * 6.5;
    hemiLight.intensity = 0.95 + lightningFlash * 0.75;

    // --- Wind vector ---
    const gust = 1.0 + 0.22 * Math.sin(elapsed * 0.73) + 0.12 * Math.sin(elapsed * 1.9);
    const windX = -(10.5 + 4.5 * stormIntensity) * gust;
    const windZ = -(4.2 + 2.0 * stormIntensity) * gust;

    // --- Update Wind-Slanted Rain Streaks ---
    const cx = camPos ? camPos.x : 0;
    const cy = camPos ? camPos.y : 4;
    const cz = camPos ? camPos.z : 12;

    const hasLantern = Boolean(lanternPos);
    const lx = hasLantern ? lanternPos.x : 0;
    const ly = hasLantern ? lanternPos.y : -999;
    const lz = hasLantern ? lanternPos.z : 0;

    const halfX = RAIN_BOX_X * 0.5;
    const halfY = RAIN_BOX_Y * 0.5;
    const halfZ = RAIN_BOX_Z * 0.5;
    const flashBoost = lightningFlash * 0.55;
    const rainBaseAlpha = 0.34 + 0.24 * Math.min(stormIntensity, 1.3);
    rainMat.opacity = Math.min(0.85, rainBaseAlpha + lightningFlash * 0.28);

    for (let i = 0; i < RAIN_COUNT; i++) {
      const vy = -rainSpeed[i] * (0.8 + 0.28 * stormIntensity);
      rainX[i] += windX * safeDt;
      rainY[i] += vy * safeDt;
      rainZ[i] += windZ * safeDt;

      // Wrap smoothly inside volume centered on cameraPos
      let dx = rainX[i] - cx;
      let dy = rainY[i] - cy;
      let dz = rainZ[i] - cz;

      if (dx < -halfX) rainX[i] += RAIN_BOX_X * Math.ceil((-halfX - dx) / RAIN_BOX_X);
      else if (dx > halfX) rainX[i] -= RAIN_BOX_X * Math.ceil((dx - halfX) / RAIN_BOX_X);

      if (dy < -halfY) rainY[i] += RAIN_BOX_Y * Math.ceil((-halfY - dy) / RAIN_BOX_Y);
      else if (dy > halfY) rainY[i] -= RAIN_BOX_Y * Math.ceil((dy - halfY) / RAIN_BOX_Y);

      if (dz < -halfZ) rainZ[i] += RAIN_BOX_Z * Math.ceil((-halfZ - dz) / RAIN_BOX_Z);
      else if (dz > halfZ) rainZ[i] -= RAIN_BOX_Z * Math.ceil((dz - halfZ) / RAIN_BOX_Z);

      const x0 = rainX[i];
      const y0 = rainY[i];
      const z0 = rainZ[i];
      const tail = rainLen[i];

      const i6 = i * 6;
      // Top trailing end
      rainPositions[i6] = x0 - windX * tail;
      rainPositions[i6 + 1] = y0 - vy * tail;
      rainPositions[i6 + 2] = z0 - windZ * tail;
      // Bottom leading tip
      rainPositions[i6 + 3] = x0;
      rainPositions[i6 + 4] = y0;
      rainPositions[i6 + 5] = z0;

      // Base cool silver-blue rain tint + lightning flash + warm lantern glow
      let r = 0.56 + flashBoost * 0.42;
      let g = 0.68 + flashBoost * 0.45;
      let b = 0.80 + flashBoost * 0.48;

      if (hasLantern) {
        const dlx = x0 - lx;
        const dly = y0 - ly;
        const dlz = z0 - lz;
        const distSq = dlx * dlx + dly * dly + dlz * dlz;
        if (distSq < 49.0) {
          const warm = 1.0 - distSq / 49.0;
          const w2 = warm * warm;
          r += w2 * 0.75;
          g += w2 * 0.36;
          b -= w2 * 0.12;
        }
      }

      // Faded tail, brighter leading tip
      rainColors[i6] = r * 0.16;
      rainColors[i6 + 1] = g * 0.16;
      rainColors[i6 + 2] = b * 0.16;
      rainColors[i6 + 3] = r;
      rainColors[i6 + 4] = g;
      rainColors[i6 + 5] = b;
    }

    rainPosAttr.needsUpdate = true;
    rainColAttr.needsUpdate = true;

    // --- Update Bow Splash & Sea Spray Particle Pool ---
    const bx = bowPos ? bowPos.x : 0;
    const by = bowPos ? bowPos.y : 0.8;
    const bz = bowPos ? bowPos.z : 3.5;

    if (bowImpact > 0.2) {
      const burstCount = Math.min(26, Math.floor((bowImpact - 0.15) * 28 * (0.7 + 0.4 * stormIntensity)));
      for (let k = 0; k < burstCount; k++) {
        spawnSprayParticle(bx, by, bz, true, bowImpact * stormIntensity, windX, windZ);
      }
    }

    if (stormIntensity > 0.45) {
      mistAccum += safeDt * (stormIntensity * 28);
      while (mistAccum >= 1) {
        mistAccum -= 1;
        spawnSprayParticle(bx, by, bz, false, stormIntensity, windX, windZ);
      }
    }

    const gravity = 11.2;
    const drag = Math.exp(-1.15 * safeDt);
    const lanternRadiusSq = 56.25; // 7.5^2

    for (let i = 0; i < SPRAY_COUNT; i++) {
      const i3 = i * 3;
      if (sprayAge[i] >= sprayMaxAge[i]) {
        sprayPos[i3 + 1] = -999;
        sprayCol[i3] = 0;
        sprayCol[i3 + 1] = 0;
        sprayCol[i3 + 2] = 0;
        continue;
      }

      sprayAge[i] += safeDt;
      const life = sprayAge[i] / sprayMaxAge[i];
      if (life >= 1.0) {
        sprayPos[i3 + 1] = -999;
        sprayCol[i3] = 0;
        sprayCol[i3 + 1] = 0;
        sprayCol[i3 + 2] = 0;
        continue;
      }

      sprayVx[i] = sprayVx[i] * drag + windX * 0.22 * safeDt;
      sprayVy[i] -= gravity * safeDt;
      sprayVz[i] = sprayVz[i] * drag + windZ * 0.22 * safeDt;

      const px = sprayPos[i3] + sprayVx[i] * safeDt;
      const py = sprayPos[i3 + 1] + sprayVy[i] * safeDt;
      const pz = sprayPos[i3 + 2] + sprayVz[i] * safeDt;

      sprayPos[i3] = px;
      sprayPos[i3 + 1] = py;
      sprayPos[i3 + 2] = pz;

      // Smooth fade-in then long fade-out
      const env = life < 0.12 ? life / 0.12 : Math.pow(1.0 - (life - 0.12) / 0.88, 1.45);

      // Cool silver-white outer spray, brightening on lightning
      let r = 0.68 + lightningFlash * 0.34;
      let g = 0.80 + lightningFlash * 0.36;
      let b = 0.90 + lightningFlash * 0.38;

      // Warm golden-amber tint near the boat lantern
      if (hasLantern) {
        const dlx = px - lx;
        const dly = py - ly;
        const dlz = pz - lz;
        const distSq = dlx * dlx + dly * dly + dlz * dlz;
        if (distSq < lanternRadiusSq) {
          const w = 1.0 - distSq / lanternRadiusSq;
          const warm = w * w;
          r = r * (1.0 - warm) + 1.0 * warm;
          g = g * (1.0 - warm) + 0.66 * warm;
          b = b * (1.0 - warm) + 0.24 * warm;
        }
      }

      sprayCol[i3] = r * env;
      sprayCol[i3 + 1] = g * env;
      sprayCol[i3 + 2] = b * env;
    }

    sprayPosAttr.needsUpdate = true;
    sprayColAttr.needsUpdate = true;
  }

  function getLightningFlash() {
    return lightningFlash;
  }

  function getLightningDir(outVec) {
    const target = outVec || _dirTmp;
    return target.copy(lightningDir);
  }

  function dispose() {
    skyGeo.dispose();
    skyMat.dispose();
    boltGeo.dispose();
    boltMat.dispose();
    rainGeo.dispose();
    rainMat.dispose();
    sprayGeo.dispose();
    sprayMat.dispose();
    dropletTex.dispose();
    group.clear();
  }

  return {
    group,
    update,
    triggerLightning,
    getLightningFlash,
    getLightningDir,
    dispose,
  };
}
