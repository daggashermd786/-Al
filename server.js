
/*
====================================================
          BAGGASHER MD - OFFICIAL DASHBOARD
          BOT NAME: NOBITA MD
          SINGLE FILE WEBSITE
====================================================

Only one uploaded file required: server.js

Run:
node server.js

Environment Variables:
ADMIN_PASSWORD
SESSION_SECRET
GITHUB_OWNER
GITHUB_REPO
GITHUB_BRANCH
*/

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;

const OWNER = process.env.GITHUB_OWNER || "bgashyr648-ops";
const REPO = process.env.GITHUB_REPO || "bagga";
const BRANCH = process.env.GITHUB_BRANCH || "main";

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "CHANGE_THIS_PASSWORD";
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");

const DATA_FILE = path.join(__dirname, "dashboard-data.json");

let commands = [];
let updates = [];
let pluginCount = 0;
let lastSync = null;
let syncStatus = "Connecting";

function loadData() {
    try {
        const data = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
        updates = Array.isArray(data.updates) ? data.updates : [];
    } catch {
        updates = [];
    }
}

function saveData() {
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify({
            updates
        }, null, 2));
    } catch (error) {
        console.error("Database save error:", error.message);
    }
}

loadData();

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function clean(value, max = 1000) {
    return String(value || "")
        .replace(/<[^>]*>/g, "")
        .trim()
        .slice(0, max);
}

function send(res, status, data, extra = {}) {
    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        ...extra
    });
    res.end(JSON.stringify(data));
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        let body = "";

        req.on("data", chunk => {
            body += chunk;

            if (body.length > 20000) {
                reject(new Error("Request too large"));
                req.destroy();
            }
        });

        req.on("end", () => {
            try {
                resolve(JSON.parse(body || "{}"));
            } catch {
                reject(new Error("Invalid JSON"));
            }
        });

        req.on("error", reject);
    });
}

function makeSession() {
    const payload = Buffer.from(JSON.stringify({
        admin: true,
        expires: Date.now() + 8 * 60 * 60 * 1000
    })).toString("base64url");

    const signature = crypto
        .createHmac("sha256", SECRET)
        .update(payload)
        .digest("base64url");

    return payload + "." + signature;
}

function isAdmin(req) {
    const cookies = req.headers.cookie || "";

    const token = cookies.split(";")
        .map(x => x.trim())
        .find(x => x.startsWith("bagga_session="))
        ?.slice("bagga_session=".length);

    if (!token) return false;

    const parts = token.split(".");
    if (parts.length !== 2) return false;

    const [payload, signature] = parts;

    const expected = crypto
        .createHmac("sha256", SECRET)
        .update(payload)
        .digest();

    const actual = Buffer.from(signature, "base64url");

    if (expected.length !== actual.length) return false;

    if (!crypto.timingSafeEqual(expected, actual)) return false;

    try {
        const session = JSON.parse(
            Buffer.from(payload, "base64url").toString()
        );

        return session.admin && session.expires > Date.now();
    } catch {
        return false;
    }
}

// ================================================
// GITHUB COMMAND AUTO SYNC
// ================================================

function extractObjects(code) {
    const objects = [];
    const regex = /\bcmd\s*\(\s*\{/g;
    let match;

    while ((match = regex.exec(code))) {
        const start = code.indexOf("{", match.index);
        let depth = 0;
        let quote = null;
        let escaped = false;

        for (let i = start; i < code.length; i++) {
            const c = code[i];

            if (quote) {
                if (escaped) escaped = false;
                else if (c === "\\") escaped = true;
                else if (c === quote) quote = null;
                continue;
            }

            if (c === "'" || c === '"' || c === "`") {
                quote = c;
                continue;
            }

            if (c === "{") depth++;
            if (c === "}") depth--;

            if (depth === 0) {
                objects.push(code.slice(start, i + 1));
                regex.lastIndex = i + 1;
                break;
            }
        }
    }

    return objects;
}

function getField(object, field) {
    const key = field.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const match = object.match(new RegExp(
        "\\b" + key + "\\s*:\\s*(\\[[\\s\\S]*?\\]|'[^']*'|\"[^\"]*\"|`[^`]*`)"
    ));

    if (!match) return null;

    const value = match[1].trim();

    if (value.startsWith("[")) {
        return [...value.matchAll(/['"`]([^'"`]*)['"`]/g)]
            .map(item => item[1]);
    }

    return value.slice(1, -1);
}

function parseCommands(code) {
    const result = [];

    for (const object of extractObjects(code)) {
        let patterns = getField(object, "pattern");

        if (!patterns) patterns = getField(object, "command");
        if (!patterns) continue;

        if (!Array.isArray(patterns)) patterns = [patterns];

        const description =
            getField(object, "desc") ||
            getField(object, "description") ||
            "Nobita MD command. Detailed instructions are not available.";

        const category =
            getField(object, "category") || "General";

        for (const pattern of patterns) {
            const name = clean(pattern, 70).replace(/^\./, "");

            if (!/^[a-zA-Z0-9_-]+$/.test(name)) continue;

            result.push({
                name: "." + name,
                description: clean(description, 400),
                usage: "." + name,
                category: clean(category, 50)
            });
        }
    }

    return result;
}

async function syncGitHub() {
    try {
        syncStatus = "Syncing";

        const apiURL =
            `https://api.github.com/repos/${encodeURIComponent(OWNER)}/${encodeURIComponent(REPO)}/git/trees/${encodeURIComponent(BRANCH)}?recursive=1`;

        const response = await fetch(apiURL, {
            headers: {
                Accept: "application/vnd.github+json",
                "User-Agent": "BAGGASHER-MD-Dashboard"
            },
            signal: AbortSignal.timeout(30000)
        });

        if (!response.ok) {
            throw new Error("Repository sync failed: " + response.status);
        }

        const tree = await response.json();

        if (tree.truncated) {
            throw new Error("Repository file list is incomplete");
        }

        const files = tree.tree.filter(file =>
            file.type === "blob" &&
            file.path.toLowerCase().startsWith("plugins/") &&
            file.path.toLowerCase().endsWith(".js") &&
            file.size < 500000
        );

        const found = new Map();

        for (let i = 0; i < files.length; i += 5) {
            const batch = files.slice(i, i + 5);

            const results = await Promise.all(batch.map(async file => {
                try {
                    const filePath = file.path
                        .split("/")
                        .map(encodeURIComponent)
                        .join("/");

                    const rawURL =
                        `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${filePath}`;

                    const result = await fetch(rawURL, {
                        signal: AbortSignal.timeout(20000)
                    });

                    if (!result.ok) return [];

                    return parseCommands(await result.text());
                } catch {
                    return [];
                }
            }));

            results.flat().forEach(command => {
                found.set(command.name.toLowerCase(), command);
            });
        }

        commands = [...found.values()].sort(
            (a, b) => a.name.localeCompare(b.name)
        );

        pluginCount = files.length;
        lastSync = new Date().toISOString();
        syncStatus = "Online";

        console.log("Command sync complete:", commands.length);

    } catch (error) {
        console.error("Sync error:", error.message);
        syncStatus = "Error";
    }
}

// ================================================
// COMPLETE WEBSITE FRONTEND
// ================================================

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#090e19">

<title>BAGGASHER MD | Nobita MD Dashboard</title>

<style>
*{box-sizing:border-box;margin:0;padding:0}
body{background:#090e19;color:#edf4ff;font-family:Arial,sans-serif;font-size:14px}
button,input,textarea,select{font:inherit}
button{cursor:pointer}
.layout{display:flex;min-height:100vh}
.sidebar{width:245px;background:#101a29;border-right:1px solid #293b50;position:fixed;top:0;bottom:0;left:0;padding:23px 15px;display:flex;flex-direction:column;z-index:10;transition:.25s}
.brand{display:flex;align-items:center;gap:12px;padding:5px 8px 32px}
.logo{height:42px;width:42px;border-radius:12px;background:linear-gradient(135deg,#398bff,#36c4f5);display:grid;place-items:center;font-size:23px;font-weight:900}
.brand h2{font-size:16px}.brand h2 span{color:#4bbdff}
.brand small{display:block;font-size:9px;color:#91a2b9;letter-spacing:1.5px;margin-top:5px}
.label{font-size:10px;color:#71849c;font-weight:bold;letter-spacing:1.4px;padding:17px 10px 10px}
nav{display:grid;gap:5px}
.nav{background:transparent;color:#a7b6ca;border:0;border-radius:8px;padding:13px;text-align:left;display:flex;gap:13px;align-items:center}
.nav:hover,.nav.active{background:#368af5;color:white}
.nav span{width:18px;text-align:center;font-size:17px}
.profile{margin-top:auto;border-top:1px solid #293b50;padding:20px 5px 0;display:flex;align-items:center;gap:10px}
.avatar{height:38px;width:38px;background:#24466d;border-radius:50%;display:grid;place-items:center;color:#72caff;font-weight:bold}
.profile strong{font-size:11px}.profile small{display:block;color:#91a2b9;font-size:10px;margin-top:5px}
.main{margin-left:245px;width:calc(100% - 245px);min-width:0}
.topbar{height:65px;background:#101a29;border-bottom:1px solid #293b50;display:flex;align-items:center;justify-content:space-between;padding:0 28px;position:sticky;top:0;z-index:5}
.crumb{color:#a4b4c8;font-size:12px}.crumb span{padding:0 10px;color:#50647d}
.actions{display:flex;gap:14px;align-items:center}
.live{font-size:10px;color:#49d9a6;font-weight:bold}
.live i{display:inline-block;width:7px;height:7px;border-radius:50%;background:#40d8a4;margin-right:7px}
.btn{border:0;background:#267be0;color:white;border-radius:7px;padding:10px 15px;font-weight:bold}
.btn:hover{background:#1768c5}
.refresh{background:#1b2d45;border:1px solid #344a66;color:#d6e8ff}
.menu{display:none;background:#1c2d43;border:1px solid #344a66;color:white;padding:8px;border-radius:7px}
.content{max-width:1550px;margin:auto;padding:28px}
.hero{padding:30px;background:linear-gradient(110deg,#152a42,#172238 65%,#1a3049);border:1px solid #29425d;border-radius:13px;display:flex;justify-content:space-between;align-items:center;margin-bottom:22px}
.eyebrow{font-size:10px;letter-spacing:1.6px;color:#60bfff;font-weight:bold;margin-bottom:13px}
.hero h1{font-size:27px;margin-bottom:10px}.hero h1 span{color:#55baff}
.hero p{color:#a4b8cf;line-height:1.7;font-size:13px}
.hero-icon{font-size:65px;color:#4aaaff;opacity:.5}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:15px;margin-bottom:22px}
.stat{background:#172333;border:1px solid #293b50;border-radius:12px;padding:20px 15px;display:flex;gap:13px;align-items:center;min-width:0}
.stat-icon{height:43px;min-width:43px;border-radius:11px;display:grid;place-items:center;font-size:21px}
.c1{background:#183b66;color:#58b8ff}.c2{background:#362653;color:#b99aff}.c3{background:#174a40;color:#5ae3b1}.c4{background:#4b3425;color:#ffc17a}
.stat small{font-size:9px;color:#91a2b9;font-weight:bold}
.stat h2{font-size:22px;margin:6px 0;overflow-wrap:anywhere}
.stat p{font-size:10px;color:#8095ad}
.grid{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(250px,1fr);gap:18px;margin-bottom:22px;align-items:start}
.panel{background:#172333;border:1px solid #293b50;border-radius:12px;padding:20px;min-width:0}
.heading{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:18px}
.heading h2{font-size:17px;margin-bottom:6px}
.heading p{font-size:11px;color:#91a2b9;line-height:1.5}
.tag{background:#183750;color:#70c5ff;padding:7px 10px;border-radius:20px;font-size:9px}
.tabs{display:flex;gap:7px;overflow:auto;border-bottom:1px solid #293b50;padding-bottom:12px;margin-bottom:15px}
.tab{background:transparent;border:0;color:#a5b6ca;padding:8px 13px;border-radius:6px;font-size:11px;white-space:nowrap}
.tab.active,.tab:hover{background:#2366b9;color:white}
.feed{display:grid;gap:11px}
.feed-card{background:#1d2b3e;border:1px solid #30445c;border-left:3px solid #368af5;padding:16px;border-radius:9px}
.feed-top{display:flex;justify-content:space-between;gap:10px;margin-bottom:10px}
.feed-top strong{font-size:13px}
.type{background:#203d5b;color:#79c9ff;padding:5px 9px;border-radius:20px;font-size:9px}
.feed-card p{color:#afbed0;line-height:1.7;font-size:12px;overflow-wrap:anywhere}
.date{color:#788da6;font-size:10px;margin-top:12px}
.system-row{display:flex;justify-content:space-between;gap:10px;padding:14px 0;border-bottom:1px solid #293a4f;font-size:11px}
.system-row span{color:#9aabc0}
.system-row strong{text-align:right;font-size:10px}
.green{color:#49d9a6}
.note{background:#1d344b;border-radius:9px;padding:15px;margin-top:18px;line-height:1.7;color:#a7bad0;font-size:11px}
.search{display:flex;gap:10px;margin-bottom:16px}
.search input,.search select{background:#0e1827;border:1px solid #30445c;border-radius:8px;padding:12px;color:white;outline:none;min-width:0}
.search input{flex:1}
.cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.command{background:#1c2a3c;border:1px solid #31465f;padding:16px;border-radius:9px;min-width:0}
.command h3{font-size:16px;color:#58baff;margin-bottom:10px}
.command p{color:#a9bacd;font-size:11px;line-height:1.7;overflow-wrap:anywhere}
.usage{background:#0d1725;color:#7ccaff;border-radius:6px;padding:10px;font-size:11px;margin-top:11px;overflow-wrap:anywhere}
.cat{display:inline-block;margin-top:10px;font-size:9px;color:#b4a3ff;background:#30294a;padding:5px 9px;border-radius:20px}
.page{display:none;margin-bottom:25px}
.page.show{display:block}
.pages{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.adminbox{max-width:650px;background:#172333;border:1px solid #293b50;border-radius:12px;padding:22px}
.adminbox h3{margin-bottom:10px}
.adminbox p{font-size:12px;color:#91a2b9;margin-bottom:18px}
.form{display:grid;gap:12px}
.form label{font-size:12px;color:#afc0d3}
.form input,.form select,.form textarea{width:100%;background:#0c1725;border:1px solid #354b64;border-radius:8px;padding:12px;color:white;outline:none}
.form button{background:#267be0;border:0;color:white;padding:13px;border-radius:8px;font-weight:bold}
.hidden{display:none!important}
.adminhead{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px}
.logout{background:#512934;color:#ffb0ba;border:1px solid #85434e;padding:8px 12px;border-radius:6px}
.manage{display:flex;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid #293b50;padding:13px 0;font-size:12px}
.del{background:#512934;border:1px solid #85434e;color:#ffb0ba;padding:7px 10px;border-radius:6px}
.message{color:#69dcae;font-size:12px;margin-top:12px}
.empty,.loading{text-align:center;color:#8da4be;padding:30px;font-size:12px;grid-column:1/-1}
footer{border-top:1px solid #293b50;margin-top:30px;padding:25px 0;display:flex;flex-direction:column;align-items:center;gap:8px;color:#8295ad;font-size:11px}
footer strong{font-size:15px;color:#55baff}
@media(max-width:1100px){.stats{grid-template-columns:repeat(2,1fr)}.grid{grid-template-columns:1fr}}
@media(max-width:700px){
.sidebar{transform:translateX(-100%)}
.sidebar.open{transform:translateX(0)}
.main{margin:0;width:100%}
.topbar{padding:0 12px;gap:9px;height:58px}
.menu{display:block}
.crumb{flex:1;font-size:10px}
.actions{gap:7px}
.live{font-size:8px}
.refresh{padding:7px;font-size:10px}
.content{padding:14px}
.hero{padding:20px}
.hero h1{font-size:21px;line-height:1.4}
.hero p{font-size:11px}
.hero-icon{font-size:37px}
.stats{gap:9px}
.stat{padding:12px 9px;gap:8px}
.stat-icon{min-width:32px;height:32px;font-size:15px}
.stat h2{font-size:17px}
.stat small{font-size:8px}
.stat p{font-size:9px}
.panel{padding:14px}
.cards,.pages{grid-template-columns:1fr}
.search{flex-direction:column}
.search select{width:100%}
}
</style>
</head>

<body>
<div class="layout">

<aside class="sidebar" id="sidebar">
 <div class="brand">
  <div class="logo">B</div>
  <div><h2>BAGGASHER <span>MD</span></h2><small>DEVELOPER PORTAL</small></div>
 </div>

 <div class="label">WORKSPACE</div>
 <nav>
  <button class="nav active" data-page="dashboard"><span>▦</span>Dashboard</button>
  <button class="nav" data-page="updates"><span>◈</span>Live Updates</button>
  <button class="nav" data-page="commands"><span>⌘</span>Commands</button>
  <button class="nav" data-page="plugins"><span>▣</span>Plugins</button>
  <button class="nav" data-page="history"><span>◷</span>Update History</button>
 </nav>

 <div class="label">ACCOUNT</div>
 <nav>
  <button class="nav" data-page="admin"><span>⚙</span>Admin Panel</button>
 </nav>

 <div class="profile">
  <div class="avatar">B</div>
  <div><strong>BAGGASHER MD</strong><small>Website Owner</small></div>
 </div>
</aside>

<main class="main">
<header class="topbar">
 <button class="menu" id="menuBtn">☰</button>
 <div class="crumb">BAGGASHER MD <span>/</span><b id="pageName">Dashboard</b></div>
 <div class="actions">
  <div class="live"><i></i>LIVE SYSTEM</div>
  <button class="btn refresh" id="refresh">↻ Refresh</button>
 </div>
</header>

<div class="content">

<section class="hero">
 <div>
  <div class="eyebrow">OFFICIAL DEVELOPER DASHBOARD</div>
  <h1>Welcome to <span>BAGGASHER MD</span></h1>
  <p>Monitor Nobita MD commands, plugins and latest updates.</p>
 </div>
 <div class="hero-icon">✦</div>
</section>

<div class="stats">
 <div class="stat"><div class="stat-icon c1">⌘</div><div><small>TOTAL COMMANDS</small><h2 id="count">0</h2><p>Available commands</p></div></div>
 <div class="stat"><div class="stat-icon c2">▣</div><div><small>PLUGIN FILES</small><h2 id="plugins">0</h2><p>Scanned plugin files</p></div></div>
 <div class="stat"><div class="stat-icon c3">◈</div><div><small>SYSTEM STATUS</small><h2 id="status">Loading</h2><p>Dashboard connection</p></div></div>
 <div class="stat"><div class="stat-icon c4">◷</div><div><small>LAST SYNC</small><h2 id="lastSync">--</h2><p>Automatic sync</p></div></div>
</div>

<div class="grid" id="dashboardGrid">
 <section class="panel">
  <div class="heading"><div><h2>Activity Feed</h2><p>Latest Nobita MD announcements</p></div><span class="tag">LIVE FEED</span></div>
  <div class="tabs">
   <button class="tab active" data-filter="all">All</button>
 
