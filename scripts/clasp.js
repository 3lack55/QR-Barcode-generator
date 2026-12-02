// ตัวช่วยเรียก clasp สำหรับ npm scripts
//   npm run push                         → build แล้ว clasp push
//   npm run deploy:init                  → สร้าง deployment ใหม่ แล้วเก็บ ID ไว้ใน .deployment.json
//   npm run deploy -- "ข้อความ deploy"    → อัปเดต deployment เดิม (URL ของ Web App ไม่เปลี่ยน)
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLASP_BIN = path.join(ROOT, 'node_modules/@google/clasp/build/src/index.js');
const DEPLOY_FILE = '.deployment.json';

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

function readDeploymentId() {
  if (!existsSync(DEPLOY_FILE)) return null;
  return JSON.parse(readFileSync(DEPLOY_FILE, 'utf8')).deploymentId || null;
}

function stamp() {
  return new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Bangkok' }).slice(0, 16);
}

const [cmd, ...rest] = process.argv.slice(2);

switch (cmd) {
  case 'push': {
    clasp(['push', '-f']);
    console.log('\n✔ push เสร็จแล้ว — ถ้าต้องการให้ Web App เห็นโค้ดใหม่ ให้รัน: npm run deploy -- "ข้อความ"');
    break;
  }

  case 'deploy:init': {
    const existing = readDeploymentId();
    if (existing) {
      console.log(`มี deployment อยู่แล้ว: ${existing}`);
      console.log(`ถ้าต้องการสร้างใหม่จริง ๆ ให้ลบไฟล์ ${DEPLOY_FILE} แล้วรันอีกครั้ง`);
      break;
    }
    const out = clasp(['deploy', '-d', `initial deployment ${stamp()}`], { capture: true });
    const ids = out.match(/AKfy[\w-]{20,}/g);
    if (!ids) {
      console.error('\n✖ หา deployment ID ในผลลัพธ์ของ clasp ไม่เจอ — ดู ID ได้ด้วย: npx clasp deployments');
      process.exit(1);
    }
    const deploymentId = ids[ids.length - 1];
    writeFileSync(DEPLOY_FILE, JSON.stringify({ deploymentId, createdAt: stamp() }, null, 2) + '\n');
    console.log(`\n✔ เก็บ deployment ID ไว้ใน ${DEPLOY_FILE} แล้ว`);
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
      console.error(`✖ ยังไม่มี ${DEPLOY_FILE} — รัน npm run deploy:init ก่อน`);
      process.exit(1);
    }
    clasp(['deploy', '-i', id, '-d', message]);
    console.log(`\n✔ deploy แล้ว: https://script.google.com/macros/s/${id}/exec`);
    break;
  }

  default:
    console.error('ใช้: node scripts/clasp.js <push | deploy:init | deploy "ข้อความ">');
    process.exit(1);
}
