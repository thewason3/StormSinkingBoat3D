import * as THREE from 'three';

// ============================================================================
// Parametric Clinker Rowboat Hull Geometry Helpers
// Bow at z = -2.20, Stern transom at z = +2.10, Beam = ~1.56m (±0.78m)
// ============================================================================
const Z_BOW = -2.20;
const Z_STERN = 2.10;
const BOAT_LENGTH = Z_STERN - Z_BOW; // 4.30m
const WALL_THICKNESS = 0.044;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function uFromZ(z) {
  return clamp((z - Z_BOW) / BOAT_LENGTH, 0, 1);
}

function zFromU(u) {
  return Z_BOW + u * BOAT_LENGTH;
}

/**
 * Maximum half-beam at gunwale for longitudinal parameter u in [0, 1]
 * u = 0: pointed bow stem, u ≈ 0.48: widest midship (±0.78m), u = 1: tapered transom (±0.48m)
 */
function hullHalfBeamMax(u) {
  const s = Math.sin(Math.pow(clamp(u, 0, 1), 0.72) * Math.PI * 0.81);
  return 0.015 + 0.768 * Math.pow(Math.max(0, s), 0.84);
}

/**
 * Keel centerline Y for longitudinal parameter u in [0, 1]
 */
function hullKeelY(u) {
  const aftRise = Math.pow(Math.max(0, (u - 0.52) / 0.48), 1.85) * 0.14;
  const bowRise = Math.pow(Math.max(0, (0.36 - u) / 0.36), 2.15) * 0.24;
  return -0.35 + aftRise + bowRise;
}

/**
 * Gunwale rim Y for longitudinal parameter u in [0, 1]
 */
function hullGunwaleY(u) {
  const aftSheer = Math.pow(Math.max(0, (u - 0.55) / 0.45), 1.8) * 0.075;
  const bowSheer = Math.pow(Math.max(0, (0.62 - u) / 0.62), 2.05) * 0.225;
  return 0.34 + aftSheer + bowSheer;
}

/**
 * Evaluate point on the outer hull surface:
 *   u in [0, 1] (bow -> stern)
 *   s in [0, 1] (keel -> gunwale)
 *   side in {-1 (port), +1 (starboard)}
 */
function evalHullPoint(u, s, side, isInner, out) {
  const z = zFromU(u);
  const kY = hullKeelY(u);
  const gY = hullGunwaleY(u);
  const maxB = hullHalfBeamMax(u);

  // Rounded bilge broadening out into flared clinker topsides
  const beamFactor = Math.pow(Math.sin(s * Math.PI * 0.5), 0.62);
  let xAbs = maxB * beamFactor;
  let y = kY + (gY - kY) * Math.pow(s, 1.38);

  // Subtle clinker lapstrake ridges on the outer hull (6 strakes)
  if (!isInner && s > 0.05 && s < 0.98) {
    const strakePhase = (s * 6.0) % 1.0;
    const ridge = strakePhase * 0.011 * clamp(u * 4.0, 0.2, 1.0);
    xAbs += ridge;
  }

  if (isInner) {
    // Inset smoothly so inner wall never crosses x = 0 near bow stem
    const inset = WALL_THICKNESS * clamp(u * 3.5, 0.25, 1.0);
    xAbs = Math.max(0.0, xAbs - inset * (0.55 + 0.45 * s));
    y += WALL_THICKNESS * (1.0 - s * 0.72);
  }

  out.set(side * xAbs, y, z);
  return out;
}

/**
 * Exact inner half-width of the hull at longitudinal u and height y
 */
function evalInnerHalfBeamAtY(u, y) {
  const kY = hullKeelY(u) + WALL_THICKNESS;
  const gY = hullGunwaleY(u) + WALL_THICKNESS * 0.28;
  if (y <= kY) return 0.0;
  const t = clamp((y - kY) / Math.max(0.001, gY - kY), 0, 1);
  const s = Math.pow(t, 1.0 / 1.38);
  const maxB = hullHalfBeamMax(u);
  const inset = WALL_THICKNESS * clamp(u * 3.5, 0.25, 1.0);
  const xAbs = maxB * Math.pow(Math.sin(s * Math.PI * 0.5), 0.62) - inset * (0.55 + 0.45 * s);
  return Math.max(0.0, xAbs);
}

// ============================================================================
// Procedural PBR Textures (Wet Weathered Oak, Interior Water Bump, Hemp Rope)
// ============================================================================
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createWeatheredOakTextures() {
  const size = 512;
  const rng = mulberry32(42197);

  const albedoCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  albedoCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  albedoCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const aCtx = albedoCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  // Base dark soaked oak fill
  aCtx.fillStyle = '#2d2016';
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Wet rain-slick oak roughness (~0.24 - 0.38 -> gray 61 - 97)
  rCtx.fillStyle = '#4e4e4e';
  rCtx.fillRect(0, 0, size, size);

  const plankCount = 8;
  const plankH = size / plankCount;

  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    // Lower planks are darker & wetter from sea spray and bilge soak
    const wetness = 1.0 - (p / plankCount) * 0.35;
    const baseR = Math.round((56 + rng() * 16) * (0.72 + 0.28 * (1 - wetness)));
    const baseG = Math.round((39 + rng() * 11) * (0.72 + 0.28 * (1 - wetness)));
    const baseB = Math.round((26 + rng() * 8) * (0.72 + 0.28 * (1 - wetness)));

    aCtx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    aCtx.fillRect(0, y0, size, plankH);

    // Base plank roughness (lower planks wetter -> glossier ~0.24, upper ~0.36)
    const rBase = Math.round(62 + (p / plankCount) * 28 + rng() * 10);
    rCtx.fillStyle = `rgb(${rBase},${rBase},${rBase})`;
    rCtx.fillRect(0, y0, size, plankH);

    // Fine wood grain fibers along plank length (horizontal)
    const grainLines = 55;
    for (let g = 0; g < grainLines; g++) {
      const gy = y0 + 2 + rng() * (plankH - 4);
      const amp = 0.6 + rng() * 2.2;
      const freq = 0.012 + rng() * 0.025;
      const phase = rng() * Math.PI * 2;
      const dark = rng() > 0.42;

      aCtx.strokeStyle = dark
        ? `rgba(18, 11, 7, ${(0.18 + rng() * 0.28).toFixed(2)})`
        : `rgba(110, 82, 54, ${(0.10 + rng() * 0.16).toFixed(2)})`;
      aCtx.lineWidth = 0.7 + rng() * 1.4;
      aCtx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const yy = gy + Math.sin(x * freq + phase) * amp;
        if (x === 0) aCtx.moveTo(x, yy);
        else aCtx.lineTo(x, yy);
      }
      aCtx.stroke();

      // Matching bump grain
      bCtx.strokeStyle = dark
        ? `rgba(75, 75, 75, ${(0.22 + rng() * 0.25).toFixed(2)})`
        : `rgba(165, 165, 165, ${(0.18 + rng() * 0.22).toFixed(2)})`;
      bCtx.lineWidth = 0.8 + rng() * 1.2;
      bCtx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const yy = gy + Math.sin(x * freq + phase) * amp;
        if (x === 0) bCtx.moveTo(x, yy);
        else bCtx.lineTo(x, yy);
      }
      bCtx.stroke();
    }

    // Subtle salt-spray / weathered mineral streaks
    for (let s = 0; s < 5; s++) {
      const sx = rng() * size;
      const sw = 28 + rng() * 70;
      const sy = y0 + rng() * plankH;
      const grad = aCtx.createRadialGradient(sx, sy, 2, sx, sy, sw * 0.5);
      grad.addColorStop(0, 'rgba(130, 140, 142, 0.12)');
      grad.addColorStop(1, 'rgba(130, 140, 142, 0.0)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(sx - sw * 0.5, y0, sw, plankH);

      // Wet sheen patch in roughness
      const rGrad = rCtx.createRadialGradient(sx, sy, 2, sx, sy, sw * 0.55);
      rGrad.addColorStop(0, 'rgba(42, 42, 42, 0.45)');
      rGrad.addColorStop(1, 'rgba(95, 95, 95, 0.0)');
      rCtx.fillStyle = rGrad;
      rCtx.fillRect(sx - sw * 0.55, y0, sw * 1.1, plankH);
    }

    // Crisp dark plank seam groove
    aCtx.fillStyle = 'rgba(8, 5, 3, 0.88)';
    aCtx.fillRect(0, y0, size, 3.2);
    aCtx.fillStyle = 'rgba(95, 72, 48, 0.22)';
    aCtx.fillRect(0, y0 + 3.2, size, 1.5);

    bCtx.fillStyle = '#181818';
    bCtx.fillRect(0, y0, size, 3.5);
    bCtx.fillStyle = '#b4b4b4';
    bCtx.fillRect(0, y0 + 3.5, size, 1.5);

    rCtx.fillStyle = '#242424'; // wet glossy water trapped in seams
    rCtx.fillRect(0, y0, size, 3.5);

    // Occasional vertical butt joint + rusted iron nail heads
    const jointX = Math.floor(((p * 173 + 91) % (size - 80)) + 40);
    aCtx.fillStyle = 'rgba(10, 6, 4, 0.72)';
    aCtx.fillRect(jointX, y0, 2.2, plankH);
    bCtx.fillStyle = '#222222';
    bCtx.fillRect(jointX, y0, 2.5, plankH);

    // Copper/iron clinker rivets & nails along frames
    for (let nx = 32; nx < size; nx += 64) {
      const ny1 = y0 + 9;
      const ny2 = y0 + plankH - 9;
      for (const ny of [ny1, ny2]) {
        // Subtle rust halo
        aCtx.fillStyle = 'rgba(65, 28, 14, 0.35)';
        aCtx.beginPath();
        aCtx.arc(nx, ny, 4.5, 0, Math.PI * 2);
        aCtx.fill();

        // Dark nail head
        aCtx.fillStyle = '#16110e';
        aCtx.beginPath();
        aCtx.arc(nx, ny, 2.1, 0, Math.PI * 2);
        aCtx.fill();

        bCtx.fillStyle = '#d0d0d0';
        bCtx.beginPath();
        bCtx.arc(nx, ny, 2.2, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  }

  // Wet darkened bottom soak gradient across entire texture
  const soakGrad = aCtx.createLinearGradient(0, 0, 0, size);
  soakGrad.addColorStop(0.0, 'rgba(6, 12, 16, 0.38)');
  soakGrad.addColorStop(0.45, 'rgba(8, 12, 14, 0.10)');
  soakGrad.addColorStop(1.0, 'rgba(10, 14, 18, 0.04)');
  aCtx.fillStyle = soakGrad;
  aCtx.fillRect(0, 0, size, size);

  const woodAlbedo = new THREE.CanvasTexture(albedoCanvas);
  woodAlbedo.colorSpace = THREE.SRGBColorSpace;
  woodAlbedo.wrapS = woodAlbedo.wrapT = THREE.RepeatWrapping;
  woodAlbedo.repeat.set(2.0, 1.5);
  woodAlbedo.anisotropy = 4;

  const woodBump = new THREE.CanvasTexture(bumpCanvas);
  woodBump.wrapS = woodBump.wrapT = THREE.RepeatWrapping;
  woodBump.repeat.set(2.0, 1.5);
  woodBump.anisotropy = 4;

  const woodRoughness = new THREE.CanvasTexture(roughCanvas);
  woodRoughness.wrapS = woodRoughness.wrapT = THREE.RepeatWrapping;
  woodRoughness.repeat.set(2.0, 1.5);
  woodRoughness.anisotropy = 4;

  return { woodAlbedo, woodBump, woodRoughness };
}

function createWaterRippleTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Seamless periodic multi-wave ripple heightfield
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const ny = (y / size) * tau;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * tau;
      const v =
        Math.sin(nx * 2 + ny * 1) * 0.28 +
        Math.cos(nx * 3 - ny * 4) * 0.22 +
        Math.sin(nx * 6 + ny * 5 + 1.2) * 0.16 +
        Math.cos(nx * 9 - ny * 7 + 0.5) * 0.10 +
        Math.sin(nx * 13 + ny * 11) * 0.06;
      const c = clamp(Math.round(128 + v * 110), 0, 255);
      const idx = (y * size + x) * 4;
      data[idx] = c;
      data[idx + 1] = c;
      data[idx + 2] = c;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 4.5);
  return tex;
}

// ============================================================================
// Sculpted Double-Shell Clinker Hull Geometry Builder
// ============================================================================
function buildClinkerHullGeometry() {
  const uSegs = 28;
  const sSegs = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  const tmp = new THREE.Vector3();

  function addShell(side, isInner) {
    const baseVertex = positions.length / 3;
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      for (let is = 0; is <= sSegs; is++) {
        const s = is / sSegs;
        evalHullPoint(u, s, side, isInner, tmp);
        positions.push(tmp.x, tmp.y, tmp.z);
        uvs.push(u * 2.2, s * 1.15);
      }
    }

    const row = sSegs + 1;
    // Outward normal winding:
    // (b-a) = +Z, (c-a) = (+side*dx, +dy, +dz) => (b-a)x(c-a) = (-dz*dy, +side*dz*dx, 0)
    // Starboard outer (side=+1, inner=false): flip=true  -> (+X, -Y) outward
    // Port outer      (side=-1, inner=false): flip=false -> (-X, -Y) outward
    // Starboard inner (side=+1, inner=true):  flip=false -> (-X, +Y) inward
    // Port inner      (side=-1, inner=true):  flip=true  -> (+X, +Y) inward
    const flip = (side > 0) !== isInner;

    for (let iu = 0; iu < uSegs; iu++) {
      for (let is = 0; is < sSegs; is++) {
        const a = baseVertex + iu * row + is;
        const b = baseVertex + (iu + 1) * row + is;
        const c = baseVertex + (iu + 1) * row + (is + 1);
        const d = baseVertex + iu * row + (is + 1);
        if (flip) {
          indices.push(a, c, b, a, d, c);
        } else {
          indices.push(a, b, c, a, c, d);
        }
      }
    }
  }

  // Outer and inner port + starboard shells
  addShell(1, false);
  addShell(-1, false);
  addShell(1, true);
  addShell(-1, true);

  // Top gunwale cap strip connecting outer rim (s=1) to inner rim (s=1) on both sides
  for (const side of [1, -1]) {
    const base = positions.length / 3;
    const pOut = new THREE.Vector3();
    const pIn = new THREE.Vector3();
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      evalHullPoint(u, 1.0, side, false, pOut);
      evalHullPoint(u, 1.0, side, true, pIn);
      // Level the top edge slightly
      const topY = Math.max(pOut.y, pIn.y);
      positions.push(pOut.x, topY, pOut.z);
      uvs.push(u * 2.2, 0.0);
      positions.push(pIn.x, topY, pIn.z);
      uvs.push(u * 2.2, 0.15);
    }
    for (let iu = 0; iu < uSegs; iu++) {
      const a = base + iu * 2;
      const b = base + iu * 2 + 1;
      const c = base + (iu + 1) * 2 + 1;
      const d = base + (iu + 1) * 2;
      if (side > 0) {
        indices.push(a, b, c, a, c, d);
      } else {
        indices.push(a, c, b, a, d, c);
      }
    }
  }

  // Stern transom plate (outer face at z = Z_STERN, inner face at z = Z_STERN - WALL_THICKNESS)
  function addTransomFace(isInner) {
    const base = positions.length / 3;
    const zOff = isInner ? -WALL_THICKNESS : 0;
    const pL = new THREE.Vector3();
    const pR = new THREE.Vector3();

    for (let is = 0; is <= sSegs; is++) {
      const s = is / sSegs;
      evalHullPoint(1.0, s, -1, isInner, pL);
      evalHullPoint(1.0, s, 1, isInner, pR);
      positions.push(pL.x, pL.y, pL.z + zOff);
      uvs.push(0.1, s);
      positions.push(pR.x, pR.y, pR.z + zOff);
      uvs.push(0.9, s);
    }
    for (let is = 0; is < sSegs; is++) {
      const a = base + is * 2;
      const b = base + is * 2 + 1;
      const c = base + (is + 1) * 2 + 1;
      const d = base + (is + 1) * 2;
      if (isInner) {
        indices.push(a, c, b, a, d, c);
      } else {
        indices.push(a, b, c, a, c, d);
      }
    }
  }

  addTransomFace(false);
  addTransomFace(true);

  // Transom top cap connecting outer transom top to inner transom top
  {
    const base = positions.length / 3;
    const pOL = evalHullPoint(1.0, 1.0, -1, false, new THREE.Vector3());
    const pOR = evalHullPoint(1.0, 1.0, 1, false, new THREE.Vector3());
    const pIL = evalHullPoint(1.0, 1.0, -1, true, new THREE.Vector3());
    const pIR = evalHullPoint(1.0, 1.0, 1, true, new THREE.Vector3());
    const topY = Math.max(pOL.y, pIL.y);
    positions.push(
      pOL.x, topY, pOL.z,
      pOR.x, topY, pOR.z,
      pIR.x, topY, pIR.z - WALL_THICKNESS,
      pIL.x, topY, pIL.z - WALL_THICKNESS
    );
    uvs.push(0, 0, 1, 0, 1, 0.15, 0, 0.15);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds all curved interior hull ribs/frames merged into a single BufferGeometry
 */
function buildInteriorRibsGeometry() {
  const ribUs = [0.15, 0.24, 0.33, 0.42, 0.51, 0.60, 0.69, 0.78, 0.87];
  const sSteps = 16;
  const ribHalfW = 0.018;
  const ribDepth = 0.032;

  const positions = [];
  const uvs = [];
  const indices = [];
  const p = new THREE.Vector3();

  for (const u of ribUs) {
    // Build a continuous U-shaped rib from port gunwale -> keel -> starboard gunwale
    const spine = [];
    for (let i = -sSteps; i <= sSteps; i++) {
      const s = Math.abs(i) / sSteps;
      const side = i < 0 ? -1 : 1;
      evalHullPoint(u, s, side, true, p);
      // Slight inward offset along radial direction
      const xIn = p.x * (1.0 - 0.015);
      const yIn = p.y + 0.004;
      spine.push(new THREE.Vector3(xIn, yIn, p.z));
    }

    const base = positions.length / 3;
    const count = spine.length;
    for (let i = 0; i < count; i++) {
      const pt = spine[i];
      // Inward normal roughly pointing toward (0, 0.45, z)
      const nx = -pt.x;
      const ny = 0.48 - pt.y;
      const nLen = Math.hypot(nx, ny) || 1;
      const ix = (nx / nLen) * ribDepth;
      const iy = (ny / nLen) * ribDepth;

      // 4 corners of rib cross-section (fore-outer, aft-outer, aft-inner, fore-inner)
      positions.push(
        pt.x, pt.y, pt.z - ribHalfW,
        pt.x, pt.y, pt.z + ribHalfW,
        pt.x + ix, pt.y + iy, pt.z + ribHalfW,
        pt.x + ix, pt.y + iy, pt.z - ribHalfW
      );
      const vCoord = i / (count - 1);
      uvs.push(0, vCoord, 0.2, vCoord, 0.4, vCoord, 0.6, vCoord);
    }

    for (let i = 0; i < count - 1; i++) {
      const a0 = base + i * 4;
      const b0 = base + (i + 1) * 4;
      for (let f = 0; f < 4; f++) {
        const f1 = (f + 1) % 4;
        indices.push(a0 + f, b0 + f, b0 + f1, a0 + f, b0 + f1, a0 + f1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds port & starboard reinforced gunwale rub-rails + exterior keel/stem timber
 */
function buildGunwaleAndKeelGeometry(material, parent, disposables) {
  const gunwalePtsL = [];
  const gunwalePtsR = [];
  const keelPts = [];
  const tmp = new THREE.Vector3();

  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    evalHullPoint(u, 1.0, -1, false, tmp);
    gunwalePtsL.push(new THREE.Vector3(tmp.x - 0.014, tmp.y + 0.012, tmp.z));
    evalHullPoint(u, 1.0, 1, false, tmp);
    gunwalePtsR.push(new THREE.Vector3(tmp.x + 0.014, tmp.y + 0.012, tmp.z));
    keelPts.push(new THREE.Vector3(0, hullKeelY(u) - 0.025, zFromU(u)));
  }

  // Add curved bow stem rising to the bow tip
  keelPts.unshift(new THREE.Vector3(0, hullGunwaleY(0) + 0.03, Z_BOW - 0.04));

  for (const pts of [gunwalePtsL, gunwalePtsR]) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 28, 0.028, 7, false);
    disposables.geometries.push(tubeGeo);
    const mesh = new THREE.Mesh(tubeGeo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }

  const keelCurve = new THREE.CatmullRomCurve3(keelPts);
  const keelGeo = new THREE.TubeGeometry(keelCurve, 26, 0.032, 6, false);
  disposables.geometries.push(keelGeo);
  const keelMesh = new THREE.Mesh(keelGeo, material);
  parent.add(keelMesh);
}

/**
 * Builds shaped wooden thwart bench that matches the exact inner hull width
 */
function buildThwartGeometry(zStart, zEnd, yTop, thickness) {
  const u0 = uFromZ(zStart);
  const u1 = uFromZ(zEnd);
  const w0 = Math.max(0.06, evalInnerHalfBeamAtY(u0, yTop) + 0.015);
  const w1 = Math.max(0.06, evalInnerHalfBeamAtY(u1, yTop) + 0.015);
  const yBot = yTop - thickness;

  const verts = new Float32Array([
    // Top face
    -w0, yTop, zStart,   w0, yTop, zStart,   w1, yTop, zEnd,   -w1, yTop, zEnd,
    // Bottom face
    -w0, yBot, zStart,  -w1, yBot, zEnd,     w1, yBot, zEnd,    w0, yBot, zStart,
    // Front edge (bow side)
    -w0, yBot, zStart,   w0, yBot, zStart,   w0, yTop, zStart, -w0, yTop, zStart,
    // Back edge (stern side)
     w1, yBot, zEnd,    -w1, yBot, zEnd,    -w1, yTop, zEnd,    w1, yTop, zEnd,
  ]);
  const uvArr = new Float32Array([
    0, 0, 1.4, 0, 1.4, 0.6, 0, 0.6,
    0, 0, 0, 0.6, 1.4, 0.6, 1.4, 0,
    0, 0, 1.4, 0, 1.4, 0.15, 0, 0.15,
    0, 0, 1.4, 0, 1.4, 0.15, 0, 0.15,
  ]);
  const idx = [
    0, 2, 1, 0, 3, 2,
    4, 6, 5, 4, 7, 6,
    8, 10, 9, 8, 11, 10,
    12, 14, 13, 12, 15, 14,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// Interior Sloshing Flood Water Surface (Hull-Conforming Dynamic Grid)
// ============================================================================
function createInteriorWater(disposables) {
  const uSegs = 16;
  const vSegs = 10;
  const vertCount = (uSegs + 1) * (vSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = [];

  for (let iu = 0; iu <= uSegs; iu++) {
    const uNorm = iu / uSegs;
    for (let iv = 0; iv <= vSegs; iv++) {
      const vNorm = iv / vSegs;
      const idx = iu * (vSegs + 1) + iv;
      uvs[idx * 2] = vNorm;
      uvs[idx * 2 + 1] = uNorm;
    }
  }
  for (let iu = 0; iu < uSegs; iu++) {
    for (let iv = 0; iv < vSegs; iv++) {
      const a = iu * (vSegs + 1) + iv;
      const b = (iu + 1) * (vSegs + 1) + iv;
      const c = (iu + 1) * (vSegs + 1) + (iv + 1);
      const d = iu * (vSegs + 1) + (iv + 1);
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const rippleTex = createWaterRippleTexture();
  disposables.textures.push(rippleTex);
  disposables.geometries.push(geo);

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x071a22,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    bumpMap: rippleTex,
    bumpScale: 0.025,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
  });
  disposables.materials.push(mat);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;

  function updateWater(elapsed, sinkProgress, sloshPitch, sloshRoll, stormIntensity) {
    // Rise from barely wet floorboards (-0.23) up over benches and gunwales (+0.31)
    const sp = clamp(sinkProgress, 0, 1);
    const baseY = lerp(-0.23, 0.315, Math.pow(sp, 0.88));
    const rippleAmp = (0.008 + 0.018 * stormIntensity) * (0.35 + 0.65 * sp);

    // Animate scrolling ripple bump map
    rippleTex.offset.x = elapsed * 0.08 + sloshRoll * 0.35;
    rippleTex.offset.y = -elapsed * 0.14 + sloshPitch * 0.35;

    for (let iu = 0; iu <= uSegs; iu++) {
      // Span from near bow to inner transom
      const u = lerp(0.08, 0.975, iu / uSegs);
      const z = zFromU(u);
      const kFloor = hullKeelY(u) + WALL_THICKNESS + 0.012;
      const gCap = hullGunwaleY(u) - 0.018;

      for (let iv = 0; iv <= vSegs; iv++) {
        const vSigned = (iv / vSegs) * 2.0 - 1.0; // -1 (port) .. +1 (starboard)

        // Slosh height from boat roll/pitch + choppy interior ripples
        const wave =
          Math.sin(z * 2.8 + elapsed * 4.2) * rippleAmp +
          Math.cos(vSigned * 4.0 - elapsed * 5.3 + z * 1.9) * rippleAmp * 0.6;

        // First estimate y to compute exact inner hull width at this height
        let y = baseY + z * sloshPitch * 0.24 + vSigned * sloshRoll * 0.28 + wave;
        y = clamp(y, kFloor, gCap);

        const maxHalfW = Math.max(0.0, evalInnerHalfBeamAtY(u, y) - 0.012);
        const x = vSigned * maxHalfW;

        // Re-refine y slightly with true x so slosh tilt stays natural
        let yFinal = baseY + z * sloshPitch * 0.22 + x * sloshRoll * 0.42 + wave;
        yFinal = clamp(yFinal, kFloor, gCap);

        const idx = (iu * (vSegs + 1) + iv) * 3;
        positions[idx] = x;
        positions[idx + 1] = yFinal;
        positions[idx + 2] = z;
      }
    }

    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
  }

  // Initialize geometry once at sinkProgress = 0.08
  updateWater(0, 0.08, 0, 0, 1.0);

  return { mesh, updateWater };
}

// ============================================================================
// Swinging Amber Bow Lantern + Crook Post
// ============================================================================
function createBowLantern(woodMat, ironMat, disposables) {
  const root = new THREE.Group();

  // Weathered timber/iron crook post rising from bow stem (z ≈ -2.02)
  const postGeo = new THREE.CylinderGeometry(0.024, 0.032, 0.64, 8);
  disposables.geometries.push(postGeo);
  const post = new THREE.Mesh(postGeo, woodMat);
  post.position.set(0, 0.78, -2.04);
  post.rotation.x = 0.12;
  root.add(post);

  // Curved rusted iron hanger crook at top of post
  const crookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.04, -2.07),
    new THREE.Vector3(0, 1.19, -2.04),
    new THREE.Vector3(0, 1.18, -1.91),
    new THREE.Vector3(0, 1.10, -1.90),
  ]);
  const crookGeo = new THREE.TubeGeometry(crookCurve, 14, 0.011, 6, false);
  disposables.geometries.push(crookGeo);
  const crook = new THREE.Mesh(crookGeo, ironMat);
  root.add(crook);

  // Swinging pendulum pivot
  const pivot = new THREE.Group();
  pivot.position.set(0, 1.09, -1.90);
  root.add(pivot);

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x6b5028,
    roughness: 0.36,
    metalness: 0.78,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffc878,
    emissive: 0xff7b1c,
    emissiveIntensity: 1.4,
    roughness: 0.16,
    metalness: 0.05,
    transparent: true,
    opacity: 0.62,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffe4a0,
  });
  const flameHaloMat = new THREE.MeshBasicMaterial({
    color: 0xff8c24,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  disposables.materials.push(brassMat, glassMat, flameMat, flameHaloMat);

  // Hanging bail ring
  const ringGeo = new THREE.TorusGeometry(0.022, 0.0045, 6, 12);
  disposables.geometries.push(ringGeo);
  const ring = new THREE.Mesh(ringGeo, ironMat);
  ring.position.y = -0.02;
  pivot.add(ring);

  // Top ventilator chimney & cap
  const chimneyGeo = new THREE.CylinderGeometry(0.024, 0.036, 0.042, 10);
  const capGeo = new THREE.ConeGeometry(0.088, 0.052, 12);
  const baseGeo = new THREE.CylinderGeometry(0.072, 0.086, 0.058, 12);
  const glassGeo = new THREE.CylinderGeometry(0.056, 0.052, 0.135, 12, 1, true);
  const barGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.15, 5);
  const flameGeo = new THREE.SphereGeometry(0.021, 8, 8);
  const haloGeo = new THREE.SphereGeometry(0.048, 8, 8);
  disposables.geometries.push(chimneyGeo, capGeo, baseGeo, glassGeo, barGeo, flameGeo, haloGeo);

  const chimney = new THREE.Mesh(chimneyGeo, brassMat);
  chimney.position.y = -0.062;
  pivot.add(chimney);

  const cap = new THREE.Mesh(capGeo, brassMat);
  cap.position.y = -0.098;
  pivot.add(cap);

  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.position.y = -0.188;
  pivot.add(glass);

  // 4 thin protective cage bars
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const bar = new THREE.Mesh(barGeo, ironMat);
    bar.position.set(Math.cos(ang) * 0.064, -0.188, Math.sin(ang) * 0.064);
    pivot.add(bar);
  }

  const base = new THREE.Mesh(baseGeo, brassMat);
  base.position.y = -0.278;
  pivot.add(base);

  // Inner flickering amber flame
  const flame = new THREE.Mesh(flameGeo, flameMat);
  flame.scale.set(0.75, 1.55, 0.75);
  flame.position.y = -0.195;
  pivot.add(flame);

  const halo = new THREE.Mesh(haloGeo, flameHaloMat);
  halo.position.y = -0.195;
  pivot.add(halo);

  // Warm golden oil-flame PointLight bathing wet wood, sailor & spray
  const light = new THREE.PointLight(0xff9430, 5.5, 16, 1.5);
  light.position.set(0, -0.195, 0);
  pivot.add(light);

  return { root, pivot, flame, halo, glassMat, light };
}

// ============================================================================
// Sailor in Wet Yellow Oilskin Rain Slicker (Lower-Left Foreground in 1st-Person)
// ============================================================================
function createSailor(disposables) {
  const sailor = new THREE.Group();
  // Positioned near port-mid/aft side leaning forward & gripping port gunwale
  sailor.position.set(-0.27, 0.16, 0.44);

  const slickerMat = new THREE.MeshPhysicalMaterial({
    color: 0xd49b18,
    roughness: 0.26,
    metalness: 0.02,
    clearcoat: 0.85,
    clearcoatRoughness: 0.18,
  });
  const slickerDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0xb27c10,
    roughness: 0.30,
    metalness: 0.02,
    clearcoat: 0.8,
    clearcoatRoughness: 0.22,
  });
  const pantsMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a242c,
    roughness: 0.34,
    clearcoat: 0.65,
    clearcoatRoughness: 0.24,
  });
  const rubberMat = new THREE.MeshPhysicalMaterial({
    color: 0x15181c,
    roughness: 0.28,
    clearcoat: 0.7,
    clearcoatRoughness: 0.2,
  });
  const shadowFaceMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c24,
    roughness: 0.75,
  });
  disposables.materials.push(slickerMat, slickerDarkMat, pantsMat, rubberMat, shadowFaceMat);

  // Seated pelvis & bent legs braced against floorboards
  const pelvisGeo = new THREE.SphereGeometry(0.16, 10, 8);
  const thighGeo = new THREE.CapsuleGeometry(0.082, 0.24, 6, 8);
  const shinGeo = new THREE.CapsuleGeometry(0.068, 0.24, 6, 8);
  const bootGeo = new THREE.BoxGeometry(0.10, 0.09, 0.20);
  disposables.geometries.push(pelvisGeo, thighGeo, shinGeo, bootGeo);

  const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvis.scale.set(1.15, 0.75, 1.0);
  pelvis.position.set(0, 0.05, 0.02);
  sailor.add(pelvis);

  // Left & right legs
  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.position.set(side * 0.11, 0.02, -0.14);
    thigh.rotation.x = Math.PI * 0.44;
    thigh.rotation.z = side * -0.12;
    sailor.add(thigh);

    const shin = new THREE.Mesh(shinGeo, rubberMat);
    shin.position.set(side * 0.14, -0.16, -0.25);
    shin.rotation.x = 0.16;
    sailor.add(shin);

    const boot = new THREE.Mesh(bootGeo, rubberMat);
    boot.position.set(side * 0.14, -0.30, -0.31);
    sailor.add(boot);
  }

  // Animated upper torso pivot (braces & counter-sways against boat roll/pitch)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.08, 0.0);
  // Naturally leaning forward into the storm and angled slightly toward port gunwale
  torsoPivot.rotation.set(-0.22, -0.16, 0.06);
  sailor.add(torsoPivot);

  // Flared oilskin rain slicker coat torso
  const coatLowerGeo = new THREE.CylinderGeometry(0.185, 0.225, 0.30, 12);
  const coatUpperGeo = new THREE.CylinderGeometry(0.16, 0.195, 0.28, 12);
  const shouldersGeo = new THREE.CapsuleGeometry(0.105, 0.28, 6, 10);
  const stormFlapGeo = new THREE.BoxGeometry(0.055, 0.44, 0.035);
  const collarGeo = new THREE.CylinderGeometry(0.115, 0.135, 0.08, 12);
  disposables.geometries.push(coatLowerGeo, coatUpperGeo, shouldersGeo, stormFlapGeo, collarGeo);

  const coatLower = new THREE.Mesh(coatLowerGeo, slickerMat);
  coatLower.scale.set(1.08, 1.0, 0.86);
  coatLower.position.set(0, 0.15, 0);
  torsoPivot.add(coatLower);

  const coatUpper = new THREE.Mesh(coatUpperGeo, slickerMat);
  coatUpper.scale.set(1.12, 1.0, 0.86);
  coatUpper.position.set(0, 0.38, -0.01);
  torsoPivot.add(coatUpper);

  const shoulders = new THREE.Mesh(shouldersGeo, slickerMat);
  shoulders.rotation.z = Math.PI * 0.5;
  shoulders.position.set(0, 0.48, -0.01);
  torsoPivot.add(shoulders);

  // Back seam / rain cape yoke for silhouette richness from behind (1st-person view)
  const capeGeo = new THREE.CylinderGeometry(0.165, 0.215, 0.18, 12);
  disposables.geometries.push(capeGeo);
  const cape = new THREE.Mesh(capeGeo, slickerDarkMat);
  cape.scale.set(1.16, 1.0, 0.90);
  cape.position.set(0, 0.44, 0.01);
  torsoPivot.add(cape);

  const flap = new THREE.Mesh(stormFlapGeo, slickerDarkMat);
  flap.position.set(0, 0.26, -0.175);
  torsoPivot.add(flap);

  const collar = new THREE.Mesh(collarGeo, slickerDarkMat);
  collar.position.set(0, 0.54, -0.02);
  torsoPivot.add(collar);

  // Sculpted wet yellow rain hood + dark shadowed face
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.63, -0.035);
  headGroup.rotation.x = 0.10;
  torsoPivot.add(headGroup);

  const hoodDomeGeo = new THREE.SphereGeometry(0.132, 14, 12);
  const hoodBrimGeo = new THREE.CylinderGeometry(0.125, 0.138, 0.11, 12, 1, true);
  const faceGeo = new THREE.SphereGeometry(0.095, 10, 8);
  disposables.geometries.push(hoodDomeGeo, hoodBrimGeo, faceGeo);

  const hoodDome = new THREE.Mesh(hoodDomeGeo, slickerMat);
  hoodDome.scale.set(0.98, 1.06, 1.12);
  headGroup.add(hoodDome);

  const hoodBrim = new THREE.Mesh(hoodBrimGeo, slickerDarkMat);
  hoodBrim.rotation.x = Math.PI * 0.5;
  hoodBrim.position.set(0, 0.005, -0.095);
  headGroup.add(hoodBrim);

  const face = new THREE.Mesh(faceGeo, shadowFaceMat);
  face.position.set(0, -0.01, -0.055);
  headGroup.add(face);

  // Arms: Left arm reaches out to grip the port gunwale; Right arm braces forward
  const upperArmGeo = new THREE.CapsuleGeometry(0.062, 0.22, 6, 8);
  const foreArmGeo = new THREE.CapsuleGeometry(0.054, 0.22, 6, 8);
  const gloveGeo = new THREE.SphereGeometry(0.054, 8, 8);
  disposables.geometries.push(upperArmGeo, foreArmGeo, gloveGeo);

  // Left arm gripping port gunwale rail
  const leftUpper = new THREE.Mesh(upperArmGeo, slickerMat);
  leftUpper.position.set(-0.24, 0.37, -0.06);
  leftUpper.rotation.set(0.45, 0.0, -0.58);
  torsoPivot.add(leftUpper);

  const leftFore = new THREE.Mesh(foreArmGeo, slickerMat);
  leftFore.position.set(-0.35, 0.23, -0.18);
  leftFore.rotation.set(1.05, 0.0, -0.25);
  torsoPivot.add(leftFore);

  const leftGlove = new THREE.Mesh(gloveGeo, rubberMat);
  leftGlove.scale.set(1.05, 0.85, 1.25);
  leftGlove.position.set(-0.40, 0.16, -0.29);
  torsoPivot.add(leftGlove);

  // Right arm braced forward onto knee / midship bench
  const rightUpper = new THREE.Mesh(upperArmGeo, slickerMat);
  rightUpper.position.set(0.22, 0.35, -0.08);
  rightUpper.rotation.set(0.65, 0.0, 0.34);
  torsoPivot.add(rightUpper);

  const rightFore = new THREE.Mesh(foreArmGeo, slickerMat);
  rightFore.position.set(0.24, 0.18, -0.24);
  rightFore.rotation.set(1.20, 0.0, 0.15);
  torsoPivot.add(rightFore);

  const rightGlove = new THREE.Mesh(gloveGeo, rubberMat);
  rightGlove.scale.set(1.0, 0.85, 1.2);
  rightGlove.position.set(0.23, 0.12, -0.37);
  torsoPivot.add(rightGlove);

  return { sailor, torsoPivot, headGroup };
}

// ============================================================================
// Boat Props: Oarlocks, Diagonal Wooden Oar, Coiled Wet Hemp Rope
// ============================================================================
function buildBoatProps(parent, woodMat, ironMat, disposables) {
  // 1. Two rusted iron oarlocks on port/starboard gunwales near z = +0.18
  const uLock = uFromZ(0.18);
  const lockY = hullGunwaleY(uLock) + 0.03;
  const lockX = hullHalfBeamMax(uLock) + 0.008;

  const pinGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.075, 6);
  const hornGeo = new THREE.TorusGeometry(0.036, 0.009, 6, 12, Math.PI * 1.15);
  const plateGeo = new THREE.BoxGeometry(0.045, 0.012, 0.095);
  disposables.geometries.push(pinGeo, hornGeo, plateGeo);

  for (const side of [-1, 1]) {
    const lock = new THREE.Group();
    lock.position.set(side * lockX, lockY, 0.18);

    const plate = new THREE.Mesh(plateGeo, ironMat);
    lock.add(plate);

    const pin = new THREE.Mesh(pinGeo, ironMat);
    pin.position.y = 0.035;
    lock.add(pin);

    const horn = new THREE.Mesh(hornGeo, ironMat);
    horn.position.y = 0.085;
    horn.rotation.y = Math.PI * 0.5;
    horn.rotation.z = Math.PI * 0.92;
    lock.add(horn);

    parent.add(lock);
  }

  // 2. Single wooden oar resting diagonally along the starboard gunwale & thwarts
  const oarWoodMat = new THREE.MeshStandardMaterial({
    color: 0x6b4e33,
    roughness: 0.34,
    metalness: 0.04,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x2a1a10,
    roughness: 0.42,
  });
  disposables.materials.push(oarWoodMat, leatherMat);

  const oarGroup = new THREE.Group();
  const shaftGeo = new THREE.CylinderGeometry(0.020, 0.023, 2.25, 8);
  const gripGeo = new THREE.CylinderGeometry(0.016, 0.020, 0.22, 8);
  const collarGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.18, 8);
  const bladeGeo = new THREE.BoxGeometry(0.115, 0.62, 0.016);
  disposables.geometries.push(shaftGeo, gripGeo, collarGeo, bladeGeo);

  const shaft = new THREE.Mesh(shaftGeo, oarWoodMat);
  oarGroup.add(shaft);

  const grip = new THREE.Mesh(gripGeo, oarWoodMat);
  grip.position.y = 1.22;
  oarGroup.add(grip);

  const collar = new THREE.Mesh(collarGeo, leatherMat);
  collar.position.y = 0.46;
  oarGroup.add(collar);

  const blade = new THREE.Mesh(bladeGeo, oarWoodMat);
  blade.position.y = -1.25;
  oarGroup.add(blade);

  // Lay diagonally along starboard side: grip aft-inboard, blade forward along starboard gunwale
  oarGroup.position.set(0.50, 0.29, -0.08);
  oarGroup.rotation.set(Math.PI * 0.46, 0.08, 0.14);
  parent.add(oarGroup);

  // 3. Coiled wet hemp rope resting on bow foredeck
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0x5c4b34,
    roughness: 0.58,
    metalness: 0.02,
  });
  disposables.materials.push(ropeMat);

  const ropePts = [];
  const turns = 4.5;
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    const r = 0.045 + t * 0.125;
    const yOff = 0.014 + Math.sin(t * Math.PI) * 0.018;
    ropePts.push(new THREE.Vector3(Math.cos(ang) * r, yOff, Math.sin(ang) * r));
  }
  // Trailing tail toward bow stem
  ropePts.push(new THREE.Vector3(-0.08, 0.025, -0.22));
  ropePts.push(new THREE.Vector3(-0.14, 0.06, -0.36));

  const ropeCurve = new THREE.CatmullRomCurve3(ropePts);
  const ropeGeo = new THREE.TubeGeometry(ropeCurve, 72, 0.014, 6, false);
  disposables.geometries.push(ropeGeo);
  const ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
  ropeMesh.position.set(0.14, 0.265, -1.52);
  parent.add(ropeMesh);
}

// ============================================================================
// Main Export: createStormBoat()
// ============================================================================
export function createStormBoat() {
  const disposables = {
    geometries: [],
    materials: [],
    textures: [],
  };

  const group = new THREE.Group();
  group.name = 'StormWoodenRowboat';

  // 1. Procedural Wet Weathered Oak PBR Materials
  const { woodAlbedo, woodBump, woodRoughness } = createWeatheredOakTextures();
  disposables.textures.push(woodAlbedo, woodBump, woodRoughness);

  const hullWoodMat = new THREE.MeshStandardMaterial({
    map: woodAlbedo,
    bumpMap: woodBump,
    bumpScale: 0.024,
    roughnessMap: woodRoughness,
    roughness: 1.0, // modulated by woodRoughness (~0.24 - 0.38)
    metalness: 0.04,
  });
  const trimWoodMat = new THREE.MeshStandardMaterial({
    map: woodAlbedo,
    bumpMap: woodBump,
    bumpScale: 0.018,
    roughnessMap: woodRoughness,
    roughness: 0.92,
    color: 0xccb89e,
    metalness: 0.04,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x3a2a22,
    roughness: 0.52,
    metalness: 0.72,
  });
  disposables.materials.push(hullWoodMat, trimWoodMat, ironMat);

  // 2. Sculpted Double-Shell Clinker Hull
  const hullGeo = buildClinkerHullGeometry();
  disposables.geometries.push(hullGeo);
  const hullMesh = new THREE.Mesh(hullGeo, hullWoodMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  // Gunwale rub-rails & exterior keel/stem
  buildGunwaleAndKeelGeometry(trimWoodMat, group, disposables);

  // Interior curved ribs / frames
  const ribsGeo = buildInteriorRibsGeometry();
  disposables.geometries.push(ribsGeo);
  const ribsMesh = new THREE.Mesh(ribsGeo, trimWoodMat);
  ribsMesh.receiveShadow = true;
  group.add(ribsMesh);

  // Wooden floorboard slats (duckboards at y = -0.18 with narrow drainage gaps)
  const slatOffsetsX = [-0.26, -0.13, 0.0, 0.13, 0.26];
  for (const sx of slatOffsetsX) {
    const absX = Math.abs(sx);
    const zMin = -1.25 + absX * 1.45;
    const zMax = 1.68 - absX * 0.75;
    const len = zMax - zMin;
    if (len <= 0.3) continue;
    const slatGeo = new THREE.BoxGeometry(0.105, 0.022, len);
    disposables.geometries.push(slatGeo);
    const slat = new THREE.Mesh(slatGeo, trimWoodMat);
    slat.position.set(sx, -0.18, (zMin + zMax) * 0.5);
    slat.receiveShadow = true;
    group.add(slat);
  }

  // 3 Wooden Thwart Benches (bow foredeck/seat, midship rowing seat, stern seat)
  const bowBenchGeo = buildThwartGeometry(-1.92, -1.32, 0.26, 0.036);
  const midBenchGeo = buildThwartGeometry(-0.30, 0.02, 0.16, 0.042);
  const sternBenchGeo = buildThwartGeometry(1.36, 1.96, 0.20, 0.042);
  disposables.geometries.push(bowBenchGeo, midBenchGeo, sternBenchGeo);

  for (const geo of [bowBenchGeo, midBenchGeo, sternBenchGeo]) {
    const bench = new THREE.Mesh(geo, trimWoodMat);
    bench.castShadow = true;
    bench.receiveShadow = true;
    group.add(bench);
  }

  // Oarlocks, diagonal wooden oar, coiled wet hemp rope
  buildBoatProps(group, trimWoodMat, ironMat, disposables);

  // 3. Sloshing Interior Flood Water
  const interiorWater = createInteriorWater(disposables);
  group.add(interiorWater.mesh);

  // 4. Swinging Amber Bow Lantern
  const lantern = createBowLantern(trimWoodMat, ironMat, disposables);
  group.add(lantern.root);

  // 5. Sailor in Wet Yellow Rain Slicker
  const sailorRig = createSailor(disposables);
  group.add(sailorRig.sailor);

  // ============================================================================
  // 6. 4-Point Buoyancy, Sinking, Pendulum & Slosh Physics State (Zero-Alloc)
  // ============================================================================
  const phys = {
    initialized: false,
    y: 0,
    vy: 0,
    pitch: 0,
    vPitch: 0,
    roll: 0,
    vRoll: 0,
    yaw: 0,
    bowImpact: 0,
    prevBowY: 0,
    pendulumPitch: 0,
    pendulumVPitch: 0,
    pendulumRoll: 0,
    pendulumVRoll: 0,
    sloshPitch: 0,
    sloshRoll: 0,
    lanternIntensity: 5.5,
  };

  // Preallocated scratch vectors & quaternions (zero per-frame allocations)
  const _localCamPos = new THREE.Vector3(0.16, 1.08, 1.46);
  const _localCamLook = new THREE.Vector3(-0.04, 0.34, -3.40);
  const _localBow = new THREE.Vector3(0, 0.46, Z_BOW);
  const _localFlame = new THREE.Vector3(0, -0.195, 0);
  const _worldUp = new THREE.Vector3(0, 1, 0);
  const _boatUp = new THREE.Vector3();
  const _tmpQuat = new THREE.Quaternion();
  const _tmpBowWorld = new THREE.Vector3();

  function update(dt, elapsed, opts = {}) {
    const clampedDt = clamp(dt || 0.016, 0.001, 0.05);
    const sampleWaveHeight = opts.sampleWaveHeight;
    const stormIntensity = opts.stormIntensity !== undefined ? opts.stormIntensity : 1.0;
    const sinkProgress = clamp(opts.sinkProgress !== undefined ? opts.sinkProgress : 0.0, 0, 1);

    // Subtle organic yaw drift into/across the storm swells
    phys.yaw =
      Math.sin(elapsed * 0.23) * 0.14 * stormIntensity +
      Math.cos(elapsed * 0.11 + 0.7) * 0.08 * stormIntensity;

    const cosY = Math.cos(phys.yaw);
    const sinY = Math.sin(phys.yaw);
    const bx = group.position.x;
    const bz = group.position.z;

    // 4-point hull sampling in world XZ (bow, stern, port, starboard)
    const samplePt = (lx, lz) => {
      if (typeof sampleWaveHeight !== 'function') return 0;
      const wx = bx + lx * cosY + lz * sinY;
      const wz = bz - lx * sinY + lz * cosY;
      const h = sampleWaveHeight(wx, wz, elapsed, stormIntensity);
      return Number.isFinite(h) ? h : 0;
    };

    const hBow = samplePt(0, -1.95);
    const hStern = samplePt(0, 1.85);
    const hPort = samplePt(-0.72, 0);
    const hStarboard = samplePt(0.72, 0);

    // Weighted heave + sinking offset (-sinkProgress * 0.68)
    const avgWaveY = hBow * 0.27 + hStern * 0.27 + hPort * 0.23 + hStarboard * 0.23;
    const targetY = avgWaveY + 0.05 - sinkProgress * 0.68;

    // Right-handed Three.js pitch (+X: bow up when hBow > hStern) & roll (+Z: starboard up when hStarboard > hPort)
    const rawPitch = Math.atan2(hBow - hStern, 3.80);
    const rawRoll = Math.atan2(hStarboard - hPort, 1.44);

    // Progressive heavy port list (+roll tilts port down) & slight bow-down trim as water fills hull
    const listBias = sinkProgress * sinkProgress * 0.24;
    const trimBias = -sinkProgress * 0.08;

    const targetPitch = clamp(rawPitch * 0.92 + trimBias, -0.52, 0.52);
    const targetRoll = clamp(rawRoll * 0.95 + listBias, -0.58, 0.58);

    if (!phys.initialized) {
      phys.y = targetY;
      phys.pitch = targetPitch;
      phys.roll = targetRoll;
      phys.prevBowY = targetY + Math.sin(targetPitch) * 1.95;
      phys.initialized = true;
    } else {
      // Heavy wooden boat spring-damper inertia (gets slightly heavier/sluggish as it floods)
      const massFactor = 1.0 + sinkProgress * 0.45;
      const kHeave = 14.0 / massFactor;
      const dHeave = 4.6;
      const kPitch = 12.5 / massFactor;
      const dPitch = 4.0;
      const kRoll = 11.0 / massFactor;
      const dRoll = 3.5;

      phys.vy += (targetY - phys.y) * kHeave * clampedDt;
      phys.vy *= Math.exp(-dHeave * clampedDt);
      phys.y += phys.vy * clampedDt;

      phys.vPitch += (targetPitch - phys.pitch) * kPitch * clampedDt;
      phys.vPitch *= Math.exp(-dPitch * clampedDt);
      phys.pitch += phys.vPitch * clampedDt;

      phys.vRoll += (targetRoll - phys.roll) * kRoll * clampedDt;
      phys.vRoll *= Math.exp(-dRoll * clampedDt);
      phys.roll += phys.vRoll * clampedDt;
    }

    // Apply transform to boat root group
    group.position.y = phys.y;
    group.rotation.order = 'YXZ';
    group.rotation.set(phys.pitch, phys.yaw, phys.roll);
    group.updateMatrixWorld(true);

    // Bow slam impact detection (when bow plunges deep into a rising wave crest)
    _tmpBowWorld.copy(_localBow).applyMatrix4(group.matrixWorld);
    const bowVy = (_tmpBowWorld.y - phys.prevBowY) / clampedDt;
    phys.prevBowY = _tmpBowWorld.y;

    const bowSubmergence = hBow - (_tmpBowWorld.y - 0.35);
    if (bowSubmergence > 0.14 && bowVy < 0.8) {
      const plungeStrength = clamp((bowSubmergence - 0.14) * 1.35 + Math.max(0, -bowVy) * 0.28, 0, 1);
      const impact = clamp(plungeStrength * (0.65 + 0.35 * stormIntensity), 0, 1);
      if (impact > phys.bowImpact) {
        phys.bowImpact = impact;
      }
    }
    phys.bowImpact *= Math.exp(-clampedDt * 2.6);
    if (phys.bowImpact < 0.005) phys.bowImpact = 0;

    // Swinging amber bow lantern damped pendulum physics
    // Target equilibrium in boat-local frame is -boatPitch / -boatRoll (hanging toward world gravity)
    const pTargetX = -phys.pitch - phys.vPitch * 0.18 - phys.bowImpact * 0.28;
    const pTargetZ = -phys.roll - phys.vRoll * 0.18 + Math.sin(elapsed * 3.7) * 0.04 * stormIntensity;

    phys.pendulumVPitch += (pTargetX - phys.pendulumPitch) * 26.0 * clampedDt;
    phys.pendulumVPitch *= Math.exp(-2.6 * clampedDt);
    phys.pendulumPitch = clamp(phys.pendulumPitch + phys.pendulumVPitch * clampedDt, -0.78, 0.78);

    phys.pendulumVRoll += (pTargetZ - phys.pendulumRoll) * 26.0 * clampedDt;
    phys.pendulumVRoll *= Math.exp(-2.6 * clampedDt);
    phys.pendulumRoll = clamp(phys.pendulumRoll + phys.pendulumVRoll * clampedDt, -0.78, 0.78);

    lantern.pivot.rotation.set(phys.pendulumPitch, 0, phys.pendulumRoll);
    lantern.pivot.updateMatrixWorld(true);

    // Organic flickering oil flame & PointLight intensity
    const flicker =
      Math.sin(elapsed * 13.7) * 0.28 +
      Math.sin(elapsed * 29.3 + 1.1) * 0.18 +
      Math.cos(elapsed * 47.1) * 0.10 -
      phys.bowImpact * 0.65;
    phys.lanternIntensity = clamp(5.5 + flicker * (0.75 + 0.45 * stormIntensity), 3.6, 6.8);
    lantern.light.intensity = phys.lanternIntensity;
    lantern.glassMat.emissiveIntensity = 1.15 + (phys.lanternIntensity - 3.6) * 0.22;

    const flameScale = 0.88 + (phys.lanternIntensity - 4.0) * 0.09;
    lantern.flame.scale.set(0.75 * flameScale, 1.55 * flameScale, 0.75 * flameScale);
    lantern.halo.scale.setScalar(0.85 + (phys.lanternIntensity - 4.0) * 0.10);

    // Sloshing interior flood water lags slightly behind boat pitch/roll
    const sloshLerp = 1.0 - Math.exp(-clampedDt * 4.5);
    phys.sloshPitch += (-phys.pitch - phys.vPitch * 0.22 - phys.sloshPitch) * sloshLerp;
    phys.sloshRoll += (-phys.roll - phys.vRoll * 0.22 - phys.sloshRoll) * sloshLerp;
    interiorWater.updateWater(elapsed, sinkProgress, phys.sloshPitch, phys.sloshRoll, stormIntensity);

    // Sailor braces & counter-sways against the boat's violent roll & bow slams
    const braceRoll = clamp(-phys.roll * 0.42 + Math.sin(elapsed * 1.9) * 0.025, -0.26, 0.26);
    const bracePitch = clamp(-0.22 - phys.pitch * 0.28 - phys.bowImpact * 0.16, -0.48, 0.05);
    sailorRig.torsoPivot.rotation.set(bracePitch, -0.16, 0.06 + braceRoll);
    sailorRig.headGroup.rotation.set(0.10 + phys.bowImpact * 0.18, Math.sin(elapsed * 0.85) * 0.09, -braceRoll * 0.4);
  }

  function getFirstPersonPose(outPos, outLook, outUp) {
    // Camera seated near stern slightly right so sailor's yellow slicker sits in lower-left foreground
    outPos.copy(_localCamPos).applyMatrix4(group.matrixWorld);
    outLook.copy(_localCamLook).applyMatrix4(group.matrixWorld);

    // Partially stabilized up vector (~55% world-up + 45% boat-up) for thrilling non-nauseating turbulence
    group.getWorldQuaternion(_tmpQuat);
    _boatUp.copy(_worldUp).applyQuaternion(_tmpQuat);
    outUp.set(
      _worldUp.x * 0.55 + _boatUp.x * 0.45,
      _worldUp.y * 0.55 + _boatUp.y * 0.45,
      _worldUp.z * 0.55 + _boatUp.z * 0.45
    ).normalize();
  }

  function getBowPosition(outVec) {
    return outVec.copy(_localBow).applyMatrix4(group.matrixWorld);
  }

  function getLanternPosition(outVec) {
    return outVec.copy(_localFlame).applyMatrix4(lantern.pivot.matrixWorld);
  }

  function getLanternIntensity() {
    return phys.lanternIntensity;
  }

  function getBowImpact() {
    return phys.bowImpact;
  }

  function dispose() {
    for (const geo of disposables.geometries) {
      geo.dispose();
    }
    for (const mat of disposables.materials) {
      mat.dispose();
    }
    for (const tex of disposables.textures) {
      tex.dispose();
    }
    disposables.geometries.length = 0;
    disposables.materials.length = 0;
    disposables.textures.length = 0;
  }

  return {
    group,
    update,
    getFirstPersonPose,
    getBowPosition,
    getLanternPosition,
    getLanternIntensity,
    getBowImpact,
    dispose,
  };
}
