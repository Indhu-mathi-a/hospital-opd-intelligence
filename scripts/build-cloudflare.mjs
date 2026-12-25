import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'dist');

function run(cmd, cwd, extraEnv = {}) {
  console.log(`\n> [${path.basename(cwd)}] ${cmd}`);
  execSync(cmd, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
}

function ensureDeps(appDir) {
  const nodeModules = path.join(appDir, 'node_modules');
  if (!fs.existsSync(nodeModules)) {
    const lockFile = path.join(appDir, 'package-lock.json');
    run(fs.existsSync(lockFile) ? 'npm ci' : 'npm install', appDir);
  }
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

const landingDir = path.join(rootDir, 'landing-app');
const patientDir = path.join(rootDir, 'patient-app');
const hospitalDir = path.join(rootDir, 'hospital-app');

ensureDeps(landingDir);
ensureDeps(patientDir);
ensureDeps(hospitalDir);

run('npm run build', landingDir);
run('npm run build', patientDir, { VITE_BASE_PATH: '/patient' });
run('npm run build', hospitalDir, { VITE_BASE_PATH: '/hospital' });

fs.rmSync(outDir, { recursive: true, force: true });
copyDir(path.join(landingDir, 'dist'), outDir);
copyDir(path.join(patientDir, 'dist'), path.join(outDir, 'patient'));
copyDir(path.join(hospitalDir, 'dist'), path.join(outDir, 'hospital'));

const redirects = [
  '/patient/* /patient/index.html 200',
  '/hospital/* /hospital/index.html 200',
  '/* /index.html 200',
  '',
].join('\n');

const headers = [
  '/*',
  '  X-Content-Type-Options: nosniff',
  '  X-Frame-Options: SAMEORIGIN',
  '  Referrer-Policy: strict-origin-when-cross-origin',
  '',
  '/assets/*',
  '  Cache-Control: public, max-age=31536000, immutable',
  '',
  '/patient/assets/*',
  '  Cache-Control: public, max-age=31536000, immutable',
  '',
  '/hospital/assets/*',
  '  Cache-Control: public, max-age=31536000, immutable',
  '',
].join('\n');

fs.writeFileSync(path.join(outDir, '_redirects'), redirects, 'utf8');
fs.writeFileSync(path.join(outDir, '_headers'), headers, 'utf8');

console.log('\nCloudflare Pages unified bundle created at:', outDir);
