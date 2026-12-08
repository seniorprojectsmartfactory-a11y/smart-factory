const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

// Read only the local MiR settings needed by this helper; never log .env values.
try {
  const localEnv = readFileSync(resolve(__dirname, '../../../.env'), 'utf8');
  for (const key of ['MIR_112_AUTHORIZATION', 'MIR_130_AUTHORIZATION', 'MIR_130_CONTROL_ENABLED', 'MIR_SOUND_TEST_ENABLED']) {
    if (process.env[key]) continue;
    const line = localEnv.split(/\r?\n/).find(item => item.trim().startsWith(`${key}=`));
    if (!line) continue;
    const value = line.trim().slice(key.length + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
    if (value) process.env[key] = value;
  }
} catch { /* .env is optional; system environment remains supported. */ }

const host = '127.0.0.1';
const port = Number(process.env.MIR_DASHBOARD_PROXY_PORT || 1886);
const dashboardOrigin = process.env.MIR_DASHBOARD_ORIGIN || 'http://127.0.0.1:1881';
const robotIps = ['192.168.242.112', '192.168.242.130'];
const allowedRobots = new Set(robotIps);
const authorizations = new Map();
const allowMiR130MissionStart = process.env.MIR_130_CONTROL_ENABLED === 'true';
const allowSoundTest = process.env.MIR_SOUND_TEST_ENABLED === 'true';
const beepCooldowns = new Map();
const beepMissionName = 'Dashboard Beep 1s';
const beepSoundGuid = 'mirconst-guid-0000-0001-sounds000000';

function normalizeAuthorization(value) {
  const authorization = String(value || '').trim();
  return /^Basic [A-Za-z0-9+/=]+$/.test(authorization) ? authorization : '';
}

for (const [ip, variable] of [
  ['192.168.242.112', 'MIR_112_AUTHORIZATION'],
  ['192.168.242.130', 'MIR_130_AUTHORIZATION'],
]) {
  const authorization = normalizeAuthorization(process.env[variable]);
  if (authorization) authorizations.set(ip, authorization);
}

// Local preview helper: load the .130 example header from an already-downloaded
// schema. The schema path is never sent to the browser and no credential is logged.
if (!authorizations.has('192.168.242.130') && process.env.MIR130_OPENAPI_SCHEMA) {
  const schema = JSON.parse(readFileSync(process.env.MIR130_OPENAPI_SCHEMA, 'utf8'));
  const description = schema?.securityDefinitions?.Basic?.description || '';
  const match = description.match(/authorization\s*:\s*(Basic\s+[A-Za-z0-9+/=]+)/i);
  const authorization = normalizeAuthorization(match?.[1]);
  if (authorization) authorizations.set('192.168.242.130', authorization);
}

function reply(response, status, body, cors = false) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...(cors ? { 'Access-Control-Allow-Origin': dashboardOrigin, Vary: 'Origin' } : {}),
  }).end(JSON.stringify(body));
}

async function mirGet(ip, resource, authorization = '') {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const response = await fetch(`http://${ip}/api/v2.0.0/${resource}`, {
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en_US',
        ...(authorization ? { Authorization: authorization } : {}),
      },
      redirect: 'error',
      signal: controller.signal,
    });
    if (!response.ok) {
      const error = new Error(`MiR returned HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function mirPost(ip, resource, body, authorization) {
  const response = await fetch(`http://${ip}/api/v2.0.0/${resource}`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'Accept-Language': 'en_US', Authorization: authorization },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    const error = new Error(`MiR returned HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

function actionParameter(id, value) {
  return { id, value, input_name: null };
}

function isSafeBeepMission(actions) {
  if (!Array.isArray(actions) || actions.length !== 3) return false;
  const params = action => Array.isArray(action.parameters) ? Object.fromEntries(action.parameters.map(item => [item.id, item.value])) : {};
  const sound = params(actions[0]);
  const wait = params(actions[1]);
  return actions[0].action_type === 'sound'
    && sound.sound === beepSoundGuid
    && Number(sound.volume) === 40
    && sound.mode === 'custom'
    && sound.duration === '00:00:01.000000'
    && actions[1].action_type === 'wait'
    && wait.time === '00:00:01.100000'
    && actions[2].action_type === 'sound_stop';
}

async function ensureBeepMission(ip, authorization) {
  const missions = await mirGet(ip, 'missions', authorization);
  if (!Array.isArray(missions)) throw new Error('mission_list_unavailable');
  const existing = missions.find(item => item?.name === beepMissionName);
  if (existing?.guid) {
    const actions = await mirGet(ip, `missions/${encodeURIComponent(existing.guid)}/actions`, authorization);
    if (!isSafeBeepMission(actions)) throw new Error('beep_mission_unsafe');
    return existing.guid;
  }

  const groups = await mirGet(ip, 'mission_groups', authorization);
  const soundGroup = Array.isArray(groups) ? groups.find(group => group.name === 'Sound/Light') : null;
  if (!soundGroup?.guid) throw new Error('sound_group_unavailable');
  const created = await mirPost(ip, 'missions', {
    name: beepMissionName,
    group_id: soundGroup.guid,
    description: 'One-second Beep test from Smart Factory WebApp; sound only, no movement',
    hidden: true,
  }, authorization);
  const missionId = String(created?.guid || '');
  if (!missionId) throw new Error('beep_mission_create_failed');
  const actionGuid = () => require('node:crypto').randomUUID();
  const specs = [
    { action_type: 'sound', priority: 1, parameters: [
      actionParameter('sound', beepSoundGuid), actionParameter('volume', 40),
      actionParameter('mode', 'custom'), actionParameter('duration', '00:00:01.000000'),
    ] },
    { action_type: 'wait', priority: 2, parameters: [actionParameter('time', '00:00:01.100000')] },
    { action_type: 'sound_stop', priority: 3, parameters: [] },
  ];
  for (const spec of specs) {
    const parameters = spec.parameters.map(item => ({ ...item, guid: actionGuid() }));
    await mirPost(ip, `missions/${encodeURIComponent(missionId)}/actions`, {
      action_type: spec.action_type, mission_id: missionId, priority: spec.priority, parameters,
    }, authorization);
  }
  const actions = await mirGet(ip, `missions/${encodeURIComponent(missionId)}/actions`, authorization);
  if (!isSafeBeepMission(actions)) throw new Error('beep_mission_unsafe');
  return missionId;
}

async function readAccess(ip) {
    let status;
    try {
      status = await mirGet(ip, 'status');
    } catch {
      return { ip, authentication: 'unavailable', permissionCount: null, permissionTypes: [], state: 'Offline', joystickApi: false };
    }
  const authorization = authorizations.get(ip) || '';
  const result = {
    ip,
    robotName: String(status.robot_name || ip),
    state: String(status.state_text || 'Unknown'),
    mode: String(status.mode_text || 'Unknown'),
    battery: Number(status.battery_percentage),
    authentication: authorization ? 'checking' : 'status-only',
    permissionCount: null,
    permissionTypes: [],
    joystickApi: false,
    joystickOwner: Boolean(status.joystick_web_session_id),
    missionUpdate: false,
    missionQueueUpdate: false,
    soundUpdate: false,
  };
  if (!authorization) return result;
  try {
    const [me, permissions] = await Promise.all([
      mirGet(ip, 'users/me', authorization),
      mirGet(ip, 'users/me/permissions', authorization),
    ]);
    const rows = Array.isArray(permissions) ? permissions : [];
    const endpointTypes = new Set(rows.map(item => `${item.endpoint || item.url}|${item.permission_type}`));
    result.authentication = 'accepted';
    result.username = String(me.username || 'authenticated');
    result.group = String(me.user_group_name || me.group_name || me.user_group || '');
    result.permissionCount = endpointTypes.size;
    result.permissionTypes = [...new Set(rows.map(item => item.permission_type).filter(Boolean))].sort();
    result.missionQueueUpdate = rows.some(item =>
      (item.endpoint === '/mission_queue' || item.url === '/mission_queue') && item.permission_type === 'UPDATE');
    result.missionUpdate = rows.some(item =>
      (item.endpoint === '/missions' || item.url === '/missions') && item.permission_type === 'UPDATE');
    result.soundUpdate = rows.some(item =>
      (item.endpoint === '/sounds' || item.url === '/sounds') && item.permission_type === 'UPDATE');
    result.joystickApi = rows.some(item =>
      (item.endpoint === '/status' || item.url === '/status') && item.permission_type === 'UPDATE');
  } catch (error) {
    result.authentication = error.status === 401 ? 'rejected (401)' : 'unavailable';
  }
  return result;
}

createServer(async (request, response) => {
  const url = new URL(request.url, `http://${host}:${port}`);
  if (url.pathname === '/health') {
    if (request.method !== 'GET') return reply(response, 405, { error: 'method_not_allowed' });
    if (request.headers.origin && request.headers.origin !== dashboardOrigin) return reply(response, 403, { error: 'invalid_origin' });
    const robotAccess = await Promise.all(robotIps.map(readAccess));
    const access130 = robotAccess.find(item => item.ip === '192.168.242.130') || {};
    const missionStartEnabled = allowMiR130MissionStart
      && access130.authentication === 'accepted'
      && access130.missionQueueUpdate === true;
    const soundTestEnabled = allowSoundTest && robotAccess.every(robot =>
      robot.authentication === 'accepted' && robot.missionUpdate && robot.missionQueueUpdate && robot.soundUpdate);
    return reply(response, 200, {
      ok: true,
      mode: missionStartEnabled ? 'limited-mission-control' : 'read-only',
      robots: robotIps,
      authenticatedRobots: [...authorizations.keys()],
      missionStartEnabled,
      soundTestEnabled,
      robotStates: robotAccess.map(robot => ({ ip: robot.ip, state: robot.state, battery: robot.battery, joystickOwner: robot.joystickOwner })),
    }, request.headers.origin === dashboardOrigin);
  }

  if (url.pathname === '/api/route-editor/beep') {
    if (request.method === 'OPTIONS') {
      if (request.headers.origin !== dashboardOrigin) return reply(response, 403, { error: 'invalid_origin' });
      response.writeHead(204, {
        'Access-Control-Allow-Origin': dashboardOrigin,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '600',
        Vary: 'Origin',
      }).end();
      return;
    }
    if (request.method !== 'POST') return reply(response, 405, { error: 'method_not_allowed' });
    if (request.headers.origin !== dashboardOrigin) return reply(response, 403, { error: 'invalid_origin' });
    if (!allowSoundTest) return reply(response, 403, { error: 'sound_test_disabled' }, true);
    if (!String(request.headers['content-type'] || '').toLowerCase().includes('application/json')) {
      return reply(response, 415, { error: 'json_required' }, true);
    }
    try {
      let raw = '';
      for await (const chunk of request) {
        raw += chunk;
        if (raw.length > 1024) return reply(response, 413, { error: 'request_too_large' }, true);
      }
      const body = JSON.parse(raw || '{}');
      const ip = String(body.robotIp || '');
      const confirmation = ip === '192.168.242.112' ? 'BEEP MIR 112' : ip === '192.168.242.130' ? 'BEEP MIR 130' : '';
      if (!allowedRobots.has(ip) || !confirmation || body.confirmation !== confirmation) {
        return reply(response, 400, { error: 'confirmation_required' }, true);
      }
      const lastSentAt = beepCooldowns.get(ip) || 0;
      if (Date.now() - lastSentAt < 10000) return reply(response, 429, { error: 'cooldown' }, true);
      const authorization = authorizations.get(ip) || '';
      if (!authorization) return reply(response, 403, { error: 'account_missing' }, true);
      const access = await readAccess(ip);
      if (access.authentication !== 'accepted' || !access.missionUpdate || !access.missionQueueUpdate || !access.soundUpdate) {
        return reply(response, 403, { error: 'permission_missing' }, true);
      }
      const checkRobotReady = async () => {
        const [status, queue] = await Promise.all([
          mirGet(ip, 'status', authorization),
          mirGet(ip, 'mission_queue', authorization),
        ]);
        const state = String(status.state_text || '').trim().toLowerCase();
        const terminal = new Set(['done', 'aborted', 'failed', 'cancelled', 'canceled', 'completed', 'skipped']);
        const active = Array.isArray(queue) ? queue.filter(item => !terminal.has(String(item?.state || '').trim().toLowerCase())) : null;
        if (!Array.isArray(queue)) throw new Error('queue_unavailable');
        if (!['ready', 'idle'].includes(state)) return { error: 'robot_not_idle', state: status.state_text || 'Unknown' };
        if (status.joystick_web_session_id || active.length) return { error: 'robot_busy' };
        return { status };
      };
      const initial = await checkRobotReady();
      if (initial.error) return reply(response, 409, initial, true);
      const missionId = await ensureBeepMission(ip, authorization);
      const finalCheck = await checkRobotReady();
      if (finalCheck.error) return reply(response, 409, finalCheck, true);
      const queued = await mirPost(ip, 'mission_queue', {
        mission_id: missionId,
        description: 'Smart Factory WebApp one-second Beep test (sound only)',
      }, authorization);
      beepCooldowns.set(ip, Date.now());
      return reply(response, 201, { accepted: true, robotIp: ip, missionName: beepMissionName, queueId: queued?.id ?? null }, true);
    } catch (error) {
      const status = Number(error.status) || 0;
      const errorCode = ['beep_mission_unsafe', 'sound_group_unavailable', 'queue_unavailable', 'mission_list_unavailable'].includes(error.message)
        ? error.message : status === 401 || status === 403 ? 'mir_permission_rejected' : 'mir_unavailable';
      return reply(response, 502, { error: errorCode, status }, true);
    }
  }

  // The sole write action is an explicitly confirmed queue of an existing mission
  // on MiR 130. No joystick, arbitrary API path, or other robot control is exposed.
  if (url.pathname === '/api/route-editor/mission-start') {
    if (request.method === 'OPTIONS') {
      if (request.headers.origin !== dashboardOrigin) return reply(response, 403, { error: 'invalid_origin' });
      response.writeHead(204, {
        'Access-Control-Allow-Origin': dashboardOrigin,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '600',
        Vary: 'Origin',
      }).end();
      return;
    }
    if (request.method !== 'POST') return reply(response, 405, { error: 'method_not_allowed' });
    if (request.headers.origin !== dashboardOrigin) return reply(response, 403, { error: 'invalid_origin' });
    if (!allowMiR130MissionStart) return reply(response, 403, { error: 'control_disabled' }, true);
    const authorization = authorizations.get('192.168.242.130') || '';
    if (!authorization) return reply(response, 403, { error: 'account_missing' }, true);
    if (!String(request.headers['content-type'] || '').toLowerCase().includes('application/json')) {
      return reply(response, 415, { error: 'json_required' }, true);
    }
    try {
      let raw = '';
      for await (const chunk of request) {
        raw += chunk;
        if (raw.length > 4096) return reply(response, 413, { error: 'request_too_large' }, true);
      }
      const body = JSON.parse(raw || '{}');
      if (body.robotIp !== '192.168.242.130' || body.confirmation !== 'START MIR 130') {
        return reply(response, 400, { error: 'confirmation_required' }, true);
      }
      // MiR mission GUIDs are not always RFC UUIDs (built-in IDs use values such
      // as "mirconst-guid-0000-0001-actionlist00"). Accept safe opaque IDs here;
      // the exact ID is then authorized only if it exists in this robot's live
      // /missions response below.
      if (typeof body.missionId !== 'string'
        || body.missionId.length > 128
        || !/^[A-Za-z0-9_-]+$/.test(body.missionId)) {
        return reply(response, 400, { error: 'invalid_mission' }, true);
      }

      const [status, queue, missions] = await Promise.all([
        mirGet('192.168.242.130', 'status'),
        mirGet('192.168.242.130', 'mission_queue', authorization),
        mirGet('192.168.242.130', 'missions', authorization),
      ]);
      const state = String(status.state_text || '').trim().toLowerCase();
      if (!['ready', 'idle'].includes(state)) {
        return reply(response, 409, { error: 'robot_not_idle', state: status.state_text || 'Unknown' }, true);
      }
      const terminalQueueStates = new Set(['done', 'aborted', 'failed', 'cancelled', 'canceled', 'completed', 'skipped']);
      const activeQueue = Array.isArray(queue)
        ? queue.filter(item => !terminalQueueStates.has(String(item?.state || '').trim().toLowerCase()))
        : null;
      if (!Array.isArray(queue)) return reply(response, 502, { error: 'queue_unavailable' }, true);
      if (status.joystick_web_session_id || activeQueue.length > 0) {
        return reply(response, 409, { error: 'robot_busy' }, true);
      }
      const mission = Array.isArray(missions) && missions.find(item => item?.guid === body.missionId);
      if (!mission) return reply(response, 404, { error: 'mission_not_found', message: 'Mission ID is not in the live MiR mission list' }, true);

      const result = await fetch('http://192.168.242.130/api/v2.0.0/mission_queue', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: authorization },
        body: JSON.stringify({ mission_id: mission.guid, description: 'Started from local Smart Factory Route Dashboard' }),
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      if (!result.ok) return reply(response, 502, { error: 'mir_rejected', status: result.status }, true);
      const queued = await result.json();
      return reply(response, 201, { accepted: true, robotIp: '192.168.242.130', missionName: String(mission.name), queueId: queued.id ?? null }, true);
    } catch (error) {
      return reply(response, 502, { error: 'mir_unavailable', status: Number(error.status) || 0 }, true);
    }
  }

  if (request.method !== 'GET') return reply(response, 405, { error: 'read_only' });

  const resources = new Map([
    ['/api/route-editor/position', 'position'],
    ['/api/route-editor/map', 'map'],
    ['/api/route-editor/missions', 'missions'],
    ['/api/route-editor/access', 'access'],
  ]);
  const resource = resources.get(url.pathname);
  if (!resource) return reply(response, 404, { error: 'not_found' });
  if (request.headers.origin !== dashboardOrigin) return reply(response, 403, { error: 'invalid_origin' });

  if (resource === 'access') {
    try {
      const robots = await Promise.all(robotIps.map(readAccess));
      return reply(response, 200, { robots, gatewayMode: 'read-only' }, true);
    } catch {
      return reply(response, 502, { error: 'mir_unavailable' }, true);
    }
  }

  const ip = url.searchParams.get('ip') || '192.168.242.130';
  const mapId = url.searchParams.get('mapId') || '';
  if (!allowedRobots.has(ip)) return reply(response, 400, { error: 'invalid_robot' }, true);
  if (resource === 'map' && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(mapId)) {
    return reply(response, 400, { error: 'invalid_map' }, true);
  }

  const authorization = authorizations.get(ip) || '';
  if ((resource === 'map' || resource === 'missions') && !authorization) {
    return reply(response, 403, { error: 'account_missing' }, true);
  }

  try {
    if (resource === 'position') {
      const data = await mirGet(ip, 'status');
      const x = Number(data?.position?.x);
      const y = Number(data?.position?.y);
      const heading = Number(data?.position?.orientation);
      if (![x, y, heading].every(Number.isFinite)) throw new Error('position_missing');
      return reply(response, 200, {
        x,
        y,
        heading,
        mapId: String(data.map_id || ''),
        robotName: String(data.robot_name || ip),
        robotModel: String(data.robot_model || ''),
        state: String(data.state_text || 'Unknown'),
        mode: String(data.mode_text || 'Unknown'),
        battery: Number(data.battery_percentage),
        joystickOwner: Boolean(data.joystick_web_session_id),
        updatedAt: new Date().toISOString(),
      }, true);
    }
    if (resource === 'map') {
      const data = await mirGet(ip, `maps/${encodeURIComponent(mapId)}`, authorization);
      if (!data.map || !(Number(data.resolution) > 0)) throw new Error('map_missing');
      return reply(response, 200, {
        image: String(data.map),
        resolution: Number(data.resolution),
        originX: Number(data.origin_x),
        originY: Number(data.origin_y),
        originTheta: Number(data.origin_theta),
      }, true);
    }
    const data = await mirGet(ip, 'missions', authorization);
    const missions = Array.isArray(data)
      ? data.filter(item => item?.guid && item?.name).map(item => ({ id: String(item.guid), name: String(item.name) }))
      : [];
    return reply(response, 200, { missions }, true);
  } catch (error) {
    return reply(response, 502, { error: 'mir_unavailable', status: Number(error.status) || 0 }, true);
  }
}).listen(port, host, () => {
  console.log(`MiR dashboard proxy listening on http://${host}:${port} (read-only)`);
});
