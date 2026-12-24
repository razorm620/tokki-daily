const $ = id => document.getElementById(id);
const DAY = 86400;
const now = Date.now() / 1000;
const news = window.NEWS || [];
const TOPICS = { music: "Comeback and songs", legal: "Legal", photos: "Photos", video: "Videos", news: "Other news" };

// When you were last here, so new stories can be marked
let lastVisit = 0;
try {
  lastVisit = Number(sessionStorage.last || localStorage.last || 0);
  sessionStorage.last = lastVisit;
  localStorage.last = now;
} catch { /* private mode: no "New" tags */ }

// ---------- helpers ----------
const safe = text => String(text ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const url = link => /^https?:\/\//.test(link) ? safe(link) : "#";
const picture = s => `<img src="${url(s.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="lostPicture(this)">`;
const nice = date => date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

function lostPicture(img) {
  (img.closest(".shot") || img).remove();
}
function ago(time) {
  const min = Math.max(0, Math.round((now - time) / 60));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  if (min < 1440) return `${Math.floor(min / 60)}h ago`;
  if (min < 1440 * 7) return `${Math.floor(min / 1440)}d ago`;
  return new Date(time * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// ---------- put the same story from different outlets together ----------
function words(title) {
  const skip = /^(newjeans|ador|hybe|with|from|after|that|this|their|will|says|amid|over|official|group|kpop|for|the|and|has|its|are)$/;
  return new Set(title.toLowerCase().replace(/['’]s?\b/g, "").split(/[^\p{L}\p{N}]+/u)
    .filter(w => w.length > 2 && !skip.test(w)).map(w => w.slice(0, 5)));
}
function group(stories) {
  const groups = [];
  for (const s of stories) {
    const mine = words(s.title);
    const match = groups.find(g => {
      if (Math.abs(g.time - s.time) > 3 * DAY || s.topic === "video") return false;
      return g.titles.some(w => {
        const shared = [...mine].filter(x => w.has(x)).length;
        return shared >= 2 && shared / Math.min(mine.size, w.size) >= 0.5;
      });
    });
    if (match) {
      match.outlets.add(s.source);
      match.titles.push(mine);
      match.image ||= s.image;
    } else {
      groups.push({ ...s, titles: [mine], outlets: new Set([s.source]) });
    }
  }
  return groups;
}

// ---------- drawing ----------
function meta(s) {
  const more = s.outlets.size > 1 ? `, plus ${s.outlets.size - 1} more` : "";
  return `<p class="meta">${lastVisit && s.time > lastVisit ? '<span class="tag">New</span>' : ""}${
    s.rumour ? '<span class="tag" style="--c:#ffd75e">Unconfirmed</span>' : ""}${safe(s.source)}${more} · ${ago(s.time)}</p>`;
}
const row = s => `<a class="story" href="${url(s.link)}" target="_blank" rel="noopener">${
  s.image ? picture(s) : ""}<div><span class="title">${safe(s.title)}</span>${meta(s)}</div></a>`;

const show = (id, stories, empty) =>
  $(id).innerHTML = stories.map(row).join("") || `<p class="empty">${empty}</p>`;

function showPhotos(stories, max) {
  const seen = new Set();
  const shots = stories.filter(s => s.image && s.topic !== "legal" && !seen.has(s.image) && seen.add(s.image)).slice(0, max);
  $("photos").innerHTML = shots.map(s => {
    const stamp = new Date(s.time * 1000).toLocaleDateString("en-CA").replaceAll("-", ".");
    return `<a class="shot" href="${url(s.link)}" target="_blank" rel="noopener"><span class="frame">${picture(s)}<time>${stamp}</time></span>
      <span class="title">${safe(s.title)}</span><p class="meta">${safe(s.source)}</p></a>`;
  }).join("") || '<p class="empty">No pictures yet. New ones land here by themselves.</p>';
}

// The full list, with topic buttons, search and "show more"
function showFeed(stories) {
  let topic = "", shown = 20;
  const topics = Object.keys(TOPICS).filter(t => stories.some(s => s.topic === t));
  $("chips").innerHTML = ["", ...topics].map(t => `<button data-topic="${t}">${TOPICS[t] || "All"}</button>`).join("");
  const draw = () => {
    const find = $("search").value.trim().toLowerCase();
    const hits = stories.filter(s => (!topic || s.topic === topic) && `${s.title} ${s.source}`.toLowerCase().includes(find));
    show("feed", hits.slice(0, shown), "Nothing matches that. Try another word.");
    $("count").textContent = `${hits.length} ${hits.length === 1 ? "story" : "stories"}`;
    $("more").hidden = hits.length <= shown;
    $("more").style.display = hits.length <= shown ? "none" : "";
    for (const b of $("chips").children) b.setAttribute("aria-pressed", b.dataset.topic === topic);
  };
  $("chips").onclick = e => { if (e.target.dataset.topic !== undefined) { topic = e.target.dataset.topic; shown = 20; draw(); } };
  $("search").oninput = () => { shown = 20; draw(); };
  $("more").onclick = () => { shown += 20; draw(); };
  draw();
}

// Next time a yearly date comes around
function next(date) {
  const [y, m, d] = date.split("-").map(Number);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  let when = new Date(today.getFullYear(), m - 1, d);
  if (when < today) when = new Date(today.getFullYear() + 1, m - 1, d);
  const days = Math.round((when - today) / 864e5);
  return { when, days, years: when.getFullYear() - y, text: days === 0 ? "Today!" : days === 1 ? "Tomorrow" : `${days} days` };
}

// ---------- every page ----------
const id = new URLSearchParams(location.search).get("m");
const isMemberPage = !!$("member");
const member = MEMBERS.find(m => m.id === id) || MEMBERS[0];

$("nav").innerHTML = MEMBERS.map(m =>
  `<a href="member.html?m=${m.id}" style="--c:${m.color}" ${isMemberPage && m === member ? 'aria-current="page"' : ""}>${m.name}</a>`).join("");
$("checked").textContent = window.CHECKED ? `Checked for news ${ago(window.CHECKED)}` : "";
$("song").textContent = `Song of the day: ${SONGS[Math.floor(now / DAY) % SONGS.length]}`;

// ---------- member page ----------
if (isMemberPage) {
  const hers = news.filter(s => s.who.includes(member.name));
  const bday = next(member.born);
  document.title = `${member.name} updates | Tokki Daily`;
  document.body.style.setProperty("--c", member.color);
  $("name").textContent = member.name;
  $("now").textContent = `${member.now} (as of ${STATUS_DATE})`;
  $("birthday").textContent = bday.days ? `Turns ${bday.years} in ${bday.text.toLowerCase().replace("tomorrow", "1 day")}` : `Happy birthday! ${member.name} turns ${bday.years} today`;
  // pictures only about her come before group ones
  const pics = hers.filter(s => !/\bwithout\b/i.test(s.title));
  showPhotos([...pics.filter(s => s.who.length === 1), ...pics.filter(s => s.who.length > 1)], 8);
  showFeed(group(hers));
}

// ---------- front page ----------
else {
  const all = group(news);
  const recent = all.filter(s => now - s.time < 2 * DAY);
  const lead = [...recent].sort((a, b) => b.outlets.size - a.outlets.size)[0] || all[0];
  if (lead) $("lead").innerHTML = `<a class="lead" href="${url(lead.link)}" target="_blank" rel="noopener">${
    lead.image ? picture(lead).replace('loading="lazy"', "") : ""}<span class="title">${safe(lead.title)}</span>${meta(lead)}</a>`;

  show("latest", all.filter(s => s !== lead).slice(0, 6), "No news yet. Run update.ps1 to fetch some.");
  show("music", all.filter(s => s.topic === "music" && s !== lead).slice(0, 5), "Quiet for now.");
  show("legal", all.filter(s => s.topic === "legal" && s !== lead).slice(0, 5), "Nothing in court right now.");
  showPhotos(all, 8);
  showFeed(all);

  $("statusDate").textContent = `Where they are now, as of ${STATUS_DATE}`;
  $("pockets").innerHTML = MEMBERS.map(m => {
    const latest = news.find(s => s.who.includes(m.name));
    return `<a class="pocket" href="member.html?m=${m.id}" style="--c:${m.color}"><b>${m.name}</b><p>${safe(m.now)}</p>${
      latest ? `<p class="fresh">Updated ${ago(latest.time)}</p>` : ""}</a>`;
  }).join("");

  const bday = MEMBERS.map(m => ({ ...m, ...next(m.born) })).sort((a, b) => a.days - b.days)[0];
  const debut = next(DEBUT);
  $("eta").innerHTML = `
    <a href="${url(COMEBACK.link)}" target="_blank" rel="noopener"><p>${COMEBACK.title}</p><b>${COMEBACK.when}</b><p>${COMEBACK.note}</p></a>
    <div><p>${bday.name} turns ${bday.years}</p><b>${bday.text}</b><p>${nice(bday.when)}</p></div>
    <div><p>${debut.years} years since debut</p><b>${debut.text}</b><p>${nice(debut.when)}</p></div>`;
}

// Refresh an open tab every 15 minutes, unless you are typing in the search box
setInterval(() => { if (!$("search").value) location.reload(); }, 15 * 60 * 1000);
