// Builds an ePULSE UPDATE package for the office PC from the COMMITTED code (development PC only):
//   node deploy/update/make_update.js [--base <commit>] [--upload]
// Only the files changed since the version last shipped to the office go in (git diff
// <base>..HEAD: added, changed and deleted files), plus apply_update / rollback.
// -> D:\ePULSE_releases\ePULSE\ePULSE_update_<date>_<commit>.zip
//    --upload also copies it to the Drive folder the office downloads from.
// The base is D:\ePULSE_releases\ePULSE\last_office_update.json (written by every build);
// apply_update refuses a package whose base is not the version installed in the office,
// so updates cannot be skipped. A change of backend\package-lock.json is refused here —
// new dependencies need node_modules, which an update package does not carry.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const TAR = 'C:\\Windows\\System32\\tar.exe';
const OUT = process.env.RELEASES_DIR || 'D:\\ePULSE_releases\\ePULSE';
const DRIVE = process.env.DRIVE_DIR || 'G:\\My Drive\\DATA EXCHANGE TO OFFICE PC';
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const p2 = (n) => String(n).padStart(2, '0');
const stamp = (d = new Date()) => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}`;

try {
  if (git('status', '--porcelain')) throw new Error('Uncommitted changes — commit them first (the office must equal a commit).');
  const commit = git('rev-parse', '--short', 'HEAD');
  fs.mkdirSync(OUT, { recursive: true });
  const lastFile = path.join(OUT, 'last_office_update.json');
  const last = fs.existsSync(lastFile) ? JSON.parse(fs.readFileSync(lastFile, 'utf8')) : null;
  const base = arg('--base') || (last && last.commit);
  if (!base) throw new Error(`No base version: give --base <commit the office runs> (no ${lastFile} yet).`);
  const baseShort = git('rev-parse', '--short', base);
  if (baseShort === commit) throw new Error(`Nothing to ship — the office already has ${commit}.`);
  // dev and office differ only in .env: new code must not name this PC's hosts, drives or databases
  console.log(require('../dev-name-check')({ root: ROOT, base: baseShort }));

  const changes = git('diff', '--name-status', '--no-renames', baseShort, 'HEAD').split('\n').filter(Boolean)
    .map((l) => { const [st, f] = l.split('\t'); return { st: st[0], f }; });
  if (changes.some((c) => /(^|\/)package-lock\.json$/.test(c.f))) {
    throw new Error('package-lock.json changed — new dependencies need a full ePULSE package (node_modules), not an update.');
  }
  const files = changes.filter((c) => c.st !== 'D').map((c) => c.f).sort();
  const deleted = changes.filter((c) => c.st === 'D').map((c) => c.f).sort();
  const log = git('log', '--format=%h %s', `${baseShort}..HEAD`).split('\n').filter(Boolean);

  const version = `ePULSE_update_${stamp()}_${commit}`;
  const staging = path.join(OUT, version);
  if (fs.existsSync(staging)) throw new Error(`${staging} already exists`);
  for (const f of files) {
    const dst = path.join(staging, 'files', f);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, execFileSync('git', ['show', `HEAD:${f}`], { cwd: ROOT }));   // .gitattributes keeps .bat CRLF
  }
  const crlf = (s) => s.replace(/\r?\n/g, '\r\n');
  for (const f of ['apply_update.js', 'rollback.js']) fs.copyFileSync(path.join(__dirname, f), path.join(staging, f));
  for (const f of ['apply_update.bat', 'rollback.bat']) fs.writeFileSync(path.join(staging, f), crlf(fs.readFileSync(path.join(__dirname, f), 'utf8')));
  const readme = fs.readFileSync(path.join(__dirname, 'README_office.txt'), 'utf8')
    .replace('{{BASE}}', baseShort).replace('{{COMMIT}}', commit)
    .replace('{{CHANGES}}', log.map((l) => `  - ${l}`).join('\n'));
  fs.writeFileSync(path.join(staging, 'README.txt'), crlf(readme));
  const release = { module: 'ePULSE', version, commit, base: baseShort, date: new Date().toISOString(), files, deleted, commits: log };
  fs.writeFileSync(path.join(staging, 'RELEASE.json'), JSON.stringify(release, null, 2));

  const zip = `${staging}.zip`;
  execFileSync(TAR, ['-a', '-c', '-f', zip, '-C', OUT, version]);
  fs.writeFileSync(lastFile, JSON.stringify({ version, commit, date: release.date }, null, 2));
  console.log(`${files.length} file(s) added/changed, ${deleted.length} deleted, ${log.length} commit(s) since ${baseShort}`);
  console.log(`Package: ${zip}  (${(fs.statSync(zip).size / 1024).toFixed(0)} KB)`);
  if (process.argv.includes('--upload')) {
    if (!fs.existsSync(DRIVE)) throw new Error(`Drive folder not found: ${DRIVE} (is Google Drive for desktop running?)`);
    fs.copyFileSync(zip, path.join(DRIVE, path.basename(zip)));
    console.log(`Uploaded: ${path.join(DRIVE, path.basename(zip))}`);
  }
} catch (err) {
  console.error(`\nFAILED: ${err.message}`);
  process.exitCode = 1;
}
