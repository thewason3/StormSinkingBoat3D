import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { createStormOcean, sampleWaveHeight } from './ocean.js';
import { createStormBoat } from './boat.js';
import { createStormWeather } from './weather.js';
import { createStormAudio } from './audio.js';
import { createCameraControls } from './controls.js';
import { createUI } from './ui.js';

/**
 * StormSinkingBoat3D — Main entry point.
 * Orchestrates the 6-wave Gerstner storm ocean, 4-point buoyancy sinking rowboat,
 * swinging amber bow lantern, sailor in yellow rain slicker, branching 3D lightning,
 * rain & bow spray, procedural Web Audio storm soundscape, and cinema HUD.
 */
function initApp() {
  const container = document.getElementById('canvas-container');
  if (!container) {
    throw new Error('Missing #canvas-container element');
  }

  // --- Renderer ---
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    stencil: false,
  });
  let quality = 'high'; // 'high' | 'performance'
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = false;
  container.appendChild(renderer.domElement);

  // --- Scene & Camera ---
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x071018);
  scene.fog = new THREE.FogExp2(0x09131c, 0.0115);

  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.12,
    380
  );

  // --- Subtle Selective Bloom for Lantern, Lightning & Specular Glint ---
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.26, // crisp selective cinema bloom
    0.35,
    0.92  // only lantern flame, lightning bolts & brightest highlights bloom
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  // --- Core Systems ---
  const ocean = createStormOcean();
  scene.add(ocean.mesh);

  const boat = createStormBoat();
  scene.add(boat.group);

  const weather = createStormWeather();
  scene.add(weather.group);

  const audio = createStormAudio();
  const controls = createCameraControls(camera, renderer.domElement);

  // --- Simulation State ---
  let stormIntensity = 1.0; // 0.4 .. 1.35
  let sinkProgress = 0.14;  // 0 .. 1 (starts slightly flooded for immediate atmosphere)
  let paused = false;
  let elapsed = 0;

  // Scratch vectors (zero per-frame allocations)
  const tmpBowPos = new THREE.Vector3();
  const tmpLanternPos = new THREE.Vector3();
  const tmpLightningDir = new THREE.Vector3(0.3, 0.7, -0.6).normalize();

  function applyQuality(nextQuality) {
    quality = nextQuality;
    const dpr = quality === 'high'
      ? Math.min(window.devicePixelRatio || 1, 2)
      : Math.min(window.devicePixelRatio || 1, 1.25);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
    ui.setQuality(quality);
  }

  function bailWater() {
    sinkProgress = Math.max(0.02, sinkProgress - 0.16);
    ui.setSinkProgress(sinkProgress);
  }

  function resetSinking() {
    sinkProgress = 0.08;
    controls.resetView();
    ui.setSinkProgress(sinkProgress);
  }

  // --- UI ---
  const ui = createUI({
    onToggleCamera: () => {
      controls.toggleMode();
      ui.setCameraMode(controls.getMode());
    },
    onBailWater: () => bailWater(),
    onTriggerLightning: () => {
      weather.triggerLightning();
      audio.triggerThunder(1.0);
    },
    onToggleAudio: () => {
      const enabled = audio.toggle();
      ui.setAudioEnabled(enabled);
    },
    onToggleQuality: () => {
      applyQuality(quality === 'high' ? 'performance' : 'high');
    },
    onTogglePause: () => {
      paused = !paused;
      ui.setPaused(paused);
    },
    onResetSink: () => resetSinking(),
    onStormChange: (val) => {
      stormIntensity = val;
      ui.setStormIntensity(stormIntensity);
    },
  });

  ui.setCameraMode(controls.getMode());
  ui.setSinkProgress(sinkProgress);
  ui.setAudioEnabled(audio.isEnabled());
  ui.setQuality(quality);
  ui.setPaused(paused);
  ui.setStormIntensity(stormIntensity);

  // --- Global Keyboard Shortcuts ---
  function onKeyDown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      return;
    }
    if (e.repeat) return;

    const key = e.key.toLowerCase();
    if (key === 'c') {
      controls.toggleMode();
      ui.setCameraMode(controls.getMode());
    } else if (key === 'b') {
      bailWater();
    } else if (key === 'l') {
      weather.triggerLightning();
      audio.triggerThunder(1.0);
    } else if (key === 'm') {
      const enabled = audio.toggle();
      ui.setAudioEnabled(enabled);
    } else if (key === 'h') {
      ui.toggleCinemaMode();
    } else if (key === 'p') {
      paused = !paused;
      ui.setPaused(paused);
    } else if (key === 'r') {
      resetSinking();
    } else if (key === 'q') {
      applyQuality(quality === 'high' ? 'performance' : 'high');
    }
  }
  window.addEventListener('keydown', onKeyDown);

  // --- Resize ---
  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const dpr = quality === 'high'
      ? Math.min(window.devicePixelRatio || 1, 2)
      : Math.min(window.devicePixelRatio || 1, 1.25);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    composer.setSize(w, h);
  }
  window.addEventListener('resize', onResize);

  // --- Main Loop ---
  let lastTime = performance.now();
  let animId = 0;
  let fpsFrames = 0;
  let fpsAccum = 0;
  let statsTimer = 0;

  // Trigger a dramatic introductory lightning flash shortly after load
  let introStrikeDone = false;

  const oceanState = {
    stormIntensity,
    lightningFlash: 0,
    lightningDir: tmpLightningDir,
    lanternPos: tmpLanternPos,
    lanternIntensity: 5.0,
  };

  const weatherState = {
    stormIntensity,
    cameraPos: camera.position,
    bowPos: tmpBowPos,
    lanternPos: tmpLanternPos,
    bowImpact: 0,
    onThunder: (intensity) => audio.triggerThunder(intensity),
  };

  const boatInput = {
    sampleWaveHeight,
    stormIntensity,
    sinkProgress,
  };

  function animate(now) {
    animId = requestAnimationFrame(animate);

    const rawDt = (now - lastTime) * 0.001;
    lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    if (!paused) {
      elapsed += dt;

      // Progressive flooding accelerated by storm intensity and bow wave impacts
      const impactRate = boat.getBowImpact() * 0.018;
      const baseLeak = 0.0085 * stormIntensity;
      sinkProgress = Math.min(0.98, sinkProgress + (baseLeak + impactRate) * dt);

      if (!introStrikeDone && elapsed > 1.4) {
        introStrikeDone = true;
        weather.triggerLightning();
      }
    }

    // 1. Update Boat (4-point Gerstner buoyancy + sinking + swinging lantern)
    boatInput.stormIntensity = stormIntensity;
    boatInput.sinkProgress = sinkProgress;
    boat.update(paused ? 0 : dt, elapsed, boatInput);

    boat.getBowPosition(tmpBowPos);
    boat.getLanternPosition(tmpLanternPos);

    // 2. Update Camera (1st-person seated in pitching boat or 3rd-person storm orbit)
    controls.update(dt, elapsed, boat);

    // 3. Update Weather (storm sky, branching lightning, rain streaks, bow spray)
    weatherState.stormIntensity = stormIntensity;
    weatherState.bowImpact = boat.getBowImpact();
    weather.update(paused ? 0 : dt, elapsed, weatherState);

    const lightningFlash = weather.getLightningFlash();
    weather.getLightningDir(tmpLightningDir);

    // 4. Update Gerstner Storm Ocean (reflects lantern + lightning flash!)
    oceanState.stormIntensity = stormIntensity;
    oceanState.lightningFlash = lightningFlash;
    oceanState.lanternIntensity = boat.getLanternIntensity();
    ocean.update(paused ? 0 : dt, elapsed, oceanState);

    // 5. Update procedural storm audio
    audio.update(stormIntensity);

    // 6. Render
    if (quality === 'high') {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }

    // 7. HUD & Telemetry (4x/sec)
    fpsFrames++;
    fpsAccum += rawDt;
    statsTimer += rawDt;
    if (statsTimer >= 0.25) {
      const avgFrameSec = fpsAccum / Math.max(fpsFrames, 1);
      const fps = avgFrameSec > 0 ? Math.round(1 / avgFrameSec) : 60;
      const frameMs = avgFrameSec * 1000;
      const info = renderer.info.render;
      ui.setSinkProgress(sinkProgress);
      ui.updateStats(fps, frameMs, info.calls, info.triangles);
      fpsFrames = 0;
      fpsAccum = 0;
      statsTimer = 0;
    }
  }

  animId = requestAnimationFrame(animate);

  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(animId);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', onResize);
    controls.dispose();
    ui.dispose();
    audio.dispose();
    weather.dispose();
    boat.dispose();
    ocean.dispose();
    composer.dispose();
    renderer.dispose();
  });
}

initApp();
