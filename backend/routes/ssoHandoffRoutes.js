// Single sign-on to modules on another server (utils/ssoHandoff.js).
// Gateway link: /sso/go/SAM → <SSO_APP_SAM from .env>/api/auth/sso?t=<one-time ticket>.
// Only apps named in .env can be targets, so this is never an open redirect.
const express = require("express");
const sso = require("../utils/sso");
const handoff = require("../utils/ssoHandoff");

const router = express.Router();

router.get("/sso/go/:app", (req, res) => {
  const app = String(req.params.app).toUpperCase();
  const base = /^[A-Z0-9_]+$/.test(app) && process.env[`SSO_APP_${app}`];
  if (!base) return res.status(404).send(`Unknown application "${app}" — add SSO_APP_${app} to ePULSE's .env`);

  const employeeId = sso.currentUserId(req) || (req.session.user && req.session.user.id);
  if (!employeeId) return res.redirect("/gateway-login.html");

  res.set("Cache-Control", "no-store");
  res.redirect(`${base.replace(/\/+$/, "")}/api/auth/sso?t=${encodeURIComponent(handoff.sign(employeeId, app))}`);
});

module.exports = router;
