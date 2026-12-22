// SPDX-License-Identifier: MIT
// The five screens, all driven by the real duel engine (no hard-coded
// results): Arena (live duel, play/pause/step), Replay (reopen from
// seed, step every order, why it was won/lost), Leaderboard
// (round-robin), Version comparison (X vs Y, same opponents/seeds,
// changed orders), Developer (bot interface + JSON export/import).
import { runDuel, duelTimeline, START_CAPACITY } from "./duel-engine-seeded-orders-and-hash.js";
import { REFERENCE_BOTS, findBotById, botLabel } from "./reference-bots-sprint-marge-taktik-zufall.js";
import {
  exportDuelLogAsJson, importDuelLogFromJson,
  verifyDuelLogByRerunningSeed, downloadDuelLogJson,
} from "./duel-log-export-import-json.js";
import {
  runRoundRobinLeaderboard, compareBotVersions,
} from "./leaderboard-round-robin-and-version-comparison.js";

export const SCREENS = [
  ["arena", "Arena"], ["replay", "Replay"], ["leaderboard", "Leaderboard"],
  ["versions", "Versions"], ["developer", "Developer"],
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const bidText = (bid, valid) => bid === null || bid === undefined
  ? "PASS" : valid ? String(bid) : bid + " (invalid)";

export function createAppState() {
  const log = runDuel(findBotById("taktik-v2"), findBotById("sprint"), "20261222");
  return {
    screen: "arena",
    arena: { aId: "taktik-v2", bId: "sprint", seed: "20261222", log, step: 15, timer: null },
    replay: { aId: "taktik-v2", bId: "sprint", seed: "20261222", log, step: 55, note: "" },
    leaderboard: { seedBase: "20261222", result: null },
    versions: { xId: "taktik-v1", yId: "taktik-v2", seedBase: "20261222", result: null },
    developer: { log, importText: "", note: "" },
  };
}

function botOptions(selectedId) {
  return REFERENCE_BOTS.map((b) =>
    `<option value="${b.id}"${b.id === selectedId ? " selected" : ""}>${esc(botLabel(b))}</option>`).join("");
}

function seedHashBanner(log) {
  return `<div class="seedhash">SEED ${esc(log.seed)} &middot; LOG <span class="h">#${log.hash}</span></div>`;
}

function botCard(bot, seat, capacityLeft, score, bid, valid, isWinner) {
  const pct = Math.round((capacityLeft / START_CAPACITY) * 100);
  return `<div class="botcard${isWinner ? " winner" : ""}">
    <div class="botname">${esc(botLabel(bot))}<span class="seat${seat === 1 ? " priority" : ""}">SEAT ${seat}${seat === 1 ? " · TIE PRIORITY" : ""}</span></div>
    <div class="blurb">${esc(bot.blurb)}</div>
    <div class="stats"><span>Score <b>${score}</b></span><span>Capacity left <b>${capacityLeft}</b> / ${START_CAPACITY}</span></div>
    <div class="capbar"><div class="capfill" style="width:${pct}%"></div></div>
    <div class="bid">${bidText(bid, valid)} <small>${bid === null || bid === undefined ? "no bid this order" : "hidden bid, revealed"}</small></div>
  </div>`;
}

function duelStage(log, step) {
  const steps = duelTimeline(log);
  const clamped = Math.max(0, Math.min(steps.length, step));
  if (clamped === 0) {
    return { html: `<div class="orderbox"><div class="orderno">READY</div>
      <div class="orderbig">30 orders</div>
      <div class="ceil">Playing 1: ${esc(log.bots[0].name)} in Seat 1. Press Play or Step.</div></div>`,
      clamped };
  }
  const { playing, round } = steps[clamped - 1];
  const seat1Bot = findBotById(playing.seat1BotId);
  const seat2Bot = findBotById(playing.seat2BotId);
  const done = clamped === steps.length;
  const winnerName = log.winnerBotId
    ? botLabel(findBotById(log.winnerBotId)) : null;
  const verdict = done
    ? `<div class="verdict">${winnerName
        ? esc(winnerName) + " wins the duel " + log.totals[log.bots[0].id] + " – " + log.totals[log.bots[1].id]
        : "Draw " + log.totals[log.bots[0].id] + " – " + log.totals[log.bots[1].id]}</div>`
    : "";
  const runningTotals = { [log.bots[0].id]: 0, [log.bots[1].id]: 0 };
  for (const { playing: p, round: r } of steps.slice(0, clamped)) {
    if (r.winnerSeat) runningTotals[r.winnerSeat === 1 ? p.seat1BotId : p.seat2BotId] += r.earned;
  }
  const rows = steps.slice(Math.max(0, clamped - 8), clamped).map(({ playing: p, round: r }, i, arr) => {
    const s1 = findBotById(p.seat1BotId), s2 = findBotById(p.seat2BotId);
    const win = r.winnerSeat === 0 ? "nobody" : esc((r.winnerSeat === 1 ? s1 : s2).name);
    return `<tr class="${i === arr.length - 1 ? "now" : ""}">
      <td>P${p.playing} #${r.orderIndex + 1}</td><td class="num">${r.capacity}u</td>
      <td class="num">≤${r.ceiling}</td><td class="num">${bidText(r.bids.seat1, r.valid.seat1)}</td>
      <td class="num">${bidText(r.bids.seat2, r.valid.seat2)}</td>
      <td>${win}</td><td class="num">${r.earned ? "+" + r.earned : "—"}</td>
      <td class="num">${r.scoreAfter.seat1}–${r.scoreAfter.seat2}</td></tr>`;
  }).join("");
  const html = `<div class="grid">
    <div>${botCard(seat1Bot, 1, round.capacityAfter.seat1, round.scoreAfter.seat1,
        round.bids.seat1, round.valid.seat1, round.winnerSeat === 1)}
      ${botCard(seat2Bot, 2, round.capacityAfter.seat2, round.scoreAfter.seat2,
        round.bids.seat2, round.valid.seat2, round.winnerSeat === 2)}</div>
    <div class="card orderbox">
      <div class="orderno">PLAYING ${playing.playing} OF 2 · ORDER ${round.orderIndex + 1} / 30 · STEP ${clamped} / 60</div>
      <div class="orderbig"><span class="unit">${round.capacity}</span> unit${round.capacity === 1 ? "" : "s"}</div>
      <div class="ceil">ceiling <span>${round.ceiling} pts</span> · cost ${round.cost} (${round.capacity} × 3)</div>
      <div class="why"><b>Why:</b> ${esc(round.why)}</div>
      ${verdict}
      <div class="note" style="margin-top:10px">Running duel total (both playings):
      <b>${runningTotals[log.bots[0].id]}</b> ${esc(log.bots[0].name)} ${esc(log.bots[0].version)}
      vs <b>${runningTotals[log.bots[1].id]}</b> ${esc(log.bots[1].name)} ${esc(log.bots[1].version)}.
      Seats swap for playing 2; each bot restarts with 24 capacity.</div>
    </div>
    <div class="card"><h2>Order log</h2>
      <table><tr><th>Order</th><th class="num">Size</th><th class="num">Ceil</th>
      <th class="num">Seat 1</th><th class="num">Seat 2</th><th>Winner</th>
      <th class="num">Earn</th><th class="num">Score</th></tr>${rows}</table>
      <p class="note">Lowest valid bid wins and earns bid − cost.
      Equal bids go to Seat 1 (fixed priority). No valid bid: nobody.</p>
    </div>
  </div>`;
  return { html, clamped };
}

function duelControls(kind, part, extraButtons) {
  return `<div class="card" style="margin-bottom:10px;padding:10px 16px">
    <div style="display:flex;gap:12px;align-items:end;flex-wrap:wrap">
      <div style="flex:1;min-width:170px"><label>Bot A (Seat 1 in playing 1)</label>
        <select id="${kind}-a">${botOptions(part.aId)}</select></div>
      <div style="flex:1;min-width:170px"><label>Bot B (Seat 2 in playing 1)</label>
        <select id="${kind}-b">${botOptions(part.bId)}</select></div>
      <div style="width:190px"><label>Seed</label>
        <input type="text" id="${kind}-seed" value="${esc(part.seed)}"></div>
      <button class="btn primary" id="${kind}-run">${kind === "replay" ? "Open from seed" : "Run duel"}</button>
      ${extraButtons}
    </div>
    <input type="range" id="${kind}-step" min="0" max="60" step="1" value="${part.step}"
      aria-label="Step through orders">
  </div>`;
}

export function renderArena(state) {
  const a = state.arena;
  const stage = duelStage(a.log, a.step);
  a.step = stage.clamped;
  return seedHashBanner(a.log) +
    duelControls("arena", a, `
      <button class="btn" id="arena-back">◀ Step back</button>
      <button class="btn" id="arena-play">${a.timer ? "❚❚ Pause" : "▶ Play"}</button>
      <button class="btn" id="arena-fwd">Step forward ▶</button>`) +
    stage.html;
}

export function renderReplay(state) {
  const r = state.replay;
  const stage = duelStage(r.log, r.step);
  r.step = stage.clamped;
  return seedHashBanner(r.log) +
    duelControls("replay", r, `
      <button class="btn" id="replay-back">◀ Prev order</button>
      <button class="btn" id="replay-fwd">Next order ▶</button>
      <button class="btn" id="replay-verify">Verify determinism</button>`) +
    (r.note ? `<div class="card" style="margin-bottom:12px">${r.note}</div>` : "") +
    stage.html +
    `<p class="note" style="margin-top:10px">Replay re-runs the engine from the seed alone:
    same seed + same two bots = byte-identical log, same hash #${r.log.hash}.
    Step through all 60 orders (30 orders × 2 playings, seats swapped) and read
    <b>Why</b> on each one: lowest valid bid, seat-1 tie priority, pass, exhausted
    capacity, or a ceiling that leaves no bid above cost.</p>`;
}

export function renderLeaderboard(state) {
  const lb = state.leaderboard;
  if (!lb.result) {
    lb.result = runRoundRobinLeaderboard(REFERENCE_BOTS, lb.seedBase, 4);
  }
  const medals = ["🥇", "🥈", "🥉", "4.", "5."];
  const rows = lb.result.rows.map((row, i) => `<tr>
    <td class="medal">${medals[i] || (i + 1) + "."}</td>
    <td><b>${esc(botLabel(row.bot))}</b><div class="blurb">${esc(row.bot.blurb)}</div></td>
    <td class="num">${row.played}</td><td class="num">${row.wins}</td>
    <td class="num">${row.draws}</td><td class="num">${row.losses}</td>
    <td class="num"><b>${row.leaguePoints}</b></td>
    <td class="num">${row.averageScore.toFixed(1)}</td></tr>`).join("");
  const matchRows = lb.result.matches.slice(0, 5).map((m) => `<tr>
    <td>${esc(botLabel(findBotById(m.aId)))} vs ${esc(botLabel(findBotById(m.bId)))}</td>
    <td class="num">${esc(m.seed)}</td><td class="num">#${m.hash}</td>
    <td class="num">${m.totals[m.aId]}–${m.totals[m.bId]}</td>
    <td>${m.winnerBotId ? esc(botLabel(findBotById(m.winnerBotId))) : "draw"}</td></tr>`).join("");
  return `<div class="card">
    <h2>Leaderboard — round-robin of all ${REFERENCE_BOTS.length} built-in bots</h2>
    <p class="note">Every pair meets on ${lb.result.seedsPerPair} seeds; every duel plays the
    30-order sequence twice with seats swapped, so both seat orders count.
    League points: <b>3</b> per win, <b>1</b> per draw. Average score is the mean duel total.</p>
    <div style="display:flex;gap:12px;align-items:end;max-width:460px">
      <div style="flex:1"><label>Seed base</label>
      <input type="text" id="lb-seed" value="${esc(lb.seedBase)}"></div>
      <button class="btn primary" id="lb-run">Re-run league</button>
    </div>
    <table style="margin-top:14px"><tr><th>#</th><th>Bot</th><th class="num">Played</th>
      <th class="num">W</th><th class="num">D</th><th class="num">L</th>
      <th class="num">League pts</th><th class="num">Avg score</th></tr>${rows}</table>
    <h3>First duels (seed + log hash — open any of them in Replay)</h3>
    <table><tr><th>Pair</th><th class="num">Seed</th><th class="num">Log hash</th>
      <th class="num">Totals</th><th>Winner</th></tr>${matchRows}</table>
  </div>`;
}

export function renderVersions(state) {
  const v = state.versions;
  if (!v.result) {
    const opponents = [findBotById("sprint"), findBotById("marge"), findBotById("zufall-fix")];
    v.result = compareBotVersions(findBotById(v.xId), findBotById(v.yId), opponents, v.seedBase, 3);
  }
  const r = v.result;
  const oppRows = r.perOpponent.map((p) => `<tr>
    <td><b>${esc(botLabel(p.opponent))}</b></td>
    <td class="num">${p.sumX}</td><td class="num">${p.sumY}</td>
    <td class="num ${p.diff >= 0 ? "pos" : "neg"}">${p.diff >= 0 ? "+" : ""}${p.diff}</td></tr>`).join("");
  const changed = r.changedOrders.slice(0, 9).map((c) => `<tr>
    <td>${esc(c.opponent)}</td><td class="num">${esc(c.seed)}</td>
    <td class="num">P${c.playing} #${c.order}</td>
    <td class="num">${c.capacity}u ≤${c.ceiling}</td>
    <td class="num">${c.xBid === null ? "PASS" : c.xBid} → ${c.yBid === null ? "PASS" : c.yBid}</td>
    <td class="num">${c.xEarned} → ${c.yEarned}</td>
    <td class="${c.yEarned > c.xEarned ? "pos" : "neg"}">${esc(c.change)}</td></tr>`).join("");
  return `<div class="card">
    <h2>Version comparison — same opponents, same seeds</h2>
    <div style="display:flex;gap:12px;align-items:end;flex-wrap:wrap">
      <div style="flex:1;min-width:160px"><label>Version X</label>
        <select id="ver-x">${botOptions(v.xId)}</select></div>
      <div style="flex:1;min-width:160px"><label>Version Y</label>
        <select id="ver-y">${botOptions(v.yId)}</select></div>
      <div style="width:180px"><label>Seed base</label>
        <input type="text" id="ver-seed" value="${esc(v.seedBase)}"></div>
      <button class="btn primary" id="ver-run">Compare versions</button>
    </div>
    <p class="note">${esc(botLabel(r.versionX))} and ${esc(botLabel(r.versionY))} each played
    ${r.duelsEach} duels against the same three opponents
    (${r.opponents.map((o) => esc(botLabel(o))).join(", ")}) on the same
    ${r.seedsPerOpponent} seeds per opponent. Wins: X ${r.winsX} · Y ${r.winsY}.</p>
    <div class="bigdiff">${esc(botLabel(r.versionX))} ${r.totalX} &nbsp;→&nbsp; ${esc(botLabel(r.versionY))} ${r.totalY}
      <span class="${r.diff >= 0 ? "pos" : "neg"}">(${r.diff >= 0 ? "+" : ""}${r.diff})</span></div>
    <div class="grid2" style="margin-top:12px">
      <div><h3>Totals per opponent</h3>
        <table><tr><th>Opponent</th><th class="num">X total</th><th class="num">Y total</th>
        <th class="num">Diff</th></tr>${oppRows}</table>
        <div class="why"><b>Developer:</b> bot interface + JSON export/import of the full
        duel log live on the Developer tab — export this duel, edit a bot, re-import and
        the hash check refuses a tampered log.</div>
      </div>
      <div><h3>Orders where the result changed (${r.changedOrders.length} total, first 9)</h3>
        <table><tr><th>Vs</th><th class="num">Seed</th><th class="num">Order</th>
        <th class="num">Size/Ceil</th><th class="num">Bid X→Y</th><th class="num">Earn X→Y</th>
        <th>Change</th></tr>${changed}</table>
      </div>
    </div>
  </div>`;
}

export function renderDeveloper(state) {
  const d = state.developer;
  return `<div class="grid2">
    <div class="card">
      <h2>Developer — the bot interface</h2>
      <p class="note">A bot is a JavaScript object whose
      <code>decideBid(visibleState)</code> returns one hidden integer bid, or
      <code>null</code> to pass. It sees only the order, the ceiling, its own
      capacity and score, orders left, its seat and a seed-derived random value —
      never the opponent's bid.</p>
      <pre>import { defineBot } from
  "./bot-interface-visible-state.js";

export const myBot = defineBot({
  id: "my-bot", name: "MyBot", version: "v1",
  blurb: "Bids 3 under the ceiling.",
  decideBid(visibleState) {
    const { orderCapacity, priceCeiling, cost,
      myCapacityLeft, ordersLeft, seat, random }
      = visibleState;
    if (myCapacityLeft &lt; orderCapacity) return null;
    if (priceCeiling - cost &lt; 4) return null; // pass
    return priceCeiling - 3; // integer bid
  },
});</pre>
      <p class="note">Add it to <code>REFERENCE_BOTS</code> in
      <code>reference-bots-sprint-marge-taktik-zufall.js</code> and it appears in
      Arena, Replay, Leaderboard and Versions. A bid is valid only above cost
      (3/unit), at or below the ceiling, with enough capacity; anything else is
      recorded as a pass with its reason.</p>
      <h3>Built-in bots</h3>
      ${REFERENCE_BOTS.map((b) => `<p class="note"><b>${esc(botLabel(b))}</b> — ${esc(b.blurb)}</p>`).join("")}
    </div>
    <div class="card">
      <h2>Export / import a duel log (JSON)</h2>
      ${seedHashBanner(d.log)}
      <div class="row">
        <button class="btn primary" id="dev-export">Export current duel JSON</button>
        <button class="btn" id="dev-download">Download .json</button>
      </div>
      <label>Exported log (full: orders, both playings, every bid, hash)</label>
      <textarea id="dev-export-text" readonly>${esc(exportDuelLogAsJson(d.log))}</textarea>
      <label>Import a duel log — hash is re-checked, tampering is refused</label>
      <textarea id="dev-import-text" placeholder="Paste a botarena-duel-log/1 JSON here">${esc(d.importText)}</textarea>
      <div class="row"><button class="btn primary" id="dev-import">Import + verify hash</button></div>
      ${d.note ? `<p>${d.note}</p>` : ""}
    </div>
  </div>`;
}

export function renderScreen(state) {
  if (state.screen === "replay") return renderReplay(state);
  if (state.screen === "leaderboard") return renderLeaderboard(state);
  if (state.screen === "versions") return renderVersions(state);
  if (state.screen === "developer") return renderDeveloper(state);
  return renderArena(state);
}
