// "Nothing changed" guard for the modifiers/sources refactor (docs/plan-effects.md).
// Records every computed sheet number for a fixed set of characters, then checks later code
// against it — both for characters built fresh and for v6 data loaded through JSON import.
//
//   node tests/sheet-fixture.js --write   re-record the expected numbers (tests/fixtures/sheet-v6.json)
//   … --write --characters                also re-record the stored characters — only on a v6 app!
//                                         (characters-v6.json must stay old-format data for the import check)
//   node tests/sheet-fixture.js           check (run.sh does this)
//
// Only re-record when a number is SUPPOSED to change, and say why in the commit.
const { JSDOM } = require("jsdom");
const fs = require("fs");
const path = require("path");

const FIX = path.join(__dirname, "fixtures");
const html = fs.readFileSync(path.join(__dirname, "..", "dnd-companion.html"), "utf8");
const write = process.argv.includes("--write");

async function boot() {
  const errors = [];
  const dom = new JSDOM(html, {
    runScripts: "dangerously", url: "http://localhost/app.html",
    beforeParse(w) { w.addEventListener("error", e => errors.push(e.message)); w.alert = () => {}; w.confirm = () => true; w.prompt = () => "x"; }
  });
  await new Promise(r => dom.window.addEventListener("load", () => setTimeout(r, 0)));
  return { w: dom.window, errors };
}

// Characters that exercise every always-on sheet modifier and every Features group.
function buildFixtureCharacters(w) {
  const G = s => w.eval(s);
  G(`(() => {
    const mk = (name, setup) => { const ch = blankCharacter(name); DB.characters.push(ch); DB.currentId = ch.id; setup(ch); };
    const tpl = label => makeOption(JSON.parse(JSON.stringify(ITEM_TEMPLATES.find(t => t.label.startsWith(label)).o)));

    mk("Fixture Elf Assassin", ch => {
      ch.classes = [{ cls: "Rogue", subclass: "Assassin", level: 7 }];
      ch.abilities = { str: 8, dex: 18, con: 14, int: 12, wis: 14, cha: 10 };
      ch.skills = { Stealth: 2, Perception: 1, Acrobatics: 1, "Sleight of Hand": 2 };
      ch.ac = 14; ch.initExtra = 1;
      addClassFeatures("Rogue", "Assassin", 7, ch);
      addSpecies("Elf"); addBackground("Acolyte");
      ch.options.push(featOption("Sharpshooter"));
      ch.options.push(tpl("Skill item"));                                    // Stealth ADV
      ch.options.push(tpl("Protection item"));                               // +1 AC, +1 saves
      ch.options.push(makeOption({ name: "Boots of Clumsiness", applies: { mode: "none", tags: [], actionIds: [] },
        effects: { skills: [{ skill: "Athletics", roll: "dis", bonus: 2 }, { skill: "Perception", roll: "adv", bonus: 0 },
                            { skill: "Stealth", roll: "dis", bonus: 1 }] } }));  // DIS + ADV cancel on Stealth
      const cunning = ch.actions.find(a => a.name.startsWith("Cunning Action"));
      if (cunning) cunning.onSheet = true;
      const ev = ch.actions.find(a => a.name.startsWith("Evasion"));
      if (ev) ev.onSheet = false;
    });

    mk("Fixture Human Paladin", ch => {
      ch.classes = [{ cls: "Paladin", subclass: "Oath of Devotion", level: 6 }];
      ch.abilities = { str: 17, dex: 10, con: 14, int: 8, wis: 12, cha: 16 };
      ch.skills = { Athletics: 1, Persuasion: 1 };
      ch.ac = 18; ch.saveProfs = ["wis", "cha", "con"];                       // Resilient (CON)
      addClassFeatures("Paladin", "Oath of Devotion", 6, ch);
      addSpecies("Human");
      // v6-style item, independent of today's template (the template changes shape over time)
      const ring = makeOption({ name: "Ring of Protection +2", applies: { mode: "none", tags: [], actionIds: [] },
        effects: { acBonus: 2, saveBonus: 2 } });
      ch.options.push(ring);
      ch.options.push(featOption("Great Weapon Master"));
    });
  })()`);
  // The builder writes v6-style fields (effects.acBonus / saveBonus / skills); later schema
  // versions convert them exactly like stored data, so the expected numbers stay the same.
  G(`DB.characters.filter(c => c.name.startsWith("Fixture")).forEach(c => {
    if (typeof migrateCharacterV7 === "function") migrateCharacterV7(c);
    if (typeof migrateCharacterV8 === "function") migrateCharacterV8(c);
    if (typeof migrateCharacterV9 === "function") migrateCharacterV9(c);
    if (typeof migrateCharacterV10 === "function") migrateCharacterV10(c);
    if (typeof migrateCharacterV11 === "function") migrateCharacterV11(c);
  })`);
  return G(`DB.characters.filter(c => c.name.startsWith("Fixture"))`);
}

// Every number the sheet shows (and how the Features card groups things).
function sheetNumbers(w, ch) {
  return JSON.parse(w.eval(`(() => {
    const ch = DB.characters.find(c => c.id === ${JSON.stringify(ch.id)});
    const ctx = contextOf(ch, null);
    return JSON.stringify({
      ac: typeof computeAC === "function" && !("ac" in ch) ? computeStat(ch, "ac").total : ch.ac + acBonus(ch),
      initiative: typeof computeStat === "function" ? computeStat(ch, "init").total : ctx.mods.dex + (ch.initExtra || 0),
      speed: ch.speed,
      passivePerception: passivePerception(ch),
      saves: Object.fromEntries(ABILITIES.map(a => [a, { mod: saveMod(ch, a), prof: saveProfs(ch).includes(a) }])),
      skills: Object.fromEntries(Object.keys(SKILLS).map(n => [n, { mod: skillMod(ch, n), roll: skillEffects(ch, n).roll }])),
      features: ch.actions.filter(showOnSheet).map(a => featureGroup(ch, a).key + " | " + a.name).sort(),
      alwaysOn: alwaysOnOptions(ch).map(o => featureGroup(ch, o).key + " | " + o.name).sort()
    });
  })()`));
}

const byName = list => Object.fromEntries(list.map(x => [x.name, x]));

async function main() {
  let fails = 0;
  const check = (name, cond, extra) => { if (!cond) { fails++; console.log("FAIL:", name, extra ?? ""); } else console.log("ok:", name); };

  // 1. fresh: seeds + fixture characters built with today's code
  const a = await boot();
  const fixtureChars = buildFixtureCharacters(a.w);
  const all = a.w.eval("DB.characters");
  const fresh = Object.fromEntries(all.map(ch => [ch.name, sheetNumbers(a.w, ch)]));

  if (write) {
    fs.mkdirSync(FIX, { recursive: true });
    fs.writeFileSync(path.join(FIX, "sheet-v6.json"), JSON.stringify(fresh, null, 1) + "\n");
    if (process.argv.includes("--characters"))
      fs.writeFileSync(path.join(FIX, "characters-v6.json"), JSON.stringify(JSON.parse(JSON.stringify(all)), null, 1) + "\n");
    console.log(`recorded ${Object.keys(fresh).length} characters -> tests/fixtures/`);
    return;
  }

  const expected = JSON.parse(fs.readFileSync(path.join(FIX, "sheet-v6.json"), "utf8"));
  check("fixture characters built without errors", a.errors.length === 0 && fixtureChars.length === 2, a.errors);
  for (const name of Object.keys(expected)) {
    check(`fresh ${name}: same numbers`, JSON.stringify(fresh[name]) === JSON.stringify(expected[name]),
      diff(expected[name], fresh[name]));
  }

  // 2. stored v6 data, loaded through JSON import (runs every migration)
  const b = await boot();
  const stored = fs.readFileSync(path.join(FIX, "characters-v6.json"), "utf8");
  b.w.eval("DB.characters = []");
  b.w.importJson(stored);
  const imported = byName(b.w.eval("DB.characters"));
  for (const name of Object.keys(expected)) {
    const ch = imported[name];
    const got = ch ? sheetNumbers(b.w, ch) : null;
    check(`imported v6 ${name}: same numbers`, JSON.stringify(got) === JSON.stringify(expected[name]), diff(expected[name], got));
  }
  check("no window errors", b.errors.length === 0, b.errors);
  console.log(fails ? `${fails} FIXTURE FAILURES` : "ALL FIXTURE CHECKS PASSED");
  process.exitCode = fails ? 1 : 0;
}

// Short, readable diff of two flat-ish objects for failure output.
function diff(exp, got) {
  if (!got) return "missing";
  const out = [];
  const walk = (e, g, p) => {
    if (typeof e !== "object" || e === null) { if (JSON.stringify(e) !== JSON.stringify(g)) out.push(`${p}: ${JSON.stringify(e)} → ${JSON.stringify(g)}`); return; }
    for (const k of new Set([...Object.keys(e), ...Object.keys(g || {})])) walk(e[k], (g || {})[k], p ? p + "." + k : k);
  };
  walk(exp, got, "");
  return out.slice(0, 8).join("; ");
}

main().catch(e => { console.error(e); process.exitCode = 1; });
