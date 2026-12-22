// SPDX-License-Identifier: MIT
// Boot + wiring: tabs, arena play/pause/step, replay from seed,
// leaderboard and version re-runs, developer export/import.
// Screenshot staging: ?shot=arena|replay|leaderboard|versions opens
// that screen at a fixed, real engine state (same seed every time).
import { runDuel } from "./duel-engine-seeded-orders-and-hash.js";
import { findBotById } from "./reference-bots-sprint-marge-taktik-zufall.js";
import {
  importDuelLogFromJson, verifyDuelLogByRerunningSeed, downloadDuelLogJson,
} from "./duel-log-export-import-json.js";
import { runRoundRobinLeaderboard, compareBotVersions } from "./leaderboard-round-robin-and-version-comparison.js";
import { REFERENCE_BOTS } from "./reference-bots-sprint-marge-taktik-zufall.js";
import { SCREENS, createAppState, renderScreen } from "./app-screens-arena-replay-leaderboard-versions-developer.js";

const state = createAppState();
const app = document.getElementById("app");
const tabs = document.getElementById("tabs");

function stageScreenshotShot() {
  const shot = new URLSearchParams(location.search).get("shot");
  if (shot === "arena") { state.screen = "arena"; state.arena.step = 15; }
  if (shot === "replay") { state.screen = "replay"; state.replay.step = 55; }
  if (shot === "leaderboard") state.screen = "leaderboard";
  if (shot === "versions") state.screen = "versions";
  if (shot === "developer") state.screen = "developer";
}

function stopArenaTimer() {
  if (state.arena.timer) { clearInterval(state.arena.timer); state.arena.timer = null; }
}

function readDuelControls(kind) {
  const part = state[kind];
  part.aId = document.getElementById(kind + "-a").value;
  part.bId = document.getElementById(kind + "-b").value;
  part.seed = document.getElementById(kind + "-seed").value.trim() || "1";
  part.log = runDuel(findBotById(part.aId), findBotById(part.bId), part.seed);
  if (kind === "arena") state.developer.log = part.log;
}

function wire() {
  const on = (id, event, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener(event, fn);
  };
  on("arena-run", "click", () => { stopArenaTimer(); readDuelControls("arena"); state.arena.step = 0; draw(); });
  on("arena-fwd", "click", () => { state.arena.step = Math.min(60, state.arena.step + 1); draw(); });
  on("arena-back", "click", () => { state.arena.step = Math.max(0, state.arena.step - 1); draw(); });
  on("arena-step", "input", (e) => { state.arena.step = Number(e.target.value); draw(); });
  on("arena-play", "click", () => {
    if (state.arena.timer) { stopArenaTimer(); draw(); return; }
    if (state.arena.step >= 60) state.arena.step = 0;
    state.arena.timer = setInterval(() => {
      state.arena.step++;
      if (state.arena.step >= 60) stopArenaTimer();
      draw();
    }, 650);
    draw();
  });
  on("replay-run", "click", () => {
    readDuelControls("replay");
    state.replay.step = 0;
    state.replay.note = "";
    draw();
  });
  on("replay-fwd", "click", () => { state.replay.step = Math.min(60, state.replay.step + 1); draw(); });
  on("replay-back", "click", () => { state.replay.step = Math.max(0, state.replay.step - 1); draw(); });
  on("replay-step", "input", (e) => { state.replay.step = Number(e.target.value); draw(); });
  on("replay-verify", "click", () => {
    const check = verifyDuelLogByRerunningSeed(state.replay.log);
    state.replay.note = check.identical
      ? `<span class="ok">Determinism verified:</span> re-running seed ${state.replay.log.seed} ` +
        `reproduced the identical log, hash #${check.freshHash}.`
      : `<span class="err">Mismatch:</span> fresh hash #${check.freshHash} vs log #${check.logHash}.`;
    draw();
  });
  on("lb-run", "click", () => {
    state.leaderboard.seedBase = document.getElementById("lb-seed").value.trim() || "1";
    state.leaderboard.result = runRoundRobinLeaderboard(REFERENCE_BOTS, state.leaderboard.seedBase, 4);
    draw();
  });
  on("ver-run", "click", () => {
    const v = state.versions;
    v.xId = document.getElementById("ver-x").value;
    v.yId = document.getElementById("ver-y").value;
    v.seedBase = document.getElementById("ver-seed").value.trim() || "1";
    const opponents = [findBotById("sprint"), findBotById("marge"), findBotById("zufall-fix")];
    v.result = compareBotVersions(findBotById(v.xId), findBotById(v.yId), opponents, v.seedBase, 3);
    draw();
  });
  on("dev-export", "click", () => draw());
  on("dev-download", "click", () => downloadDuelLogJson(state.developer.log, document));
  on("dev-import", "click", () => {
    const text = document.getElementById("dev-import-text").value;
    state.developer.importText = text;
    try {
      const log = importDuelLogFromJson(text);
      const check = verifyDuelLogByRerunningSeed(log);
      state.developer.log = log;
      state.replay = { aId: log.bots[0].id, bId: log.bots[1].id, seed: log.seed, log, step: 60, note: "" };
      state.developer.note = `<span class="ok">Imported seed ${log.seed}, hash #${log.hash} verified` +
        (check.identical ? " and reproduced from the seed." : " (hash ok; bots differ from built-ins).") +
        ` Open the Replay tab to step through it.</span>`;
    } catch (err) {
      state.developer.note = `<span class="err">${err.message}</span>`;
    }
    draw();
  });
}

function draw() {
  tabs.innerHTML = SCREENS.map(([id, label]) =>
    `<button data-screen="${id}" class="${state.screen === id ? "on" : ""}">${label}</button>`).join("");
  tabs.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.screen !== "arena") stopArenaTimer();
      state.screen = btn.dataset.screen;
      draw();
    });
  });
  app.innerHTML = renderScreen(state);
  wire();
}

stageScreenshotShot();
draw();
