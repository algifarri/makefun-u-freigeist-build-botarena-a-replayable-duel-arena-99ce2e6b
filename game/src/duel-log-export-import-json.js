// SPDX-License-Identifier: MIT
// Developer tools: export a full duel log as JSON and import it back.
// Import re-checks the embedded hash against the log contents, so a
// tampered or truncated log is refused instead of silently replayed.
import { canonicalLogText, hashDuelLog, runDuel } from "./duel-engine-seeded-orders-and-hash.js";
import { findBotById } from "./reference-bots-sprint-marge-taktik-zufall.js";

export function exportDuelLogAsJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogFromJson(jsonText) {
  let log;
  try { log = JSON.parse(jsonText); }
  catch (err) { throw new Error("Import failed: not valid JSON (" + err.message + ")"); }
  if (!log || log.format !== "botarena-duel-log/1") {
    throw new Error("Import failed: expected format botarena-duel-log/1");
  }
  if (!Array.isArray(log.orders) || log.orders.length !== 30 ||
      !Array.isArray(log.playings) || log.playings.length !== 2) {
    throw new Error("Import failed: a duel log holds 30 orders and 2 playings");
  }
  const recomputed = hashDuelLog(canonicalLogText(log));
  if (recomputed !== log.hash) {
    throw new Error("Import failed: hash mismatch (log says " + log.hash +
      ", contents hash to " + recomputed + ")");
  }
  return log;
}

// Re-run the duel from its seed with the named bots and confirm the
// fresh log is byte-identical to the imported / displayed one.
export function verifyDuelLogByRerunningSeed(log) {
  const botA = findBotById(log.bots[0].id);
  const botB = findBotById(log.bots[1].id);
  const fresh = runDuel(botA, botB, log.seed);
  return {
    identical: canonicalLogText(fresh) === canonicalLogText(log),
    freshHash: fresh.hash, logHash: log.hash,
  };
}

export function downloadDuelLogJson(log, documentRef) {
  const blob = new Blob([exportDuelLogAsJson(log)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = documentRef.createElement("a");
  a.href = url;
  a.download = "botarena-seed-" + log.seed + "-" + log.hash + ".json";
  a.click();
  URL.revokeObjectURL(url);
}
