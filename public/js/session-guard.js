// Keeps an open ePULSE page in step with who is signed in on this browser — loaded in <head>
// of every page except the two sign-in pages.
// The shared single sign-on cookie (eil_sso) is the only proof of who is signed in; the server
// already serves every request for that person. This makes the PAGE follow too, so a tab left
// open never shows the previous person's name, roles or data:
//   - another person signed in (gateway or any module) → the page reloads for them
//   - nobody signed in (signed out anywhere, or expired) → the sign-in page
// Checked when the page loads, whenever the tab is shown again (incl. back / forward), and
// after any API call is refused as signed out.
(function () {
  "use strict";

  const SIGN_IN = /^\/gad/i.test(location.pathname) ? "/gad-login.html" : "/gateway-login.html";
  let shownFor;          // employee ID this page was loaded for (undefined until the first check)
  let busy = false, leaving = false;

  const realFetch = window.fetch.bind(window);

  async function whoami() {
    const res = await realFetch("/api/whoami", { cache: "no-store", credentials: "same-origin" });
    if (!res.ok) throw new Error("whoami " + res.status);
    const { employeeId } = await res.json();
    return employeeId ? String(employeeId).toUpperCase() : null;
  }

  async function check() {
    if (busy || leaving) return;
    busy = true;
    try {
      const now = await whoami();
      if (!now) { leaving = true; location.replace(SIGN_IN); return; }
      if (shownFor === undefined) { shownFor = now; return; }
      if (now !== shownFor) { leaving = true; location.reload(); }
    } catch (e) {
      /* server unreachable: the page's own calls show the error */
    } finally {
      busy = false;
    }
  }

  // Any API call refused as signed out (401) → check now (not for a wrong password)
  window.fetch = async function (input, init) {
    const res = await realFetch(input, init);
    if (res.status === 401) {
      const url = typeof input === "string" ? input : (input && input.url) || "";
      const path = url.startsWith("http") ? new URL(url).pathname : url;
      if (path.startsWith("/api/") && path !== "/api/login") check();
    }
    return res;
  };

  check();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) check(); });   // back / forward cache
})();
