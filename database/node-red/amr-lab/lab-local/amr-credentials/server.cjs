const { execFile } = require('node:child_process');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { listCredentials, saveCredential } = require('../amr-route-lab/web-credentials.cjs');

// The credential helper launches Windows PowerShell. Let it use its own modules.
delete process.env.PSModulePath;

const port = 1886;
const host = '127.0.0.1:' + port;
const origin = 'http://' + host;
const page = readFileSync(join(__dirname, 'index.html'));
const repo = join(__dirname, '../../../../..');
const joystickPage = join(repo, 'dashboard/web-app/lab-local/joystick-test.html');
const simulationPage = join(repo, 'dashboard/web-app/joystick-preview.html');
const floorPlan = '/robotics/amr/route-lab/maps/floor9/floor9-clean-plan.png';

function json(response, status, body, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  }).end(JSON.stringify(body));
}

createServer(async (request, response) => {
  if (request.headers.host !== host) {
    return json(response, 403, { message: 'เปิดหน้าจัดการบัญชีจากเครื่อง Lab' });
  }
  const url = new URL(origin + request.url);
  const resource = new Map([
    ['/api/route-editor/missions', 'missions'],
    ['/api/route-editor/position', 'status'],
    ['/api/route-editor/map', 'map'],
  ]).get(url.pathname);
  if (request.method === 'GET' && resource) {
    const editorOrigin = 'http://127.0.0.1:1881';
    const sameOrigin = request.headers['sec-fetch-site'] === 'same-origin'
      && (!request.headers.origin || request.headers.origin === origin);
    if (request.headers.origin !== editorOrigin && !sameOrigin) {
      return json(response, 403, { error: 'invalid_origin' });
    }
    const headers = { 'Access-Control-Allow-Origin': editorOrigin, Vary: 'Origin' };
    const ip = url.searchParams.get('ip') ?? '192.0.2.167';
    const mapId = url.searchParams.get('mapId') ?? '';
    const knownIps = ['192.0.2.167', '192.0.2.105', '192.0.2.130', '192.0.2.112'];
    if (!knownIps.includes(ip) || (resource === 'map' && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(mapId))) {
      return json(response, 400, { error: 'invalid_robot_or_map' }, headers);
    }
    execFile('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', join(__dirname, 'Read-MiRMissions.ps1'), '-Resource', resource, '-RobotIp', ip,
      ...(resource === 'map' ? ['-MapId', mapId] : []),
    ], { windowsHide: true, timeout: 12000, maxBuffer: 8 * 1024 * 1024 }, (error, stdout) => {
      if (error) return json(response, 502, { error: 'mir_unavailable' }, headers);
      try {
        const result = JSON.parse(stdout);
        return json(response, result.error ? 502 : 200, result, headers);
      } catch {
        return json(response, 502, { error: 'mir_unavailable' }, headers);
      }
    });
    return;
  }
  if (request.url === '/api/credentials') {
    try {
      if (request.method === 'GET') return json(response, 200, { robots: await listCredentials() });
      if (request.method === 'POST') {
        if (request.headers.origin !== origin || request.headers['content-type'] !== 'application/json') {
          return json(response, 403, { message: 'บันทึกบัญชีจากหน้าจัดการบัญชี MiR เท่านั้น' });
        }
        const [status, message] = await saveCredential(request);
        return json(response, status, { message });
      }
      return json(response, 405, { message: 'วิธีเรียกใช้งานไม่รองรับ' });
    } catch {
      return json(response, 500, { message: 'เข้าถึงที่เก็บบัญชีบนเครื่อง Lab ไม่สำเร็จ' });
    }
  }
  if (request.method === 'GET' && request.url === floorPlan) {
    response.writeHead(200, { 'Content-Type': 'image/png' })
      .end(readFileSync(join(repo, floorPlan.slice(1))));
    return;
  }
  const joystick = request.url === '/amr/joystick-test';
  const simulation = request.url === '/amr/joystick-simulation';
  if (request.method === 'GET' && (request.url === '/' || joystick || simulation)) {
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
    }).end(joystick || simulation ? readFileSync(joystick ? joystickPage : simulationPage) : page);
    return;
  }
  json(response, 404, { message: 'ไม่พบหน้า' });
}).listen(port, '127.0.0.1', () => console.log('MiR Credentials: ' + origin));
