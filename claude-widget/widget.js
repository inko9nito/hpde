// HPDE track days: on a track day, what's next on the schedule with a live countdown; other days, the next track day.
// Data: the app's widget feed, https://myhpde.netlify.app/api/events.json
const FEED = "https://myhpde.netlify.app/api/events.json", SITE = "https://myhpde.netlify.app/";
const MY_GROUPS = []; // run groups to follow, e.g. ["red"]. Empty: every group
const FIXTURES = ["test-live"]; // the feed's standing test event, never a real past track day
const RED = "#D64545", RED_TEXT = "#F87171", MIN = 60000;
const FULL = { maxWidth: "infinity", maxHeight: "infinity" }, LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    round: (icon, label, action, args, o = {}) => Button({ action, args }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o })),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);

const { well, ink, gray, muted, t, second, round, root: base } = system({ ground: "#1B1B1B", well: "#2A2A2A", ink: "#FFFFFF", gray: "#FFFFFFB3", muted: "#FFFFFF8C", accent: RED });

// A schedule time ("08:30" on "2026-12-12") as a moment, read on the phone's own clock, as the Scriptable widget did.
const msAt = (date, hm, zone) => {
  const [y, m, d] = date.split("-").map(Number), [h, mi] = hm.split(":").map(Number), want = Date.UTC(y, m - 1, d, h, mi);
  let g = want;
  for (let i = 0; i < 2; i++) { const p = {};
    for (const { type, value } of formatOf("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(new Date(g))) p[type] = +value;
    g += want - Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute); }
  return g;
};
const linkOf = id => SITE + "#/event/" + encodeURIComponent(id);
const mine = ids => (MY_GROUPS.length ? ids.filter(id => MY_GROUPS.includes(id)) : ids);

// All that render, the Lock Screen and timeline need, from ctx alone.
function view(ctx) {
  const s = ctx.state, z = ctx.timeZone, today = dayOf(ctx.now, z), dn = d => dayOf(d.date, z);
  let ev = null, day = null;
  for (const e of s.events) for (const d of e.days) if (!day && dn(d) === today && d.items.length) { ev = e; day = d; }
  const name = id => (ev && ev.groups[id] ? ev.groups[id][0] : id), color = id => (ev && ev.groups[id] ? ev.groups[id][1] : "#8A8A8F");
  const items = !day ? [] : day.items.map(a => { const on = mine(a.on), cls = mine(a.cls), session = a.type === "session";
    return { ms: msAt(day.date, a.t, z), session, keep: !session || !MY_GROUPS.length || on.length + cls.length > 0, dots: on.slice(0, 3).map(color),
      title: session ? (on.map(name).join(", ") || "Class") : a.label || "Schedule",
      no: session && a.n != null ? "Session " + a.n : "", sub: session ? (cls.length ? "Class " + cls.map(name).join(", ") : "Session " + (a.n ?? "")) : a.sub, tail: cls.length ? "Class " + cls.map(name).join(", ") : "", link: linkOf(ev.id) }; }).filter(a => a.keep);
  const live = items.length > 0 && ctx.now < items[items.length - 1].ms + 30 * MIN;
  const cur = live ? items.filter(a => a.ms <= ctx.now).pop() || null : null, next = live ? items.find(a => a.ms > ctx.now) || null : null;
  const upcoming = s.events.map(e => { const d = e.days.find(d => dn(d) > today || (dn(d) === today && !d.items.length));
    return d ? { ...e, date: d.date, n: dn(d) - today, soon: !d.items.length && dn(d) === today } : null; }).filter(Boolean).sort((a, b) => a.n - b.n);
  return { ev, items, live, cur, next, later: next ? items.filter(a => a.ms > next.ms) : [], upcoming, past: s.past.map(e => ({ ...e, n: dayOf(e.date, z) - today })) };
}
const clock = (ctx, ms, ampm = true) => formatOf(ctx.locale, { hour: "numeric", minute: "2-digit", hour12: ctx.units.hours === 12, timeZone: ctx.timeZone })
  .formatToParts(new Date(ms)).filter(p => ampm || (p.type !== "dayPeriod" && !(p.type === "literal" && /^\s+$/.test(p.value)))).map(p => p.value).join("");
const when = n => (n === 0 ? "Today" : n === 1 ? "Tomorrow" : n > 0 ? "In " + count(n, "day") : count(-n, "day") + " ago");
const where = e => [e.org, e.track].filter(Boolean).join(" · ");
// How far off a track day is; a past one more than 2 months back by its month and year.
const ago = (ctx, e) => (e.soon ? "Today" : e.n >= -60 ? when(e.n) : sayDay(dayOf(e.date, ctx.timeZone), ctx.locale, { month: "short", year: "numeric" }));
const status = (ctx, e, font) => t(ago(ctx, e), font, "semibold", { color: e.n < 0 ? muted : RED_TEXT, fixedSize: true });
// A track day as a row: its date in a column (red ahead, gray past), the name, and in medium how far off under it.
const dayRow = (ctx, e, h, two) => Link(linkOf(e.id), HStack({ spacing: 12, height: h, ...LEFT },
  t(sayDay(dayOf(e.date, ctx.timeZone), ctx.locale, { month: "short", day: "numeric" }), 13, "semibold", { color: e.n < 0 ? muted : RED_TEXT, width: 56 }),
  VStack({ align: "leading", spacing: 4, ...LEFT }, t(e.name, 13, "semibold"), two ? status(ctx, e, 13) : null)));
// A run group's color as a dot; near-black ones (instructors) as a ring, so they show on the dark board.
const darkHex = c => { const n = parseInt(c.slice(1), 16); return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 < 70; };
const dots = (a, size = 10) => HStack({ spacing: 3, hidden: !a.dots.length }, (a.dots.length ? a.dots : ["#8A8A8F"]).map(c =>
  darkHex(c) ? Circle({ stroke: "#FFFFFFB3", lineWidth: 1.5, width: size, height: size }) : Circle({ fill: c, width: size, height: size })));
const timer = (ms, font, o = {}) => Text({ date: ms, style: "timer" }, { font, weight: "bold", monospacedDigit: true, color: ink, lineLimit: 1, minScale: 0.6, accentable: true, ...o });

widget = {
  layout: 2,
  initialState: { events: [], past: [], at: 0 },
  refreshMinutes: 30,
  async load(ctx) {
    const r = await fetch(FEED);
    if (!r.ok) throw new Error("HTTP " + r.status + " for events feed: " + (await r.text()).slice(0, 200));
    const data = await r.json();
    if (!data || !Array.isArray(data.events)) throw new Error("events feed gave another shape");
    const today = dayOf(ctx.now, ctx.timeZone), keep = [], past = [];
    for (const e of data.events) {
      const days = (e && Array.isArray(e.days) ? e.days : []).filter(d => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date || "")).sort((a, b) => a.date.localeCompare(b.date));
      if (!days.length) continue;
      const head = { id: String(e.id), name: String(e.name || e.track || "Track day"), org: e.organizer || "", track: e.track || "" };
      const ahead = days.filter(d => dayOf(d.date) >= today);
      if (ahead.length) keep.push({ ...head, groups: Object.fromEntries((e.runGroups || []).map(g => [g.id, [String(g.label || g.id), /^#[0-9a-f]{6}$/i.test(g.color || "") ? g.color : "#8A8A8F"]])),
        days: ahead.slice(0, 4).map(d => ({ date: d.date, items: (d.activities || []).filter(a => a && /^\d{1,2}:\d{2}$/.test(a.time || "")).sort((a, b) => a.time.padStart(5, "0").localeCompare(b.time.padStart(5, "0")))
          .map(a => ({ t: a.time, type: a.type, n: a.sessionNumber, label: a.label || "", sub: a.subtitle || a.note || "", on: a.onTrack || [], cls: a.inClass || [] })) })) });
      else if (!FIXTURES.includes(head.id)) past.push({ ...head, date: days[0].date });
    }
    ctx.state.events = keep.sort((a, b) => a.days[0].date.localeCompare(b.days[0].date)).slice(0, 12);
    ctx.state.past = past.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
    ctx.state.at = ctx.now;
  },
  // A picture at each schedule change on a track day, and at each midnight.
  timeline(ctx) {
    const v = view(ctx), at = v.items.map(a => a.ms + 1000);
    if (v.items.length) at.push(v.items[v.items.length - 1].ms + 30 * MIN + 1000);
    for (let i = 1; i <= 3; i++) { const d = new Date(ctx.now); at.push(new Date(d.getFullYear(), d.getMonth(), d.getDate() + i).getTime() + 1000); }
    // At least 5 minutes apart, as Apple asks; the live countdown covers the time between.
    const out = []; for (const x of at.filter(x => x > ctx.now).sort((a, b) => a - b)) if (!out.length || x - out[out.length - 1] >= 5 * MIN) out.push(x);
    return out.slice(0, 50).map(at => ({ at, state: {} }));
  },
  relevantNow(ctx) { const v = view(ctx); return v.live && !!v.next && v.next.ms - ctx.now <= 30 * MIN; },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  leftOut: { small: ["refresh"] },
  render(ctx) {
    const v = view(ctx), f = ctx.family, big = f === "large" || f === "extraLarge", again = round("arrow-clockwise", "Refresh", "refresh", {}, { frameAlign: "trailing" });
    const head = (text, o = {}) => Header({ height: 32, padding: { trailing: f === "small" ? 0 : 36 } }, t(text, 15, "semibold", { ...LEFT, minScale: 0.87, ...o }));
    const withRefresh = (list, o = {}) => ZStack({ align: "topTrailing", ...FULL, ...o }, list, HStack({ height: 32 }, again));
    const BOARD = 96;
    if (v.live) {
      const it = v.next || v.cur, label = v.next ? "Next · " + clock(ctx, it.ms) : "Now";
      // Rows name their session only where a new one starts.
      const later = v.later.slice(0, 24).map((a, i, l) => ({ ...a, mark: !!a.no && a.no !== (i ? l[i - 1].no : it.no) }));
      // Small: 1 item a page, the next one first with its countdown.
      if (f === "small") return List({ ...base, id: "day", spacing: 0, padding: { horizontal: 4 } }, head(v.next ? "Next up" : "On now"),
        [it, ...later].map((a, i) => VStack({ align: "leading", spacing: 4, height: ctx.height - 64, ...LEFT },
          second(i ? clock(ctx, a.ms) : label, 15), HStack({ spacing: 6 }, dots(a), t(a.title, 17, "semibold", { lineLimit: 2 })),
          Spacer({ minLength: 0 }), i === 0 && v.next ? timer(a.ms, 28, { frameAlign: "leading" }) : second(a.tail || a.sub, 15))));
      // The pit board: the next item and the time to it, live.
      const board = (w, h) => Link(it.link, HStack({ spacing: 12, ...(w === "infinity" ? { maxWidth: w } : { width: w }), height: h, padding: { horizontal: 12, vertical: 10 }, background: well, cornerRadius: "concentric" },
        Capsule({ fill: RED, width: 4, maxHeight: "infinity" }),
        VStack({ align: "leading", spacing: big ? 6 : 4, ...FULL },
          second(big ? label : v.next ? "Next · " + clock(ctx, it.ms, false) : label, big ? 15 : 13), HStack({ spacing: 6 }, dots(it, 12), t(it.title, big ? 20 : 15, "bold", { lineLimit: big ? 1 : 2 })),
          big ? second(it.sub, 15) : null, Spacer({ minLength: 0 }),
          big ? null : v.next ? timer(it.ms, 28, { frameAlign: "leading" }) : t("On now", 20, "bold")),
        big ? (v.next ? timer(it.ms, 34, { width: 120, frameAlign: "trailing" }) : t("On now", 20, "bold")) : null));
      // A row: the time, the groups out, and who is in class.
      const row = (a, h) => Link(a.link, HStack({ spacing: 8, height: h, ...LEFT },
        t(clock(ctx, a.ms, false), 13, "regular", { color: muted, monospacedDigit: true, width: 40 }), dots(a, 8),
        VStack({ align: "leading", spacing: 4, ...LEFT }, t(a.title, 13, "semibold", { lineLimit: a.tail ? 1 : 2 }), a.tail ? second(a.tail, 13) : null),
        big ? t(a.no, 13, "regular", { color: muted, fixedSize: true, hidden: !a.mark }) : null));
      const rest = later.length ? null : VStack({ ...FULL }, second("Last item of the day", 13));
      // Medium: no room on the List's head line for both its page buttons and Refresh, so the schedule's own timeline keeps it fresh.
      if (f === "medium") return HStack({ ...base, align: "top", spacing: 12 }, board(124, ctx.height - 40),
        rest || List({ id: "day", spacing: 0 }, Header({ height: 32 }, t("Later", 15, "semibold", LEFT)), later.map(a => row(a, Math.floor((ctx.height - 72) / 2)))));
      const groups = f === "extraLarge" ? groupBlock(ctx, v) : null, n = f === "large" ? 4 : 6;
      const h = Math.floor((ctx.height - 40 - BOARD - 12 - (groups ? 108 : 0) - 36) / n);
      return VStack({ ...base, align: "leading", spacing: 12 }, board("infinity", BOARD), groups,
        withRefresh(rest || List({ id: "day", spacing: 0 }, head("Later at " + (v.ev.track || v.ev.name)), later.map(a => row(a, h)))));
    }
    // Other days: the next track day leads; the List holds every track day to come, then the recent ones.
    const all = [...v.upcoming, ...v.past].slice(0, 24), none = !v.upcoming.length;
    if (!all.length) return VStack({ ...base, align: "leading", spacing: 4 }, Icon("flag-checkered", { font: 28, style: "duotone", color: ink, fill: RED }), Spacer(),
      t("No track days", 17, "bold", { lineLimit: 2 }), second("Nothing on the calendar", 15, { lineLimit: 2 }));
    if (f === "small") return List({ ...base, id: "days", spacing: 0, padding: { horizontal: 4 } }, head(none ? "Recent" : "Next up"),
      all.map(e => { const d = dayOf(e.date, ctx.timeZone), thisYear = new Date(d * DAY).getUTCFullYear() === new Date(dayOf(ctx.now, ctx.timeZone) * DAY).getUTCFullYear();
        return VStack({ align: "leading", spacing: 6, height: ctx.height - 68, ...LEFT },
          t(e.name, 15, "semibold", { lineLimit: 2 }), second(sayDay(d, ctx.locale, thisYear ? undefined : { month: "short", day: "numeric", year: "numeric" }), 13), Spacer({ minLength: 0 }),
          t(e.n < 0 ? ago(ctx, e) : when(e.n), 15, "bold", { color: e.n < 0 ? gray : ink })); }));
    const lead = none ? null : v.upcoming[0];
    if (f === "medium") return withRefresh(List({ id: "days", spacing: 0 }, head(lead ? "Next track day " + (lead.soon ? "today" : when(lead.n).toLowerCase()) : "No track days booked"),
      all.map(e => dayRow(ctx, e, Math.floor((ctx.height - 64) / 2), true))), { ...base, padding: { horizontal: 4 } });
    const rest = lead ? all.slice(1) : all;
    const hero = lead
      ? Link(linkOf(lead.id), HStack({ spacing: 12, height: BOARD + 16, padding: { horizontal: 12, vertical: 10 }, background: well, cornerRadius: "concentric", ...LEFT },
          Capsule({ fill: RED, width: 4, maxHeight: "infinity" }),
          VStack({ align: "leading", spacing: 6, ...FULL }, second((lead.soon ? "Today" : "Next") + " · " + sayDay(dayOf(lead.date, ctx.timeZone), ctx.locale), 15),
            t(lead.name, 20, "bold"), second(where(lead), 13, { lineLimit: 2 })),
          VStack({ align: "trailing", spacing: 0, width: 64 }, t(lead.n, 48, "bold", { accentable: true, minScale: 0.6 }), second(lead.n === 1 ? "day" : "days", 15))))
      : HStack({ spacing: 12, height: BOARD + 16, ...LEFT }, Icon("flag-checkered", { font: 34, style: "duotone", color: ink, fill: RED }),
          VStack({ align: "leading", spacing: 8, ...LEFT }, t("No track days booked", 20, "bold"), second("Nothing on the calendar yet", 15)));
    const season = f === "extraLarge" ? seasonBlock(ctx, v) : null, n = f === "large" ? 4 : 7;
    const h = Math.min(56, Math.floor((ctx.height - 40 - BOARD - 16 - 12 - (season ? 92 : 0) - 32) / n));
    return VStack({ ...base, align: "leading", spacing: 12 }, hero, season,
      rest.length ? withRefresh(List({ id: "days", spacing: 0 }, head(rest.some(e => e.n >= 0) ? "After that, and recent" : "Recent track days"), rest.map(e => dayRow(ctx, e, h, false))))
        : VStack({ ...FULL }, again));
  },
  lockScreen: {
    circular: ctx => { const v = view(ctx), it = v.next || v.cur, up = v.upcoming[0];
      return VStack({ spacing: 0 }, Icon("flag-checkered", { font: 15 }),
        Text(v.live ? clock(ctx, it.ms, false) : up ? String(up.n) : "–", { font: 20, weight: "bold", lineLimit: 1, minScale: 0.6 }),
        v.live ? null : Text(up && up.n === 1 ? "day" : "days", { font: 13, color: "secondary" })); },
    rectangular: ctx => { const v = view(ctx), it = v.next || v.cur, up = v.upcoming[0];
      const lines = v.live ? [v.next ? "Next · " + clock(ctx, it.ms) : "On now", it.title, it.sub] : up ? ["Track day " + when(up.n).toLowerCase(), up.name, up.track] : ["Track days", "None booked", ""];
      return VStack({ align: "leading", spacing: 0, ...LEFT }, Text(lines[0], { font: 15, weight: "semibold", lineLimit: 1 }), Text(lines[1], { font: 15, lineLimit: 1 }),
        lines[2] ? Text(lines[2], { font: 15, lineLimit: 1, color: "secondary" }) : null); },
    inline: ctx => { const v = view(ctx), it = v.next || v.cur, up = v.upcoming[0];
      return Text(v.live ? (v.next ? clock(ctx, it.ms) + " " : "Now ") + it.title : up ? "Track day " + when(up.n).toLowerCase() : "No track days booked", { lineLimit: 1 }); },
  },
};

// Extra large, track day: when each run group is next on track.
function groupBlock(ctx, v) {
  const ids = Object.keys(v.ev.groups).filter(id => !MY_GROUPS.length || MY_GROUPS.includes(id)).slice(0, 6), day = v.ev.days.find(d => dayOf(d.date, ctx.timeZone) === dayOf(ctx.now, ctx.timeZone));
  const nextAt = id => { const a = day.items.find(a => a.type === "session" && a.on.includes(id) && msAt(day.date, a.t, ctx.timeZone) > ctx.now); return a ? msAt(day.date, a.t, ctx.timeZone) : Infinity; };
  const cell = id => HStack({ spacing: 6, ...LEFT }, dots({ dots: [v.ev.groups[id][1]] }, 10), t(v.ev.groups[id][0], 13, "semibold", { lineLimit: 1 }), Spacer({ minLength: 4 }),
    t(nextAt(id) < Infinity ? clock(ctx, nextAt(id), false) : "Done", 13, "regular", { color: gray, monospacedDigit: true, fixedSize: true }));
  ids.sort((a, b) => nextAt(a) - nextAt(b));
  const rows = []; for (let i = 0; i < ids.length; i += 2) rows.push(GridRow(ids.slice(i, i + 2).map(cell)));
  return VStack({ align: "leading", spacing: 8, height: 96, ...LEFT }, t("Next on track", 15, "semibold"), Grid({ hSpacing: 16, vSpacing: 8 }, rows), Spacer({ minLength: 0 }));
}
// Extra large, other days: this year in days, the track days lit.
function seasonBlock(ctx, v) {
  const today = dayOf(ctx.now, ctx.timeZone), year = new Date(today * DAY).getUTCFullYear(), first = dayAt(year, 1, 1), lead = (new Date(first * DAY).getUTCDay() + 6) % 7;
  const lit = new Set([...v.upcoming, ...v.past].map(e => dayOf(e.date, ctx.timeZone)).filter(d => d >= first && d < dayAt(year + 1, 1, 1)));
  const data = [...Array(lead).fill(null), ...Array.from({ length: dayAt(year + 1, 1, 1) - first }, (_, i) => (lit.has(first + i) ? 1 : 0))];
  return VStack({ align: "leading", spacing: 8, height: 80, ...LEFT }, t(year + " · " + count(lit.size, "track day"), 15, "semibold"),
    Dots({ data, rows: 7, gap: 0.3, color: RED, today: lead + today - first, maxWidth: "infinity", height: 52 }));
}
