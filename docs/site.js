"use strict";

const byId = id => document.getElementById(id);
for (const toggle of document.querySelectorAll("[data-layer]")) {
  toggle.onclick = () => {
    const off = byId("plan").classList.toggle("hide-" + toggle.dataset.layer);
    toggle.setAttribute("aria-pressed", String(!off));
  };
}

function showGuide() {
  const section = document.querySelector("details:target");
  if (section) {
    section.open = true;
    section.scrollIntoView();
  }
}
window.addEventListener("hashchange", showGuide);
showGuide();
for (const link of document.querySelectorAll(".meta a[href^='#']")) {
  link.onclick = () => { byId(link.hash.slice(1)).open = true; };
}

const copy = byId("copy-btn");
if (navigator.clipboard) {
  copy.hidden = false;
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(byId("commands").textContent);
      copy.querySelector("span").textContent = "Copied";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(byId("commands"));
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      copy.querySelector("span").textContent = "Press Ctrl+C";
    }
    setTimeout(() => { copy.querySelector("span").textContent = "Copy"; }, 3000);
  };
}

// Keep the last known public release in HTML for offline, rate-limited and no-script clients.
// Accept a newer pair only after verifying both public channel signatures.
const repo = "timgrote/raindrop-desktop";
const keyHex = "0449454B42E94C2546DE65AB2C79B35874CA56376C9F046ED047FD75D6D70CD391CBC345402E8091527B5B19409BDF03D9D51971FD5FC536C8F72CF7D3EA039EFA";
const algorithm = {name: "ECDSA", namedCurve: "P-256"};
async function pointer(key, target) {
  const response = await fetch("https://raw.githubusercontent.com/" + repo + "/main/nightly/" + target + "/latest.signed");
  if (!response.ok) throw Error("Unavailable channel");
  const bytes = new Uint8Array(await response.arrayBuffer());
  const payload = bytes.slice(64);
  if (bytes.length > 65536 || !await crypto.subtle.verify({name: "ECDSA", hash:"SHA-256"}, key, bytes.slice(0,64), payload)) throw Error("Invalid signature");
  const entry = JSON.parse(new TextDecoder().decode(payload));
  if (entry.channel !== "nightly" || entry.product !== "raindrop-desktop" || entry.target !== target ||
      !/^\d{4}\.\d{1,2}\.\d{1,2}\.\d{1,5}$/.test(entry.version) || !/^[a-f0-9]{64}$/.test(entry.sha256)) throw Error("Invalid entry");
  return entry;
}

async function refreshDownloads() {
  const rawKey = Uint8Array.from(keyHex.match(/../g), byte => parseInt(byte, 16));
  const key = await crypto.subtle.importKey("raw", rawKey, algorithm, false, ["verify"]);
  const [windows, linux] = await Promise.all(["windows-x86_64", "linux-x86_64"].map(target => pointer(key, target)));
  const version = windows.version;
  const stamp = byId("stamp");
  if (version !== linux.version || version.localeCompare(stamp.textContent, "en", {numeric:true}) < 0) return;
  const tag = "desktop-" + version;
  const prefix = "Raindrop-Desktop-" + version + "-";
  const base = "https://github.com/" + repo + "/releases/download/" + tag + "/" + prefix;
  byId("win-link").href = byId("portable").href = base + "win-x64.zip";
  byId("linux-link").href = base + "linux-x86_64.AppImage";
  const commands = byId("commands");
  commands.textContent = commands.textContent.replace(stamp.textContent,version).replace(/[0-9a-f]{64}/,linux.sha256);
  stamp.textContent = version;
  const release = await fetch("https://api.github.com/repos/" + repo + "/releases/tags/" + tag);
  if (!release.ok) return;
  const data = await release.json();
  const asset = suffix => data.assets.find(file => file.name === prefix + suffix && file.state === "uploaded");
  if (data.draft || data.tag_name !== tag || asset("win-x64.zip")?.digest !== "sha256:" + windows.sha256 ||
      asset("linux-x86_64.AppImage")?.digest !== "sha256:" + linux.sha256 || !asset("Setup.exe")) return;
  byId("win-link").href = base + "Setup.exe";
  byId("win-link").querySelector("span").textContent = "Download Setup";
  byId("portable").hidden = false;
  byId("win-label").hidden = true;
}
refreshDownloads().catch(() => { /* Valid static links remain available. */ });
