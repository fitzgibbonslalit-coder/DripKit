import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const isRelease = process.argv.includes('--release');
const isOffline = process.env.VAULTPULSE_OFFLINE === '1' || process.env.DRIPKIT_OFFLINE === '1';

const targetFlagIdx = process.argv.indexOf('--target');
const explicitTarget =
  (targetFlagIdx !== -1 && process.argv[targetFlagIdx + 1]) ||
  process.env.TAURI_ENV_TARGET_TRIPLE ||
  '';

function resolveTargetTriple() {
  if (explicitTarget.trim()) {
    return explicitTarget.trim();
  }
  const rustcInfo = execFileSync('rustc', ['-vV'], { encoding: 'utf8' });
  const hostLine = rustcInfo
    .split(/\r?\n/)
    .find((line) => line.startsWith('host:'));
  if (!hostLine) {
    throw new Error('Could not determine Rust host target triple from `rustc -vV`.');
  }
  return hostLine.slice('host:'.length).trim();
}

const triple = resolveTargetTriple();
const hasCustomTarget = Boolean(explicitTarget.trim());

const cargoArgs = [
  'build',
  ...(isRelease ? ['--release'] : []),
  ...(isOffline ? ['--offline'] : []),
  ...(hasCustomTarget ? ['--target', triple] : []),
  '--manifest-path',
  path.join(ROOT_DIR, 'crates/vaultpulse-desktop/Cargo.toml'),
];

console.log(`[prepare-sidecar] cargo ${cargoArgs.join(' ')}`);
const buildRes = spawnSync('cargo', cargoArgs, {
  cwd: ROOT_DIR,
  stdio: 'inherit',
});
if (buildRes.status !== 0) {
  process.exit(buildRes.status ?? 1);
}

const exeSuffix = triple.includes('windows') ? '.exe' : '';
const profileDir = isRelease ? 'release' : 'debug';
const srcBin = hasCustomTarget
  ? path.join(
      ROOT_DIR,
      'crates/vaultpulse-desktop/target',
      triple,
      profileDir,
      `vaultpulse-desktop${exeSuffix}`,
    )
  : path.join(
      ROOT_DIR,
      'crates/vaultpulse-desktop/target',
      profileDir,
      `vaultpulse-desktop${exeSuffix}`,
    );

if (!fs.existsSync(srcBin)) {
  throw new Error(`Built sidecar binary not found at: ${srcBin}`);
}

const outDir = path.join(ROOT_DIR, 'src-tauri/binaries');
fs.mkdirSync(outDir, { recursive: true });
const dstBin = path.join(outDir, `vaultpulse-desktop-${triple}${exeSuffix}`);
fs.copyFileSync(srcBin, dstBin);
if (!triple.includes('windows')) {
  fs.chmodSync(dstBin, 0o755);
}

console.log(`[prepare-sidecar] Staged ${dstBin}`);
