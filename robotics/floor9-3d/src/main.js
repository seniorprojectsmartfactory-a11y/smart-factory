import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './style.css';

import { CAMERAS, COLORS, TIMING } from './config/simulationConfig.js';
import { KITTING_CAMERAS, KITTING_PRESET } from './config/kittingConfig.js';
import { STATION_A_CAMERAS, STATION_A_META } from './config/stationAConfig.js';
import { createMaterials } from './scene/materials.js';
import { buildEnvironment } from './scene/environment.js';
import { createAMR } from './scene/vehicles.js';
import { createRobotArm } from './scene/robotArm.js';
import { createBasket } from './scene/basket.js';
import { buildKittingScene } from './scene/kittingScene.js';
import { buildStationAScene } from './scene/stationAScene.js';
import { evaluateSimulation } from './animation/timeline.js';
import {
  evaluateKittingSimulation,
  getKittingTotalDuration,
} from './animation/kittingTimeline.js';
import {
  evaluateStationASimulation,
  getStationATotalDuration,
} from './animation/stationATimeline.js';

// ---------------------------------------------------------------------------
// 1. Renderer, Scene, Camera, Studio Lighting
// ---------------------------------------------------------------------------
const canvas = document.getElementById('scene-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.background);
scene.fog = new THREE.FogExp2(COLORS.fog, 0.017);

const camera = new THREE.PerspectiveCamera(
  CAMERAS.overview.fov,
  window.innerWidth / window.innerHeight,
  0.1,
  120
);
camera.position.set(...CAMERAS.overview.position);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(...CAMERAS.overview.target);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 1.4;
controls.maxDistance = 30.0;
controls.update();

// Studio 3-point + hemisphere illumination matching the dark engineering bench look
const hemiLight = new THREE.HemisphereLight(0x9bc4f0, 0x162235, 0.85);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.05);
keyLight.position.set(-6.5, 14.0, 9.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 36;
keyLight.shadow.camera.left = -10;
keyLight.shadow.camera.right = 10;
keyLight.shadow.camera.top = 8;
keyLight.shadow.camera.bottom = -8;
keyLight.shadow.bias = -0.0004;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x7cc4ff, 1.35);
rimLight.position.set(4.5, 10.5, -10.0);
scene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xc2dcff, 0.72);
fillLight.position.set(10.0, 6.5, 5.5);
scene.add(fillLight);

// ---------------------------------------------------------------------------
// 2. Build Shared 3D Scene Objects + Kitting & QC Scene Module
// ---------------------------------------------------------------------------
const materials = createMaterials();

const env = buildEnvironment(materials);
scene.add(env.group);

const m1 = createAMR({ id: 'M1', accentMat: materials.amber, mobileArm: true, materials });
const m2 = createAMR({ id: 'M2', accentMat: materials.cyan, mobileArm: false, materials });
const m3 = createAMR({ id: 'M3', accentMat: materials.cyan, mobileArm: false, materials });
scene.add(m1.root, m2.root, m3.root);

const mobileArm = createRobotArm({ name: 'UR_on_M1', materials });
const fixedArmC = createRobotArm({ name: 'UR_at_C', materials });
scene.add(mobileArm.root, fixedArmC.root);

const basket01 = createBasket('B01', materials);
const basket02 = createBasket('B02', materials);
scene.add(basket01.root, basket02.root);

const kittingScene = buildKittingScene(materials);
scene.add(kittingScene.root);

const stationAScene = buildStationAScene(materials);
scene.add(stationAScene.root);

// ---------------------------------------------------------------------------
// 3. Smooth Camera Preset Transitions (Unified across ABC, Kitting & Station A)
// ---------------------------------------------------------------------------
const ALL_CAMERAS = {
  overview: CAMERAS.overview,
  stationB: CAMERAS.stationB,
  stationAKitting: KITTING_CAMERAS.stationAKitting,
  transportOverview: KITTING_CAMERAS.transportOverview,
  stationBHandoff: KITTING_CAMERAS.stationBHandoff,
  stationAOblique: STATION_A_CAMERAS.stationAOblique,
  stationATop: STATION_A_CAMERAS.stationATop,
  stationASide: STATION_A_CAMERAS.stationASide,
};

let activeScene = 'abc'; // 'abc' | 'kitting' | 'stationA'
let activePreset = 'overview';
let camTransition = null;

function flyCameraTo(presetName, instant = false) {
  const preset = ALL_CAMERAS[presetName];
  if (!preset) return;
  activePreset = presetName;
  updateViewButtons();

  const endPos = new THREE.Vector3(...preset.position);
  const endTarget = new THREE.Vector3(...preset.target);

  if (instant) {
    camTransition = null;
    camera.position.copy(endPos);
    controls.target.copy(endTarget);
    camera.fov = preset.fov;
    camera.updateProjectionMatrix();
    controls.update();
    return;
  }

  camTransition = {
    startPos: camera.position.clone(),
    endPos,
    startTarget: controls.target.clone(),
    endTarget,
    startFov: camera.fov,
    endFov: preset.fov,
    elapsed: 0,
    duration: 0.75,
  };
}

// Cancel camera transition if user manually grabs OrbitControls
controls.addEventListener('start', () => {
  camTransition = null;
});

// ---------------------------------------------------------------------------
// 4. Master Clock, Scene State & UI Bindings
// ---------------------------------------------------------------------------
const ui = {
  sceneTitle: document.getElementById('scene-title'),
  sceneSelector: document.getElementById('scene-selector'),
  sceneDisclaimer: document.getElementById('scene-disclaimer'),
  legendAbc: document.getElementById('legend-abc'),
  legendKitting: document.getElementById('legend-kitting'),
  legendStationA: document.getElementById('legend-station-a'),

  viewsAbc: document.getElementById('views-abc'),
  controlsKitting: document.getElementById('controls-kitting'),
  controlsStationA: document.getElementById('controls-station-a'),
  markersAbc: document.getElementById('markers-abc'),
  markersKitting: document.getElementById('markers-kitting'),
  markersStationA: document.getElementById('markers-station-a'),
  hintShortcuts: document.getElementById('hint-shortcuts'),

  stationAStatusRow: document.getElementById('station-a-status-row'),
  saQcPill: document.getElementById('sa-qc-pill'),
  saSensorPill: document.getElementById('sa-sensor-pill'),
  saArmPill: document.getElementById('sa-arm-pill'),

  btnOverview: document.getElementById('btn-overview'),
  btnStationB: document.getElementById('btn-station-b'),
  btnBR1: document.getElementById('btn-b-r1'),
  btnBR2: document.getElementById('btn-b-r2'),

  btnKitCamA: document.getElementById('btn-kit-cam-a'),
  btnKitCamOverview: document.getElementById('btn-kit-cam-overview'),
  btnKitCamB: document.getElementById('btn-kit-cam-b'),
  btnOrderA: document.getElementById('btn-order-a'),
  btnOrderB: document.getElementById('btn-order-b'),
  btnFaultNone: document.getElementById('btn-fault-none'),
  btnFaultS3: document.getElementById('btn-fault-s3'),
  chkTransportAmr: document.getElementById('chk-transport-amr'),
  toggleTransportLabel: document.querySelector('label[for="chk-transport-amr"]'),

  btnSaOblique: document.getElementById('btn-sa-oblique'),
  btnSaTop: document.getElementById('btn-sa-top'),
  btnSaSide: document.getElementById('btn-sa-side'),
  btnSaSetA: document.getElementById('btn-sa-set-a'),
  btnSaSetB: document.getElementById('btn-sa-set-b'),
  btnSaFaultNone: document.getElementById('btn-sa-fault-none'),
  btnSaFaultQc: document.getElementById('btn-sa-fault-qc'),
  btnSaFaultArm: document.getElementById('btn-sa-fault-arm'),
  btnSaFaultSensor: document.getElementById('btn-sa-fault-sensor'),

  btnPlay: document.getElementById('btn-play'),
  btnRestart: document.getElementById('btn-restart'),
  speedButtons: [...document.querySelectorAll('.btn-speed')],
  slider: document.getElementById('timeline-slider'),
  roundPill: document.getElementById('round-pill'),
  sensorPill: document.getElementById('sensor-pill'),
  phaseCode: document.getElementById('phase-code'),
  phaseLabel: document.getElementById('phase-label'),
  carrierText: document.getElementById('carrier-text'),
  timeReadout: document.getElementById('time-readout'),
};

let simTime = 0;
let playing = true;
let playbackSpeed = 1.0;
let isScrubbing = false;

// Kitting scene options initialized from ur-kitting-qc.preset.json initialState
const kittingOptions = {
  order: KITTING_PRESET.initialState.order || 'A',
  fault: KITTING_PRESET.initialState.fault || 'none',
  transportEnabled: Boolean(KITTING_PRESET.initialState.transportEnabled),
};

// Station A scene options (Set A: 3 orange blocks | Set B: 2 orange blocks + 1 blue ring)
const stationAOptions = {
  setKey: 'A',
  fault: 'none', // 'none' | 'qcFail' | 'armNotClear' | 'sensorUnconfirmed'
};

function getCurrentDuration() {
  if (activeScene === 'kitting') {
    return getKittingTotalDuration(kittingOptions);
  }
  if (activeScene === 'stationA') {
    return getStationATotalDuration(stationAOptions);
  }
  return TIMING.totalDuration;
}

function updateViewButtons() {
  ui.btnOverview.classList.toggle('active', activePreset === 'overview');
  ui.btnStationB.classList.toggle('active', activePreset === 'stationB');

  ui.btnKitCamA.classList.toggle('active', activePreset === 'stationAKitting');
  ui.btnKitCamOverview.classList.toggle('active', activePreset === 'transportOverview');
  ui.btnKitCamB.classList.toggle('active', activePreset === 'stationBHandoff');

  ui.btnSaOblique.classList.toggle('active', activePreset === 'stationAOblique');
  ui.btnSaTop.classList.toggle('active', activePreset === 'stationATop');
  ui.btnSaSide.classList.toggle('active', activePreset === 'stationASide');
}

function updatePlayButton() {
  ui.btnPlay.textContent = playing ? 'หยุด' : 'เล่น';
}

function updateStationAOptionButtons() {
  ui.btnSaSetA.classList.toggle('active', stationAOptions.setKey === 'A');
  ui.btnSaSetB.classList.toggle('active', stationAOptions.setKey === 'B');
  ui.btnSaFaultNone.classList.toggle('active', stationAOptions.fault === 'none');
  ui.btnSaFaultQc.classList.toggle('active-fault', stationAOptions.fault === 'qcFail');
  ui.btnSaFaultArm.classList.toggle('active-fault', stationAOptions.fault === 'armNotClear');
  ui.btnSaFaultSensor.classList.toggle('active-fault', stationAOptions.fault === 'sensorUnconfirmed');

  if (activeScene === 'stationA') {
    const dur = getStationATotalDuration(stationAOptions);
    ui.slider.max = String(dur);
    if (stationAOptions.fault === 'qcFail') {
      ui.markersStationA.innerHTML = `
        <span style="left: 14%">1. ตะกร้า→กลาง</span>
        <span style="left: 48%">2. จัดชุด (ขาด P3)</span>
        <span style="left: 86%" class="marker-b">3. กล้อง QC: HOLD</span>
      `;
    } else {
      ui.markersStationA.innerHTML = `
        <span style="left: 9%">1. ตะกร้า→กลาง</span>
        <span style="left: 31%">2. จัดชุด 3 ชิ้น</span>
        <span style="left: 53%" class="marker-b">3. กล้อง QC บนโต๊ะ</span>
        <span style="left: 70%">4. ยกขึ้น MiR200</span>
        <span style="left: 88%" class="marker-b">5. เซนเซอร์→รถออก</span>
      `;
    }
  }
}

function updateKittingOptionButtons() {
  ui.btnOrderA.classList.toggle('active', kittingOptions.order === 'A');
  ui.btnOrderB.classList.toggle('active', kittingOptions.order === 'B');
  ui.btnFaultNone.classList.toggle('active', kittingOptions.fault === 'none');
  ui.btnFaultS3.classList.toggle('active-fault', kittingOptions.fault === 'missingS3');
  ui.chkTransportAmr.checked = kittingOptions.transportEnabled;
  ui.toggleTransportLabel.classList.toggle('active', kittingOptions.transportEnabled);

  // Update timeline markers when transport is enabled vs kitting-only
  if (activeScene === 'kitting') {
    const dur = getKittingTotalDuration(kittingOptions);
    ui.slider.max = String(dur);
    if (kittingOptions.transportEnabled && kittingOptions.fault === 'none') {
      ui.markersKitting.innerHTML = `
        <span style="left: 10%">จัดชุด S1–S3</span>
        <span style="left: 31%" class="marker-b">กล้อง QC</span>
        <span style="left: 52%">M1 A→B</span>
        <span style="left: 69%" class="marker-b">ส่งต่อ M2 ที่ B</span>
        <span style="left: 91%">M2→C ยกลง</span>
      `;
    } else {
      ui.markersKitting.innerHTML = `
        <span style="left: 14%">S1</span>
        <span style="left: 36%">S2</span>
        <span style="left: 58%">S3</span>
        <span style="left: 83%" class="marker-b">กล้อง QC</span>
      `;
    }
  }
}

function syncSceneVisibility() {
  if (activeScene === 'stationA') {
    env.group.visible = false;
    kittingScene.root.visible = false;
    stationAScene.root.visible = true;
    m1.root.visible = false;
    m2.root.visible = false;
    m3.root.visible = false;
    mobileArm.root.visible = false;
    fixedArmC.root.visible = false;
    basket01.root.visible = false;
    basket02.root.visible = false;
    return;
  }

  env.group.visible = true;
  stationAScene.root.visible = false;

  if (activeScene === 'abc') {
    kittingScene.root.visible = false;
    env.setTransportVisible(true);
    m1.root.visible = true;
    m2.root.visible = true;
    m3.root.visible = true;
    mobileArm.root.visible = true;
    fixedArmC.root.visible = true;
    basket01.root.visible = true;
    basket02.root.visible = true;
  } else {
    kittingScene.root.visible = true;
    basket01.root.visible = false;
    basket02.root.visible = false;
    // M3 is reserved for the original A-B-C scene only; kitting scene uses M1 + M2 when transport is enabled
    m3.root.visible = false;

    const showTransport = kittingOptions.transportEnabled;
    env.setTransportVisible(showTransport);
    m1.root.visible = showTransport;
    m2.root.visible = showTransport;
    mobileArm.root.visible = showTransport;
    fixedArmC.root.visible = showTransport;
  }
}

function switchScene(sceneId, instantCamera = false) {
  if (sceneId === 'stationA') activeScene = 'stationA';
  else if (sceneId === 'kitting') activeScene = 'kitting';
  else activeScene = 'abc';
  ui.sceneSelector.value = activeScene;

  const isAbc = activeScene === 'abc';
  const isKit = activeScene === 'kitting';
  const isSa = activeScene === 'stationA';

  ui.legendAbc.classList.toggle('hidden', !isAbc);
  ui.legendKitting.classList.toggle('hidden', !isKit);
  ui.legendStationA.classList.toggle('hidden', !isSa);

  ui.viewsAbc.classList.toggle('hidden', !isAbc);
  ui.controlsKitting.classList.toggle('hidden', !isKit);
  ui.controlsStationA.classList.toggle('hidden', !isSa);

  ui.markersAbc.classList.toggle('hidden', !isAbc);
  ui.markersKitting.classList.toggle('hidden', !isKit);
  ui.markersStationA.classList.toggle('hidden', !isSa);

  ui.stationAStatusRow.classList.toggle('hidden', !isSa);
  ui.sensorPill.classList.toggle('hidden', isSa);

  if (isSa) {
    simTime = 0;
    playing = true;
    ui.sceneTitle.textContent = STATION_A_META.title;
    ui.sceneDisclaimer.innerHTML =
      'แยกสถานะกล้อง QC บนโต๊ะกับ Photoelectric Sensor→WISE-4012 • หัวจับ 2 โหมด/ระยะจอด/รุ่นเซนเซอร์ <strong>รอวัดใน Lab</strong> (ปรับใน <code>src/config/stationAConfig.js</code>)';
    ui.hintShortcuts.textContent =
      'Space: เล่น/หยุด • 1: มุมเฉียง • 2: มุมบน (ผังโต๊ะ) • 3: มุมข้าง (แนวเซนเซอร์)';

    updateStationAOptionButtons();
    syncSceneVisibility();
    updatePlayButton();
    flyCameraTo('stationAOblique', instantCamera);
    applySimulationState(simTime);
  } else if (isKit) {
    // Preset initial state: camera stationAKitting, paused, order A, fault none, transport off
    kittingOptions.order = KITTING_PRESET.initialState.order || 'A';
    kittingOptions.fault = KITTING_PRESET.initialState.fault || 'none';
    kittingOptions.transportEnabled = Boolean(KITTING_PRESET.initialState.transportEnabled);
    simTime = 0;
    playing = Boolean(KITTING_PRESET.initialState.playing);

    ui.sceneTitle.textContent = KITTING_PRESET.label;
    ui.sceneDisclaimer.innerHTML =
      'ตรวจด้วยกล้องจำลองจากสถานะช่องจริงในฉาก • ระยะและเวลาเป็นค่าอธิบายแนวคิด (preset: <code>src/config/presets/ur-kitting-qc.preset.json</code>)';
    ui.hintShortcuts.textContent =
      'Space: เล่น/หยุด • 1: จัดชุดที่ A • 2: ภาพรวม A–B–C';

    updateKittingOptionButtons();
    syncSceneVisibility();
    updatePlayButton();
    flyCameraTo(KITTING_PRESET.initialState.camera || 'stationAKitting', instantCamera);
    applySimulationState(simTime);
  } else {
    simTime = 0;
    playing = true;
    ui.slider.max = String(TIMING.totalDuration);
    ui.sceneTitle.textContent = 'Capstone AMR 3D · A–B–C';
    ui.sceneDisclaimer.innerHTML =
      'ระยะทาง มุมจอด และเวลาเป็นค่าสมมติสำหรับอธิบายการทำงาน (ปรับค่าได้ใน <code>src/config/simulationConfig.js</code>)';
    ui.hintShortcuts.textContent =
      'Space: เล่น/หยุด • 1: ภาพรวม • 2: ดูการส่งต่อที่ B';

    syncSceneVisibility();
    updatePlayButton();
    flyCameraTo('overview', instantCamera);
    applySimulationState(simTime);
  }
}

function resetKittingTimeline() {
  simTime = 0;
  playing = false;
  updateKittingOptionButtons();
  syncSceneVisibility();
  updatePlayButton();
  applySimulationState(simTime);
}

function resetStationATimeline(autoPlay = true) {
  simTime = 0;
  playing = autoPlay;
  updateStationAOptionButtons();
  syncSceneVisibility();
  updatePlayButton();
  applySimulationState(simTime);
}

function applySimulationState(t) {
  if (activeScene === 'stationA') {
    const sState = evaluateStationASimulation(t, stationAOptions);
    stationAScene.applyState(sState);

    // Top pill: Recipe & Gripper mode
    const gripModeText = sState.arm.gripMode === 'part' ? 'จับชิ้นงาน' : 'ยกตะกร้า';
    ui.roundPill.textContent = `${sState.recipe.label} · โหมดหัวจับ: ${gripModeText}`;

    // Separated Pipeline Pill 1: Overhead Camera QC on table
    ui.saQcPill.textContent = sState.cameraQc.badgeText;
    ui.saQcPill.className = 'pill pill-sensor pill-mini';
    if (sState.cameraQc.status === 'PASS') ui.saQcPill.classList.add('confirmed');
    else if (sState.cameraQc.status === 'HOLD') ui.saQcPill.classList.add('hold');
    else if (sState.cameraQc.status === 'INSPECTING') ui.saQcPill.classList.add('inspecting');

    // Separated Pipeline Pill 2: Side Photoelectric Sensor on MiR200 -> WISE-4012
    ui.saSensorPill.textContent = sState.photoSensor.badgeText;
    ui.saSensorPill.className = 'pill pill-sensor pill-mini';
    if (sState.photoSensor.status === 'CONFIRMED' || sState.photoSensor.status === 'DEPARTED') {
      ui.saSensorPill.classList.add('confirmed');
    } else if (sState.photoSensor.status === 'UNCONFIRMED') {
      ui.saSensorPill.classList.add('hold');
    } else if (sState.photoSensor.status === 'SENSING') {
      ui.saSensorPill.classList.add('inspecting');
    }

    // Separated Pipeline Pill 3: UR Arm Clear of MiR200
    ui.saArmPill.className = 'pill pill-sensor pill-mini';
    if (sState.arm.blockingMir) {
      ui.saArmPill.textContent = 'แขน UR พ้นรถ: ยังไม่พ้น (HOLD)';
      ui.saArmPill.classList.add('hold');
    } else if (sState.arm.clearOfMir) {
      ui.saArmPill.textContent = 'แขน UR พ้นรถ: พ้นแล้ว';
      ui.saArmPill.classList.add('confirmed');
    } else {
      ui.saArmPill.textContent = 'แขน UR พ้นรถ: รอวาง/ถอน';
    }

    ui.phaseCode.textContent = sState.phase.code;
    ui.phaseCode.className = `phase-code tone-${sState.phase.tone}`;
    ui.phaseLabel.textContent = sState.phase.label;
    ui.carrierText.textContent = `MiR200: ${sState.mir200.statusLabel}`;
    ui.timeReadout.textContent = `${sState.time.toFixed(1).padStart(4, '0')}s / ${sState.totalDuration.toFixed(1)}s`;

    if (!isScrubbing) {
      ui.slider.value = sState.time.toFixed(2);
    }
    return sState;
  }

  if (activeScene === 'kitting') {
    const kState = evaluateKittingSimulation(t, kittingOptions);
    kittingScene.applyKittingVisuals(kState);

    if (kittingOptions.transportEnabled) {
      m1.setPose(kState.vehicles.M1.pos, kState.vehicles.M1.distance);
      m2.setPose(kState.vehicles.M2.pos, kState.vehicles.M2.distance);
      m1.setBeaconState(kState.vehicles.M1.moving ? 'moving' : 'idle');
      m2.setBeaconState(
        kState.vehicles.M2.confirmed ? 'confirmed' : kState.vehicles.M2.moving ? 'moving' : 'idle'
      );

      mobileArm.setPose(
        kState.arms.mobile.basePos,
        kState.arms.mobile.gripPos,
        kState.arms.mobile.jawClosed,
        kState.arms.mobile.yaw
      );
      fixedArmC.setPose(
        kState.arms.fixedC.basePos,
        kState.arms.fixedC.gripPos,
        kState.arms.fixedC.jawClosed,
        kState.arms.fixedC.yaw
      );
    }

    env.setSensorADetected(kState.sensors.stationA);
    env.setSensorBConfirmed(kState.sensors.stationBConfirmed, kState.time);

    // Update HUD Status Panel
    const orderStr = kState.order === 'A' ? 'ออเดอร์ A (แหวน-บล็อก-แหวน)' : 'ออเดอร์ B (บล็อก-แหวน-บล็อก)';
    ui.roundPill.textContent = `${orderStr}${kState.transportEnabled ? ' · AMR เปิด' : ''}`;

    ui.sensorPill.textContent = kState.qc.badgeText;
    ui.sensorPill.className = 'pill pill-sensor';
    if (kState.qc.status === 'PASS') ui.sensorPill.classList.add('confirmed');
    else if (kState.qc.status === 'HOLD') ui.sensorPill.classList.add('hold');
    else if (kState.qc.status === 'INSPECTING') ui.sensorPill.classList.add('inspecting');

    ui.phaseCode.textContent = kState.phase.code;
    ui.phaseCode.className = `phase-code tone-${kState.phase.tone}`;
    ui.phaseLabel.textContent = kState.phase.label;
    ui.carrierText.textContent = kState.carrierLabel;
    ui.timeReadout.textContent = `${kState.time.toFixed(1).padStart(4, '0')}s / ${kState.totalDuration.toFixed(1)}s`;

    if (!isScrubbing) {
      ui.slider.value = kState.time.toFixed(2);
    }
    return kState;
  }

  // Original A-B-C scene
  const state = evaluateSimulation(t);

  m1.setPose(state.vehicles.M1.pos, state.vehicles.M1.distance);
  m2.setPose(state.vehicles.M2.pos, state.vehicles.M2.distance);
  m3.setPose(state.vehicles.M3.pos, state.vehicles.M3.distance);

  m1.setBeaconState(state.vehicles.M1.moving ? 'moving' : 'idle');
  m2.setBeaconState(
    state.vehicles.M2.confirmed ? 'confirmed' : state.vehicles.M2.moving ? 'moving' : 'idle'
  );
  m3.setBeaconState(
    state.vehicles.M3.confirmed ? 'confirmed' : state.vehicles.M3.moving ? 'moving' : 'idle'
  );

  mobileArm.setPose(
    state.arms.mobile.basePos,
    state.arms.mobile.gripPos,
    state.arms.mobile.jawClosed,
    state.arms.mobile.yaw
  );
  fixedArmC.setPose(
    state.arms.fixedC.basePos,
    state.arms.fixedC.gripPos,
    state.arms.fixedC.jawClosed,
    state.arms.fixedC.yaw
  );

  basket01.setPosition(state.baskets[0]);
  basket02.setPosition(state.baskets[1]);

  env.setSensorADetected(state.sensors.stationA);
  env.setSensorBConfirmed(state.sensors.stationBConfirmed, state.time);

  ui.roundPill.textContent = `รอบ ${state.round} / 2 · ผู้รับ ${state.recipientId}`;
  ui.sensorPill.textContent = state.sensors.stationBConfirmed
    ? 'เซนเซอร์ B: ยืนยันแล้ว'
    : 'เซนเซอร์ B: รอส่งต่อ';
  ui.sensorPill.className = 'pill pill-sensor';
  ui.sensorPill.classList.toggle('confirmed', state.sensors.stationBConfirmed);

  ui.phaseCode.textContent = state.phase.code;
  ui.phaseCode.className = `phase-code tone-${state.phase.tone}`;
  ui.phaseLabel.textContent = state.phase.label;
  ui.carrierText.textContent = state.basketCarrier;
  ui.timeReadout.textContent = `${state.time.toFixed(1).padStart(4, '0')}s / ${TIMING.totalDuration.toFixed(1)}s`;

  if (!isScrubbing) {
    ui.slider.value = state.time.toFixed(2);
  }

  return state;
}

// ---------------------------------------------------------------------------
// 5. Event Listeners
// ---------------------------------------------------------------------------
ui.sceneSelector.addEventListener('change', (e) => {
  switchScene(e.target.value, false);
});

// Original ABC buttons
ui.btnOverview.addEventListener('click', () => {
  flyCameraTo('overview');
});

ui.btnStationB.addEventListener('click', () => {
  flyCameraTo('stationB');
  const inRound2 = simTime >= TIMING.roundDuration;
  simTime = inRound2 ? TIMING.stationBJumpRound2 : TIMING.stationBJumpRound1;
  playing = true;
  updatePlayButton();
  applySimulationState(simTime);
});

ui.btnBR1.addEventListener('click', () => {
  flyCameraTo('stationB');
  simTime = TIMING.stationBJumpRound1;
  playing = true;
  updatePlayButton();
  applySimulationState(simTime);
});

ui.btnBR2.addEventListener('click', () => {
  flyCameraTo('stationB');
  simTime = TIMING.stationBJumpRound2;
  playing = true;
  updatePlayButton();
  applySimulationState(simTime);
});

// Kitting Scene camera & option buttons
ui.btnKitCamA.addEventListener('click', () => flyCameraTo('stationAKitting'));
ui.btnKitCamOverview.addEventListener('click', () => flyCameraTo('transportOverview'));
ui.btnKitCamB.addEventListener('click', () => flyCameraTo('stationBHandoff'));

ui.btnOrderA.addEventListener('click', () => {
  kittingOptions.order = 'A';
  resetKittingTimeline();
});

ui.btnOrderB.addEventListener('click', () => {
  kittingOptions.order = 'B';
  resetKittingTimeline();
});

ui.btnFaultNone.addEventListener('click', () => {
  kittingOptions.fault = 'none';
  resetKittingTimeline();
});

ui.btnFaultS3.addEventListener('click', () => {
  kittingOptions.fault = 'missingS3';
  resetKittingTimeline();
});

ui.chkTransportAmr.addEventListener('change', (e) => {
  kittingOptions.transportEnabled = e.target.checked;
  resetKittingTimeline();
});

// Station A Scene camera, Set A/B & fault test buttons
ui.btnSaOblique.addEventListener('click', () => flyCameraTo('stationAOblique'));
ui.btnSaTop.addEventListener('click', () => flyCameraTo('stationATop'));
ui.btnSaSide.addEventListener('click', () => flyCameraTo('stationASide'));

ui.btnSaSetA.addEventListener('click', () => {
  stationAOptions.setKey = 'A';
  resetStationATimeline(true);
});

ui.btnSaSetB.addEventListener('click', () => {
  stationAOptions.setKey = 'B';
  resetStationATimeline(true);
});

ui.btnSaFaultNone.addEventListener('click', () => {
  stationAOptions.fault = 'none';
  resetStationATimeline(true);
});

ui.btnSaFaultQc.addEventListener('click', () => {
  stationAOptions.fault = 'qcFail';
  resetStationATimeline(true);
});

ui.btnSaFaultArm.addEventListener('click', () => {
  stationAOptions.fault = 'armNotClear';
  resetStationATimeline(true);
});

ui.btnSaFaultSensor.addEventListener('click', () => {
  stationAOptions.fault = 'sensorUnconfirmed';
  resetStationATimeline(true);
});

// Shared playback buttons
ui.btnPlay.addEventListener('click', () => {
  const dur = getCurrentDuration();
  if (!playing && (activeScene === 'kitting' || activeScene === 'stationA') && simTime >= dur - 0.05) {
    simTime = 0;
  }
  playing = !playing;
  updatePlayButton();
});

ui.btnRestart.addEventListener('click', () => {
  simTime = 0;
  playing = true;
  updatePlayButton();
  applySimulationState(simTime);
});

ui.speedButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    playbackSpeed = parseFloat(btn.dataset.speed || '1');
    ui.speedButtons.forEach((b) => b.classList.toggle('active', b === btn));
  });
});

ui.slider.addEventListener('pointerdown', () => {
  isScrubbing = true;
});
ui.slider.addEventListener('pointerup', () => {
  isScrubbing = false;
});
ui.slider.addEventListener('input', (e) => {
  simTime = parseFloat(e.target.value);
  applySimulationState(simTime);
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !['BUTTON', 'SELECT', 'INPUT'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    ui.btnPlay.click();
  } else if (e.key === '1') {
    if (activeScene === 'stationA') flyCameraTo('stationAOblique');
    else flyCameraTo(activeScene === 'kitting' ? 'stationAKitting' : 'overview');
  } else if (e.key === '2') {
    if (activeScene === 'stationA') {
      flyCameraTo('stationATop');
    } else if (activeScene === 'kitting') {
      flyCameraTo('transportOverview');
    } else {
      ui.btnStationB.click();
    }
  } else if (e.key === '3' && activeScene === 'stationA') {
    flyCameraTo('stationASide');
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Debug & verification API for automated inspection
window.__capstoneSim = {
  setScene(sceneId, instant = true) {
    switchScene(sceneId, instant);
  },
  setKittingOptions(opts = {}) {
    if (opts.order) kittingOptions.order = opts.order;
    if (opts.fault) kittingOptions.fault = opts.fault;
    if (typeof opts.transportEnabled === 'boolean') {
      kittingOptions.transportEnabled = opts.transportEnabled;
    }
    resetKittingTimeline();
  },
  setStationAOptions(opts = {}) {
    if (opts.setKey) stationAOptions.setKey = opts.setKey;
    if (opts.fault) stationAOptions.fault = opts.fault;
    resetStationATimeline(false);
  },
  setTime(t, pauseSim = true) {
    const dur = getCurrentDuration();
    simTime =
      activeScene === 'kitting' || activeScene === 'stationA'
        ? Math.max(0, Math.min(dur, t))
        : ((t % dur) + dur) % dur;
    if (pauseSim) {
      playing = false;
      updatePlayButton();
    }
    return applySimulationState(simTime);
  },
  setView(presetName, instant = true) {
    flyCameraTo(presetName, instant);
  },
  setCamera(pos, target, fov = 32) {
    camTransition = null;
    camera.position.set(pos[0], pos[1], pos[2]);
    controls.target.set(target[0], target[1], target[2]);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    controls.update();
  },
  play() {
    playing = true;
    updatePlayButton();
  },
  pause() {
    playing = false;
    updatePlayButton();
  },
  getState() {
    if (activeScene === 'stationA') {
      return evaluateStationASimulation(simTime, stationAOptions);
    }
    return activeScene === 'kitting'
      ? evaluateKittingSimulation(simTime, kittingOptions)
      : evaluateSimulation(simTime);
  },
};

// ---------------------------------------------------------------------------
// 6. Render Loop
// ---------------------------------------------------------------------------
ui.slider.max = String(TIMING.totalDuration);
syncSceneVisibility();
applySimulationState(simTime);
let lastFrameMs = performance.now();

function animate(nowMs) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (nowMs - lastFrameMs) / 1000);
  lastFrameMs = nowMs;

  if (playing && !isScrubbing) {
    const dur = getCurrentDuration();
    if (activeScene === 'kitting' || activeScene === 'stationA') {
      simTime += dt * playbackSpeed;
      if (simTime >= dur) {
        simTime = dur;
        playing = false;
        updatePlayButton();
      }
      applySimulationState(simTime);
    } else {
      simTime = (simTime + dt * playbackSpeed) % TIMING.totalDuration;
      applySimulationState(simTime);
    }
  }

  if (camTransition) {
    camTransition.elapsed += dt;
    const rawU = Math.min(1, camTransition.elapsed / camTransition.duration);
    const ease = rawU * rawU * (3 - 2 * rawU);
    camera.position.lerpVectors(camTransition.startPos, camTransition.endPos, ease);
    controls.target.lerpVectors(camTransition.startTarget, camTransition.endTarget, ease);
    camera.fov = THREE.MathUtils.lerp(camTransition.startFov, camTransition.endFov, ease);
    camera.updateProjectionMatrix();
    if (rawU >= 1) {
      camTransition = null;
    }
  }

  controls.update();
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
