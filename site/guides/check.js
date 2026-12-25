// Look up a Beam four-letter code against the live verified feed (same origin, read-only).
const f = document.getElementById("check-form"), out = document.getElementById("check-out"), inp = document.getElementById("code");
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
f.addEventListener("submit", async ev => {
  ev.preventDefault();
  const code = inp.value.trim().toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(code)) { out.textContent = "Type the four letters or numbers at the end of the message."; return; }
  out.textContent = "Checking...";
  try {
    const r = await fetch("/beam/v1/id/" + encodeURIComponent(code), { headers: { Accept: "application/json" } });
    if (r.status === 429) { out.textContent = "Too many checks. Try again in a minute."; return; }
    if (!r.ok) { out.textContent = r.status === 404 ? "That is not a Beam code. No match." : "Could not check right now. Try again later."; return; }
    const d = await r.json();
    if (!d.count) { out.textContent = "No verified Beam event with code " + code + " right now. Older messages drop out of the check after a while."; return; }
    out.innerHTML = "<strong>" + (d.count > 1 ? "Several matches" : "Verified event found") + "</strong><br>" +
      d.matches.map(m => esc(m.region_name) + ", " + esc(m.time_utc) + " UTC: " + esc(m.title)).join("<br>") +
      (d.count > 1 ? "<br>Compare the time and region with your message." : "");
  } catch (_) { out.textContent = "Could not check right now. Try again when you are online."; }
});
