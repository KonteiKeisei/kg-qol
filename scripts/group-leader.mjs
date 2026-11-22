// Group checks on Monk's TokenBar request cards: leader with help.
//
// The roller with the best modifier for the check leads, and their roll is the result. Every other
// roller tries against the same DC: each success adds 1 to the leader's total, each failure takes 1
// away. The group succeeds if the adjusted total meets the DC.
//
// Example: four roll against DC 16. The leader rolls 14, two helpers beat 16, one misses.
// 14 + 2 - 1 = 15, so the group fails.
//
// Pure functions here (tested in tests/group-leader.test.mjs); the card hook is in main.mjs.

/** A number from a dnd5e field that may be a number or { value }. */
const num = (v) => {
  const n = Number(typeof v === "object" && v !== null ? v.value ?? v.total : v);
  return Number.isFinite(n) ? n : null;
};

/**
 * The bonus an actor rolls with for one Monk's request ({ type, key }), or null if unknown.
 * Skills use the skill total, saves the save bonus, ability checks the check bonus or modifier.
 */
export function modifierFor(actor, request) {
  const sys = actor?.system;
  if (!sys || !request) return null;
  const { type, key } = request;
  if (type === "skill") return num(sys.skills?.[key]?.total) ?? num(sys.skills?.[key]?.mod);
  if (type === "save") return num(sys.abilities?.[key]?.save) ?? num(sys.abilities?.[key]?.mod);
  if (type === "ability") return num(sys.abilities?.[key]?.check) ?? num(sys.abilities?.[key]?.mod);
  return null;
}

/** Requests the leader rule applies to: skills, saves and ability checks. */
export const leaderRequests = (requests) =>
  (Array.isArray(requests) ? requests : []).filter((r) => ["skill", "save", "ability"].includes(r?.type));

/** An actor's best modifier across the card's requests (a card may offer more than one). */
export function bestModifier(actor, requests) {
  const mods = leaderRequests(requests).map((r) => modifierFor(actor, r)).filter((m) => m !== null);
  return mods.length ? Math.max(...mods) : null;
}

/** A row's roll total, or null if it has not rolled. */
export const rowTotal = (row) => {
  const t = Number(row?.roll?.total ?? row?.total);
  return row?.roll && Number.isFinite(t) ? t : null;
};

/**
 * The group result.
 * rows: [{ id, name, modifier, total }] in card order (total null while not rolled).
 * leaderId: a row id to lead instead of the best modifier (the GM's pick), or null.
 * Returns null when the rule does not apply (fewer than two rollers or no DC).
 */
export function leaderResult(rows, dc, leaderId = null) {
  const target = Number(dc);
  if (!Array.isArray(rows) || rows.length < 2 || !Number.isFinite(target) || target <= 0) return null;
  let leader = rows.find((r) => r.id === leaderId) ?? null;
  const picked = !!leader;
  if (!leader) {
    // Best modifier leads; on a tie, the first on the card.
    leader = rows.reduce((best, r) => (r.modifier ?? -Infinity) > (best.modifier ?? -Infinity) ? r : best, rows[0]);
  }
  const helpers = rows.filter((r) => r !== leader);
  const rolled = helpers.filter((r) => r.total !== null);
  const help = rolled.filter((r) => r.total >= target).length;
  const hurt = rolled.length - help;
  const waiting = helpers.length - rolled.length + (leader.total === null ? 1 : 0);
  const total = leader.total === null ? null : leader.total + help - hurt;
  return {
    leader, picked, dc: target, help, hurt, waiting,
    total, done: waiting === 0 && total !== null,
    success: waiting === 0 && total !== null ? total >= target : null
  };
}
