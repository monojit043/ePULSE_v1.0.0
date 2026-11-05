# ePULSE updates to the office PC

The office PC can't pull from git, and files must never be hand-copied into `E:\`. Every ePULSE
change therefore goes to the office as an **update package**: only the files changed since the
version the office runs, with `apply_update.bat` / `rollback.bat`.

## On the development PC

```
git commit ...                                   # the office must equal a commit
node deploy/update/make_update.js --upload       # build + copy to the Drive folder
```

- Base = `D:\ePULSE_releases\ePULSE\last_office_update.json` (each build writes it). Give
  `--base <commit>` to override.
- `--upload` copies the zip to `G:\My Drive\DATA EXCHANGE TO OFFICE PC` (Google Drive for
  desktop); without it the zip stays in `D:\ePULSE_releases\ePULSE\`.
- Refused: uncommitted changes, nothing new, or a changed `package-lock.json` (new dependencies
  need a full package with `node_modules`).
- Rehearsal without touching the real state: set `RELEASES_DIR` (and `DRIVE_DIR`) to a scratch
  folder; on the "install" side set `BACKUP_ROOT`.

## In the office

See `README.txt` in the package: unzip → close ePULSE → `apply_update.bat` → start ePULSE →
Ctrl+F5. `apply_update` refuses while ePULSE runs and when the package's base is not the
installed version (`E:\ePULSE_v1.0.0\RELEASE.json`), so updates are installed in order.
Way back: `rollback.bat "<backup folder it printed>"`.

History: the office was installed from `ePULSE_v1.0.0_production_20261026.zip` (no
RELEASE.json). The first update, `ePULSE_update_20261106-0209_853e177`, was built against it
and writes `RELEASE.json` = 853e177; every later update is based on the previous one.
