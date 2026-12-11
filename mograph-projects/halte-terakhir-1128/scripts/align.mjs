#!/usr/bin/env node
// Word-level timestamps for the narration.
//   npm run align -- --setup                                 prepare Python + download the ~350 MB model (repeatable)
//   npm run align -- <voice-over> <script.clean.txt>         write src/words.json for <WordCaptions> and at('phrase')
// Uses a private .venv (numpy + onnxruntime) when possible, otherwise the system Python. The model cache
// (~/.cache/kreatorlab-models) is shared with Kreatorlab Video Editor. In a Claude chat sandbox run --setup first and
// repeat it until it prints MODEL READY: an interrupted download or unpack simply continues on the next run.
// Never fatal for the video: without Python, pip or network it prints WORD TIMING NOT AVAILABLE (exit 3) and
// the project keeps estimated caption timing.
import {spawnSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const setupOnly = argv.includes('--setup');
const [vo, script] = argv.filter((a) => !a.startsWith('--'));
if (!setupOnly && (!vo || !script)) {
  console.error('Usage: npm run align -- --setup   |   npm run align -- <voice-over.mp3|wav|m4a> <script.clean.txt>');
  process.exit(2);
}
if (!setupOnly) for (const f of [vo, script]) if (!existsSync(f)) { console.error(`File not found: ${f}`); process.exit(2); }

const win = process.platform === 'win32';
const venvPy = path.resolve('.venv', win ? 'Scripts/python.exe' : 'bin/python');
const run = (cmd, args) => spawnSync(cmd, args, {stdio: 'inherit', windowsHide: true});
const quiet = (cmd, args) => spawnSync(cmd, args, {stdio: 'ignore', windowsHide: true}).status === 0;
const hasLibs = (cmd, pre = []) => quiet(cmd, [...pre, '-c', 'import numpy, onnxruntime']);
const hasNumpy = (cmd, pre = []) => quiet(cmd, [...pre, '-c', 'import numpy']);
const chat = existsSync('/mnt/user-data/outputs');
// v1.18 offline engine pack: no internet at all, so never try pip or the model download and never ask for network
// permission; the aligner's numpy-only fallback spreads the words over the detected speech (ESTIMATED timing).
const offline = existsSync('.kreatorlab-offline');
const unavailable = (why, network = true) => {
  // On a computer a failed install/download is usually the coding agent's sandbox (no network until approved), not
  // the buyer's internet. Ask the agent to re-run once with network permission before giving up on exact timing.
  if (network && !chat && !offline && !/work/i.test(process.env.CODEX_INTERNAL_ORIGINATOR_OVERRIDE || '') && process.env.KREATORLAB_ESCALATED !== '1') {
    console.log(`\nWORD TIMING NEEDS NETWORK PERMISSION: ${why}`);
    console.log('AGENT ACTION: re-run this exact command ONCE with network permission through your tool\'s approval flow');
    console.log('(Codex: escalated permissions; Gemini / Antigravity: BypassSandbox; Claude Code: let the user approve),');
    console.log('with KREATORLAB_ESCALATED=1 in its environment, e.g. KREATORLAB_ESCALATED=1 npm run align -- --setup');
    console.log('Only if it fails again with permission, continue with estimated timing and tell the buyer once.');
    process.exit(4);
  }
  console.log(`\nWORD TIMING NOT AVAILABLE: ${why}`);
  console.log('Captions keep estimated timing. Tell the buyer once, in plain words, and continue the video.');
  process.exit(3);
};

// Prefer versions with prebuilt numpy/onnxruntime wheels (3.10-3.13): macOS /usr/bin/python3 is 3.9 and a brand-new
// python.org release can be ahead of the wheels.
const versioned = ['3.12', '3.13', '3.11', '3.10'];
const candidates = win
  ? [...versioned.map((v) => ['py', [`-${v}`]]), ['py', ['-3']], ['python', []], ['python3', []]]
  : [...versioned.map((v) => [`python${v}`, []]), ['python3', []], ['python', []]];
const okVersion = 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)';
const system = candidates.find(([c, a]) => quiet(c, [...a, '-c', okVersion]));
if (!system && !existsSync(venvPy)) unavailable('Python 3.9+ is not installed on this computer (the agent may install Python 3.12 through the OS package manager with the buyer\'s OK).', false);

// 1) an existing private environment, 2) a new private environment, 3) the system Python (chat sandboxes).
let py = null, pre = [];
if (existsSync(venvPy) && hasLibs(venvPy)) py = venvPy;
if (!py && system && hasLibs(system[0], system[1])) { [py, pre] = system; }
if (offline) {
  if (setupOnly) {
    console.log('\nWORD TIMING OFFLINE: no internet here, so the alignment model cannot be downloaded. Skip --setup and run');
    console.log('npm run align -- <voice-over> <script.clean.txt> directly: it writes ESTIMATED timing (tell the buyer once).');
    process.exit(0);
  }
  if (!py && system && hasNumpy(system[0], system[1])) { [py, pre] = system; }
  if (!py) unavailable('no Python with numpy in this offline sandbox.', false);
}
if (!py && !offline) {
  if (!existsSync(venvPy) && system) {
    console.log('Preparing word timing (one time): private Python environment in .venv ...');
    run(system[0], [...system[1], '-m', 'venv', '.venv']);
  }
  if (existsSync(venvPy)) {
    console.log('Installing numpy + onnxruntime into .venv (one time) ...');
    run(venvPy, ['-m', 'pip', 'install', '-q', '--disable-pip-version-check', '--no-input', '--only-binary=:all:', 'numpy', 'onnxruntime']);
    if (hasLibs(venvPy)) py = venvPy;
  }
}
if (!py && system && !offline) {
  console.log('Installing numpy + onnxruntime for the system Python (one time) ...');
  run(system[0], [...system[1], '-m', 'pip', 'install', '-q', '--disable-pip-version-check', '--no-input', '--user', '--break-system-packages', 'numpy', 'onnxruntime']);
  if (hasLibs(system[0], system[1])) { [py, pre] = system; }
}
if (!py) unavailable('could not install numpy/onnxruntime (no internet or the package index is blocked).');

const aligner = path.resolve('scripts/align/align_words.py');
if (setupOnly) {
  const r = run(py, [...pre, aligner, '--setup']);
  if (r.status !== 0) unavailable('the model could not be downloaded (the network may block github.com release assets).');
  console.log('\nMODEL READY: word timing can run now (npm run align -- <voice-over> <script.clean.txt>).');
  process.exit(0);
}

const out = path.resolve('src/words.json');
if (offline) process.env.VY_NO_DOWNLOAD = '1';
const r = run(py, [...pre, aligner, path.resolve(vo), path.resolve(script), '--out', out]);
if (r.status !== 0) unavailable('the alignment step failed (see the message above).');
const data = JSON.parse(readFileSync(out, 'utf8'));
if (data.method !== 'ctc-forced-alignment') {
  console.log('\nWORD TIMING ESTIMATED: the alignment model could not be downloaded, so word times are proportional.');
  console.log('Captions work, but check sync by ear and tell the buyer once.');
} else {
  const low = data.low_confidence?.length ?? 0;
  console.log(`\nWORD TIMING READY: ${data.words.length} words aligned to the voice-over -> src/words.json` +
    (low ? ` (${low} low-confidence word(s): check names/numbers by ear)` : ''));
}
