import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const DEG2RAD = Math.PI / 180;
const MAX_YAW = 70 * DEG2RAD;
const MAX_PITCH = 38 * DEG2RAD;
const LOOK_SENSITIVITY = 0.0042;
const LOOK_SPRING_LAMBDA = 11.5;
const POSE_POS_LAMBDA = 15.0;
const POSE_LOOK_LAMBDA = 13.5;
const POSE_UP_LAMBDA = 10.5;
const ORBIT_TARGET_LAMBDA = 9.0;

// Default 3/4 storm-drone offset relative to the boat in orbit mode
const DEFAULT_ORBIT_OFFSET = new THREE.Vector3(6.4, 4.1, 8.2);
const ORBIT_TARGET_Y_OFFSET = 0.42;

/**
 * Dual-mode camera controller for StormSinkingBoat3D:
 * - 'first-person' (default): Seated inside the sinking wooden boat following
 *   boat.getFirstPersonPose() with organic micro-damping and smooth drag free-look.
 * - 'orbit': Free 3rd-person storm drone orbiting dynamically around the boat.
 */
export function createCameraControls(camera, domElement) {
  let mode = 'first-person';

  // Free-look angular state (radians)
  let targetYaw = 0;
  let targetPitch = 0;
  let currentYaw = 0;
  let currentPitch = 0;

  // Pointer drag state for first-person free-look
  let isDragging = false;
  let activePointerId = -1;
  let lastPointerX = 0;
  let lastPointerY = 0;

  // Initialization flags
  let fpInitialized = false;
  let orbitInitialized = false;
  let needsOrbitReset = false;

  // Preallocated scratch vectors & quaternions (zero per-frame allocations)
  const _rawPos = new THREE.Vector3();
  const _rawLook = new THREE.Vector3();
  const _rawUp = new THREE.Vector3();

  const _smoothedPos = new THREE.Vector3();
  const _smoothedLook = new THREE.Vector3();
  const _smoothedUp = new THREE.Vector3(0, 1, 0);

  const _baseForward = new THREE.Vector3();
  const _baseRight = new THREE.Vector3();
  const _localUp = new THREE.Vector3();
  const _lookDir = new THREE.Vector3();
  const _pitchAxis = new THREE.Vector3();
  const _finalLook = new THREE.Vector3();

  const _qYaw = new THREE.Quaternion();
  const _qPitch = new THREE.Quaternion();

  const _boatWorldPos = new THREE.Vector3();
  const _desiredOrbitTarget = new THREE.Vector3();
  const _prevOrbitTarget = new THREE.Vector3();
  const _orbitDelta = new THREE.Vector3();
  const _worldUp = new THREE.Vector3(0, 1, 0);

  // OrbitControls setup (disabled initially since default mode is 'first-person')
  const orbit = new OrbitControls(camera, domElement);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.06;
  orbit.enablePan = false;
  orbit.minDistance = 4.5;
  orbit.maxDistance = 42;
  orbit.minPolarAngle = 0.14;
  orbit.maxPolarAngle = Math.PI * 0.485;
  orbit.rotateSpeed = 0.85;
  orbit.zoomSpeed = 0.9;
  orbit.enabled = false;

  const prevCursor = domElement ? domElement.style.cursor : '';
  const prevTouchAction = domElement ? domElement.style.touchAction : '';

  function updateCursor() {
    if (!domElement) return;
    if (mode === 'first-person') {
      domElement.style.cursor = isDragging ? 'grabbing' : 'grab';
      domElement.style.touchAction = 'none';
    } else {
      domElement.style.cursor = 'grab';
      domElement.style.touchAction = 'none';
    }
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function dampAlpha(lambda, dt) {
    return 1 - Math.exp(-lambda * dt);
  }

  function onPointerDown(e) {
    if (mode !== 'first-person') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    isDragging = true;
    activePointerId = e.pointerId;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    if (domElement && domElement.setPointerCapture) {
      try {
        domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is not allowed for synthetic events
      }
    }
    updateCursor();
  }

  function onPointerMove(e) {
    if (!isDragging || mode !== 'first-person') return;
    if (activePointerId !== -1 && e.pointerId !== activePointerId) return;

    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;

    targetYaw = clamp(targetYaw - dx * LOOK_SENSITIVITY, -MAX_YAW, MAX_YAW);
    targetPitch = clamp(targetPitch - dy * LOOK_SENSITIVITY, -MAX_PITCH, MAX_PITCH);
  }

  function endDrag(e) {
    if (!isDragging) return;
    if (e && activePointerId !== -1 && e.pointerId !== activePointerId) return;

    if (domElement && domElement.releasePointerCapture && activePointerId !== -1) {
      try {
        domElement.releasePointerCapture(activePointerId);
      } catch {
        // Ignore if already released
      }
    }
    isDragging = false;
    activePointerId = -1;
    updateCursor();
  }

  function onDblClick() {
    if (mode === 'first-person') {
      targetYaw = 0;
      targetPitch = 0;
    } else {
      needsOrbitReset = true;
    }
  }

  if (domElement) {
    domElement.addEventListener('pointerdown', onPointerDown);
    domElement.addEventListener('pointermove', onPointerMove);
    domElement.addEventListener('pointerup', endDrag);
    domElement.addEventListener('pointercancel', endDrag);
    domElement.addEventListener('lostpointercapture', endDrag);
    domElement.addEventListener('dblclick', onDblClick);
    updateCursor();
  }

  function setMode(nextMode) {
    const normalized = nextMode === 'orbit' ? 'orbit' : 'first-person';
    if (normalized === mode) return mode;

    endDrag();
    mode = normalized;

    if (mode === 'first-person') {
      orbit.enabled = false;
      fpInitialized = false;
      targetYaw = 0;
      targetPitch = 0;
    } else {
      orbit.enabled = true;
      orbitInitialized = false;
      needsOrbitReset = true;
      camera.up.copy(_worldUp);
    }

    updateCursor();
    return mode;
  }

  function toggleMode() {
    return setMode(mode === 'first-person' ? 'orbit' : 'first-person');
  }

  function getMode() {
    return mode;
  }

  function resetView() {
    if (mode === 'first-person') {
      targetYaw = 0;
      targetPitch = 0;
    } else {
      needsOrbitReset = true;
    }
  }

  function readBoatPosition(boat, out) {
    if (boat && boat.group) {
      boat.group.getWorldPosition(out);
    } else {
      out.set(0, 0, 0);
    }
    return out;
  }

  function updateFirstPerson(dt, boat) {
    if (boat && typeof boat.getFirstPersonPose === 'function') {
      boat.getFirstPersonPose(_rawPos, _rawLook, _rawUp);
    } else {
      _rawPos.set(0.15, 1.1, 1.45);
      _rawLook.set(0, 0.75, -3.5);
      _rawUp.copy(_worldUp);
    }

    if (!fpInitialized) {
      _smoothedPos.copy(_rawPos);
      _smoothedLook.copy(_rawLook);
      _smoothedUp.copy(_rawUp).normalize();
      fpInitialized = true;
    } else {
      _smoothedPos.lerp(_rawPos, dampAlpha(POSE_POS_LAMBDA, dt));
      _smoothedLook.lerp(_rawLook, dampAlpha(POSE_LOOK_LAMBDA, dt));
      _smoothedUp.lerp(_rawUp, dampAlpha(POSE_UP_LAMBDA, dt)).normalize();
    }

    // Spring-damped free-look angles
    const lookAlpha = dampAlpha(LOOK_SPRING_LAMBDA, dt);
    currentYaw += (targetYaw - currentYaw) * lookAlpha;
    currentPitch += (targetPitch - currentPitch) * lookAlpha;

    // Build orthonormal boat-relative view basis
    _baseForward.subVectors(_smoothedLook, _smoothedPos);
    if (_baseForward.lengthSq() < 1e-6) {
      _baseForward.set(0, 0, -1);
    } else {
      _baseForward.normalize();
    }

    _baseRight.crossVectors(_baseForward, _smoothedUp);
    if (_baseRight.lengthSq() < 1e-6) {
      _baseRight.set(1, 0, 0);
    } else {
      _baseRight.normalize();
    }

    _localUp.crossVectors(_baseRight, _baseForward).normalize();

    // Apply free-look yaw around local up, then pitch around the yawed right axis
    _qYaw.setFromAxisAngle(_localUp, currentYaw);
    _lookDir.copy(_baseForward).applyQuaternion(_qYaw);

    _pitchAxis.crossVectors(_lookDir, _localUp);
    if (_pitchAxis.lengthSq() < 1e-6) {
      _pitchAxis.copy(_baseRight);
    } else {
      _pitchAxis.normalize();
    }

    _qPitch.setFromAxisAngle(_pitchAxis, currentPitch);
    _lookDir.applyQuaternion(_qPitch).normalize();

    camera.position.copy(_smoothedPos);
    camera.up.copy(_localUp);
    _finalLook.copy(_smoothedPos).addScaledVector(_lookDir, 6.0);
    camera.lookAt(_finalLook);
  }

  function updateOrbit(dt, boat) {
    readBoatPosition(boat, _boatWorldPos);
    _desiredOrbitTarget.set(
      _boatWorldPos.x,
      _boatWorldPos.y + ORBIT_TARGET_Y_OFFSET,
      _boatWorldPos.z
    );

    camera.up.copy(_worldUp);

    if (!orbitInitialized || needsOrbitReset) {
      orbit.target.copy(_desiredOrbitTarget);
      camera.position.copy(_desiredOrbitTarget).add(DEFAULT_ORBIT_OFFSET);
      _prevOrbitTarget.copy(_desiredOrbitTarget);
      orbitInitialized = true;
      needsOrbitReset = false;
      orbit.update();
      return;
    }

    // Smoothly track the heaving boat while carrying the camera along by the same delta
    _prevOrbitTarget.copy(orbit.target);
    orbit.target.lerp(_desiredOrbitTarget, dampAlpha(ORBIT_TARGET_LAMBDA, dt));
    _orbitDelta.subVectors(orbit.target, _prevOrbitTarget);
    camera.position.add(_orbitDelta);

    orbit.update();
  }

  function update(dt, _elapsed, boat) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0.016, 0.001, 0.1);
    if (mode === 'first-person') {
      updateFirstPerson(safeDt, boat);
    } else {
      updateOrbit(safeDt, boat);
    }
  }

  function dispose() {
    endDrag();
    if (domElement) {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerup', endDrag);
      domElement.removeEventListener('pointercancel', endDrag);
      domElement.removeEventListener('lostpointercapture', endDrag);
      domElement.removeEventListener('dblclick', onDblClick);
      domElement.style.cursor = prevCursor;
      domElement.style.touchAction = prevTouchAction;
    }
    orbit.dispose();
  }

  return {
    setMode,
    toggleMode,
    getMode,
    resetView,
    update,
    dispose,
  };
}
