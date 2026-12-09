const startBottleLive = document.getElementById('start-bottle-live');
const stopBottleLive = document.getElementById('stop-bottle-live');
const bottleLiveStatus = document.getElementById('bottle-live-status');
const legacyVision = document.getElementById('legacy-vision');
const bottleEndpoint = 'http://127.0.0.1:1887/track';
const bottleFrame = document.createElement('canvas');
const bottleFrameContext = bottleFrame.getContext('2d');
let bottleRun = null;

function clearBottleOverlay() {
  overlayContext.clearRect(0, 0, overlay.width, overlay.height);
}

function smoothBottleLabels(run, tracks, now) {
  for (const [id, history] of run.labels) {
    if (now - history.seenAt > 1500) run.labels.delete(id);
  }
  return tracks.map(track => {
    const history = run.labels.get(track.id) || {votes: []};
    history.seenAt = now;
    history.votes.push({label: track.label, confidence: track.confidence});
    if (history.votes.length > 5) history.votes.shift();
    run.labels.set(track.id, history);
    const matches = history.votes.filter(vote => vote.label === track.label);
    const other = history.votes.filter(vote => vote.label !== track.label);
    const consensus = matches.length >= other.length ? matches : other;
    if (consensus.length < Math.max(3, Math.ceil(history.votes.length * 0.75))) {
      return {...track, label: null, confidence: null};
    }
    const confidence = consensus.reduce((sum, vote) => sum + vote.confidence, 0) / consensus.length;
    return {...track, label: consensus[0].label, confidence};
  });
}

function drawBottles(tracks) {
  clearBottleOverlay();
  overlayContext.font = 'bold 10px system-ui';
  overlayContext.lineWidth = 2;
  for (const track of tracks) {
    const [left, top, right, bottom] = track.box;
    const x = left * overlay.width;
    const y = top * overlay.height;
    const color = {crystal: '#5eead4', singha: '#fbbf24'}[track.label] || '#dbe4ef';
    const brand = {crystal: 'Crystal', singha: 'Singha'}[track.label] || 'ยี่ห้อยังไม่แน่ใจ';
    const score = track.confidence === null ? '' : ' · ' + Math.round(track.confidence * 100) + '%';
    const label = brand + ' #' + track.id + score;
    overlayContext.strokeStyle = color;
    overlayContext.strokeRect(x, y, (right - left) * overlay.width, (bottom - top) * overlay.height);
    const width = overlayContext.measureText(label).width + 7;
    const labelX = Math.max(0, Math.min(x, overlay.width - width));
    const labelY = Math.max(0, y - 13);
    overlayContext.fillStyle = color;
    overlayContext.fillRect(labelX, labelY, width, 13);
    overlayContext.fillStyle = '#102039';
    overlayContext.fillText(label, labelX + 3, labelY + 10);
  }
}

function stopBottleTracking(reason) {
  const run = bottleRun;
  if (!run) return;
  bottleRun = null;
  clearTimeout(run.timer);
  run.controller?.abort();
  if (run.sent) {
    fetch(bottleEndpoint, {
      method: 'DELETE', headers: {'X-Tracking-Session': run.id}, keepalive: true,
    }).catch(() => {});
  }
  startBottleLive.disabled = false;
  stopBottleLive.disabled = true;
  legacyVision.hidden = false;
  clearBottleOverlay();
  if (cameraReady && zone) drawVision();
  bottleLiveStatus.textContent = reason;
}

async function trackBottleFrame(run) {
  const started = performance.now();
  let nextDelay = 120;
  try {
    if (!cameraReady || video.readyState < 2 || video.paused || !video.videoWidth
        || started - lastFrameAt > 1500) {
      clearBottleOverlay();
      bottleLiveStatus.textContent = 'กำลังรอภาพสดจาก RealSense';
      return;
    }
    if (run.lastVideoTime === video.currentTime) return;
    run.lastVideoTime = video.currentTime;
    const width = Math.min(960, video.videoWidth);
    const height = Math.round(width * video.videoHeight / video.videoWidth);
    if (bottleFrame.width !== width || bottleFrame.height !== height) {
      bottleFrame.width = width;
      bottleFrame.height = height;
    }
    bottleFrameContext.drawImage(video, 0, 0, width, height);
    const jpeg = await new Promise(resolve => bottleFrame.toBlob(resolve, 'image/jpeg', 0.8));
    if (bottleRun !== run) return;
    if (!jpeg) throw new Error('Failed to encode the camera frame');
    run.controller = new AbortController();
    const timeout = setTimeout(() => run.controller.abort(), 3500);
    let response;
    let result;
    try {
      run.sent = true;
      response = await fetch(bottleEndpoint, {
        method: 'POST', headers: {'Content-Type': 'image/jpeg', 'X-Tracking-Session': run.id},
        body: jpeg, signal: run.controller.signal,
      });
      if (response.ok) result = await response.json();
    } finally {
      clearTimeout(timeout);
      run.controller = null;
    }
    if (bottleRun !== run) return;
    if (response.status === 409) {
      clearBottleOverlay();
      bottleLiveStatus.textContent = 'กำลังรอแท็บอื่นหยุดติดตามขวด';
      nextDelay = 400;
      return;
    }
    if (!response.ok) throw new Error('Tracking HTTP ' + response.status);
    const finished = performance.now();
    drawBottles(smoothBottleLabels(run, result.tracks, finished));
    const elapsed = finished - (run.lastResultAt || started);
    const rate = 1000 / Math.max(elapsed, 1);
    run.fps = run.fps ? run.fps * 0.8 + rate * 0.2 : Math.min(8.3, rate);
    run.lastResultAt = finished;
    bottleLiveStatus.textContent = (result.tracks.length ? 'กำลังติดตาม ' + result.tracks.length + ' ขวด' : 'ยังไม่พบขวด')
      + ' · ' + run.fps.toFixed(1) + ' ภาพ/วินาที';
  } catch {
    if (bottleRun !== run) return;
    clearBottleOverlay();
    bottleLiveStatus.textContent = 'เชื่อมต่อโปรแกรมติดตามขวดไม่ได้ · กำลังลองใหม่';
    nextDelay = 900;
  } finally {
    if (bottleRun === run) {
      run.timer = setTimeout(() => trackBottleFrame(run), Math.max(0, nextDelay - (performance.now() - started)));
    }
  }
}

startBottleLive.addEventListener('click', () => {
  if (bottleRun) return;
  bottleRun = {id: crypto.randomUUID(), sent: false, labels: new Map()};
  startBottleLive.disabled = true;
  stopBottleLive.disabled = false;
  legacyVision.hidden = true;
  visibleTracks = [];
  activeTracks = [];
  pendingBoxes = [];
  updateRecordButtons();
  clearBottleOverlay();
  if (!cameraReady && !start.disabled) start.click();
  trackBottleFrame(bottleRun);
});
stopBottleLive.addEventListener('click', () => stopBottleTracking('หยุดติดตามขวดแล้ว'));
