// ตัวช่วยเรียก clasp สำหรับ npm scripts
//   npm run push                         → build แล้ว clasp push
//   npm run deploy:init                  → สร้าง deployment ใหม่ แล้วเก็บ deploymentId ไว้ใน .clasp.json
//   npm run deploy -- "ข้อความ deploy"    → build + push + อัปเดต deployment เดิม (URL ของ Web App ไม่เปลี่ยน)
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLASP_BIN = path.join(ROOT, 'node_modules/@google/clasp/build/src/index.js');
const CLASP_FILE = path.join(ROOT, '.clasp.json'); // เก็บ deploymentId ไว้คู่กับ scriptId

// เรียก clasp ผ่าน node โดยตรง (ไม่ผ่าน shell) เพื่อให้ข้อความภาษาไทย/เครื่องหมายคำพูดส่งไปครบ
function clasp(args, { capture = false } = {}) {
  const res = spawnSync(process.execPath, [CLASP_BIN, ...args], {
    stdio: capture ? ['inherit', 'pipe', 'pipe'] : 'inherit',
    encoding: 'utf8',
  });
  if (capture) {
    process.stdout.write(res.stdout || '');
    process.stderr.write(res.stderr || '');
  }
  if (res.status !== 0) {
    console.error(`\n✖ clasp ${args[0]} ล้มเหลว (exit ${res.status})`);
    process.exit(res.status ?? 1);
  }
  return `${res.stdout || ''}\n${res.stderr || ''}`;
}

// build หน้าเว็บ (เรียก vite ผ่าน node ตรง ๆ เพราะชื่อโฟลเดอร์มี & ซึ่งทำให้ npm บน Windows สะดุด)
function build() {
  const steps = [
    [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'build'],
    [path.join(ROOT, 'scripts/copy-server.js')],
  ];
  for (const args of steps) {
    const res = spawnSync(process.execPath, args, { stdio: 'inherit', cwd: ROOT });
    if (res.status !== 0) {
      console.error('\n✖ build ล้มเหลว ยังไม่ได้ push และ deploy');
      process.exit(res.status ?? 1);
    }
  }
}

function readClaspConfig() {
  if (!existsSync(CLASP_FILE)) {
    console.error('✖ ไม่พบ .clasp.json');
    process.exit(1);
  }
  return JSON.parse(readFileSync(CLASP_FILE, 'utf8'));
}

function readDeploymentId() {
  return readClaspConfig().deploymentId || null;
}

function saveDeploymentId(deploymentId) {
  const config = readClaspConfig();
  config.deploymentId = deploymentId;
  writeFileSync(CLASP_FILE, JSON.stringify(config, null, 2) + '\n');
}

function stamp() {
  return new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Bangkok' }).slice(0, 16);
}

const [cmd, ...rest] = process.argv.slice(2);

switch (cmd) {
  case 'push': {
    clasp(['push', '-f']);
    console.log('\n✔ push เสร็จแล้ว (URL /exec ยังเป็นเวอร์ชันเดิม) — ถ้าต้องการให้ผู้ใช้เห็นโค้ดใหม่ ให้รัน: npm run deploy -- "ข้อความ"');
    break;
  }

  case 'deploy:init': {
    const existing = readDeploymentId();
    if (existing) {
      console.log(`มี deployment อยู่แล้ว: ${existing}`);
      console.log('ถ้าต้องการสร้างใหม่จริง ๆ ให้ลบ "deploymentId" ออกจาก .clasp.json แล้วรันอีกครั้ง');
      break;
    }
    const out = clasp(['deploy', '-d', `initial deployment ${stamp()}`], { capture: true });
    const ids = out.match(/AKfy[\w-]{20,}/g);
    if (!ids) {
      console.error('\n✖ หา deployment ID ในผลลัพธ์ของ clasp ไม่เจอ — ดู ID ได้ด้วย: npx clasp deployments');
      process.exit(1);
    }
    const deploymentId = ids[ids.length - 1];
    saveDeploymentId(deploymentId);
    console.log('\n✔ เก็บ deploymentId ไว้ใน .clasp.json แล้ว');
    console.log(`  URL: https://script.google.com/macros/s/${deploymentId}/exec`);
    break;
  }

  case 'deploy': {
    const message = rest.join(' ').trim();
    if (!message) {
      console.error('✖ ใส่ข้อความ deploy ด้วย เช่น: npm run deploy -- "แก้ปุ่มดาวน์โหลด"');
      process.exit(1);
    }
    const id = readDeploymentId();
    if (!id) {
      console.error('✖ ยังไม่มี "deploymentId" ใน .clasp.json — รัน npm run deploy:init ก่อน');
      process.exit(1);
    }
    console.log('▶ 1/3 build');
    build();
    console.log('\n▶ 2/3 push ขึ้น Apps Script');
    clasp(['push', '-f']);
    console.log('\n▶ 3/3 deploy');
    clasp(['deploy', '-i', id, '-d', message]);
    console.log(`\n✔ deploy แล้ว: https://script.google.com/macros/s/${id}/exec`);
    console.log('  ถ้าหน้าเว็บยังเป็นแบบเดิม ให้กด Ctrl+F5 เพื่อโหลดใหม่โดยไม่ใช้ cache');
    break;
  }

  default:
    console.error('ใช้: node scripts/clasp.js <push | deploy:init | deploy "ข้อความ">');
    process.exit(1);
}
