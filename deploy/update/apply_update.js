// ePULSE update — run from the UNZIPPED package on the office PC:  apply_update.bat [installDir]
// (default E:\ePULSE_v1.0.0). Refuses while ePULSE is running (PORT from backend\.env) and when
// the package was built for another version than the one installed (RELEASE.json in the
// install). Every file it replaces or deletes is first backed up to
// E:\backups\ePULSE\<stamp>_before_<commit>\ (BACKUP.json lists the added ones), so
// rollback.bat can put the previous state back. Never touches .env, uploads or the database.
const fs = require('fs');
const path = require('path');
const net = require('net');

const HERE = __dirname;
const REL = JSON.parse(fs.readFileSync(path.join(HERE, 'RELEASE.json'), 'utf8'));
const INSTALL = process.argv[2] || 'E:\\ePULSE_v1.0.0';
const BACKUP_ROOT = process.env.BACKUP_ROOT || 'E:\\backups\\ePULSE';
// No RELEASE.json in the install = the 26 Oct 2026 production package, before the first
// update (ePULSE_update_20261106-0209_853e177), which writes it.

function fail(msg) { console.error('\nFAILED: ' + msg); process.exit(1); }
const p2 = (n) => String(n).padStart(2, '0');
const stamp = (d = new Date()) => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}`;

function envPort() {
  const f = path.join(INSTALL, 'backend', '.env');
  if (!fs.existsSync(f)) fail(`Not an installed ePULSE: ${f} not found.`);
  const m = fs.readFileSync(f, 'utf8').match(/^[ \t]*PORT[ \t]*=[ \t]*(\d+)/m);
  return m ? Number(m[1]) : 3000;
}

function listening(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port });
    s.setTimeout(1500);
    s.on('connect', () => { s.destroy(); resolve(true); });
    s.on('timeout', () => { s.destroy(); resolve(false); });
    s.on('error', () => resolve(false));
  });
}

(async () => {
  console.log(`ePULSE update ${REL.commit} (for ${REL.base || 'the 26 Oct package'}) -> ${INSTALL}`);
  const port = envPort();
  if (await listening(port)) fail(`ePULSE is running (port ${port}). Close the ePULSE window first, then run this again.`);

  const relFile = path.join(INSTALL, 'RELEASE.json');
  const installed = fs.existsSync(relFile) ? JSON.parse(fs.readFileSync(relFile, 'utf8')).commit : null;
  if (installed === REL.commit) fail(`ePULSE ${REL.commit} is already installed.`);
  if (installed !== REL.base) {
    fail(`This update is for ePULSE ${REL.base}, but ${installed || 'the 26 Oct package (no RELEASE.json)'} is installed. ` +
      'Install the updates in between first, in order (ask the developer).');
  }

  const backup = path.join(BACKUP_ROOT, `${stamp()}_before_${REL.commit}`);
  const deleted = REL.deleted || [];
  const added = [];
  const keep = (rel) => { const b = path.join(backup, 'files', rel); fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(path.join(INSTALL, rel), b); };
  for (const rel of REL.files) {
    if (!fs.existsSync(path.join(HERE, 'files', rel))) fail(`Package incomplete: files\\${rel} missing.`);
    if (fs.existsSync(path.join(INSTALL, rel))) keep(rel); else added.push(rel);
  }
  const removed = deleted.filter((rel) => fs.existsSync(path.join(INSTALL, rel)));
  removed.forEach(keep);
  fs.mkdirSync(backup, { recursive: true });
  if (fs.existsSync(relFile)) fs.copyFileSync(relFile, path.join(backup, 'RELEASE.before.json'));
  fs.writeFileSync(path.join(backup, 'BACKUP.json'), JSON.stringify({ install: INSTALL, release: REL, added, removed }, null, 2));
  console.log(`Backup of the ${REL.files.length - added.length + removed.length} file(s) being replaced / deleted: ${backup}`);

  for (const rel of REL.files) {
    const dst = path.join(INSTALL, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(path.join(HERE, 'files', rel), dst);
    console.log(`  ${added.includes(rel) ? 'added  ' : 'updated'} ${rel}`);
  }
  for (const rel of removed) { fs.unlinkSync(path.join(INSTALL, rel)); console.log(`  deleted ${rel}`); }
  fs.writeFileSync(relFile, JSON.stringify({ module: REL.module, version: REL.version, commit: REL.commit, date: REL.date }, null, 2));
  console.log(`\nDone - ePULSE is now ${REL.commit}. Start it again (deploy\\production\\step3_start_epulse.bat), then Ctrl+F5 in the browser.`);
  console.log(`Way back: rollback.bat "${backup}"`);
})().catch((e) => fail(e.message));
