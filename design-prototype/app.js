/* Paws & Passage — Phase 4 design prototype. MOCK DATA ONLY. No network calls, no payments, no emails. */
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const IC = {
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  coin: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  compass: '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  warn: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
  mark: '<path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>'
};
const ic = (n, c = "") => `<svg class="icon ${c}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${IC[n]}</svg>`;
const L = window.LIB;
const price = "$19.99";

/* ---------- mock state ---------- */
const S = {
  owner: "Sam", dog: "Juno", longNames: false,
  q: { name: "", stage: "", recent: "", interests: [], motiv: [], ability: "", comfort: [], safety: [], intention: "", time: "", spend: "", transport: "" },
  selected: false, matchIdx: 0, saved: ["A39"], toggles: {}, dialogReturn: null
};
try { const r = sessionStorage.getItem("pp-proto-q"); if (r) S.q = JSON.parse(r); } catch (e) {}
const persist = () => { try { sessionStorage.setItem("pp-proto-q", JSON.stringify(S.q)); } catch (e) {} };
const dogName = () => S.longNames ? "Princess Winnifred Buttercup-Fitzgerald the Third" : S.dog;
const ownerName = () => S.longNames ? "Bartholomew-Alexandria" : S.owner;

/* ---------- mock adventures (public fields from the approved library; hooks/synopses are the approved public text) ---------- */
const ADV = {
  A17: { id: "A17", slug: "park-play-day", t: L.A17.title, coll: "The Curious Explorer", img: "assets/detective-photo.webp", alt: "A dog with a ball in tall grass outdoors", hook: "Pack a favorite toy, head to a quiet park and turn your usual outing into a little playdate.", syn: "Pack a favorite toy, head to a quiet park and turn your usual outing into a little playdate. Try a game picked for your dog's favorite way to play, enjoy a fun teamwork moment and finish with some well-earned time to relax.", dur: "20–45 min", min: 20, prep: "10 min prep", cost: "Free", low: true, set: "Outdoors", out: true, equip: L.A17.equip, suit: L.A17.suit, excerpt: L.A17.excerpt },
  A19: { id: "A19", slug: "nosework-night", t: L.A19.title, coll: "Play, Learn & Bond", img: null, alt: "", hook: L.A19.hook, syn: L.A19.syn, dur: "10–25 min", min: 10, prep: "5 min prep", cost: "$0–5", low: true, set: "Indoors", out: false, equip: L.A19.equip, suit: L.A19.suit, excerpt: L.A19.excerpt },
  A29: { id: "A29", slug: "living-room-campout", t: L.A29.title, coll: "Cozy Days In", img: "assets/cozy.jpg", alt: "Illustrative image: a dog curled in a blanket beside its owner's feet and a cup of coffee", hook: L.A29.hook, syn: L.A29.syn, dur: "30–90 min", min: 30, prep: "10 min prep", cost: "$0–10", low: true, set: "Indoors", out: false, equip: L.A29.equip, suit: L.A29.suit, excerpt: L.A29.excerpt },
  A11: { id: "A11", slug: "little-day-trip", t: L.A11.title, coll: "The Curious Explorer", img: "assets/day-trip-destination.webp", alt: "A woman sitting by a quiet road with her dog beside her, mountains in the distance", hook: L.A11.hook, syn: L.A11.syn, dur: "2–5 hours", min: 120, prep: "20–30 min prep", cost: "$0–60", low: false, set: "Outdoors, by car", out: true, equip: L.A11.equip, suit: L.A11.suit, excerpt: L.A11.excerpt },
  A39: { id: "A39", slug: "adventure-comes-to-you", t: L.A39.title, coll: "Life in the Slow Lane", img: "assets/dog-on-blanket-by-window.webp", alt: "A fluffy dog resting on a blanket in front of a bright window", hook: L.A39.hook, syn: L.A39.syn, dur: "5–20 min", min: 5, prep: "5 min prep", cost: "Free", low: true, set: "Indoors", out: false, equip: L.A39.equip, suit: L.A39.suit, excerpt: L.A39.excerpt },
  A01: { id: "A01", slug: "coffee-for-two", t: L.A01.title, coll: "Little Dates Together", img: "assets/date.jpg", alt: "Illustrative image: a couple at a café table with a French bulldog", hook: L.A01.hook, syn: L.A01.syn, dur: "20–60 min", min: 20, prep: "10 min prep", cost: "$0–15", low: true, set: "Outdoor café seating", out: true, equip: L.A01.equip, suit: L.A01.suit, excerpt: L.A01.excerpt }
};
const SYN_ED = {
  toy: "Pack a favorite toy, head to a quiet park and turn your usual outing into a little playdate. Try a game picked for your dog's favorite way to play, enjoy a fun teamwork moment and finish with some well-earned time to relax.",
  scent: "Head to a quiet park and turn your usual outing into a little playdate. Try a scent game picked for your dog's nose, enjoy a fun teamwork moment and finish with some well-earned time to relax.",
  gentle: "Head to a quiet green spot for an easy, unhurried playdate. Try one gentle game at your dog's own pace, share a simple teamwork moment and finish with plenty of time to relax."
};
const LONGT = "The Extraordinarily Thorough Neighborhood Discovery Afternoon";
const COLLS = [
  ["Little Dates Together", "Little dates and outings that genuinely include your dog.", "assets/date.jpg", "Illustrative image: a couple and their dog at a café table"],
  ["The Curious Explorer", "Meaningful exploration and new places to sniff out together.", "assets/day-trip-destination.webp", "A woman sitting beside her dog on a quiet road with mountains behind"],
  ["Play, Learn & Bond", "Interactive fun and shared learning, from scent games to new tricks.", "assets/detective-photo.webp", "A dog playing with a ball in tall grass"],
  ["Cozy Days In", "Substantial indoor adventures for any weather or any schedule.", "assets/cozy.jpg", "Illustrative image: a dog on a blanket"],
  ["Life in the Slow Lane", "Gentler experiences where taking it slowly is the whole idea.", "assets/dog-on-blanket-by-window.webp", "A fluffy dog resting on a blanket by a bright window"],
  ["Busy Days & Little Breaks", "Short, rewarding activities that make a break worth taking.", "assets/puppy.jpg", "Illustrative image: a corgi in a yellow raincoat splashing in a puddle"],
  ["Days Worth Remembering", "Firsts, celebrations and traditions worth keeping.", "assets/portrait.jpg", "Illustrative image: a smiling dog wearing a flower crown in a wildflower meadow"]
];
const STAMPS = [["First Adventure", true], ["Cozy Companion", true], ["Playtime Champion", true], ["Night Owl", true], ["Trail Blazer", false], ["Road Tripper", false], ["Memory Maker", false], ["Sunshine Seeker", false]];
const stampSvg = (c = "#53694B") => `<svg viewBox="0 0 96 96" aria-hidden="true" focusable="false"><circle cx="48" cy="48" r="43" fill="#FFFCF6" stroke="${c}" stroke-width="2.5" stroke-dasharray="3 4.5"/><circle cx="48" cy="48" r="34" fill="none" stroke="#BF9276" stroke-width="1.5"/><g fill="${c}"><ellipse cx="48" cy="55" rx="14" ry="11"/><ellipse cx="31" cy="41" rx="5.5" ry="7.2"/><ellipse cx="43" cy="30" rx="5.5" ry="7.2"/><ellipse cx="53" cy="30" rx="5.5" ry="7.2"/><ellipse cx="65" cy="41" rx="5.5" ry="7.2"/></g></svg>`;
const logo = `<svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><circle cx="16" cy="16" r="14.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 2.5"/><g fill="currentColor"><ellipse cx="16" cy="19.5" rx="5" ry="4"/><ellipse cx="9.5" cy="14" rx="2" ry="2.6"/><ellipse cx="14" cy="9.5" rx="2" ry="2.6"/><ellipse cx="18.8" cy="9.5" rx="2" ry="2.6"/><ellipse cx="22.5" cy="14" rx="2" ry="2.6"/></g></svg>`;

/* ---------- shared components ---------- */
const meta = a => `<div class="metarow" aria-label="Practical details"><span>${ic("clock")}${a.dur}</span><span>${ic("pin")}${a.set}</span><span>${ic("coin")}${a.cost}</span>${a.prep ? `<span>${ic("bag")}${a.prep}</span>` : ""}</div>`;
const suit = (txt, kind = "") => `<div class="suit ${kind}" role="note">${ic(kind === "caution" ? "warn" : "info")}<div>${txt}</div></div>`;
const title = a => (S.longNames && a.id === "A17") ? LONGT : a.t;
function advCard(a, o = {}) {
  const href = o.href || `#/${o.paid ? "adventure" : "browse"}?a=${a.id}`;
  const badges = [];
  if (o.rec) badges.push(`<span class="pill ok">Picked for us</span>`);
  if (o.done) badges.push(`<span class="pill done">${ic("check")} Completed</span>`);
  if (o.saved) badges.push(`<span class="pill">${ic("mark")} Saved</span>`);
  if (o.cond) badges.push(`<span class="pill warn">${ic("warn")} Something to check first</span>`);
  if (o.incompat) badges.push(`<span class="pill warn">Not a match for ${esc(dogName())}</span>`);
  const link = o.incompat ? `<span>${esc(title(a))}</span>` : `<a class="stretch" href="${href}">${esc(title(a))}</a>`;
  return `<article class="card">
    ${a.img ? `<img class="ph" src="${a.img}" alt="${esc(a.alt)}">` : `<div class="ph gapimg" role="img" aria-label="Illustration to come">${logo}<span>Illustration to come</span></div>`}
    <div class="body">
      ${badges.length ? `<div class="chips" style="gap:6px">${badges.join("")}</div>` : ""}
      <h3>${link}</h3>
      ${o.compact ? "" : `<p class="hook">${esc(a.hook)}</p>`}
      ${meta(a)}
      ${o.reason ? `<p class="small" style="margin:4px 0 0"><b>Why:</b> ${o.reason}</p>` : ""}
      ${o.cond ? `<p class="small" style="margin:4px 0 0"><b>Check first:</b> ${o.cond}</p>` : ""}
      ${o.incompat ? `<p class="small" style="margin:4px 0 0">${o.incompat}</p>` : ""}
      ${o.pub ? `<p class="small meta" style="margin:auto 0 0">Check whether this suits your dog.</p>` : ""}
    </div></article>`;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const eyebrowH = (e, h, lead) => `<div class="center" style="margin-bottom:32px">${e ? `<p class="eyebrow">${e}</p>` : ""}<h2>${h}</h2>${lead ? `<p class="lead">${lead}</p>` : ""}</div>`;
const dev = t => `<span class="devflag">${t}</span>`;
const SAFETY = "Paws & Passage provides recreational activity ideas for you and your dog. Every dog is different, so choose experiences appropriate to your dog's age, health, abilities, temperament and individual needs. Always supervise activities appropriately and stop if your dog shows discomfort, distress or fatigue. Our adventures are not a substitute for individualized veterinary or professional behavioral advice. If you are unsure whether an activity is suitable for your dog, consult an appropriate professional.";

/* ---------- headers / footer ---------- */
function publicHeader(route) {
  const cur = p => (route === p ? ' aria-current="page"' : "");
  const items = `<a class="nl" href="#/browse"${cur("browse")}>Adventures</a><a class="nl" href="#/home?s=how">How it works</a><a class="nl" href="#/stub?p=journal">Journal</a><a class="nl" href="#/stub?p=our-story">Our story</a>`;
  return `<header class="site"><div class="wrap hbar">
    <a class="brand" href="#/home" aria-label="Paws & Passage, home">${logo}Paws &amp; Passage</a>
    <nav class="nav" aria-label="Main">${items}<a class="nl" href="#/welcome"${cur("welcome")}>Sign in</a><a class="btn btn-primary" href="#/unlock">Get the Passport</a></nav>
    <button class="menu-btn" aria-expanded="false" aria-controls="mm" id="menubtn">Menu</button>
  </div><div class="wrap"><nav class="mobile-menu" id="mm" aria-label="Main menu">${items}<a class="nl" href="#/welcome">Sign in</a><a class="btn btn-primary btn-lg" href="#/unlock">Get the Passport · ${price}</a></nav></div></header>`;
}
const PAIDMAP = { explore: "explore", library: "explore", adventure: "explore", complete: "explore", passport: "passport", profile: "passport", sitter: "explore", memories: "memories", keepsake: "memories" };
function paidHeader(route) {
  const act = PAIDMAP[route];
  const cur = k => (act === k ? ' aria-current="page"' : "");
  return `<header class="site"><div class="wrap hbar">
    <a class="brand" href="#/explore" aria-label="Paws & Passage, Explore">${logo}Paws &amp; Passage</a>
    <nav class="nav" aria-label="Main">
      <a class="nl" href="#/explore"${cur("explore")}>Explore</a><a class="nl" href="#/passport"${cur("passport")}>My Passport</a><a class="nl" href="#/memories"${cur("memories")}>Memories</a></nav>
    <div class="actions" style="gap:8px">
      <details class="more" style="position:relative"><summary class="chip" style="list-style:none">More</summary>
        <div style="position:absolute;right:0;top:50px;background:var(--card);border:1px solid var(--border);border-radius:12px;box-shadow:var(--shadow);padding:6px;min-width:220px;z-index:40">
          ${[["#/stub?p=journal", "Journal"], ["#/stub?p=our-story", "Our story"], ["#/safety", "Safety guidance"], ["#/account?s=data", "Account and data"], ["#/stub?p=support", "Support"]].map(x => `<a class="nl" style="display:flex;min-height:44px;align-items:center;padding:0 12px;color:var(--text);text-decoration:none;border-radius:8px" href="${x[0]}">${x[1]}</a>`).join("")}
        </div></details>
      <a class="profile-chip" href="#/passport" aria-label="${esc(dogName())}, your Passport"><img class="avatar" src="assets/birthday-photo.webp" alt="" width="36" height="36"><span class="namecut">${esc(dogName())}</span></a>
    </div></div></header>`;
}
const bottomNav = route => { const a = PAIDMAP[route]; const c = k => (a === k ? ' aria-current="page"' : ""); return `<nav class="bottomnav" aria-label="Main"><a href="#/explore"${c("explore")}>${ic("compass")}Explore</a><a href="#/passport"${c("passport")}>${ic("book")}My Passport</a><a href="#/memories"${c("memories")}>${ic("heart")}Memories</a></nav>`; };
const footer = `<footer class="site"><div class="wrap"><div class="fgrid">
  <div><a class="brand" style="color:#fff" href="#/home">${logo}Paws &amp; Passage</a><p class="disc" style="margin-top:10px">Helping dog owners make ordinary days more meaningful through shared adventures.</p><p class="disc" style="margin-top:6px;font-family:var(--serif);font-size:16px;color:#EDEBE2">A lifetime of little adventures.</p></div>
  <div><h4>Explore</h4><ul><li><a href="#/browse">Adventures</a></li><li><a href="#/stub?p=journal">Journal</a></li><li><a href="#/stub?p=our-story">Our story</a></li></ul></div>
  <div><h4>Help</h4><ul><li><a href="#/home?s=faq">FAQ</a></li><li><a href="#/stub?p=contact">Contact</a></li><li><a href="#/safety">Safety guidance</a></li></ul></div>
  <div><h4>Legal</h4><ul><li><a href="#/stub?p=privacy">Privacy policy</a></li><li><a href="#/stub?p=terms">Terms</a></li><li><a href="#/stub?p=refund">Refund policy</a></li></ul></div>
  </div><small>© 2026 Paws &amp; Passage. Some links on this site are affiliate links; see the existing disclosure page.</small></div></footer>`;

/* ---------- pages ---------- */
const P = {};

P.home = () => {
  const four = ["A17", "A19", "A29", "A11"].map(k => advCard(ADV[k], { compact: false })).join("");
  const faqs = [
    ["What exactly am I buying?", `One payment of ${price} for your Adventure Passport: the full available library of 50+ adventures, personalized recommendations, authored editions for different dogs and lifestyles, collectible stamps and progress, written memories and downloadable photo keepsakes. Adventures added later are a bonus, not a promise.`],
    ["Is this a subscription?", "No. It's a one-time purchase with no renewals."],
    ["Can I use it with a puppy or senior dog?", "Many adventures include gentler versions for puppies, older dogs and dogs who prefer to take things slowly. Every adventure says who it suits, and some outings are held back for puppies and recently adopted dogs until you've checked with your vet."],
    ["Do I need to buy extra equipment?", "Most adventures use things you already own. Each one lists required and optional items, and any extra cost, before you start."],
    ["Can I choose activities without taking the quiz?", "Yes. You can browse every adventure preview or buy the Passport directly. The quiz simply helps us suggest a good match."],
    ["How do I access my Passport after purchasing?", `After purchase, enter the email address you bought with and we'll send a secure sign-in link, or use your purchase code. ${dev("Wording conditional on Phase 5 approval")}`],
    ["Can I use it on another device?", `Yes. Sign in the same way on the other device. Your written memories, profile, progress and favorites come with you. ${dev("Conditional on Phase 5")}`],
    ["Are my photos saved online?", "No. Your written memories sync with your Passport, but photos and keepsake images aren't backed up online. Download the keepsakes you'd like to keep."],
    ["What if an adventure isn't suitable for my dog?", "Every adventure lists who it suits and when to pause. Skip it, choose another version, or pick something else. Our adventures aren't a substitute for individualized veterinary or professional behavioral advice."],
    ["What is the refund policy?", "Our 14-day money-back guarantee: contact us within 14 days of your purchase for a refund. Once refunded, access to the full Adventure Passport ends. Your statutory consumer rights are not affected."]
  ];
  const tests = [
    ["I love doing these adventures with my pup. It's given us more quality time together and helped us bond even more.", "Jenna M. & Biscuit"],
    ["I love that I can find something based on what my day looks like. Even when I'm busy, there's always something I can fit in with Woofie.", "Priya N. & Woofie"],
    ["As someone with an older dog, I really appreciate that not everything involves long walks or lots of energy. There's something for the slower days too.", "Marcy L. & Gus"]
  ];
  return `<main id="main" class="home">
  <div class="wrap"><section class="hero" aria-labelledby="h1">
    <div><p class="eyebrow">More than your usual walk</p><h1 id="h1">Life with your dog is an adventure.</h1>
    <p class="lead" style="color:var(--text)">Discover 50+ fun things to do together, with activities tailored to your dog's interests, abilities and your everyday life.</p>
    <div class="actions" style="margin:24px 0 14px"><a class="btn btn-primary btn-lg" href="#/quiz/1">Find our adventure match</a><a class="btn btn-secondary btn-lg" href="#/unlock">Get the Passport · ${price}</a></div>
    <p style="margin:0 0 4px;font-weight:600">One payment. No subscription.</p><p class="meta" style="margin:0">Take a quick quiz and see your personalized preview. No sign-up needed.</p></div>
    <div class="photo"><img class="main" src="assets/picnic.jpg" alt="Illustrative image: a woman laughing with her golden retriever on a picnic blanket in a sunny park"><div class="float" aria-label="Example adventure card"><img src="assets/detective-photo.webp" alt=""><div><p class="ex-label" style="margin:0 0 2px">Example adventure</p><b style="font-family:var(--serif);font-size:18px">Park Play Day</b><div class="meta">20–45 min · Outdoors · Free</div></div></div><p class="cap">Illustrative image.</p></div>
  </section></div>
  <section class="s" style="padding-top:0"><div class="wrap">${eyebrowH("", "So many ways to spend time together.", "From quick indoor games to little weekend getaways, find something that feels right for both of you.")}
    <div class="grid g4">${four}</div><p class="center" style="margin-top:24px"><a class="link" href="#/browse">Explore all adventures</a></p></div></section>
  <section class="s" id="how" style="background:var(--sage-soft)"><div class="wrap">${eyebrowH("", "Your next adventure starts here.")}
    <div class="grid g3 g1m" style="gap:32px">${[["Tell us about your dog.", "Share a little about what they enjoy and what suits your life.", "assets/ui/quiz.png", "Screenshot of the quiz: a question with option tiles"], ["Discover your adventure match.", "Get a personalized recommendation and a sneak peek at the experience.", "assets/ui/match.png", "Screenshot of the adventure match result"], ["Unlock your Adventure Passport.", "Explore the full collection, enjoy adventures together and keep your favorite memories.", "assets/ui/explore.png", "Screenshot of the paid Explore screen"]].map((s, i) => `<div style="display:flex;flex-direction:column;gap:16px"><div class="step"><span class="num">${i + 1}</span><div><h3 style="margin-bottom:4px">${s[0]}</h3><p style="margin:0;color:var(--text-2)">${s[1]}</p></div></div><img src="${s[2]}" alt="${s[3]}" style="border:1px solid var(--border);border-radius:14px;max-height:340px;width:100%;object-fit:cover;object-position:top;margin-top:auto" onerror="this.style.display='none'"></div>`).join("")}</div>
    <p class="center" style="margin-top:32px"><a class="btn btn-primary btn-lg" href="#/quiz/1">Find our adventure match</a></p></div></section>
  <section class="s"><div class="wrap">${eyebrowH("", "Different dogs. Different adventures.", "A curious nose, a playful pup or a dog who loves taking things slowly. Find experiences that fit the dog you know and love.")}
    <div class="grid g2" style="gap:24px">
      ${[["A", "Illustrative active adult dog", "Enjoys toys and outdoor experiences", "Park Play Day", "assets/detective-photo.webp", "Your version: toy games picked for a playful dog, plus one easy teamwork moment. Always on leash."], ["B", "Illustrative gentle dog", "Enjoys familiar spaces and companionship", "Adventure Comes to You", "assets/dog-on-blanket-by-window.webp", "Your version: a sunlit window, a well-loved object and a dog who gets to choose."]].map(x => `<article class="card flat"><div class="body" style="padding:22px;gap:12px"><p class="ex-label" style="margin:0">Example match ${x[0]} · not your result</p><div style="display:grid;grid-template-columns:96px 1fr;gap:16px;align-items:center"><img src="${x[4]}" alt="" class="hero-ill" style="aspect-ratio:1;width:96px;border-radius:50%"><div><b>${x[1]}</b><div class="meta">${x[2]}</div></div></div><div class="suit">${ic("check")}<div><b>Recommended: ${x[3]}</b><br>${x[5]}</div></div></div></article>`).join("")}</div>
    <p class="center" style="margin-top:28px"><a class="btn btn-secondary btn-lg" href="#/quiz/1">See what suits your dog</a></p></div></section>
  <section class="s" style="background:var(--sage-soft)"><div class="wrap">${eyebrowH("", "Something for every kind of day.")}
    <div class="grid g4" style="grid-template-columns:repeat(8,1fr)" id="collgrid">${COLLS.map((c, i) => `<article class="card coll" style="grid-column:span 2;${i === 4 ? "grid-column:2/span 2" : ""}"><img class="ph" src="${c[2]}" alt="${esc(c[3])}"><div class="body"><h3><a class="stretch" href="#/browse?c=${encodeURIComponent(c[0])}">${c[0]}</a></h3><p class="hook">${c[1]}</p></div></article>`).join("")}</div></div></section>
  <section class="s"><div class="wrap"><div class="two">
    <div><h2>Your adventures. Your own little world.</h2><p class="lead">Save the things you want to try, find activities suited to your dog and collect little reminders of everything you've enjoyed together.</p>
    <ul class="ticks"><li>${ic("check")}Personalized recommendations</li><li>${ic("check")}Saved adventure ideas</li><li>${ic("check")}Progress, kept quietly in the background</li><li>${ic("check")}Collectible stamps</li></ul>
    <p class="small meta">Screens shown use mock example data.</p></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px"><img src="assets/ui/explore.png" alt="Screenshot of the Explore dashboard with a picked-for-you adventure" style="border:1px solid var(--border);border-radius:16px;box-shadow:var(--shadow)" onerror="this.style.display='none'"><img src="assets/ui/passport.png" alt="Screenshot of My Passport with stamps" style="border:1px solid var(--border);border-radius:16px;box-shadow:var(--shadow);margin-top:32px" onerror="this.style.display='none'"></div></div></div></section>
  <section class="s" style="background:var(--sage-soft)"><div class="wrap"><div class="two" style="align-items:center">
    <div class="ba"><figure><img src="assets/birthday-photo.webp" alt="Before: the original photo of a golden dog"><figcaption>Your photo</figcaption></figure><figure><img src="assets/birthday.webp" alt="After: the same photo turned into a birthday keepsake card"><figcaption>Your keepsake</figcaption></figure></div>
    <div><h2>Keep the moments that make it yours.</h2><p class="lead">Turn a favorite adventure photo into a personalized keepsake, write down the little things you want to remember and build your own collection of memories.</p><p class="suit" style="display:flex">${ic("info")}<span>Download your photo keepsakes to keep them.</span></p><p class="cap">Example created with the existing keepsake editor from a freely licensed (CC0) dog photograph.</p></div></div></div></section>
  <section class="s"><div class="wrap"><div class="read" style="margin:auto"><h2>Made for the little adventures in everyday life.</h2>
    <p>I created Paws &amp; Passage because I wanted more things to do with my dog beyond our usual walks and enrichment toys. I wanted activities we could both genuinely enjoy, new experiences to look forward to and little moments that made our everyday routine feel different.</p>
    <p>That's what the Adventure Passport is about. Making more of the time we already have together.</p><p class="meta">Founder photograph: none on file. Not shown (see spec).</p></div></div></section>
  <section class="s" style="background:var(--sage-soft)"><div class="wrap">${eyebrowH("", "Lovely words from dog lovers.")}
    <div class="grid g3 g1m">${tests.map(t => `<figure class="quote" style="margin:0"><div class="stars" aria-label="5 out of 5 stars">★★★★★</div><p>“${t[0]}”</p><footer>${t[1]}</footer></figure>`).join("")}</div></div></section>
  <section class="s"><div class="wrap"><div class="panel center" style="max-width:760px;margin:auto"><h2>Ready for your next adventure?</h2><div class="price">${price}</div><p style="font-weight:600;margin:8px 0 20px">One-time purchase. No subscription.</p>
    <ul class="ticks" style="text-align:left;max-width:440px;margin:0 auto 24px">${["Full available collection of 50+ adventures", "Personalized activity recommendations", "Versions of every adventure for different dogs and lifestyles", "Your own digital Adventure Passport", "Collectible stamps and progress", "Written memories and downloadable photo keepsakes"].map(x => `<li>${ic("check")}<span>${x}</span></li>`).join("")}</ul>
    <a class="btn btn-primary btn-lg" href="#/unlock">Get my Adventure Passport</a><p style="margin:12px 0 0"><a class="link" href="#/quiz/1">Find our adventure match first</a></p><p class="small meta" style="margin:8px 0 0">14-day money-back guarantee. Contact us within 14 days of purchase. <a href="#/stub?p=refund">Refund policy</a></p></div></div></section>
  <section class="s" id="faq" style="padding-top:0"><div class="wrap"><div class="read" style="margin:auto"><h2 class="center">Questions, answered.</h2>${faqs.map((f, i) => `<details class="acc"><summary>${f[0]}</summary><div class="ans">${f[1]}</div></details>`).join("")}</div></div></section>
  </main>`;
};

/* quiz */
const QSTEPS = {
  1() { const q = S.q; return `
    <fieldset><legend>Tell us a little about your dog.</legend>
      <label class="f" for="qname">Dog's name <span class="meta" style="font-weight:400">(optional)</span></label><input id="qname" type="text" value="${esc(q.name)}" autocomplete="off" data-k="name" maxlength="40" style="max-width:420px"><p class="help">We'll use it to make things feel more personal. You can leave it blank.</p></fieldset>
    ${radioGroup("stage", "Life stage", ["Puppy, under one year", "Young adult, around one to four years", "Adult", "Senior", "Not sure"], "Age is only a starting point. We'll also consider their individual abilities.")}
    ${radioGroup("recent", "Have they recently joined your family?", ["Yes, we're still getting to know them", "Yes, but I know what they enjoy and am comfortable with", "No", "Not sure"])}`; },
  2: () => `${checkGroup("interests", "What does your dog enjoy?", ["Sniffing and exploring", "Playing with toys", "Learning new things", "Finding food or solving puzzles", "Going somewhere different", "Spending quiet time together", "We're still figuring that out"], "Choose as many as you like.", ["We're still figuring that out"])}`,
  3: () => `${checkGroup("motiv", "What usually gets their tail wagging?", ["Their usual food or familiar treats", "Favorite toys", "Playing together", "Exploring and sniffing", "Attention or companionship", "It depends", "We're not sure yet"], "This helps us suggest rewards your dog already enjoys. It doesn't confirm that any food, toy or chew is safe for them.", ["It depends", "We're not sure yet"])}`,
  4: () => `<h2 style="font-size:28px">What should we keep in mind?</h2><p class="help" style="margin-bottom:24px">Skip anything you're unsure about. Anything left blank stays unknown, and we won't assume it's fine.</p>
    ${radioGroup("ability", "Physical ability", ["Comfortable with everyday movement", "Prefers gentler activities", "Needs very limited movement", "Not sure"])}
    ${checkGroup("comfort", "Environment and comfort", ["Comfortable in familiar indoor spaces", "Comfortable on quiet outdoor outings", "Comfortable around unfamiliar people", "Comfortable around unfamiliar dogs at a distance", "Comfortable in busier places", "Not sure about some of these"], "", ["Not sure about some of these"], true)}
    ${checkGroup("safety", "Safety considerations", ["Food or dietary restrictions", "Chewing or swallowing concerns", "Toy or food guarding concerns", "Mobility or health restrictions", "Sensitivity to unfamiliar places, sounds or crowds", "None that I'm aware of", "Not sure"], "You don't need to give us a diagnosis.", ["None that I'm aware of", "Not sure"], true)}`,
  5: () => `<h2 style="font-size:28px">What sounds good today?</h2><p class="help" style="margin-bottom:20px">These are just for today. They won't change your dog's profile.</p>
    ${radioGroup("intention", "Today's intention", ["Something fun at home", "A little outdoor adventure", "A quick activity together", "A doggy date", "Something new to learn", "A gentle, slower experience", "Something to plan for the weekend", "Surprise us"], "", true)}
    ${radioGroup("time", "Available time", ["Under 15 minutes", "15–30 minutes", "30–60 minutes", "Longer is fine", "Flexible"], "", true, true)}
    ${radioGroup("spend", "Spending preference", ["No extra spending", "A little is fine", "Open to a special outing", "Flexible"], "", true, true)}
    ${radioGroup("transport", "Getting there", ["At home or within walking distance", "We can travel by car", "Flexible or not sure"], "", true, true)}`
};
let _gid = 0;
function radioGroup(k, legend, opts, note, h3, compact) {
  return `<fieldset><legend ${h3 ? 'style="font-size:19px;font-family:var(--sans);font-weight:700"' : ""}>${legend}</legend>${note ? `<p class="help" style="margin:0 0 10px">${note}</p>` : ""}<div class="tiles ${compact ? "" : ""}" role="radiogroup">${opts.map(o => `<label class="tile"><input type="radio" name="${k}" value="${esc(o)}" ${S.q[k] === o ? "checked" : ""} data-k="${k}"><span class="t">${o}</span></label>`).join("")}</div></fieldset>`;
}
function checkGroup(k, legend, opts, note, excl = [], h3) {
  return `<fieldset data-excl="${esc(JSON.stringify(excl))}" data-k="${k}"><legend ${h3 ? 'style="font-size:19px;font-family:var(--sans);font-weight:700"' : ""}>${legend}</legend>${note ? `<p class="help" style="margin:0 0 10px">${note}</p>` : ""}<div class="tiles">${opts.map(o => `<label class="tile chk"><input type="checkbox" name="${k}" value="${esc(o)}" ${(S.q[k] || []).includes(o) ? "checked" : ""}><span class="t">${o}</span></label>`).join("")}</div></fieldset>`;
}
P.quiz = (p) => {
  const n = Math.min(5, Math.max(1, +p.step || 1));
  const bar = `<div class="progress" role="img" aria-label="Step ${n} of 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}</div>`;
  return `<main id="main"><div class="wrap"><div class="read" style="margin:0 auto;padding:28px 0 var(--sect)">
    <p class="eyebrow" style="margin-bottom:8px">Step ${n} of 5</p>${bar}
    <h1 style="margin-top:14px">Let's find your next adventure.</h1><p class="lead" style="margin-bottom:28px">A few quick questions help us find an experience that fits your dog and your day.</p>
    <form id="quizform" novalidate>${QSTEPS[n]()}
      <div class="actions" style="margin-top:12px;justify-content:space-between">
        <div class="actions">${n > 1 ? `<a class="btn btn-secondary" href="#/quiz/${n - 1}">${ic("back")}Back</a>` : `<a class="btn btn-secondary" href="#/home">Back</a>`}<button type="button" class="link link-quiet" id="skip" style="background:none;border:0;cursor:pointer;font:inherit;text-decoration:underline">Skip for now</button></div>
        ${n < 5 ? `<a class="btn btn-primary btn-lg" href="#/quiz/${n + 1}" id="cont">Continue</a>` : `<a class="btn btn-primary btn-lg" href="#/match" id="cont">Find our adventure</a>`}
      </div></form>
    <p class="meta" style="margin-top:28px">Prefer to look around? <a href="#/browse">Browse adventures instead</a>. No email or sign-up needed.</p></div></div></main>`;
};

/* match / no-match */
function eligible() {
  const q = S.q, list = [];
  const gentle = q.ability === "Prefers gentler activities" || q.ability === "Needs very limited movement" || q.stage === "Senior";
  const crowd = q.safety.includes("Sensitivity to unfamiliar places, sounds or crowds");
  if (gentle) list.push("A39");
  if (q.intention === "Something fun at home" || q.intention === "A quick activity together") list.push("A29", "A19");
  else if (q.intention === "A gentle, slower experience") list.push("A39", "A29");
  else list.push("A17", "A19", "A29");
  if (q.intention === "A doggy date" && !crowd) list.unshift("A01");
  return [...new Set(list)];
}
const noMatch = () => { const q = S.q; return q.safety.includes("Mobility or health restrictions") && (!q.ability || q.ability === "Not sure"); };
function reasons(a) {
  const q = S.q, r = [], d = q.name || (S.dog && q.stage ? "your dog" : "your dog");
  if (q.interests.includes("Playing with toys") && a.id !== "A39") r.push(`You said ${q.name || "your dog"} enjoys playing with toys, and this one is built around gentle toy play.`);
  if (q.interests.includes("Spending quiet time together") || q.ability === "Prefers gentler activities") r.push("It moves at a gentle pace and you can stop whenever you like.");
  if (q.interests.includes("Sniffing and exploring")) r.push("It starts with sniffing, which suits a dog who loves to explore.");
  if (q.spend === "No extra spending" || a.cost === "Free") r.push("It's free, using things you may already own.");
  if (q.time === "Under 15 minutes" && a.min <= 25) r.push("It fits into the short time you have today.");
  if (r.length < 2) r.push(a.out ? "It takes place in a quiet, familiar kind of outdoor space." : "It happens at home, with what you already have.", `It lasts ${a.dur.toLowerCase()}, with ${a.prep.replace(" prep", "")} of preparation.`);
  return r.slice(0, 3);
}
function synFor(a) {
  if (a.id !== "A17") return a.syn;
  const q = S.q;
  if (q.ability === "Prefers gentler activities" || q.ability === "Needs very limited movement") return SYN_ED.gentle;
  if (q.interests.includes("Sniffing and exploring") && !q.interests.includes("Playing with toys")) return SYN_ED.scent;
  return SYN_ED.toy;
}
const benefits4 = `<ul class="benefits" aria-label="What $19.99 includes"><li>${ic("check")}This complete adventure</li><li>${ic("check")}The full available adventure collection</li><li>${ic("check")}Personalized versions and recommendations</li><li>${ic("check")}Your Passport, memories, stamps and downloadable keepsakes</li></ul>`;
P.match = (p) => {
  if (p.x === "B") { S.q = { ...S.q, ability: "Prefers gentler activities", stage: "Senior", interests: ["Spending quiet time together"] }; }
  if (p.x === "A") { S.q = { ...S.q, ability: "Comfortable with everyday movement", interests: ["Playing with toys", "Going somewhere different"], intention: "A little outdoor adventure" }; }
  if (!p.x && noMatch()) return P.nomatch();
  const list = eligible();
  S.matchIdx = Math.min(S.matchIdx, list.length - 1);
  const a = ADV[list[S.matchIdx]]; S.cur = a.id;
  const known = !!S.q.name; const nm = S.q.name || "";
  const anyAnswer = S.q.interests.length || S.q.motiv.length || S.q.ability || S.q.intention;
  const rs = reasons(a).slice(0, 3);
  const img = a.img ? `<img class="mimg" src="${a.img}" alt="${esc(a.alt)}">` : `<div class="mimg gapimg" role="img" aria-label="Illustration to come">${logo}<span>Illustration to come</span></div>`;
  return `<main id="main"><div class="wrap">
    <div class="matchtop"><p class="eyebrow" style="margin-bottom:6px">Your adventure match</p><h1>Here's something you ${known ? `and ${esc(nm)} ` : ""}might love doing together.</h1></div>
    <div class="matchgrid"><div>${img}<p class="meta" style="margin:8px 2px 0">${a.coll}${a.img && a.img.endsWith(".jpg") ? " · Illustrative image" : ""}</p></div>
    <div class="mright"><h2>${esc(title(a))}</h2><p class="syn">${synFor(a)}</p>${meta(a)}
      <div class="stack" style="margin-top:10px;gap:8px"><div class="suit"><div style="display:flex;gap:10px">${ic("bag")}<div><b>What you'll need:</b> ${a.equip}</div></div></div>${suit("<b>Check whether this suits your dog.</b> " + a.suit, "caution")}</div>
      <h3 style="font-size:18px;font-family:var(--sans);font-weight:700;margin:14px 0 4px">Why we picked this for you</h3>${anyAnswer ? "" : `<p class="meta" style="margin:0 0 4px">You skipped the questions, so this isn't personalized yet. Answer a few to get a closer match.</p>`}
      <ul class="ticks tight">${rs.map(x => `<li>${ic("check")}<span>${x}</span></li>`).join("")}</ul>
      <div class="cta-box"><a class="btn btn-primary btn-lg btn-block" href="#/unlock" data-select="1">Unlock my Adventure Passport · ${price}</a><p class="small" style="margin:8px 0 0">Get this adventure and the full collection of 50+ personalized experiences.</p><p class="small" style="margin:2px 0 0;font-weight:700">One payment. No subscription.</p>${benefits4}</div></div></div>
    <div class="read" style="margin:36px auto 0"><h2 style="font-size:26px">A little taste</h2><blockquote style="margin:0 0 8px;padding:4px 0 4px 18px;border-left:4px solid var(--sage-soft);font-family:var(--serif);font-size:19px;line-height:1.5">${a.excerpt}</blockquote><p class="small meta">We can't promise your dog will love it, but it's a good place to begin.</p>
    <div class="locked" style="margin-top:20px"><div class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
      <h3>There's more to discover.</h3><p>Unlock the complete experience, the version suited to your dog and the full Adventure Passport.</p>${benefits4}
      <a class="btn btn-primary btn-lg btn-block" style="margin-top:16px" href="#/unlock" data-select="1">Unlock my Adventure Passport · ${price}</a><p class="center small" style="margin:10px 0 0;font-weight:600">One payment. No subscription.</p></div>
    <div class="actions" style="margin:20px 0 0;justify-content:center">${list.length > 1 ? `<button class="btn btn-secondary" id="another" type="button">Show another match</button>` : `<button class="btn btn-secondary" disabled aria-describedby="noalt">Show another match</button><span class="small meta" id="noalt">No other suitable match right now.</span>`}<a class="btn btn-secondary" href="#/quiz/1">Edit our answers</a><a class="link" href="#/browse">Browse adventures</a></div>
    <p class="meta center" style="margin-top:20px;padding-bottom:var(--sect)">Prototype note: the match logic here is mock routing for review, not the Phase 5 engine.</p></div></div></main>`;
};
P.nomatch = () => `<main id="main"><div class="wrap"><div class="read" style="margin:0 auto;padding:40px 0 var(--sect)">
  <p class="eyebrow">Your adventure match</p><h1>Let's find something that fits.</h1>
  <p class="lead">We don't quite have enough information to recommend an adventure confidently yet. You can answer a quick question or explore the collection yourself.</p>
  <div class="panel card-s" style="margin:24px 0"><form id="clar"><fieldset style="margin:0"><legend style="font:700 19px var(--sans)">Does your dog get around comfortably on everyday outings, such as a gentle walk?</legend><div class="tiles one" style="margin-top:10px">${["Yes, comfortably", "Only gentle, short movement", "No, movement is very limited", "Not sure"].map((o, i) => `<label class="tile"><input type="radio" name="clar" value="${o}"><span class="t">${o}</span></label>`).join("")}</div></fieldset><p class="help">We only ask what we need to avoid suggesting something unsuitable. If you skip it, we'll leave out adventures that depend on the answer.</p><div class="actions"><button class="btn btn-primary" type="button" id="clarBtn">Answer the necessary question</button><button class="btn btn-secondary" type="button" id="clarSkip">Skip this question</button></div></form></div>
  <div class="actions"><a class="btn btn-secondary" href="#/browse">Browse adventure previews</a><a class="btn btn-secondary" href="#/quiz/4">Edit answers</a></div></div></div></main>`;

/* public browse */
let BF = { c: "", set: "", dur: "", low: false };
P.browse = (p) => {
  if (p.c) BF.c = p.c;
  const items = Object.values(ADV).filter(a => (!BF.c || a.coll === BF.c) && (!BF.set || (BF.set === "out" ? a.out : !a.out)) && (!BF.dur || (BF.dur === "q" ? a.min < 30 : BF.dur === "m" ? a.min >= 30 && a.min < 120 : a.min >= 120)) && (!BF.low || a.low));
  const chip = (k, v, l) => `<button class="chip" aria-pressed="${BF[k] === v}" data-f="${k}" data-v="${v}">${l}</button>`;
  return `<main id="main"><div class="wrap"><div style="padding:32px 0 8px"><p class="eyebrow">Adventures</p><h1>So many ways to spend time together.</h1><p class="lead">Browse previews of the library. Each one shows what you'll need and who it suits. Take the quiz when you'd like a match.</p></div>
    <div class="stack" style="margin-bottom:24px"><div role="group" aria-label="Filter adventures"><div class="chips" style="margin-bottom:10px"><span class="small meta" style="align-self:center;min-width:80px">Collection</span>${["", ...COLLS.map(c => c[0]).filter(n => ["Little Dates Together", "The Curious Explorer", "Play, Learn & Bond", "Cozy Days In", "Life in the Slow Lane"].includes(n))].map(c => `<button class="chip" aria-pressed="${BF.c === c}" data-f="c" data-v="${esc(c)}">${c || "All"}</button>`).join("")}</div>
    <div class="chips" style="margin-bottom:10px"><span class="small meta" style="align-self:center;min-width:80px">Setting</span>${chip("set", "", "Any")}${chip("set", "in", "Indoors")}${chip("set", "out", "Outdoors")}</div>
    <div class="chips" style="margin-bottom:10px"><span class="small meta" style="align-self:center;min-width:80px">Time</span>${chip("dur", "", "Any")}${chip("dur", "q", "Quick, under 30 min")}${chip("dur", "m", "30–90 min")}${chip("dur", "l", "Half day or more")}</div>
    <div class="chips"><span class="small meta" style="align-self:center;min-width:80px">Cost</span>${chip("low", false, "Any")}${chip("low", true, "Low cost, under $15")}</div></div><p class="meta" role="status" aria-live="polite" id="count">Showing ${items.length} of ${Object.keys(ADV).length} sample adventures. <button class="link" style="background:none;border:0;text-decoration:underline;cursor:pointer;font:inherit;color:var(--primary)" id="resetf">Reset filters</button></p></div>
    ${items.length ? `<div class="grid g3">${items.map(a => advCard(a, { pub: true })).join("")}</div>` : `<div class="panel center"><h2>Nothing matches those filters.</h2><p>Try removing a filter.</p></div>`}
    <p class="meta" style="margin:24px 0">Sample of six adventures shown for this prototype. Previews show public details only. Completing adventures and keepsakes are part of the Passport.</p>
    <div class="panel center" style="margin-top:var(--sect)"><h2 style="font-size:28px">Want the full experience for your dog?</h2><p>The Passport includes every full adventure, with versions to suit different dogs.</p><div class="actions" style="justify-content:center"><a class="btn btn-primary" href="#/unlock">Get the Passport · ${price}</a><a class="btn btn-secondary" href="#/quiz/1">Find our adventure match</a></div></div></div></main>`;
};
P.preview = (p) => { const a = ADV[p.a] || ADV.A17; return `<main id="main"><div class="wrap"><div class="read" style="margin:0 auto"><p class="crumb"><a href="#/browse">← Back to adventures</a></p><img src="${a.img}" alt="${esc(a.alt)}" style="width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:16px"><p class="meta" style="margin-top:14px">${a.coll}</p><h1>${esc(title(a))}</h1><p class="lead" style="color:var(--text)">${a.syn}</p>${meta(a)}${suit("<b>Check whether this suits your dog.</b> " + a.suit, "caution")}<p style="margin-top:20px;font-family:var(--serif);font-size:19px">${a.excerpt}</p><div class="locked"><div class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></div><h3>The full experience is in the Passport.</h3><a class="btn btn-primary btn-block" href="#/unlock">Get the Passport · ${price}</a></div></div></div></main>`; };

/* unlock */
P.unlock = () => {
  const a = ADV[S.cur || "A17"];
  return `<main id="main"><div class="wrap"><div style="padding:32px 0 8px"><p class="crumb"><a href="#/home">← Back</a></p></div>
   <div class="two" style="gap:56px;padding-bottom:var(--sect)">
    <div class="stack"><h2 class="sr">A look inside the Passport</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:16px"><img src="assets/ui/explore.png" alt="Screenshot of the Explore dashboard" style="border:1px solid var(--border);border-radius:16px;box-shadow:var(--shadow)" onerror="this.style.display='none'"><img src="assets/ui/passport.png" alt="Screenshot of My Passport with stamps" style="border:1px solid var(--border);border-radius:16px;box-shadow:var(--shadow)" onerror="this.style.display='none'"></div>
    <div class="grid g2" style="gap:12px">${[ADV.A17, ADV.A29].map(x => advCard(x, { compact: true, href: "#/preview?a=" + x.id })).join("")}</div>
    <div class="card flat" style="flex-direction:row;align-items:center;gap:16px;padding:14px"><img src="assets/trading-card.webp" alt="Example keepsake: a trading card made from a dog photo" style="width:84px;border-radius:10px"><div><b>Photo keepsakes you can download</b><div class="meta">Example made with the keepsake editor.</div></div></div></div>
    <div class="panel card-s sticky" style="box-shadow:var(--shadow)"><h1 style="font-size:32px;margin-bottom:6px">Your Adventure Passport</h1>
      ${S.selected ? `<div class="suit" style="margin:14px 0">${ic("mark")}<div><b>${esc(a.t)}</b><br><span class="small">${a.hook}</span><br><span class="small">Your adventure match will be waiting for you after purchase on this device.</span></div></div>` : ""}
      <div class="price" style="margin-top:10px">${price}</div><p style="font-weight:600;margin:6px 0 16px">One-time purchase</p>
      <ul class="ticks">${["The full available collection of 50+ adventures", "Personalized recommendations and versions for your dog", "Stamps, saved adventures and progress", "Written memories and downloadable photo keepsakes"].map(x => `<li>${ic("check")}<span>${x}</span></li>`).join("")}</ul>
      <button class="btn btn-primary btn-lg btn-block" type="button" id="mockbuy" aria-describedby="buynote">Get my Adventure Passport</button>
      <p class="small" id="buynote" style="margin:10px 0 4px">Complete your purchase securely through Gumroad.</p>
      <p class="small meta" style="margin:0 0 12px"><b>Prototype:</b> this button does not charge anyone or open checkout.</p>
      <details class="acc"><summary style="font-size:16px;min-height:48px">14-day money-back guarantee</summary><div class="ans small">Contact us within 14 days of your purchase for a refund. Once refunded, access to the full Adventure Passport will end. Your statutory consumer rights are not affected. <a href="#/stub?p=refund">Refund policy</a></div></details>
      <details class="acc"><summary style="font-size:16px;min-height:48px">How do I get in after buying?</summary><div class="ans small">Use the email address from your purchase to request a secure sign-in link, or use your purchase code. ${dev("Conditional on Phase 5")}</div></details>
      <p class="small" style="margin:14px 0 0">Already bought it? <a href="#/welcome">Sign in</a></p></div></div></div></main>`;
};

/* welcome */
P.welcome = (p) => {
  if (p.sub === "sent") return `<main id="main"><div class="wrap"><div class="read" style="margin:0 auto;padding:48px 0 var(--sect);text-align:center"><div class="num" style="margin:0 auto 18px;width:64px;height:64px">${ic("mail")}</div><h1 role="status" tabindex="-1" id="focusme">Check your inbox</h1><p class="lead" style="margin-inline:auto">If this email is associated with an eligible Passport, you'll receive a secure sign-in link.</p>
    <ul class="ticks" style="text-align:left;max-width:420px;margin:24px auto"><li>${ic("check")}<span>Check your spam or junk folder.</span></li><li>${ic("check")}<span>The link works for a short time. If it doesn't arrive, you can resend it.</span></li></ul>
    <div class="actions" style="justify-content:center"><button class="btn btn-secondary" id="resend" disabled aria-describedby="cool">Resend link</button><span class="small meta" id="cool">You can resend in 0:45.</span></div>
    <p style="margin-top:22px"><a href="#/welcome">Change email</a> · <a href="#/welcome?code=1">Use your purchase code</a> · <a href="#/stub?p=support">Contact support</a></p>
    <p class="meta" style="margin-top:28px;border-top:1px solid var(--border);padding-top:16px">Prototype only: no email was sent. <a href="#/welcome/verified">Simulate opening the link →</a></p></div></div></main>`;
  if (p.sub === "verified") { const ine = p.x === "ineligible"; return `<main id="main"><div class="wrap"><div class="read" style="margin:0 auto;padding:48px 0 var(--sect)"><p class="eyebrow">You're signed in</p><h1>Welcome back, ${esc(ownerName())}.</h1>
    ${ine ? suit("<b>The adventure you picked earlier isn't available any more.</b> It doesn't suit the details in your profile, so we haven't saved it as a match. Here's a good alternative.", "caution") : ""}
    <div class="grid g2 g1m" style="margin:22px 0">${advCard(ine ? ADV.A39 : ADV.A17, { compact: true, paid: true, rec: true })}<div class="stack"><p class="lead" style="margin:0">${ine ? "A gentler choice that fits what you've told us." : "Your adventure match is waiting for you."}</p><a class="btn btn-primary btn-lg" href="#/adventure?a=${ine ? "A39" : "A17"}">Open our adventure</a><br><a class="btn btn-secondary btn-lg" href="#/explore">Explore my Passport</a></div></div>
    <p class="meta">Prototype variants: <a href="#/welcome/verified">saved selection</a> · <a href="#/welcome/verified?x=ineligible">selection no longer eligible</a></p></div></div></main>`; }
  const code = p.code;
  return `<main id="main"><div class="wrap"><div class="read" style="margin:0 auto;padding:48px 0 var(--sect)"><p class="eyebrow">Sign in</p><h1>Welcome to your Adventure Passport.</h1>
  <p class="lead">You're one step away from your adventures. Use the email address from your purchase to open your Passport.</p>
  <form id="welform" novalidate class="stack" style="margin-top:24px"><div><label class="f" for="em">Purchase email address</label><input id="em" type="email" autocomplete="email" inputmode="email" aria-describedby="em-help"><p class="help" id="em-help">No password needed. We'll email you a secure sign-in link.</p><div id="em-err"></div></div>
  <button class="btn btn-primary btn-lg btn-block" type="submit" id="send">Send my sign-in link</button></form>
  <details class="acc" ${code ? "open" : ""} style="margin-top:22px"><summary style="font-size:16px"><span>Have a purchase code instead?</span></summary><div class="ans"><form id="codeform" novalidate class="stack"><div><label class="f" for="pc">Purchase code</label><input id="pc" type="text" autocomplete="off" aria-describedby="pc-err"><div id="pc-err"></div></div><button class="btn btn-secondary" type="submit">Use my purchase code</button></form></div></details>
  <p class="meta" style="margin-top:28px">Haven't bought the Passport yet? <a href="#/unlock">Get the Passport</a>. Need help? <a href="#/stub?p=support">Contact support</a>. <br>Prototype: no email is sent.</p></div></div></main>`;
};

/* paid explore */
P.explore = (p) => {
  const mood = ["A quick activity", "Stay inside", "Go exploring", "Play together", "Learn something new", "Take it slow", "Plan something special", "With our sitter"];
  const m = S.toggles.mood || [];
  const empty = p.x === "empty", none = p.x === "none";
  const a = ADV.A17;
  const nm = empty ? "your dog" : esc(dogName());
  return `<main id="main"><div class="wrap"><div class="greet"><img src="assets/birthday-photo.webp" class="avatar" style="width:40px;height:40px" alt="${esc(dogName())}'s profile photo (mock)"><div style="min-width:0"><h1>${empty ? "Ready for a little adventure?" : `Hello, ${esc(ownerName())}.`}</h1><p>What shall you and ${nm} do together today?</p></div></div>
  ${empty ? `<section class="panel" style="margin:12px 0"><h2 style="font-size:28px">Let's get to know your dog.</h2><p>A few details help us suggest adventures that fit. It only takes a minute, and you can browse in the meantime.</p><div class="actions"><a class="btn btn-primary" href="#/profile">Set up our profile</a><a class="btn btn-secondary" href="#/library?v=all">Browse the collection</a></div></section>`
  : none ? `<section class="panel" style="margin:12px 0"><h2 style="font-size:28px">Picked for you</h2><p>We need a little more information, or today's filters are narrowing things down.</p><div class="actions"><button class="btn btn-secondary" data-clear="1">Clear today's filters</button><a class="btn btn-secondary" href="#/profile">Answer a necessary question</a><a class="btn btn-secondary" href="#/library?v=all">Browse the collection</a></div></section>`
  : `<section aria-labelledby="pk" style="margin:0 0 4px"><h2 id="pk" class="sr">Picked for you</h2>
    <article class="feat"><img src="${a.img}" alt="${esc(a.alt)}"><div class="featbody"><p class="meta" style="margin:0"><b style="color:var(--primary)">Picked for you</b> · ${a.coll}</p><h3>${esc(title(a))}</h3><p class="featdesc">${a.syn}</p><p class="feathook">${a.hook}</p>${meta(a)}<ul class="ticks tight"><li>${ic("check")}<span>You told us ${esc(dogName())} loves toys and being outdoors.</span></li><li>${ic("check")}<span>A quiet park suits ${esc(dogName())}'s comfort notes.</span></li></ul><p class="small meta eq"><b>What you'll need:</b> fixed-length leash, harness or collar, water, bowl</p><div class="actions featact"><a class="btn btn-primary btn-lg" href="#/adventure?a=A17">Let's do this</a><button class="btn btn-secondary" data-save="A17" aria-pressed="${S.saved.includes("A17")}">${S.saved.includes("A17") ? "Saved" : "Save for later"}</button><button class="link link-quiet" style="background:none;border:0;cursor:pointer;text-decoration:underline;font:inherit" id="findother">Find another</button></div></div></article></section>`}
  <section aria-labelledby="mood" style="margin:24px 0"><h2 id="mood" style="font-size:24px;margin-bottom:10px">What sounds good today?</h2><div class="chips" role="group" aria-label="Today's mood">${mood.map(x => `<button class="chip" data-mood="${x}" aria-pressed="${m.includes(x)}">${x}</button>`).join("")}</div><p class="help" id="moodnote" role="status" aria-live="polite">${m.length ? "Showing adventures for today only. Your profile hasn't changed. <button class='link' style='background:none;border:0;text-decoration:underline;cursor:pointer;font:inherit;color:var(--primary)' data-clear='1'>Reset today's filters</button>" : "These only change what you see today. They never change your profile."}</p></section>
  <section aria-labelledby="coll" style="margin:28px 0"><h2 id="coll" style="font-size:24px">Explore collections</h2><div class="grid g4 collgrid">${COLLS.map((c, i) => `<article class="card coll" style="${i === 4 ? "grid-column:2/span 2" : ""}"><img class="ph" src="${c[2]}" alt="${esc(c[3])}"><div class="body" style="padding:12px"><h3 style="font-size:17px"><a class="stretch" href="#/library?v=all&c=${encodeURIComponent(c[0])}">${c[0]}</a></h3></div></article>`).join("")}</div></section>
  <section aria-labelledby="sv" style="margin:28px 0"><h2 id="sv" style="font-size:24px">Saved for later</h2><div class="grid g3">${S.saved.map(k => advCard(ADV[k], { paid: true, saved: true, compact: true })).join("")}</div></section>
  <p style="margin:24px 0 var(--sect)"><a class="link" href="#/passport">12 adventures enjoyed together →</a></p></div></main>`;
};
/* full explore */
P.library = (p) => {
  const v = p.v || "picked";
  const tab = (k, l) => `<a href="#/library?v=${k}" ${v === k ? 'aria-current="true"' : ""}>${l}</a>`;
  const mk = (k, o) => advCard(ADV[k], { paid: true, ...o });
  let cards;
  if (v === "picked") cards = [mk("A17", { rec: true, reason: "You said toys and outdoors are Juno's favorites." }), mk("A19", { rec: true, reason: "A short scent game that fits a free evening.", done: true }), mk("A29", { rec: true, reason: "An unhurried indoor option for a rainy day." }), mk("A11", { cond: "Does Juno ride comfortably in the car?" })];
  else if (v === "saved") cards = S.saved.map(k => mk(k, { saved: true }));
  else cards = [mk("A17", { rec: true, reason: "Matches toys and outdoors." }), mk("A19", { done: true }), mk("A29", {}), mk("A11", { cond: "Does Juno ride comfortably in the car?" }), mk("A39", { saved: S.saved.includes("A39") }), advCard(ADV.A01, { paid: true, incompat: "Not suited to dogs sensitive to crowds. Browse only; there's no start button for this one." })];
  return `<main id="main"><div class="wrap"><div style="padding:28px 0 8px"><p class="crumb"><a href="#/explore">← Explore</a></p><h1>Explore</h1></div>
   <div class="seg" role="group" aria-label="Library views">${tab("picked", "Picked for us")}${tab("all", "All adventures")}${tab("saved", "Saved")}</div>
   <div style="margin:20px 0"><details class="acc" open><summary style="font-size:16px;min-height:48px">Filters for today</summary><div class="ans" style="padding-bottom:6px"><div class="chips">${["Quick, under 30 min", "Indoors", "Outdoors", "Free or low cost", "Little preparation", "Play", "Explore", "Rest"].map(x => `<button class="chip" aria-pressed="false">${x}</button>`).join("")}</div><div class="chips" style="margin-top:12px"><select aria-label="Collection" style="max-width:260px"><option>All collections</option>${COLLS.map(c => `<option>${c[0]}</option>`).join("")}</select><button class="btn btn-secondary">Reset today's filters</button></div></div></details></div>
   ${p.c ? `<p class="meta">Collection: ${esc(p.c)} (mock filter)</p>` : ""}
   <div class="grid g3">${cards.join("")}</div>
   <p class="meta" style="margin:20px 0 var(--sect)">${v === "all" ? "Sample of six adventures for this prototype. Held content is never shown." : "Reasons shown come from the mock profile."}</p></div></main>`;
};
/* adventure detail */
const EDITIONS = [["Toy-motivated", "Gentle toy games and one easy teamwork moment.", "20–45 min", "Free", "10 min prep", "A familiar toy"], ["Scent-curious", "A scent search takes the lead.", "20–40 min", "Free", "10 min prep", "A familiar reward or toy"], ["Gentle, lower mobility", "A very short, low-movement session.", "10–25 min", "Free", "5 min prep", "A familiar toy or reward"], ["Small space, quiet park", "A compact version for quiet green spots.", "15–35 min", "Free", "10 min prep", "A familiar toy"]];
P.adventure = (p) => {
  const e = +(p.e || 0), ed = EDITIONS[e], a = ADV.A17;
  return `<main id="main"><div class="wrap"><div class="read" style="margin:0 auto;padding-bottom:var(--sect)"><p class="crumb"><a href="#/explore">← Back to Explore</a></p>
  <img class="detail-hero" src="${a.img}" alt="${esc(a.alt)}">
  <p class="meta" style="margin:14px 0 4px">${a.coll}</p><h1>${esc(title(a))}</h1><p class="lead" style="color:var(--text)">${[SYN_ED.toy, SYN_ED.scent, SYN_ED.gentle][Math.min(e, 2)]}</p>
  <div class="metarow" style="font-size:15px"><span>${ic("clock")}${ed[2]}</span><span>${ic("bag")}${ed[4]}</span><span>${ic("coin")}${ed[3]}</span><span>${ic("pin")}Quiet park, on leash</span></div>
  <section class="panel card-s" style="margin:20px 0;padding:20px" aria-labelledby="ver"><p class="ex-label" style="margin:0">Your version</p><h2 id="ver" style="font-size:24px;margin:2px 0 6px">${ed[0]}</h2><p style="margin:0 0 10px">${ed[1]} ${["Chosen because " + esc(dogName()) + " enjoys toys.", "Chosen because " + esc(dogName()) + " loves to sniff and explore.", "Chosen because a gentler pace suits " + esc(dogName()) + " today."][Math.min(e, 2)]}</p>
  <details class="acc"><summary style="font-size:16px;min-height:48px">See other ways to do this</summary><div class="ans"><div class="edition-list" role="group" aria-label="Choose a version">${EDITIONS.map((x, i) => i === 3 ? "" : `<a class="chip" style="border-radius:12px;min-height:52px;text-decoration:none;justify-content:space-between" href="#/adventure?a=A17&e=${i}" ${i === e ? 'aria-current="true"' : ""}><span>${x[0]}<span class="meta" style="display:block;font-weight:400">${x[2]} · ${x[3]} · ${x[4]}</span></span>${i === e ? ic("check") : ""}</a>`).join("")}</div><p class="small meta" style="margin-top:8px">The small-space version isn't listed because it doesn't fit ${esc(dogName())}'s profile.</p></div></details></section>
  <h2 style="font-size:24px">Before we begin</h2><p>Pick a quiet, permitted outdoor space and a flat patch of grass. Keep ${esc(dogName())} on a fixed-length leash throughout. <span class="meta">(Layout sample. Instruction text in this prototype is placeholder wording, not library content.)</span></p>
  <h2 style="font-size:24px">What you'll need</h2><div class="grid g2"><div><h4>Required</h4><ul style="margin:0;padding-left:20px"><li>Fixed-length leash, harness or collar</li><li>Water and a bowl</li><li>${ed[5]}</li></ul></div><div><h4>Optional</h4><ul style="margin:0;padding-left:20px"><li>A towel for muddy paws</li></ul></div></div>
  <div style="margin:20px 0">${suit("<b>Who this suits.</b> A dog comfortable in a quiet park, on leash. Not for dogs who guard toys or food, or on hot days. If pain or mobility is a concern, check with your vet first.", "caution")}</div>
  <h2 style="font-size:24px">The experience</h2><ol class="steps">${[["Settle in and sniff", "Let your dog explore the patch of grass at their pace for a few minutes before anything else."], ["One game they enjoy", "Choose one short game. Offer a favorite reward during the game, not after. (Reward guidance sits in the step, not in a separate panel.)"], ["One teamwork moment", "A simple, easy activity together. Stop while your dog still wants more."], ["Water and rest", "Finish with a drink and a calm moment together."]].map(s => `<li><div><h3 style="font-size:20px;margin:0 0 4px">${s[0]}</h3><p style="margin:0">${s[1]}</p></div></li>`).join("")}</ol>
  <div class="pause" style="margin:28px 0" role="note"><h3 style="font-size:20px;margin-bottom:6px">${ic("warn")} Know when to pause</h3><ul style="margin:0;padding-left:20px"><li>${esc(dogName())} pants heavily, lags behind or seems unable to settle.</li><li>Any guarding of toys or food.</li><li>The weather turns hot or the area gets busy.</li></ul></div>
  <h2 style="font-size:24px">Natural ending</h2><p>Finish when your dog is ready to rest, not when the plan runs out.</p>
  <section class="panel" style="margin:24px 0;padding:22px"><h2 style="font-size:22px">A moment worth capturing</h2><p style="margin:0">${L.A17.capture || "Your dog mid-game, or resting afterwards."}</p></section>
  <div class="actions" style="margin:20px 0"><a class="btn btn-primary btn-lg" href="#/complete">Mark adventure complete</a><button class="btn btn-secondary" data-save="A17" aria-pressed="${S.saved.includes("A17")}">${S.saved.includes("A17") ? "Saved" : "Save for later"}</button></div>
  <p class="meta">You can leave without finishing. A photo or memory is always optional.</p>
  <p style="margin-top:24px"><a class="link" href="#/sitter">Share with our sitter →</a> <span class="meta">(shown only for sitter-compatible versions; mock)</span></p>
  </div></div></main>`;
};
P.complete = (p) => {
  const rep = p.r === "1";
  return `<main id="main"><div class="wrap"><div class="read center" style="margin:0 auto;padding:56px 0 var(--sect)">
  ${rep ? "" : `<div class="stamp stampreveal" style="margin:0 auto">${stampSvg()}<b>Playtime Champion</b></div>`}
  <h1 style="margin-top:12px" role="status" tabindex="-1" id="focusme">${rep ? "Another lovely moment to remember." : "Another little adventure together."}</h1>
  <p class="lead">${rep ? "Park Play Day counted once in your Passport. This visit is a memory you can keep." : "You and " + esc(dogName()) + " have a new stamp in your Passport."}</p>
  <div class="actions" style="justify-content:center;margin-top:24px"><a class="btn btn-primary btn-lg" href="#/memories?add=1">Add a memory</a><a class="btn btn-secondary btn-lg" href="#/keepsake">Make a keepsake</a></div><p style="margin-top:16px"><a class="link" href="#/explore">Back to Explore</a></p>
  <p class="meta" style="margin-top:20px">${rep ? `<a href="#/complete">See first-time completion</a>` : `<a href="#/complete?r=1">See repeat completion</a>`} · Animation is skipped when reduced motion is on. Memory and keepsake are optional.</p></div></div></main>`;
};
P.passport = () => `<main id="main"><div class="wrap"><div style="padding:28px 0 8px;display:flex;gap:18px;align-items:center;flex-wrap:wrap"><img class="avatar" style="width:84px;height:84px" src="assets/birthday-photo.webp" alt="${esc(dogName())}'s profile photo (mock)"><div style="min-width:0;flex:1 1 220px"><h1 style="margin:0;overflow-wrap:anywhere">${esc(dogName())}</h1><p style="margin:4px 0 8px;color:var(--text-2)">Enjoys toys and outdoor experiences · Prefers a quiet pace</p><a class="btn btn-secondary" href="#/profile" style="min-height:44px">Edit profile</a></div></div>
  <section style="margin:28px 0" aria-labelledby="pr"><h2 id="pr" style="font-size:26px">12 adventures enjoyed together</h2><p style="color:var(--text-2)">No targets. Just a quiet record of the time you've shared.</p></section>
  <section aria-labelledby="st" style="margin:28px 0"><h2 id="st" style="font-size:26px">Stamps</h2><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px">${STAMPS.map(s => `<div class="stamp ${s[1] ? "" : "locked-s"}" role="group" aria-label="${s[0]}, ${s[1] ? "earned" : "not yet earned"}">${stampSvg(s[1] ? "#53694B" : "#626A5E")}<b>${s[0]}</b><span class="meta">${s[1] ? "Earned" : "Not yet earned"}</span></div>`).join("")}</div></section>
  <section aria-labelledby="ms" style="margin:28px 0"><h2 id="ms" style="font-size:26px">Milestones</h2><div class="grid g3 g1m">${[["First Footprint", "A milestone card for your very first adventure.", "1"], ["Pawing Along", "A milestone card and a printable page for your passport.", "5"], ["Regular Explorer", "A milestone card with a recap of your first ten adventures.", "10"]].map(m => `<div class="card flat"><div class="body"><span class="pill done" style="align-self:flex-start">${ic("check")} Earned · ${m[2]} adventures</span><h3 style="font-size:19px">${m[0]}</h3><p class="hook">${m[1]}</p></div></div>`).join("")}</div><p class="small" style="margin:12px 0 0">Next, whenever you like: <b>Seasoned Traveller</b> at 20 different adventures. Repeat visits are memories, and they don't count toward milestones.</p><p class="meta" style="margin:6px 0 0">${dev("Thresholds 1, 5, 10, 20, 30, 40, 50 unique adventures. Name for 40 pending: none invented")}</p></section>
  <section aria-labelledby="sv2" style="margin:28px 0"><h2 id="sv2" style="font-size:26px">Saved adventures</h2><div class="grid g3">${S.saved.map(k => advCard(ADV[k], { paid: true, saved: true, compact: true })).join("")}</div></section>
  <section aria-labelledby="hi" style="margin:28px 0"><h2 id="hi" style="font-size:26px">Adventure history</h2><ul style="list-style:none;padding:0;margin:0;border-top:1px solid var(--border)">${[["Nosework Night", "Nov 29, 2026", ""], ["Park Play Day", "Nov 22, 2026", ""], ["Park Play Day", "Nov 8, 2026", "Repeat"], ["Living Room Campout", "Oct 31, 2026", ""], ["Coffee for Two", "Oct 18, 2026", ""]].map(h => `<li style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:14px 0;border-bottom:1px solid var(--border)"><span><b>${h[0]}</b> ${h[2] ? `<span class="pill">Repeat</span>` : ""}</span><span class="meta">${h[1]}</span></li>`).join("")}</ul></section>
  <section aria-labelledby="lg" style="margin:28px 0"><h2 id="lg" style="font-size:26px">Earlier adventures</h2><p style="max-width:62ch">Adventures you enjoyed before the library update stay in your Passport. <span class="meta">(Mock: legacy history appears here only when it applies.)</span></p></section>
  <section aria-labelledby="ac" style="margin:28px 0 var(--sect)"><h2 id="ac" style="font-size:26px">Account and settings</h2><div class="actions"><a class="btn btn-secondary" href="#/account?s=data">Data and account</a><a class="btn btn-secondary" href="#/account?s=switch">Switch account</a><a class="btn btn-secondary" href="#/account?s=signout">Sign out</a><a class="btn btn-secondary" href="#/safety">Safety guidance</a></div></section></div></main>`;
const PF = (id, label, v, h) => `<div><label class="f" for="${id}">${label}</label><input id="${id}" type="text" value="${esc(v)}">${h ? `<p class="help">${h}</p>` : ""}</div>`;
P.profile = (p) => {
  const secs = [["about", "About us"], ["enjoy", "What we enjoy"], ["motiv", "What motivates us"], ["comfort", "Comfort and abilities"], ["life", "Our everyday life"]];
  const cur = p.sec || "about";
  const body = { about: `${PF("pf1", "Your first name (optional)", ownerName())}${PF("pf2", "Dog's name (optional)", dogName())}${radioGroup("pstage", "Life stage", ["Puppy", "Young adult", "Adult", "Senior", "Not sure"])}${radioGroup("precent", "Recently joined your family?", ["Yes, still getting to know them", "Yes, but I know what they like", "No", "Not sure"])}`,
    enjoy: checkGroup("pint", "Enjoyed activities", ["Sniffing and exploring", "Playing with toys", "Learning new things", "Finding food or solving puzzles", "Going somewhere different", "Spending quiet time together"]),
    motiv: checkGroup("pmot", "What gets their tail wagging?", ["Their usual food or familiar treats", "Favorite toys", "Playing together", "Exploring and sniffing", "Attention or companionship"]) + `<fieldset><legend style="font-size:19px;font-family:var(--sans);font-weight:700">Dislikes and sensitivities</legend><label class="f sr" for="dl">Dislikes</label><textarea id="dl" placeholder="For example: loud vacuum cleaners"></textarea></fieldset>`,
    comfort: radioGroup("pab", "Mobility considerations", ["Comfortable with everyday movement", "Prefers gentler activities", "Needs very limited movement", "Not sure"]) + checkGroup("pcom", "Environment and comfort", ["Comfortable in familiar indoor spaces", "Comfortable on quiet outdoor outings", "Comfortable around unfamiliar people", "Comfortable in busier places"]) + checkGroup("psaf", "Food restrictions and safety considerations", ["Food or dietary restrictions", "Chewing or swallowing concerns", "Toy or food guarding concerns", "Mobility or health restrictions", "Sensitivity to unfamiliar places, sounds or crowds", "None that I'm aware of"]),
    life: radioGroup("ptr", "Typical transport", ["At home or within walking distance", "We can travel by car", "Flexible"]) + radioGroup("psp", "Typical spending", ["No extra spending", "A little is fine", "Open to a special outing"]) + radioGroup("ppr", "Preparation", ["Little preparation", "A little is fine", "Happy to plan ahead"]) + checkGroup("peq", "Appropriate equipment we have", ["Fixed-length leash", "Harness", "Car restraint", "Familiar toys", "Snuffle or puzzle toy"]) }[cur];
  return `<main id="main"><div class="wrap"><div class="read" style="margin:0 auto;padding:28px 0 var(--sect)"><p class="crumb"><a href="#/passport">← My Passport</a></p><h1>Our profile</h1><p class="lead">The more we know, the better the suggestions. Today's filters never change this.</p>
  <div class="seg" role="group" aria-label="Profile sections" style="margin:12px 0 24px">${secs.map(s => `<a href="#/profile?sec=${s[0]}" ${cur === s[0] ? 'aria-current="true"' : ""}>${s[1]}</a>`).join("")}</div>
  <form id="pform" novalidate>${body}<div class="actions" style="margin-top:8px"><button class="btn btn-primary btn-lg" type="submit">Save our profile</button><a class="btn btn-secondary" href="#/passport">Cancel</a></div><p class="meta" style="margin-top:12px" id="saved" role="status" aria-live="polite"></p></form></div></div></main>`;
};
P.memories = (p) => {
  if (p.empty) return `<main id="main"><div class="wrap"><div class="read center" style="margin:0 auto;padding:56px 0 var(--sect)"><h1>Our little memories</h1><p class="lead" style="margin-inline:auto">The moments worth remembering.</p><div class="panel" style="margin-top:28px"><h2 style="font-size:28px">Your story starts here.</h2><p>After an adventure, save a little memory or make a keepsake of your favorite moment.</p><a class="btn btn-primary btn-lg" href="#/library?v=picked">Find an adventure</a></div><p class="meta" style="margin-top:18px">Empty state example · <a href="#/memories">Back to the populated view</a></p></div></div></main>`;
  const ent = [["Nosework Night", "Nov 29, 2026", "Hid three treats and Juno found every one in under a minute. She did a little victory lap.", "Playtime Champion", "assets/trading-card.webp", "Trading card keepsake (on this device)", false], ["Park Play Day", "Nov 22, 2026", "Sunny afternoon. She chose the tennis ball over everything else.", "", null, "", true], ["Living Room Campout", "Oct 31, 2026", "Rainy evening. We both fell asleep on the rug.", "Cozy Companion", "assets/birthday.webp", "Birthday card keepsake (on this device)", false]];
  return `<main id="main"><div class="wrap"><div style="padding:28px 0 8px"><h1>Our little memories</h1><p class="lead">The moments worth remembering.</p></div>
  <div class="suit" style="margin:8px 0 22px">${ic("info")}<div>Your written memories sync with your Passport. Photos and keepsake images aren't backed up online. Download the ones you'd like to keep.</div></div>
  ${p.add ? `<section class="panel card-s" style="margin-bottom:24px" aria-labelledby="am"><h2 id="am" style="font-size:24px">Add a memory</h2><form id="memform" novalidate><label class="f" for="mt">What would you like to remember?</label><textarea id="mt" placeholder="A few words are plenty."></textarea><div class="actions" style="margin-top:12px"><button class="btn btn-primary" type="submit">Save memory</button><a class="btn btn-secondary" href="#/memories">Cancel</a></div></form></section>` : `<div class="actions" style="margin-bottom:20px"><a class="btn btn-primary" href="#/memories?add=1">Add a memory</a><a class="btn btn-secondary" href="#/keepsake">Create a keepsake</a></div>`}
  <div class="stack" style="margin-bottom:var(--sect)">${ent.map(e => `<article class="mem">${e[4] ? `<img class="thumb" src="${e[4]}" alt="${e[5]}">` : `<div class="noimg" aria-hidden="true">${ic("heart")}</div>`}<div><p class="meta" style="margin:0">${e[1]}${e[6] ? ` · <span class="pill">Repeat</span>` : ""}${e[3] ? ` · <span class="pill">${stampMini()} ${e[3]}</span>` : ""}</p><h2 style="font-size:22px;margin:4px 0">${e[0]}</h2><blockquote>“${e[2]}”</blockquote><div class="actions" style="gap:8px"><a class="btn btn-secondary" style="min-height:44px" href="#/memories?add=1">Edit memory</a>${e[4] ? `<button class="btn btn-secondary" style="min-height:44px" data-dl="1">${ic("down")}Download keepsake</button>` : `<a class="btn btn-secondary" style="min-height:44px" href="#/keepsake">Create a keepsake</a>`}<a class="link" href="#/adventure?a=A17">View adventure</a></div></div></article>`).join("")}</div>
  <p class="meta">Prototype view of the populated state. <a href="#/memories?empty=1">See the empty state</a></p></div></main>`;
};
const stampMini = () => `<svg width="14" height="14" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="43" fill="none" stroke="currentColor" stroke-width="6"/></svg>`;
const KST = [["Travel postcard", "assets/postcard.webp"], ["Trading card", "assets/trading-card.webp"], ["Magazine cover", "assets/magazine.webp"], ["Certificate", "assets/certificate.webp"], ["Detective file", "assets/detective.webp"], ["Birthday card", "assets/birthday.webp"], ["Seasonal card", "assets/seasonal.webp"]];
P.keepsake = (p) => {
  const e = +(p.k || 0);
  return `<main id="main"><div class="wrap"><div style="padding:28px 0 8px"><p class="crumb"><a href="#/memories">← Memories</a></p><h1>Make a keepsake</h1><p class="lead">Your photo stays on this device while you make it. Nothing is uploaded.</p></div>
  <div class="two" style="gap:40px;padding-bottom:var(--sect)"><div class="stack">
   <section aria-labelledby="k1"><h2 id="k1" style="font-size:22px"><span class="meta">1.</span> Choose a photo (optional)</h2><div class="actions"><label class="btn btn-secondary" style="cursor:pointer">Choose a photo<input type="file" accept="image/*" class="sr" id="kfile"></label><span class="meta">or make a text-and-illustration keepsake without one</span></div><div id="kerr" role="alert"></div></section>
   <section aria-labelledby="k2"><h2 id="k2" style="font-size:22px"><span class="meta">2.</span> Pick a style</h2><div class="tiles" role="radiogroup" aria-label="Style">${KST.map((k, i) => `<label class="tile"><input type="radio" name="kstyle" value="${i}" ${i === e ? "checked" : ""}><span class="t">${k[0]}</span></label>`).join("")}</div></section>
   <section aria-labelledby="k4"><h2 id="k4" style="font-size:22px"><span class="meta">4.</span> Add a few words (optional)</h2><label class="f" for="kt">Caption</label><input id="kt" type="text" value="Our first park day" maxlength="40"></section></div>
  <div class="sticky"><h2 style="font-size:22px"><span class="meta">3.</span> Preview</h2><img id="kprev" src="${KST[e][1]}" alt="Preview of the ${KST[e][0]} keepsake (example image)" style="max-height:560px;width:auto;margin:0 auto;border-radius:14px;border:1px solid var(--border);box-shadow:var(--shadow)"><div class="actions" style="margin-top:16px;justify-content:center"><button class="btn btn-primary btn-lg" type="button" data-dl="1">${ic("down")}<span>5. Download</span></button></div><p class="center small meta" style="margin-top:8px">Preview uses the existing keepsake editor's example output.</p></div></div>
  <section aria-labelledby="ke" style="padding-bottom:var(--sect)"><h2 id="ke" style="font-size:22px">Error states (design reference)</h2><div class="state-grid">${[["Unsupported file", "That file type isn't supported. Please choose a JPEG, PNG or WebP photo."], ["Unreadable image", "We couldn't read that image. Try a different photo or take a new one."], ["Image too large", "That photo is too large to use. Choose a smaller one, or reduce its size first."], ["Download failed", "The keepsake couldn't be saved. Nothing was lost. Please try again."]].map(x => `<div class="suit error" role="alert" style="flex-direction:column;gap:6px"><b>${ic("warn")} ${x[0]}</b><span>${x[1]}</span><button class="btn btn-secondary" style="min-height:44px;align-self:flex-start">${x[0] === "Download failed" ? "Try again" : "Choose another photo"}</button></div>`).join("")}</div></section></div></main>`;
};
P.sitter = () => `<main id="main"><div class="wrap"><div class="read" style="margin:0 auto;padding:28px 0 var(--sect)"><p class="crumb"><a href="#/adventure?a=A17">← Back to the adventure</a></p><h1>Share with our sitter</h1><p class="lead">A simple set of instructions for someone caring for ${esc(dogName())} today.</p>
  <article class="panel card-s stack" id="sitterbox"><h2 style="font-size:24px">Nosework Night: short, gentle version</h2><div><h4>Materials</h4><p style="margin:0">A small portion of ${esc(dogName())}'s usual food, in a bowl.</p></div><div><h4>Owner-approved rewards</h4><p style="margin:0">Usual food only. No new treats or chews.</p></div><div><h4>Individual restrictions</h4><p style="margin:0">Sensitive to unfamiliar places and loud noises. Please keep to a quiet room.</p></div><div><h4>Supervision</h4><p style="margin:0">Stay with ${esc(dogName())} throughout.</p></div><div><h4>Stop if</h4><p style="margin:0">She seems frantic, stops sniffing or can't settle.</p></div></article>
  <div class="actions" style="margin-top:20px"><button class="btn btn-primary btn-lg" id="copysit">${ic("copy")}Copy sitter instructions</button><span class="small meta" role="status" aria-live="polite" id="copied"></span></div><p class="meta" style="margin-top:14px">The sitter gets only this text. No profile, memories, purchase details or account. Mock content.</p></div></div></main>`;
P.safety = () => `<main id="main"><div class="wrap"><div class="read" style="margin:0 auto;padding:28px 0 var(--sect)"><h1>Safety guidance</h1><p class="lead" style="color:var(--text)">${SAFETY}</p><h2 style="font-size:24px;margin-top:28px">Inside every adventure</h2><ul><li>Who it suits, and who it doesn't suit, is listed before you begin.</li><li>"Know when to pause" is always visible. It is never hidden in a menu.</li><li>Rewards are suggestions your dog already enjoys. We never assume a food, toy or chew is safe.</li></ul>${suit("A general notice can't replace what we know about a specific hazard. Where an activity has a known risk, we change or hold the activity.", "caution")}</div></div></main>`;
const SMAP = { signin: "Sign in", sent: "Email sent", expired: "Expired or used link", resend: "Resend", key: "License-key recovery", invalid: "Invalid purchase code", down: "Provider unavailable", refund: "Refund or access unavailable", offline: "Offline or interrupted sync", switch: "Account switching", signout: "Sign out", data: "Data export and deletion" };
P.account = (p) => {
  const s = p.s || "expired";
  const hdr = `<h1>${SMAP[s]}</h1>`;
  const sup = `<p class="small" style="margin-top:20px">Need a hand? <a href="#/stub?p=support">Contact support</a> at hello@pawsandpassage.com.</p>`;
  const wrap = x => `<main id="main"><div class="wrap"><div class="read" style="margin:0 auto;padding:28px 0 var(--sect)"><p class="crumb"><a href="#/passport">← My Passport</a></p><label class="sr" for="ssel">Jump to a state</label><select id="ssel" style="max-width:320px;margin-bottom:22px;min-height:44px">${Object.entries(SMAP).map(([k, v]) => `<option value="${k}" ${k === s ? "selected" : ""}>${v}</option>`).join("")}</select>${hdr}${x}${sup}<p class="meta" style="margin-top:20px">Prototype state ${Object.keys(SMAP).indexOf(s) + 1} of ${Object.keys(SMAP).length}. Mock only; nothing is sent or deleted.</p></div></div></main>`;
  const S2 = {
    signin: `<p class="lead">Use the email address from your purchase. We'll send a secure link.</p><a class="btn btn-primary btn-lg" href="#/welcome">Go to sign in</a>`,
    sent: `<p class="lead">If this email is associated with an eligible Passport, you'll receive a secure sign-in link. Check your spam or junk folder too.</p><a class="btn btn-secondary" href="#/welcome/sent">See the full screen</a>`,
    expired: `<p class="lead">That sign-in link has expired or has already been used. Links only work once, for a short time.</p><div class="actions"><button class="btn btn-primary btn-lg" type="button">Send me a new link</button><a class="btn btn-secondary btn-lg" href="#/welcome">Change email</a></div>`,
    resend: `<p class="lead">We've sent that link. To keep things safe, you can ask for another in a moment.</p><div class="actions"><button class="btn btn-secondary" disabled>Resend link</button><span class="small meta">You can resend in 0:45.</span></div>`,
    key: `<p class="lead">Lost your sign-in? Enter the email from your purchase and we'll help you get back in. If you still have your purchase code, you can use that instead.</p><form class="stack" novalidate><div><label class="f" for="rk">Purchase email address</label><input id="rk" type="email"></div><button class="btn btn-primary" type="button">Send recovery instructions</button></form>`,
    invalid: `<div class="suit error" role="alert">${ic("warn")}<div><b>We couldn't match that purchase code.</b><br>Check for extra spaces or a missing character. Codes are case-sensitive.</div></div><form class="stack" style="margin-top:16px" novalidate><div><label class="f" for="ic">Purchase code</label><input id="ic" class="invalid" aria-invalid="true" aria-describedby="icerr" type="text" value="ABCD-1234-X"><div class="field-error" id="icerr">${ic("warn")}<span>That code isn't recognized. Try again, or sign in with your email instead.</span></div></div><div class="actions"><button class="btn btn-primary" type="button">Try again</button><a class="btn btn-secondary" href="#/welcome">Sign in with email</a></div></form>`,
    down: `<div class="suit caution" role="status">${ic("warn")}<div><b>We can't reach our checkout provider right now.</b><br>Your Passport and your progress are safe. This usually clears up on its own.</div></div><p>You can still browse adventure previews. Please try again in a little while.</p><div class="actions"><button class="btn btn-primary" type="button">Try again</button><a class="btn btn-secondary" href="#/browse">Browse previews</a></div>`,
    refund: `<div class="suit" role="status">${ic("info")}<div><b>Access to the full Adventure Passport has ended for this purchase.</b><br>This happens after a refund. Your written memories stay with you if you buy again.</div></div><p>If you think this is a mistake, we'll look into it right away.</p><div class="actions"><a class="btn btn-primary" href="#/stub?p=support">Contact support</a><a class="btn btn-secondary" href="#/unlock">Get the Passport again</a></div>`,
    offline: `<div class="suit caution" role="status">${ic("wifi")}<div><b>You're offline, or your last sync was interrupted.</b><br>Your latest written memory is saved on this device and will sync when you're back online.</div></div><p>Keepsakes you've downloaded are still on your device.</p><button class="btn btn-primary" type="button">Try syncing again</button>`,
    switch: `<p class="lead">You're signed in as <b>Mock owner</b>. Switching signs you out here first. Another person's Passport content is never shown on this device.</p><div class="actions"><button class="btn btn-primary" type="button" data-dlg="signout">Sign out and switch</button><a class="btn btn-secondary" href="#/passport">Stay signed in</a></div>`,
    signout: `<p class="lead">Signing out removes your Passport from this device's screen. Your progress and written memories stay safe in your account.</p><button class="btn btn-primary btn-lg" type="button" data-dlg="signout">Sign out</button>`,
    data: `<p class="lead">Your data is yours. You can take a copy of it or ask us to delete it.</p><section class="panel card-s stack"><div><h2 style="font-size:22px">Export my data</h2><p>Download your profile, progress and written memories as a file. Photos and keepsakes live only on your device, so they aren't included.</p><button class="btn btn-secondary" type="button">${ic("down")}Export my data</button></div><hr class="hr" style="margin:8px 0"><div><h2 style="font-size:22px">Delete my account</h2><p>This permanently removes your account data. It can't be undone. It doesn't cancel or refund your purchase; for that, <a href="#/stub?p=refund">see the refund policy</a>.</p><button class="btn btn-secondary" type="button" data-dlg="delete" style="border-color:var(--error);color:var(--error)">Delete my account…</button></div></section>`
  };
  return wrap(S2[s]);
};
P.stub = (p) => `<main id="main"><div class="wrap"><div class="read" style="margin:0 auto;padding:56px 0 var(--sect)"><h1>${esc((p.p || "page").replace(/-/g, " "))}</h1><p class="lead">This is an existing site page and is unchanged in this phase. The prototype only links to it.</p><a class="btn btn-secondary" href="#/home">Back to the prototype</a></div></div></main>`;

/* ---------- router ---------- */
const ROUTES = { home: ["pub"], quiz: ["pub", "Let's find your next adventure."], match: ["pub"], nomatch: ["pub"], browse: ["pub"], preview: ["pub"], unlock: ["pub"], welcome: ["pub"], stub: ["pub"], safety: ["any"], explore: ["paid"], library: ["paid"], adventure: ["paid"], complete: ["paid"], passport: ["paid"], profile: ["paid"], memories: ["paid"], keepsake: ["paid"], sitter: ["paid"], account: ["paid"] };
function parse() {
  const h = location.hash.replace(/^#\/?/, "") || "home";
  const [path, qs] = h.split("?"); const parts = path.split("/"); const p = {};
  new URLSearchParams(qs || "").forEach((v, k) => p[k] = v);
  let r = parts[0];
  if (r === "quiz") p.step = parts[1] || "1";
  if (r === "welcome") p.sub = parts[1];
  return [r, p];
}
function bar(r) {
  if (new URLSearchParams(location.search).has("nobar")) return "";
  return `<div class="protobar" role="region" aria-label="Prototype controls"><span><b>Design prototype</b> · mock data · no charges, no emails</span><nav aria-label="Prototype quick links"><a href="#/home">Public</a><a href="#/explore">Paid</a><a href="#/account?s=expired">Account states</a><button id="longtoggle" class="link" style="background:none;border:0;color:#E7E9DD;cursor:pointer;font:inherit;text-decoration:underline;min-height:0" aria-pressed="${S.longNames}">Long-names test: ${S.longNames ? "on" : "off"}</button></nav></div>`;
}
function render() {
  const [r, p] = parse();
  const route = P[r] ? r : "home";
  const kind = (ROUTES[route] || ["pub"])[0];
  const paid = kind === "paid" || (route === "safety" && S.paid);
  if (kind === "paid") S.paid = true; else if (["home", "quiz", "match", "nomatch", "browse", "preview", "unlock", "welcome", "stub"].includes(route) && !(route === "welcome" && p.sub === "verified")) S.paid = false;
  const isPaid = kind === "paid" || (route === "safety" && S.paid) || (route === "welcome" && p.sub === "verified" && false);
  document.body.className = isPaid ? "paid" : "";
  const heading = route === "quiz" ? `Quiz step ${p.step}` : route;
  document.title = `Prototype: ${heading} · Paws & Passage`;
  $("#app").innerHTML = `<a class="skip" href="#main" id="skiplink">Skip to content</a>${bar(route)}${isPaid ? paidHeader(route) : publicHeader(route)}${P[route](p)}${isPaid ? "" : footer}${isPaid ? bottomNav(route) : ""}<div id="live" class="sr" role="status" aria-live="polite"></div>
   <dialog id="dlg" aria-labelledby="dlgt"><h2 id="dlgt" style="font-size:24px"></h2><p id="dlgp"></p><div class="actions"><button class="btn btn-primary" id="dlgok" type="button"></button><button class="btn btn-secondary" id="dlgx" type="button">Cancel</button></div></dialog>`;
  bind(route, p);
  if (location.hash.includes("s=how") || location.hash.includes("s=faq")) { const el = $(location.hash.includes("how") ? "#how" : "#faq"); el && el.scrollIntoView(); } else window.scrollTo(0, 0);
  const f = $("#focusme"); if (f) f.focus({ preventScroll: true });
}
function announce(t) { const l = $("#live"); if (l) { l.textContent = ""; setTimeout(() => l.textContent = t, 30); } }
function bind(route, p) {
  const mb = $("#menubtn"); if (mb) mb.onclick = () => { const o = $("#mm").classList.toggle("open"); mb.setAttribute("aria-expanded", o); mb.textContent = o ? "Close" : "Menu"; };
  const lt = $("#longtoggle"); if (lt) lt.onclick = () => { S.longNames = !S.longNames; render(); };
  const sk = $("#skiplink"); if (sk) sk.onclick = e => { e.preventDefault(); $("#main").setAttribute("tabindex", "-1"); $("#main").focus(); };
  // quiz
  const qf = $("#quizform");
  if (qf) {
    $$("input[type=text]", qf).forEach(i => i.oninput = () => { S.q[i.dataset.k] = i.value; persist(); });
    $$("input[type=radio]", qf).forEach(i => i.onchange = () => { S.q[i.dataset.k] = i.value; persist(); });
    $$("fieldset[data-excl]", qf).forEach(fs => { const ex = JSON.parse(fs.dataset.excl), k = fs.dataset.k;
      $$("input[type=checkbox]", fs).forEach(i => i.onchange = () => { let v = $$("input:checked", fs).map(x => x.value);
        if (ex.includes(i.value) && i.checked) { $$("input", fs).forEach(x => x.checked = x === i); v = [i.value]; } else if (i.checked) { $$("input", fs).forEach(x => { if (ex.includes(x.value)) x.checked = false; }); v = v.filter(x => !ex.includes(x)); }
        S.q[k] = v; persist(); }); });
    $("#skip").onclick = () => { const n = +p.step; announce("Skipped. Anything you skip stays unknown."); location.hash = n < 5 ? `#/quiz/${n + 1}` : "#/match"; };
  }
  const an = $("#another"); if (an) an.onclick = () => { S.matchIdx++; render(); announce("Showing another match."); $("h1").focus(); };
  $$("[data-select]").forEach(a => a.addEventListener("click", () => { S.selected = true; }));
  const cb = $("#clarBtn"); if (cb) cb.onclick = () => { const v = $("input[name=clar]:checked"); if (!v) { announce("Please choose an answer or skip."); return; } S.q.ability = v.value.startsWith("Yes") ? "Comfortable with everyday movement" : "Prefers gentler activities"; location.hash = "#/match"; };
  const cs = $("#clarSkip"); if (cs) cs.onclick = () => { announce("Skipped. We'll leave out adventures that depend on this answer."); location.hash = "#/browse"; };
  // browse filters
  $$("[data-f]").forEach(b => b.onclick = () => { const k = b.dataset.f; let v = b.dataset.v; BF[k] = k === "low" ? v === "true" : v; render(); const c = $("#count"); c && c.focus && announce($("#count").textContent); });
  const rf = $("#resetf"); if (rf) rf.onclick = () => { BF = { c: "", set: "", dur: "", low: false }; render(); };
  // buy
  const mbuy = $("#mockbuy"); if (mbuy) mbuy.onclick = () => { mbuy.classList.add("is-loading"); mbuy.setAttribute("aria-busy", "true"); setTimeout(() => { mbuy.classList.remove("is-loading"); mbuy.removeAttribute("aria-busy"); announce("Prototype: no checkout opened and nobody was charged."); const n = $("#buynote"); n.innerHTML = "<b>Prototype: nobody was charged and no checkout opened.</b> In production this opens Gumroad checkout."; }, 900); };
  // welcome
  const wf = $("#welform"); if (wf) wf.onsubmit = e => { e.preventDefault(); const em = $("#em"), v = em.value.trim(); const ok = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v); const er = $("#em-err");
    if (!ok) { em.classList.add("invalid"); em.setAttribute("aria-invalid", "true"); em.setAttribute("aria-describedby", "em-help em-err"); er.innerHTML = `<div class="field-error" role="alert">${ic("warn")}<span>Please enter the email address you used to buy, like name@example.com.</span></div>`; em.focus(); return; }
    const b = $("#send"); b.classList.add("is-loading"); setTimeout(() => location.hash = "#/welcome/sent", 500); };
  const cf = $("#codeform"); if (cf) cf.onsubmit = e => { e.preventDefault(); const v = $("#pc").value.trim(); $("#pc-err").innerHTML = v ? `<div class="field-error" role="alert">${ic("warn")}<span>That code isn't recognized. Check it and try again, or sign in with your email.</span></div>` : `<div class="field-error" role="alert">${ic("warn")}<span>Please enter your purchase code.</span></div>`; $("#pc").classList.add("invalid"); $("#pc").setAttribute("aria-invalid", "true"); $("#pc").focus(); };
  // explore
  $$("[data-mood]").forEach(b => b.onclick = () => { const t = S.toggles.mood = S.toggles.mood || []; const i = t.indexOf(b.dataset.mood); i >= 0 ? t.splice(i, 1) : t.push(b.dataset.mood); render(); announce(`Today's filter ${i >= 0 ? "removed" : "added"}: ${b.dataset.mood}.`); });
  $$("[data-clear]").forEach(b => b.onclick = () => { S.toggles.mood = []; render(); announce("Today's filters reset."); });
  $$("[data-save]").forEach(b => b.onclick = () => { const k = b.dataset.save, i = S.saved.indexOf(k); i >= 0 ? S.saved.splice(i, 1) : S.saved.push(k); render(); announce(i >= 0 ? "Removed from saved." : "Saved for later."); });
  const fo = $("#findother"); if (fo) fo.onclick = () => { announce("Showing another pick: Nosework Night (mock)."); fo.textContent = "Another pick: Nosework Night (mock)"; };
  // profile
  const pf = $("#pform"); if (pf) pf.onsubmit = e => { e.preventDefault(); $("#saved").textContent = "Saved. Your recommendations have been updated. Returning to My Passport…"; setTimeout(() => location.hash = "#/passport", 900); };
  const mf = $("#memform"); if (mf) mf.onsubmit = e => { e.preventDefault(); location.hash = "#/memories"; };
  $$("input[name=kstyle]").forEach(i => i.onchange = () => { $("#kprev").src = KST[+i.value][1]; $("#kprev").alt = `Preview of the ${KST[+i.value][0]} keepsake (example image)`; });
  const kf = $("#kfile"); if (kf) kf.onchange = () => { const f = kf.files[0]; if (!f) return; const er = $("#kerr"); if (!/^image\/(jpeg|png|webp)$/.test(f.type)) er.innerHTML = `<div class="suit error" style="margin-top:10px">${ic("warn")}<div><b>That file type isn't supported.</b> Please choose a JPEG, PNG or WebP photo.</div></div>`; else er.innerHTML = `<p class="meta">Prototype: "${esc(f.name)}" stays in your browser and isn't used.</p>`; };
  $$("[data-dl]").forEach(b => b.onclick = () => announce("Prototype: no file was downloaded."));
  const cp = $("#copysit"); if (cp) cp.onclick = () => { const t = $("#sitterbox").innerText; try { navigator.clipboard.writeText(t); } catch (e) {} $("#copied").textContent = "Copied to your clipboard."; };
  // account
  const ss = $("#ssel"); if (ss) ss.onchange = () => location.hash = `#/account?s=${ss.value}`;
  $$("[data-dlg]").forEach(b => b.onclick = () => openDlg(b.dataset.dlg, b));
  if (route === "account" && (p.s === "signout")) {}
}
function openDlg(kind, trigger) {
  const d = $("#dlg"), t = $("#dlgt"), pp = $("#dlgp"), ok = $("#dlgok");
  if (kind === "delete") { t.textContent = "Delete your account?"; pp.textContent = "This permanently removes your profile, progress and written memories. It can't be undone."; ok.textContent = "Yes, delete my account"; ok.style.background = "var(--error)"; ok.style.borderColor = "var(--error)"; }
  else { t.textContent = "Sign out of this device?"; pp.textContent = "Your Passport will be hidden on this device. Your progress and memories stay safe in your account."; ok.textContent = "Sign out"; ok.style.background = ""; }
  d.showModal(); $("#dlgx").focus();
  $("#dlgx").onclick = () => { d.close(); trigger && trigger.focus(); };
  ok.onclick = () => { d.close(); announce("Prototype: nothing was changed."); location.hash = kind === "delete" ? "#/account?s=data" : "#/home"; };
}
window.addEventListener("hashchange", render);
render();
