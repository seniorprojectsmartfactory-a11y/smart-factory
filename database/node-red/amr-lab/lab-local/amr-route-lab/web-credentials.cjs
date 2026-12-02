const { execFile } = require('node:child_process');
const { readdir } = require('node:fs/promises');
const { isIPv4 } = require('node:net');
const { join } = require('node:path');

function privateIp(ip) {
  if (typeof ip !== 'string' || !isIPv4(ip)) return false;
  const [first, second] = ip.split('.').map(Number);
  return first === 10 || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168);
}

async function listCredentials() {
  const folder = join(process.env.LOCALAPPDATA, 'AMR Route Lab');
  try {
    const entries = await readdir(folder, { withFileTypes: true });
    return entries.filter(entry => entry.isFile()).map(entry => {
      if (entry.name === 'MiR105.credential') return '192.0.2.105';
      return /^MiR-(.+)\.credential$/.exec(entry.name)?.[1];
    }).filter(privateIp).sort();
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function saveCredential(request) {
  let body = '';
  let form;
  try {
    request.setEncoding('utf8');
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 4096) return [413, 'ข้อมูลมากเกินไป'];
    }
    form = JSON.parse(body);
  } catch {
    return [400, 'อ่านข้อมูลแบบฟอร์มไม่ได้'];
  }
  const { ip, username, secret, mode } = form ?? {};
  if (!privateIp(ip) || typeof secret !== 'string' || !secret.length || secret.length > 1024
    || (mode !== 'password' && mode !== 'header')
    || (mode === 'password' && (typeof username !== 'string' || !username.trim() || username.length > 128 || username.includes(':')))
    || (mode === 'header' && !/^Basic [A-Za-z0-9+/]+=*$/.test(secret))) {
    return [400, 'ตรวจ IP ภายใน Lab และข้อมูลบัญชี MiR อีกครั้ง'];
  }
  const output = await new Promise(resolve => {
    const env = { ...process.env };
    delete env.AMR105_AUTHORIZATION;
    const child = execFile('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', join(__dirname, 'Save-WebMiRCredential.ps1'),
    ], { env, windowsHide: true, timeout: 15000 }, (error, stdout) => {
      const result = stdout.trim();
      resolve(error && result === 'saved' ? 'storage' : result);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify({ ip, username: mode === 'password' ? username.trim() : '', secret, mode }));
  });
  if (output === 'saved') return [200, 'ตรวจสิทธิ์อ่าน Mission และบันทึกบัญชีแบบเข้ารหัสแล้ว'];
  if (output === 'check:401' || output === 'check:403') {
    return [422, 'MiR ปฏิเสธบัญชีหรือสิทธิ์อ่าน Mission (' + output.slice(6) + ') ข้อมูลเดิมยังอยู่'];
  }
  if (output.startsWith('check:')) return [502, 'ตรวจบัญชีกับ MiR ไม่สำเร็จ ข้อมูลเดิมยังอยู่'];
  return [500, 'บันทึกบัญชีบนเครื่อง Lab ไม่สำเร็จ'];
}

module.exports = { listCredentials, saveCredential };
