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
    env: {
      ...process.env,
      ...extraEnv,
    },
  });
}

function buildApp(folderName, basePath) {
  const appDir = path.join(rootDir, folderName);
  const hasNodeModules = fs.existsSync(path.join(appDir, 'node_modules'));
  const forceInstall = process.env.NETLIFY === 'true' || process.env.CI === 'true';

  if (!hasNodeModules || forceInstall) {
    const hasLock = fs.existsSync(path.join(appDir, 'package-lock.json'));
    const installCmd = hasLock ? 'npm ci --no-audit --no-fund' : 'npm install --no-audit --no-fund';
    run(installCmd, appDir);
  }

  run('npm run build', appDir, {
    VITE_BASE_PATH: basePath,
  });

  return path.join(appDir, 'dist');
}

function copyDirClean(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
  const nestedRedirects = path.join(dest, '_redirects');
  if (fs.existsSync(nestedRedirects)) {
    fs.rmSync(nestedRedirects, { force: true });
  }
}

console.log('Building unified Hospital OPD Intelligence bundle for Netlify...');
if ((process.env.NETLIFY === 'true' || process.env.CI === 'true') && !process.env.VITE_API_BASE_URL) {
  console.warn(
    '[WARN] VITE_API_BASE_URL is not set. Configure VITE_API_BASE_URL in Netlify Site Environment Variables so the portals connect to your deployed FastAPI backend.'
  );
}
fs.rmSync(outDir, { recursive: true, force: true });

const landingDist = buildApp('landing-app', '/');
const patientDist = buildApp('patient-app', '/patient/');
const hospitalDist = buildApp('hospital-app', '/hospital/');

copyDirClean(landingDist, outDir);
copyDirClean(patientDist, path.join(outDir, 'patient'));
copyDirClean(hospitalDist, path.join(outDir, 'hospital'));

const redirectsContent = [
  '/patient    /patient/index.html   200',
  '/patient/*  /patient/index.html   200',
  '/hospital   /hospital/index.html  200',
  '/hospital/* /hospital/index.html  200',
  '/*          /index.html           200',
  '',
].join('\n');

fs.writeFileSync(path.join(outDir, '_redirects'), redirectsContent, 'utf8');
console.log(`\nUnified Netlify publish bundle ready at: ${outDir}`);
