const STYLE_ID = 'storm-hud-styles';

const HUD_CSS = `
#ui-root {
  position: fixed;
  inset: 0;
  z-index: 20;
  pointer-events: none;
  user-select: none;
  -webkit-user-select: none;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  color: #e6eef5;
}

#ui-root * {
  box-sizing: border-box;
}

.storm-hud-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transition: opacity 0.32s ease, transform 0.32s ease;
}

#ui-root.cinema-mode .storm-hud-layer {
  opacity: 0;
  transform: translateY(-6px);
  pointer-events: none;
}

#ui-root.cinema-mode .storm-hud-layer * {
  pointer-events: none !important;
}

.storm-glass {
  pointer-events: auto;
  background: rgba(8, 15, 24, 0.64);
  backdrop-filter: blur(14px) saturate(135%);
  -webkit-backdrop-filter: blur(14px) saturate(135%);
  border: 1px solid rgba(164, 198, 226, 0.16);
  box-shadow:
    0 10px 30px rgba(0, 0, 0, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.06);
}

/* Top-left panel */
.storm-top-left {
  position: absolute;
  top: 16px;
  left: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: min(320px, calc(100vw - 32px));
}

.storm-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.storm-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  color: #dcebf7;
}

.storm-badge-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #ff9f38;
  box-shadow: 0 0 10px rgba(255, 159, 56, 0.9);
  flex-shrink: 0;
}

.storm-help-btn {
  width: 30px;
  height: 30px;
  border-radius: 999px;
  border: 1px solid rgba(164, 198, 226, 0.18);
  background: rgba(8, 15, 24, 0.64);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  color: #cfe0ee;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease, transform 0.12s ease;
}

.storm-help-btn:hover,
.storm-help-btn.active {
  background: rgba(28, 48, 68, 0.85);
  border-color: rgba(164, 210, 245, 0.42);
  color: #ffffff;
}

.storm-help-btn:active {
  transform: scale(0.95);
}

/* Flooding / Sinking card */
.storm-sink-card {
  padding: 10px 13px;
  border-radius: 13px;
  min-width: 240px;
}

.storm-sink-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 7px;
  font-size: 12px;
}

.storm-sink-label {
  color: #b7ccde;
  font-weight: 500;
}

.storm-sink-value {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: #eaf4fc;
}

.storm-sink-status {
  display: none;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #ff6b6b;
  text-transform: uppercase;
  animation: stormPulse 0.9s ease-in-out infinite;
}

.storm-sink-card.critical .storm-sink-status {
  display: inline-block;
}

.storm-sink-card.warning {
  border-color: rgba(245, 158, 11, 0.42);
}

.storm-sink-card.critical {
  border-color: rgba(239, 68, 68, 0.58);
  box-shadow:
    0 10px 30px rgba(0, 0, 0, 0.5),
    0 0 18px rgba(239, 68, 68, 0.2);
}

.storm-progress-track {
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
}

.storm-progress-fill {
  height: 100%;
  width: 0%;
  border-radius: 999px;
  background: linear-gradient(90deg, #2294c7, #5ad2f4);
  transition: width 0.16s ease-out, background 0.25s ease;
}

.storm-sink-card.warning .storm-progress-fill {
  background: linear-gradient(90deg, #d97706, #fbbf24);
}

.storm-sink-card.critical .storm-progress-fill {
  background: linear-gradient(90deg, #dc2626, #ff6b57);
}

/* Help popover */
.storm-help-popover {
  display: none;
  padding: 12px 14px;
  border-radius: 13px;
  width: 280px;
  font-size: 12px;
}

.storm-help-popover.open {
  display: block;
}

.storm-help-title {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #9bb8d0;
  margin-bottom: 8px;
}

.storm-help-list {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 10px;
  align-items: center;
}

.storm-kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  padding: 2px 6px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.16);
  font-size: 11px;
  font-weight: 700;
  color: #f0f7fd;
  text-align: center;
}

.storm-help-desc {
  color: #c5d7e6;
  line-height: 1.25;
}

/* Top-right toolbar */
.storm-top-right {
  position: absolute;
  top: 16px;
  right: 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  max-width: calc(100vw - 360px);
}

.storm-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  pointer-events: none;
}

.storm-btn {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 11px;
  border-radius: 10px;
  border: 1px solid rgba(164, 198, 226, 0.16);
  background: rgba(8, 15, 24, 0.64);
  backdrop-filter: blur(14px) saturate(135%);
  -webkit-backdrop-filter: blur(14px) saturate(135%);
  color: #e2eef7;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.32);
  transition: background 0.16s ease, border-color 0.16s ease, transform 0.1s ease, color 0.16s ease;
}

.storm-btn:hover {
  background: rgba(22, 40, 58, 0.82);
  border-color: rgba(164, 210, 245, 0.36);
  color: #ffffff;
}

.storm-btn:active {
  transform: scale(0.96);
}

.storm-btn.active {
  background: rgba(34, 96, 138, 0.72);
  border-color: rgba(114, 198, 246, 0.52);
  color: #ffffff;
}

.storm-btn.amber:hover {
  background: rgba(120, 68, 16, 0.72);
  border-color: rgba(255, 178, 72, 0.5);
}

.storm-btn.flash-hit {
  background: rgba(176, 212, 255, 0.35);
  border-color: rgba(215, 236, 255, 0.75);
}

.storm-key-hint {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.1);
  color: #a9c3d8;
}

/* Stats card */
.storm-stats-card {
  display: none;
  padding: 9px 12px;
  border-radius: 12px;
  min-width: 184px;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.storm-stats-card.open {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 5px 14px;
}

.storm-stat-k {
  color: #93b0c7;
}

.storm-stat-v {
  color: #eef6fd;
  font-weight: 700;
  text-align: right;
}

/* Bottom center bar */
.storm-bottom-bar {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 14px;
  border-radius: 16px;
  max-width: calc(100vw - 28px);
}

.storm-slider-group {
  display: flex;
  align-items: center;
  gap: 10px;
}

.storm-slider-label {
  font-size: 12px;
  font-weight: 600;
  color: #c5d9ea;
  white-space: nowrap;
}

.storm-slider {
  -webkit-appearance: none;
  appearance: none;
  width: 148px;
  height: 5px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  outline: none;
  cursor: pointer;
}

.storm-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: #e8f4ff;
  border: 2px solid #38bdf8;
  box-shadow: 0 0 10px rgba(56, 189, 248, 0.65);
  cursor: pointer;
  transition: transform 0.12s ease;
}

.storm-slider::-webkit-slider-thumb:hover {
  transform: scale(1.14);
}

.storm-slider::-moz-range-thumb {
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: #e8f4ff;
  border: 2px solid #38bdf8;
  box-shadow: 0 0 10px rgba(56, 189, 248, 0.65);
  cursor: pointer;
}

.storm-slider-val {
  min-width: 42px;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: #eef6fd;
  text-align: right;
}

.storm-divider {
  width: 1px;
  height: 22px;
  background: rgba(164, 198, 226, 0.18);
}

.storm-bottom-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.storm-bottom-btn {
  padding: 6px 10px;
  border-radius: 9px;
  border: 1px solid rgba(164, 198, 226, 0.16);
  background: rgba(255, 255, 255, 0.06);
  color: #e4f0fa;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  transition: background 0.16s ease, border-color 0.16s ease, transform 0.1s ease;
}

.storm-bottom-btn:hover {
  background: rgba(42, 72, 102, 0.62);
  border-color: rgba(164, 210, 245, 0.36);
}

.storm-bottom-btn:active {
  transform: scale(0.96);
}

.storm-bottom-btn.active {
  background: rgba(196, 122, 24, 0.58);
  border-color: rgba(255, 190, 92, 0.55);
}

/* Cinema mode restore pill */
.storm-cinema-restore {
  position: absolute;
  top: 14px;
  right: 14px;
  pointer-events: none;
  opacity: 0;
  transform: translateY(-6px);
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgba(164, 198, 226, 0.22);
  background: rgba(8, 15, 24, 0.5);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: rgba(226, 238, 247, 0.85);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.28s ease, transform 0.28s ease, background 0.16s ease;
}

#ui-root.cinema-mode .storm-cinema-restore {
  pointer-events: auto;
  opacity: 0.72;
  transform: translateY(0);
}

#ui-root.cinema-mode .storm-cinema-restore:hover {
  opacity: 1;
  background: rgba(18, 32, 48, 0.82);
}

@keyframes stormPulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}

@media (max-width: 860px) {
  .storm-top-right {
    max-width: calc(100vw - 32px);
    top: auto;
    bottom: 80px;
    right: 16px;
  }
  .storm-slider {
    width: 105px;
  }
  .storm-bottom-bar {
    gap: 8px;
    padding: 8px 10px;
  }
}
`;

function isolatePointerEvents(el) {
  const stop = (e) => {
    e.stopPropagation();
  };
  el.addEventListener('pointerdown', stop);
  el.addEventListener('mousedown', stop);
  el.addEventListener('touchstart', stop, { passive: true });
  el.addEventListener('wheel', stop, { passive: true });
  el.addEventListener('dblclick', stop);
}

/**
 * Dark-glass Spanish cinema HUD for StormSinkingBoat3D.
 */
export function createUI(callbacks = {}) {
  // Inject stylesheet once
  let styleEl = document.getElementById(STYLE_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = HUD_CSS;
    document.head.appendChild(styleEl);
  }

  // Mount root container
  let root = document.getElementById('ui-root');
  if (root) {
    root.innerHTML = '';
    root.className = '';
  } else {
    root = document.createElement('div');
    root.id = 'ui-root';
    document.body.appendChild(root);
  }

  let cinemaMode = false;
  let helpOpen = false;
  let statsOpen = false;

  // Main HUD layer (fades out in Cinema Mode)
  const hudLayer = document.createElement('div');
  hudLayer.className = 'storm-hud-layer';
  root.appendChild(hudLayer);

  // ==================== TOP-LEFT ====================
  const topLeft = document.createElement('div');
  topLeft.className = 'storm-top-left';
  hudLayer.appendChild(topLeft);

  const titleRow = document.createElement('div');
  titleRow.className = 'storm-title-row';
  topLeft.appendChild(titleRow);

  const badge = document.createElement('div');
  badge.className = 'storm-badge storm-glass';
  badge.innerHTML = `<span class="storm-badge-dot"></span><span>TORMENTA EN ALTA MAR</span>`;
  isolatePointerEvents(badge);
  titleRow.appendChild(badge);

  const helpBtn = document.createElement('button');
  helpBtn.type = 'button';
  helpBtn.className = 'storm-help-btn';
  helpBtn.title = 'Controles y atajos';
  helpBtn.setAttribute('aria-label', 'Controles y atajos');
  helpBtn.textContent = '?';
  isolatePointerEvents(helpBtn);
  titleRow.appendChild(helpBtn);

  // Flooding / Sinking progress card
  const sinkCard = document.createElement('div');
  sinkCard.className = 'storm-sink-card storm-glass';
  sinkCard.innerHTML = `
    <div class="storm-sink-header">
      <span class="storm-sink-label">Agua en casco: <strong class="storm-sink-value">0%</strong></span>
      <span class="storm-sink-status">¡HUNDIMIENTO!</span>
    </div>
    <div class="storm-progress-track">
      <div class="storm-progress-fill"></div>
    </div>
  `;
  isolatePointerEvents(sinkCard);
  topLeft.appendChild(sinkCard);

  const sinkValueEl = sinkCard.querySelector('.storm-sink-value');
  const sinkFillEl = sinkCard.querySelector('.storm-progress-fill');

  // Help popover
  const helpPopover = document.createElement('div');
  helpPopover.className = 'storm-help-popover storm-glass';
  helpPopover.innerHTML = `
    <div class="storm-help-title">Controles</div>
    <div class="storm-help-list">
      <span class="storm-kbd">C</span><span class="storm-help-desc">Cambiar cámara (1ª Persona / Libre)</span>
      <span class="storm-kbd">B</span><span class="storm-help-desc">Achicar agua del casco</span>
      <span class="storm-kbd">L</span><span class="storm-help-desc">Invocar rayo y trueno</span>
      <span class="storm-kbd">M</span><span class="storm-help-desc">Activar o silenciar audio</span>
      <span class="storm-kbd">H</span><span class="storm-help-desc">Alternar Modo Cine</span>
      <span class="storm-kbd">P</span><span class="storm-help-desc">Pausar o reanudar</span>
      <span class="storm-kbd">R</span><span class="storm-help-desc">Reiniciar hundimiento / vista</span>
      <span class="storm-kbd">Arrastrar</span><span class="storm-help-desc">Mirar alrededor (doble clic centra)</span>
    </div>
  `;
  isolatePointerEvents(helpPopover);
  topLeft.appendChild(helpPopover);

  helpBtn.addEventListener('click', () => {
    helpOpen = !helpOpen;
    helpPopover.classList.toggle('open', helpOpen);
    helpBtn.classList.toggle('active', helpOpen);
  });

  // ==================== TOP-RIGHT ====================
  const topRight = document.createElement('div');
  topRight.className = 'storm-top-right';
  hudLayer.appendChild(topRight);

  const toolbar = document.createElement('div');
  toolbar.className = 'storm-toolbar';
  topRight.appendChild(toolbar);

  function makeToolbarButton(labelHtml, keyHint, extraClass, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `storm-btn${extraClass ? ' ' + extraClass : ''}`;
    btn.innerHTML = keyHint
      ? `<span class="storm-btn-label">${labelHtml}</span><span class="storm-key-hint">${keyHint}</span>`
      : `<span class="storm-btn-label">${labelHtml}</span>`;
    isolatePointerEvents(btn);
    btn.addEventListener('click', onClick);
    toolbar.appendChild(btn);
    return btn;
  }

  const cameraBtn = makeToolbarButton('1ª Persona', 'C', 'active', () => {
    callbacks.onToggleCamera?.();
  });

  const bailBtn = makeToolbarButton('Achicar', 'B', 'amber', () => {
    bailBtn.classList.add('flash-hit');
    window.setTimeout(() => bailBtn.classList.remove('flash-hit'), 160);
    callbacks.onBailWater?.();
  });

  const lightningBtn = makeToolbarButton('Rayo', 'L', '', () => {
    lightningBtn.classList.add('flash-hit');
    window.setTimeout(() => lightningBtn.classList.remove('flash-hit'), 180);
    callbacks.onTriggerLightning?.();
  });

  const audioBtn = makeToolbarButton('🔇 Audio', 'M', '', () => {
    callbacks.onToggleAudio?.();
  });

  const qualityBtn = makeToolbarButton('Alta', '', '', () => {
    callbacks.onToggleQuality?.();
  });

  const cinemaBtn = makeToolbarButton('Modo Cine', 'H', '', () => {
    toggleCinemaMode();
  });

  const statsBtn = makeToolbarButton('FPS', '', '', () => {
    statsOpen = !statsOpen;
    statsCard.classList.toggle('open', statsOpen);
    statsBtn.classList.toggle('active', statsOpen);
  });

  // Stats card
  const statsCard = document.createElement('div');
  statsCard.className = 'storm-stats-card storm-glass';
  statsCard.innerHTML = `
    <span class="storm-stat-k">FPS</span><span class="storm-stat-v" data-stat="fps">--</span>
    <span class="storm-stat-k">Frame ms</span><span class="storm-stat-v" data-stat="ms">-- ms</span>
    <span class="storm-stat-k">Draw Calls</span><span class="storm-stat-v" data-stat="calls">--</span>
    <span class="storm-stat-k">Triangles</span><span class="storm-stat-v" data-stat="tris">--</span>
  `;
  isolatePointerEvents(statsCard);
  topRight.appendChild(statsCard);

  const statFpsEl = statsCard.querySelector('[data-stat="fps"]');
  const statMsEl = statsCard.querySelector('[data-stat="ms"]');
  const statCallsEl = statsCard.querySelector('[data-stat="calls"]');
  const statTrisEl = statsCard.querySelector('[data-stat="tris"]');

  // ==================== BOTTOM CENTER ====================
  const bottomBar = document.createElement('div');
  bottomBar.className = 'storm-bottom-bar storm-glass';
  isolatePointerEvents(bottomBar);
  hudLayer.appendChild(bottomBar);

  const sliderGroup = document.createElement('div');
  sliderGroup.className = 'storm-slider-group';
  bottomBar.appendChild(sliderGroup);

  const sliderLabel = document.createElement('label');
  sliderLabel.className = 'storm-slider-label';
  sliderLabel.htmlFor = 'storm-intensity-slider';
  sliderLabel.textContent = 'Intensidad de Tormenta';
  sliderGroup.appendChild(sliderLabel);

  const stormSlider = document.createElement('input');
  stormSlider.id = 'storm-intensity-slider';
  stormSlider.className = 'storm-slider';
  stormSlider.type = 'range';
  stormSlider.min = '0.4';
  stormSlider.max = '1.35';
  stormSlider.step = '0.01';
  stormSlider.value = '1.0';
  sliderGroup.appendChild(stormSlider);

  const stormValEl = document.createElement('span');
  stormValEl.className = 'storm-slider-val';
  stormValEl.textContent = '100%';
  sliderGroup.appendChild(stormValEl);

  stormSlider.addEventListener('input', () => {
    const v = parseFloat(stormSlider.value);
    stormValEl.textContent = `${Math.round(v * 100)}%`;
    callbacks.onStormChange?.(v);
  });

  const divider = document.createElement('div');
  divider.className = 'storm-divider';
  bottomBar.appendChild(divider);

  const bottomActions = document.createElement('div');
  bottomActions.className = 'storm-bottom-actions';
  bottomBar.appendChild(bottomActions);

  const pauseBtn = document.createElement('button');
  pauseBtn.type = 'button';
  pauseBtn.className = 'storm-bottom-btn';
  pauseBtn.innerHTML = `<span class="storm-btn-label">Pausar</span><span class="storm-key-hint">P</span>`;
  pauseBtn.addEventListener('click', () => {
    callbacks.onTogglePause?.();
  });
  bottomActions.appendChild(pauseBtn);

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'storm-bottom-btn';
  resetBtn.innerHTML = `<span class="storm-btn-label">Reiniciar</span><span class="storm-key-hint">R</span>`;
  resetBtn.addEventListener('click', () => {
    callbacks.onResetSink?.();
  });
  bottomActions.appendChild(resetBtn);

  // ==================== CINEMA RESTORE PILL ====================
  const cinemaRestoreBtn = document.createElement('button');
  cinemaRestoreBtn.type = 'button';
  cinemaRestoreBtn.className = 'storm-cinema-restore';
  cinemaRestoreBtn.textContent = 'Mostrar HUD (H)';
  isolatePointerEvents(cinemaRestoreBtn);
  cinemaRestoreBtn.addEventListener('click', () => {
    if (cinemaMode) toggleCinemaMode();
  });
  root.appendChild(cinemaRestoreBtn);

  // Close help popover on outside click
  function onDocumentPointerDown(e) {
    if (!helpOpen) return;
    if (!helpPopover.contains(e.target) && !helpBtn.contains(e.target)) {
      helpOpen = false;
      helpPopover.classList.remove('open');
      helpBtn.classList.remove('active');
    }
  }
  document.addEventListener('pointerdown', onDocumentPointerDown);

  // ==================== PUBLIC API ====================
  function setCameraMode(mode) {
    const isFP = mode !== 'orbit';
    const labelEl = cameraBtn.querySelector('.storm-btn-label');
    if (labelEl) {
      labelEl.textContent = isFP ? '1ª Persona' : 'Cámara Libre';
    }
    cameraBtn.classList.toggle('active', isFP);
  }

  function setSinkProgress(p) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(p) ? p : 0));
    const pct = Math.round(clamped * 100);
    sinkValueEl.textContent = `${pct}%`;
    sinkFillEl.style.width = `${(clamped * 100).toFixed(1)}%`;

    const isCritical = clamped >= 0.85;
    const isWarning = clamped >= 0.65 && !isCritical;
    sinkCard.classList.toggle('warning', isWarning);
    sinkCard.classList.toggle('critical', isCritical);
  }

  function setAudioEnabled(enabled) {
    const on = Boolean(enabled);
    const labelEl = audioBtn.querySelector('.storm-btn-label');
    if (labelEl) {
      labelEl.textContent = on ? '🔊 Audio' : '🔇 Audio';
    }
    audioBtn.classList.toggle('active', on);
  }

  function setQuality(quality) {
    const q = String(quality || 'high').toLowerCase();
    const isHigh = q === 'high' || q === 'alta';
    const labelEl = qualityBtn.querySelector('.storm-btn-label');
    if (labelEl) {
      labelEl.textContent = isHigh ? 'Alta' : 'Rendimiento';
    }
    qualityBtn.classList.toggle('active', !isHigh);
  }

  function setPaused(paused) {
    const isPaused = Boolean(paused);
    const labelEl = pauseBtn.querySelector('.storm-btn-label');
    if (labelEl) {
      labelEl.textContent = isPaused ? 'Reanudar' : 'Pausar';
    }
    pauseBtn.classList.toggle('active', isPaused);
  }

  function setStormIntensity(v) {
    const clamped = Math.max(0.4, Math.min(1.35, Number.isFinite(v) ? v : 1.0));
    stormSlider.value = clamped.toFixed(2);
    stormValEl.textContent = `${Math.round(clamped * 100)}%`;
  }

  function toggleCinemaMode() {
    cinemaMode = !cinemaMode;
    root.classList.toggle('cinema-mode', cinemaMode);
    cinemaBtn.classList.toggle('active', cinemaMode);
    if (cinemaMode && helpOpen) {
      helpOpen = false;
      helpPopover.classList.remove('open');
      helpBtn.classList.remove('active');
    }
    return cinemaMode;
  }

  function updateStats(fps, frameMs, drawCalls, triangles) {
    if (!statsOpen) return;
    statFpsEl.textContent = Number.isFinite(fps) ? `${Math.round(fps)}` : '--';
    statMsEl.textContent = Number.isFinite(frameMs)
      ? `${Number(frameMs).toFixed(1)} ms`
      : '-- ms';
    statCallsEl.textContent = Number.isFinite(drawCalls) ? `${Math.round(drawCalls)}` : '--';
    statTrisEl.textContent = Number.isFinite(triangles)
      ? Math.round(triangles).toLocaleString('es-ES')
      : '--';
  }

  function dispose() {
    document.removeEventListener('pointerdown', onDocumentPointerDown);
    if (root && root.parentNode) {
      root.parentNode.removeChild(root);
    }
    const existingStyle = document.getElementById(STYLE_ID);
    if (existingStyle && existingStyle.parentNode) {
      existingStyle.parentNode.removeChild(existingStyle);
    }
  }

  return {
    setCameraMode,
    setSinkProgress,
    setAudioEnabled,
    setQuality,
    setPaused,
    setStormIntensity,
    toggleCinemaMode,
    updateStats,
    dispose,
  };
}
