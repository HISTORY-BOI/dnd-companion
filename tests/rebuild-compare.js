// Rebuild a character from its creation choices and compare it with an exported sheet
// (roadmap #37 coherency check). Manual, not in run.sh — exports are personal and git-ignored.
//   node tests/rebuild-compare.js <export.json> <draft.json>
// draft.json = a creation draft (see emptyDraft() in the app). Every difference printed is
// either a choice changed by hand since, or a bug in the builder / the sheet.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const [exportPath, draftPath] = process.argv.slice(2);
if (!exportPath || !draftPath) { console.log("usage: node tests/rebuild-compare.js <export.json> <draft.json>"); process.exit(1); }
const html = fs.readFileSync(path.join(__dirname, "..", "dnd-companion.html"), "utf8");
const ctx = vm.createContext({ console, localStorage: { getItem: () => null, setItem: () => {} }, confirm: () => true, alert: () => {} });
vm.runInContext(html.match(/<script>([\s\S]*)<\/script>/)[1], ctx);
ctx.__export = JSON.parse(fs.readFileSync(exportPath, "utf8"));
ctx.__draft = JSON.parse(fs.readFileSync(draftPath, "utf8"));

const out = vm.runInContext(`(() => {
  const list = Array.isArray(__export) ? __export : (__export.characters || [__export]);
  const live = JSON.parse(JSON.stringify(list[0]));     // same migrations as the app's JSON import
  migrateCharacterV5(live); migrateCharacterV6(live); migrateCharacterV7(live); migrateCharacterV8(live); migrateCharacterV9(live); migrateCharacterV10(live); migrateCharacterV11(live);
  const draft = Object.assign(emptyDraft(), __draft);
  const built = buildCharacter(draft);
  const plain = n => String(n).replace(/\\s*\\((\\d+|feat|first round)\\)\\s*$/i, "").trim();
  const sheet = ch => ({
    abilities: ABILITIES.map(a => a + " " + ch.abilities[a]).join(", "),
    speed: computeStat(ch, "speed").total, ac: computeStat(ch, "ac").total, init: computeStat(ch, "init").total,
    maxHp: ch.maxHp, saves: ABILITIES.map(a => a + " " + saveMod(ch, a)).join(", "),
    skills: Object.keys(SKILLS).filter(s => ch.skills[s]).map(s => s + (ch.skills[s] === 2 ? " (E)" : "")).join(", "),
    languages: ch.languages.slice().sort().join(", "), armor: acBaseChoice(ch).label + (shieldWorn(ch) ? " + Shield" : ""),
    tools: ch.equipment.filter(e => e.prof).map(e => e.name).sort().join(", "),
    actions: ch.actions.map(a => plain(a.name)), options: ch.options.map(o => plain(o.name)),
    equipment: ch.equipment.map(e => e.name + " ×" + e.qty), gp: ch.coins.gp });
  return { live: sheet(live), built: sheet(built), problems: validateDraft(draft).problems };
})()`, ctx);

const { live, built, problems } = out;
console.log(problems.length ? "Draft problems:\n  " + problems.join("\n  ") : "Draft is valid by the rules.");
console.log("\nfield        export → rebuilt");
for (const k of ["abilities", "speed", "ac", "init", "maxHp", "saves", "skills", "languages", "armor", "tools", "gp"]) {
  const same = String(live[k]) === String(built[k]);
  console.log(`${same ? " " : "≠"} ${k.padEnd(10)} ${live[k]}${same ? "" : "  →  " + built[k]}`);
}
for (const k of ["actions", "options", "equipment"]) {
  const a = new Set(live[k]), b = new Set(built[k]);
  const onlyLive = [...a].filter(x => !b.has(x)), onlyBuilt = [...b].filter(x => !a.has(x));
  console.log(`\n${k}: ${a.size} on the sheet, ${b.size} rebuilt`);
  if (onlyLive.length) console.log("  only on the sheet:  " + onlyLive.join(" | "));
  if (onlyBuilt.length) console.log("  only in the rebuild: " + onlyBuilt.join(" | "));
}
