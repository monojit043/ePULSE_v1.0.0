// Puts ePULSE back to the state before an update:  rollback.bat "<backup folder>"
// (the folder apply_update printed, under E:\backups\ePULSE). Restores every replaced or
// deleted file, removes the files the update added and restores the previous RELEASE.json.
// Refuses while ePULSE is running. Code only — the database is never touched by updates.
const fs = require('fs');
const path = require('path');
const net = require('net');

function fail(msg) { console.error('\nFAILED: ' + msg); process.exit(1); }

const backup = process.argv[2];
if (!backup) fail('Give the backup folder, e.g.  rollback.bat "E:\\backups\\ePULSE\\20261106-1030_before_853e177"');
const infoFile = path.join(backup, 'BACKUP.json');
if (!fs.existsSync(infoFile)) fail(`${infoFile} not found - not an ePULSE update backup.`);
const { install, release, added, removed = [] } = JSON.parse(fs.readFileSync(infoFile, 'utf8'));

const envFile = path.join(install, 'backend', '.env');
const m = fs.existsSync(envFile) && fs.readFileSync(envFile, 'utf8').match(/^[ \t]*PORT[ \t]*=[ \t]*(\d+)/m);
const port = m ? Number(m[1]) : 3000;

function restore() {
  for (const rel of release.files) {
    const dst = path.join(install, rel);
    if (added.includes(rel)) {
      if (fs.existsSync(dst)) { fs.unlinkSync(dst); console.log(`  removed  ${rel}`); }
    } else {
      fs.copyFileSync(path.join(backup, 'files', rel), dst);
      console.log(`  restored ${rel}`);
    }
  }
  for (const rel of removed) {
    const dst = path.join(install, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(path.join(backup, 'files', rel), dst);
    console.log(`  restored ${rel} (was deleted by the update)`);
  }
  const relFile = path.join(install, 'RELEASE.json');
  const before = path.join(backup, 'RELEASE.before.json');
  if (fs.existsSync(before)) fs.copyFileSync(before, relFile);
  else if (fs.existsSync(relFile)) fs.unlinkSync(relFile);
  console.log(`\nDone - ePULSE is back to before ${release.commit}. Start it again, then Ctrl+F5 in the browser.`);
}

const s = net.connect({ host: '127.0.0.1', port });
s.setTimeout(1500);
s.on('connect', () => { s.destroy(); fail(`ePULSE is running (port ${port}). Close the ePULSE window first.`); });
s.on('timeout', () => { s.destroy(); restore(); });
s.on('error', () => restore());
