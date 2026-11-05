ePULSE UPDATE {{COMMIT}} - office apps PC (E:\ePULSE_v1.0.0)
=============================================================
For an office ePULSE at version {{BASE}} (apply_update checks this and refuses otherwise).
Code only - the database, .env and uploads are not touched.

Changes:
{{CHANGES}}

STEPS
  1. Unzip this package to E:\updates\
  2. Close the ePULSE window (the server, port 3000)
  3. In the UNZIPPED folder double-click  apply_update.bat
       -> refuses while ePULSE is running, or if this update is not for the installed version
       -> backs up every file it replaces or deletes to E:\backups\ePULSE\<date>_before_<commit>\
       -> copies the new files, prints each one, ends with "Done"
  4. Start ePULSE again: E:\ePULSE_v1.0.0\deploy\production\step3_start_epulse.bat
  5. Browser: open the gateway, press Ctrl+F5

WAY BACK
  Close ePULSE, then run rollback.bat with the backup folder apply_update printed, e.g.
     rollback.bat "E:\backups\ePULSE\20261106-1030_before_853e177"
  Start ePULSE again.
