const $ = id => document.getElementById(id);
const DAY = 86400;
const now = Date.now() / 1000;
const news = (window.NEWS || []).filter(s => (s.title.match(/#/g) || []).length < 2); // no hashtag spam
const TOPICS = { main: "Main headlines", small: "Little updates", music: "Comeback and songs", legal: "Legal", photos: "Photos", video: "Videos" };

// Which headlines count as big news. Everything else is a little update.
const BIG = /\b(comeback|new album|teaser|debut|lawsuit|sue[sd]?|court|ruling|appeal|contract|legal action|accused|prosecutors?|terminat\w+|leav(e|es|ing)|return(s|ing)?|solo|duo|tour|concert|announce[sd]?|confirm(s|ed)?|agency|statement|apolog\w+|disband\w*|leak(s|ed)?)\b/i;
const LITTLE = /\b(vote[sd]?|voting|poll|rank(s|ed|ing|ings)?|charts?|world albums|streams?|views|spotify|wrapped|awards?|wins|brand reputation|birthday|quiz|lyrics|captions?|best|biggest|stories that|issue \d+)\b/i;
// Headlines that come with a real, recent picture of them
const SIGHTING = /\b(spotted|seen|sightings?|photos?|pictures?|pictorial|selfies?|airport|event|attends?|poses?|appearance|instagram|vlog|reunite[sd]?|reunion|marathon|meeting with|pop-?up|visits?|steps into|public eye|dior|chanel|gucci|burberry|louis vuitton)\b/i;
const NO_PICTURE = /\b(cctv|leak(s|ed)?|without|deepfake|lawsuit|court|agencies|agency)\b/i;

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
      match.search += ` ${s.title} ${s.source}`;
      match.image ||= s.image;
    } else {
      groups.push({ ...s, search: `${s.title} ${s.source}`, titles: [mine], outlets: new Set([s.source]) });
    }
  }
  return groups;
}

const isBig = s => LITTLE.test(s.title) ? s.outlets.size >= 6 : BIG.test(s.title) || s.outlets.size >= 3;
const isSighting = s => s.image && !HIDE_PHOTOS.includes(s.link) && (s.pick || (s.topic !== "legal" && SIGHTING.test(s.title) && !NO_PICTURE.test(s.title)));

// ---------- drawing ----------
function meta(s) {
  const more = s.outlets.size > 1 ? `, plus ${s.outlets.size - 1} more` : "";
  return `<p class="meta">${lastVisit && s.time > lastVisit ? '<span class="tag">New</span>' : ""}${
    s.rumour ? '<span class="tag" style="--c:#fff04a">Unconfirmed</span>' : ""}${safe(s.source)}${more} · ${ago(s.time)}</p>`;
}
const row = s => `<a class="story" href="${url(s.link)}" target="_blank" rel="noopener">${
  s.image ? picture(s) : ""}<div><span class="title">${safe(s.title)}</span>${meta(s)}</div></a>`;

const show = (id, stories, empty) =>
  $(id).innerHTML = stories.map(row).join("") || `<p class="empty">${empty}</p>`;

// Recent sightings and photo news only, newest first, with no more than "each" from the same day
function showPhotos(stories, max, each) {
  const seen = new Set(), perDay = {};
  const fresh = stories.filter(s => {
    if (!isSighting(s) || !s.who.length || seen.has(s.image)) return false;
    const day = s.who.join() + Math.round(s.time / DAY / 3);
    perDay[day] = (perDay[day] || 0) + 1;
    return perDay[day] <= each && seen.add(s.image);
  });
  // everyone gets at least one (picks.txt wins if it is about as new), then the rest fill up
  const firsts = MEMBERS.map(m => {
    const hers = fresh.filter(s => s.who.includes(m.name));
    return hers.find(s => s.pick && hers[0].time - s.time < 14 * DAY) || hers[0];
  }).filter(Boolean);
  const shots = [...new Set([...firsts, ...fresh])].slice(0, max).sort((a, b) => b.time - a.time);

  $("photos").innerHTML = shots.map(s => {
    const stamp = new Date(s.time * 1000).toLocaleDateString("en-CA").replaceAll("-", ".");
    return `<a class="shot" href="${url(s.link)}" target="_blank" rel="noopener"><span class="frame">${picture(s)}<time>${stamp}</time></span>
      <span class="title">${safe(s.title)}</span><p class="meta">${safe(s.source)}</p></a>`;
  }).join("") || '<p class="empty">No pictures yet. New ones land here by themselves.</p>';
}

// The full list, with topic buttons, search and "show more"
function showFeed(stories) {
  const fits = (s, t) => t === "main" ? isBig(s) : t === "small" ? !isBig(s) : !t || s.topic === t;
  let topic = stories.some(isBig) ? "main" : "", shown = 20;
  const topics = Object.keys(TOPICS).filter(t => stories.some(s => fits(s, t)));
  $("chips").innerHTML = [...topics.slice(0, 2), "", ...topics.slice(2)].map(t => `<button data-topic="${t}">${TOPICS[t] || "Everything"}</button>`).join("");
  const draw = () => {
    const find = $("search").value.trim().toLowerCase();
    const hits = stories.filter(s => (find || fits(s, topic)) && s.search.toLowerCase().includes(find));
    show("feed", hits.slice(0, shown), "Nothing matches that. Try another word.");
    $("count").textContent = `${hits.length} ${hits.length === 1 ? "story" : "stories"}`;
    $("more").hidden = hits.length <= shown;
    $("more").style.display = hits.length <= shown ? "none" : "";
    for (const b of $("chips").children) b.setAttribute("aria-pressed", b.dataset.topic === (find ? "" : topic));
  };
  $("chips").onclick = e => { if (e.target.dataset.topic !== undefined) { $("search").value = ""; topic = e.target.dataset.topic; shown = 20; draw(); } };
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

// Her newest picture, on her own if there is one
function face(m) {
  const hers = news.filter(s => s.who.includes(m.name) && isSighting(s));
  const one = hers.find(s => s.who.length === 1) || hers[0];
  return one ? picture(one) : "";
}

// ---------- every page ----------
const id = new URLSearchParams(location.search).get("m");
const isMemberPage = !!$("member");
const member = MEMBERS.find(m => m.id === id) || MEMBERS[0];

$("nav").innerHTML = MEMBERS.map(m =>
  `<a href="member.html?m=${m.id}" style="--c:${m.color}" ${isMemberPage && m === member ? 'aria-current="page"' : ""}>${m.name}</a>`).join("");
$("checked").textContent = window.CHECKED ? `Checked for news ${ago(window.CHECKED)}` : "";
$("ticker").textContent = "don’t be blue... newjeans never die... ".repeat(12);
$("song").textContent = `Song of the day: ${SONGS[Math.floor(now / DAY) % SONGS.length]}`;

// ---------- member page ----------
if (isMemberPage) {
  const hers = news.filter(s => s.who.includes(member.name));
  const bday = next(member.born);
  document.title = `${member.name} updates | Tokki Daily`;
  document.body.style.setProperty("--c", member.color);
  $("face").innerHTML = face(member);
  $("face").insertAdjacentHTML("afterend", sticker(member.sticker));
  $("name").textContent = member.name;
  $("now").textContent = `${member.now} (as of ${STATUS_DATE})`;
  $("birthday").textContent = bday.days ? `Turns ${bday.years} in ${bday.text.toLowerCase().replace("tomorrow", "1 day")}` : `Happy birthday! ${member.name} turns ${bday.years} today`;
  showPhotos(hers, 8, 2);
  showFeed(group(hers));
}

// ---------- front page ----------
else {
  const all = group(news);
  const big = all.filter(isBig);
  const recent = big.filter(s => now - s.time < 2 * DAY);
  const lead = [...recent].sort((a, b) => b.outlets.size - a.outlets.size)[0] || big[0] || all[0];
  if (lead) $("lead").innerHTML = `<a class="lead" href="${url(lead.link)}" target="_blank" rel="noopener">${
    lead.image ? picture(lead).replace('loading="lazy"', "") : ""}<span class="title">${safe(lead.title)}</span>${meta(lead)}</a>`;

  show("latest", big.filter(s => s !== lead).slice(0, 5), "No news yet. Run update.ps1 to fetch some.");
  show("music", big.filter(s => s.topic === "music" && s !== lead).slice(0, 5), "Quiet for now.");
  show("legal", big.filter(s => s.topic === "legal" && s !== lead).slice(0, 5), "Nothing in court right now.");
  show("small", all.filter(s => !isBig(s)).slice(0, 6), "Nothing small going on.");
  showPhotos(news, 8, 1);
  showFeed(all);

  $("statusDate").textContent = `Where they are now, as of ${STATUS_DATE}`;
  $("pockets").innerHTML = MEMBERS.map(m => {
    const latest = news.find(s => s.who.includes(m.name));
    return `<a class="pocket" href="member.html?m=${m.id}" style="--c:${m.color}"><span class="face">${face(m)}</span>${sticker(m.sticker)}<b>${m.name}</b><p>${safe(m.now)}</p>${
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
