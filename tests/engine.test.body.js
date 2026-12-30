// Assertions run in the same scope as the extracted app script (see run.sh).

let fails = 0;
function check(name, cond, extra) {
  if (!cond) { fails++; console.log("FAIL:", name, extra ?? ""); }
  else console.log("ok:", name);
}

// --- dice parser ---
const rogue = seedRogue();
const shortbow = rogue.actions.find(a => a.name === "Shortbow");
const ctx = contextOf(rogue, shortbow);
check("rogue ctx level 5", ctx.level === 5);
check("rogue PB +3", ctx.pb === 3);
check("shortbow uses DEX +4", ctx.mod === 4, ctx);

const p = parseDice("ceil(L/2)d6", ctx);
check("sneak dice = 3d6 at L5", p.terms[0].count === 3 && p.terms[0].size === 6, JSON.stringify(p));
const p2 = parseDice("1d6+MOD", ctx);
const st2 = diceStats(p2.terms);
check("1d6+4 stats", st2.min === 5 && st2.max === 10 && st2.avg === 7.5, JSON.stringify(st2));
const p3 = parseDice("-1d6", ctx);
const st3 = diceStats(p3.terms);
check("-1d6 stats min=-6 max=-1", st3.min === -6 && st3.max === -1, JSON.stringify(st3));
check("L flat = 5", parseDice("L", ctx).terms[0].count === 5);
check("bad symbol error", parseDice("2dX+FOO", ctx).errors.length > 0);

// --- rogue combo: shortbow + sneak + steady aim + assassinate ---
const optIds = n => rogue.options.find(o => o.name.startsWith(n)).id;
const sel = { opts: new Set([optIds("Sneak Attack"), optIds("Steady Aim"), optIds("Assassinate")]), slotLevel: null, optSlots: {} };
const r = resolveSelection(rogue, shortbow, sel);
check("attack bonus +7", r.attackBonus === 7, r.attackBonus);
check("advantage", r.advState === 1);
// damage: 1d6+4 piercing + 3d6 + 5 flat => min 1+4+3+5=13? min: 1d6=1, +4, 3d6=3, L=5 => 13; max 6+4+18+5=33
check("combo min 13 max 33", r.stats.min === 13 && r.stats.max === 33, JSON.stringify(r.stats));
check("one damage group (piercing)", r.damage.length === 1 && r.damage[0].type === "piercing", JSON.stringify(r.damage.map(g=>g.type)));
check("bonus action cost", r.costs.some(c => c.kind === "econ" && c.time === "bonus"));
check("speed zero cost", r.costs.some(c => c.kind === "speedZero"));
check("once per turn cost", r.costs.some(c => c.kind === "perTurn"));

// commit and verify state
commitSelection(rogue, shortbow, sel, r);
check("bonus used", rogue.state.econ.bonus === true);
check("speed0 flag", rogue.state.flags.some(f => f.label.startsWith("Speed 0")));
check("sneak marked used", Object.keys(rogue.state.perTurnUsed).length > 0);
const r2 = resolveSelection(rogue, shortbow, sel);
check("warns once-per-turn", r2.warnings.some(w => /already used this turn/.test(w)), r2.warnings);
newTurn(rogue);
check("new turn clears flags", !rogue.state.flags.some(f => f.label.startsWith("Speed 0")) && rogue.state.econ.bonus === false);

// --- feats ---
const sharp = rogue.options.find(o => o.name.startsWith("Sharpshooter"));
check("sharpshooter seeded on rogue", !!sharp);
check("sharpshooter applies to shortbow", optionApplies(sharp, shortbow));
check("sharpshooter NOT on shortsword", !optionApplies(sharp, rogue.actions.find(a => a.name === "Shortsword")));
const selSharp = { opts: new Set([sharp.id]), slotLevel: null, optSlots: {} };
const rSharp = resolveSelection(rogue, shortbow, selSharp);
check("sharpshooter is note-only (no damage change)", rSharp.stats.max === 10, JSON.stringify(rSharp.stats));
check("sharpshooter note present", rSharp.notes.some(n => /Three-Quarters Cover/.test(n)));
const gwmDef = FEAT_LIBRARY.find(f => f.name.startsWith("Great Weapon Master"));
const pal0 = seedPaladin();
const gwm = featOption(gwmDef.name);
pal0.options.push(gwm);
// paladin longsword is not heavy — GWM must not apply; greatsword (heavy) must
check("GWM not on longsword", !optionApplies(gwm, pal0.actions.find(a => a.name === "Longsword")));
const gs = weaponAction("Greatsword");
pal0.actions.push(gs);
check("GWM applies to greatsword", optionApplies(gwm, gs));
const rG = resolveSelection(pal0, gs, { opts: new Set([gwm.id]), slotLevel: null, optSlots: {} });
check("GWM adds PB: 2d6+3+3 → max 18", rG.stats.max === 18 && rG.stats.min === 8, JSON.stringify(rG.stats));

// --- wizard: fireball upcast, magic missile darts, cantrip scaling ---
const wiz = seedWizard();
const fireball = wiz.actions.find(a => a.name === "Fireball");
const rf = resolveSelection(wiz, fireball, { opts: new Set(), slotLevel: 4, optSlots: {} });
check("fireball@4 = 9d6", rf.stats.min === 9 && rf.stats.max === 54, JSON.stringify(rf.stats));
check("fireball save DC 14", rf.save && rf.save.dc === 14 && rf.save.half === true, JSON.stringify(rf.save));
check("slot cost lvl4", rf.costs.some(c => c.kind === "slot" && c.level === 4));
commitSelection(wiz, fireball, { opts: new Set(), slotLevel: 4, optSlots: {} }, rf);
check("slot 4 spent", wiz.state.slotsUsed[3] === 1);
longRest(wiz);
check("long rest restores slots", wiz.state.slotsUsed[3] === 0);

const mm = wiz.actions.find(a => a.name === "Magic Missile");
const rm = resolveSelection(wiz, mm, { opts: new Set(), slotLevel: 2, optSlots: {} });
check("MM@2 = 4 darts", rm.count === 4, rm.count);
check("MM total min 8 max 20", rm.stats.min === 8 && rm.stats.max === 20, JSON.stringify(rm.stats));

const fb = wiz.actions.find(a => a.name === "Fire Bolt");
const rb = resolveSelection(wiz, fb, { opts: new Set(), slotLevel: null, optSlots: {} });
check("fire bolt 2d10 at L5", rb.stats.min === 2 && rb.stats.max === 20, JSON.stringify(rb.stats));

// --- paladin: divine smite upcast + healing ---
const pal = seedPaladin();
const sword = pal.actions.find(a => a.name === "Longsword");
const smiteId = pal.options.find(o => o.name === "Divine Smite").id;
const selP = { opts: new Set([smiteId]), slotLevel: null, optSlots: {} };
selP.optSlots[smiteId] = 2;
const rp = resolveSelection(pal, sword, selP);
// 1d8+3 slashing + 3d8 radiant (2d8 base + 1d8 upcast)
check("smite groups slashing+radiant", rp.damage.length === 2, JSON.stringify(rp.damage.map(g => [g.type, fmtTerms(g.terms)])));
check("smite@2 total min 5 max 35", rp.stats.min === 1+3+3 && rp.stats.max === 8+3+24, JSON.stringify(rp.stats));
check("smite slot cost lvl2", rp.costs.some(c => c.kind === "slot" && c.level === 2));
check("smite bonus action", rp.costs.some(c => c.kind === "econ" && c.time === "bonus"));
check("paladin half caster slots L5 = 4,2", JSON.stringify(slotsFor(pal)) === "[4,2]", JSON.stringify(slotsFor(pal)));

const cure = pal.actions.find(a => a.name === "Cure Wounds");
const rc = resolveSelection(pal, cure, { opts: new Set(), slotLevel: 2, optSlots: {} });
check("cure@2 healing 4d8+3", rc.healing && rc.healStats.min === 7 && rc.healStats.max === 35, JSON.stringify(rc.healStats));
check("no damage groups for cure", rc.damage.length === 0);

// --- cleric: toll the dead cantrip save ---
const cle = seedCleric();
const sac = cle.actions.find(a => a.name === "Sacred Flame");
const rs = resolveSelection(cle, sac, { opts: new Set(), slotLevel: null, optSlots: {} });
check("sacred flame 2d8 at L5, no half", rs.stats.max === 16 && rs.save.half === false, JSON.stringify(rs.stats));

// crit doubling
const terms = parseDice("3d6+4", ctx).terms;
const critStats = diceStats(terms, { crit: true });
check("crit 3d6+4 => 6d6+4", critStats.min === 10 && critStats.max === 40, JSON.stringify(critStats));
const roll = rollTerms(terms, { crit: true });
check("crit roll has 6 dice", roll.detail.filter(d => d.die).length === 6);

// d20
for (const adv of [-1,0,1]) {
  const rr = rollD20(adv);
  check("d20 adv="+adv+" valid", rr.pick >= 1 && rr.pick <= 20 && rr.rolls.length === (adv===0?1:2));
}

// note tokens
check("token DC-DEX", noteTokens("DC {DC-DEX}", ctx) === "DC 15", noteTokens("DC {DC-DEX}", ctx));

// --- magic items / sheet modifiers ---
const itemRogue = seedRogue();
const ibow = itemRogue.actions.find(a => a.name === "Shortbow");
const stealthBefore = skillMod(itemRogue, "Stealth");
const ppBefore = passivePerception(itemRogue);
const acBefore = computeStat(itemRogue, "ac").total;
const cloak = makeOption(JSON.parse(JSON.stringify(ITEM_TEMPLATES.find(t => /Stealth/.test(t.label)).o)));
cloak.modifiers.push({ target: "skill.Perception", op: "advantage" }, { target: "skill.Perception", op: "add", value: 1 });
const ring = makeOption(JSON.parse(JSON.stringify(ITEM_TEMPLATES.find(t => /AC/.test(t.label)).o)));
itemRogue.options.push(cloak, ring);
check("cloak: Stealth advantage", skillEffects(itemRogue, "Stealth").roll === 1);
check("cloak: Stealth modifier unchanged", skillMod(itemRogue, "Stealth") === stealthBefore);
check("Perception +1 bonus and adv => passive +6", passivePerception(itemRogue) === ppBefore + 6, passivePerception(itemRogue));
check("ring: +1 AC", computeStat(itemRogue, "ac").total === acBefore + 1);
check("sheet-only option never on an action", !optionApplies(cloak, ibow));
// --- number breakdown (#22) ---
{
  const targets = ["ac", "speed", "init", "passive.Perception", ...ABILITIES.map(a => "save." + a), ...ABILITIES.map(a => "check." + a), ...Object.keys(SKILLS).map(n => "skill." + n)];
  const shown = (ch, t) => t === "passive.Perception" ? passivePerception(ch) : computeStat(ch, t).total;
  let bad = [];
  const chars = seedCharacters();
  const extra = seedRogue();
  extra.options.push(makeOption({ name: "Cloak", applies: { mode: "none", tags: [], actionIds: [] }, modifiers: [{ target: "skill.Stealth", op: "advantage" }, { target: "save.all", op: "add", value: 1 }] }));
  extra.state.exhaustion = 1; extra.state.conditions = ["Poisoned"];
  for (const ch of chars.concat(extra)) for (const t of targets) {
    const b = statBreakdown(ch, t);
    const sum = b.rows.reduce((n, r) => n + (r.value || 0), 0) + (t === "passive.Perception" ? 5 * computeStat(ch, "skill.Perception", { skipD20: true }).roll : 0);
    if (b.total !== shown(ch, t) || sum !== b.total) bad.push(`${ch.name} ${t}: rows ${sum}, total ${b.total}, sheet ${shown(ch, t)}`);
  }
  check("breakdown: every number's parts add up to what the sheet shows", bad.length === 0, bad.slice(0, 5));
  const st = statBreakdown(extra, "skill.Stealth");
  check("breakdown: Stealth lists DEX, Expertise, Exhaustion −2, Cloak ADV, Poisoned DIS",
    ["DEX modifier", "Expertise (2 × Proficiency)", "Exhaustion 1"].every(l => st.rows.some(r => r.label === l)) &&
    st.rows.some(r => r.label === "Cloak" && r.note === "Advantage") && st.rows.some(r => r.label === "Poisoned" && r.note === "Disadvantage") && st.roll === 0, st.rows);
  const ac = statBreakdown((r => (migrateCharacterV9(r), r))(seedRogue()), "ac");
  check("breakdown: AC = Leather Armor 11 + DEX 4", ac.rows[0].label === "Leather Armor" && ac.rows[0].value === 11 && ac.rows[1].value === 4 && ac.total === 15, ac.rows);
  extra.state.conditions = ["Stunned"];
  check("breakdown: auto-fail shown as such", statBreakdown(extra, "save.dex").totalText === "automatic failure");
}

// --- armor penalties (PHB p. 219) ---
{
  const ch = seedRogue(); migrateCharacterV9(ch);
  const wear = name => { ch.equipment.forEach(e => { if (armorEntry(e.name)) e.equipped = false; }); if (name) ch.equipment.push({ id: uid(), name, qty: 1, equipped: true }); };
  const speed = computeStat(ch, "speed").total;
  check("Leather Armor: no penalties", skillEffects(ch, "Stealth").roll >= 0 && computeStat(ch, "speed").total === speed);
  wear("Plate Armor"); ch.abilities.str = 10;    // Plate: Stealth DIS, needs STR 15
  check("Plate: Stealth Disadvantage, named in the breakdown", computeStat(ch, "skill.Stealth").disFrom.includes("Plate Armor") &&
    statBreakdown(ch, "skill.Stealth").rows.some(r => r.label === "Plate Armor" && r.note === "Disadvantage"));
  check("Plate without STR 15: Speed −10", computeStat(ch, "speed").total === speed - 10 &&
    statBreakdown(ch, "speed").rows.some(r => /needs STR 15/.test(r.label) && r.value === -10));
  ch.abilities.str = 15;
  check("Plate with STR 15: no Speed penalty", computeStat(ch, "speed").total === speed);
  wear("");
  check("no armor: no penalties", !computeStat(ch, "skill.Stealth").disFrom.length);
}

// --- armor in the inventory (v9) ---
{
  const old = Object.assign(blankCharacter("Old"), { classes: [{ cls: "Rogue", subclass: "", level: 3 }], ac: 15, armorName: "Leather Armor", shield: false });
  old.abilities.dex = 18;
  migrateCharacterV9(old);
  check("v9: Leather row worn, no ac/armorName fields, AC 15, no adjustment", wornArmor(old).name === "Leather Armor" && !("ac" in old) && !("armorName" in old)
    && computeStat(old, "ac").total === 15 && !old.options.length);
  const typo = Object.assign(blankCharacter("Typed"), { classes: [{ cls: "Fighter", subclass: "", level: 3 }], ac: 19, armorName: "Chain Mail", shield: true });
  migrateCharacterV9(typo);
  check("v9: typed 19 vs Chain Mail + Shield 18 → 'AC adjustment' +1, number kept", computeAC(typo) === 18 && computeStat(typo, "ac").total === 19 && typo.options[0].name === "AC adjustment");
  migrateCharacterV9(typo);
  check("v9: idempotent", typo.options.length === 1);
  const unarmored = (cls, abil, extra) => { const c = Object.assign(blankCharacter(cls), { classes: [{ cls, subclass: "", level: 1 }] }); Object.assign(c.abilities, abil); (extra || []).forEach(n => c.equipment.push({ id: uid(), name: n, qty: 1, equipped: true })); return c; };
  check("Unarmored Defense: Barbarian 10+DEX+CON (+Shield), Monk 10+DEX+WIS (not with a Shield)",
    computeAC(unarmored("Barbarian", { dex: 14, con: 16 })) === 15 && computeAC(unarmored("Barbarian", { dex: 14, con: 16 }, ["Shield"])) === 17
    && computeAC(unarmored("Monk", { dex: 16, wis: 14 })) === 15 && computeAC(unarmored("Monk", { dex: 16, wis: 14 }, ["Shield"])) === 13);
  const wiz = unarmored("Wizard", { dex: 14, str: 10 }, ["Chain Mail"]);
  const strCheck = computeStat(wiz, "check.str");
  check("untrained armor (Wizard in Chain Mail): DIS on STR/DEX tests, named", strCheck.disFrom.includes("Chain Mail (no training)") && computeStat(wiz, "save.dex").roll === -1 && computeStat(wiz, "check.int").roll === 0);
  const wizShield = unarmored("Wizard", { dex: 14 }, ["Shield"]);
  check("untrained Shield gives no AC", computeAC(wizShield) === 12 && statBreakdown(wizShield, "ac").rows.some(r => r.label === "Shield (no training)" && r.value === 0));
  const cleric = unarmored("Cleric", { dex: 10 }, ["Chain Mail", "Shield"]);
  check("Cleric in Chain Mail, order unknown: benefit of the doubt (no DIS)", !computeStat(cleric, "check.str").disFrom.length && computeAC(cleric) === 18);
  cleric.origin = { choices: { "Divine Order": "Thaumaturge" } };
  check("…but a Thaumaturge in Chain Mail is untrained", computeStat(cleric, "check.str").disFrom.length === 1);
  const ma = unarmored("Wizard", { dex: 16 });
  ma.options.push(makeOption({ name: "Mage Armor", applies: { mode: "none", tags: [], actionIds: [] }, modifiers: [{ target: "ac", op: "base", value: "13+DEX" }] }));
  const maB = statBreakdown(ma, "ac");
  check("base op: Mage Armor 13 + DEX 3 = 16 replaces Unarmored 13", computeStat(ma, "ac").total === 16 && maB.rows[0].label === "Mage Armor" && maB.total === 16, maB.rows);
  ma.equipment.push({ id: uid(), name: "Leather Armor", qty: 1, equipped: true });
  check("base op: ignored while wearing armor (Leather 14)", computeStat(ma, "ac").total === 14 && statBreakdown(ma, "ac").rows.some(r => r.label === "Mage Armor" && /not while wearing armor/.test(r.note)));
  ma.options[0].modifiers.push({ target: "ac", op: "add", value: 1 });
  check("adds still stack on top", computeStat(ma, "ac").total === 15);
}

// --- items as hubs (v10, docs/plan-items.md) ---
{
  const syl = seedRogue(); migrateCharacterV9(syl); migrateCharacterV10(syl);
  const bow = syl.actions.find(a => a.name === "Shortbow"), row = itemOf(syl, bow);
  check("v10: weapon actions linked to equipped rows", row && row.name === "Shortbow" && row.equipped && syl.actions.filter(a => a.kind === "weapon").every(a => itemOf(syl, a)));
  const n = syl.equipment.length; migrateCharacterV10(syl);
  check("v10: idempotent", syl.equipment.length === n);
  check("library weapon from a renamed attack", weaponBaseOf(syl, { name: "Shortbow (very nice)" }).name === "Shortbow" && weaponBaseOf(syl, { name: "+1 Hand Crossbow" }).name === "Hand Crossbow");
  const sel = () => ({ opts: new Set(), slotLevel: null, optSlots: {}, useFree: false });
  check("equipped bow: no warning", !resolveSelection(syl, bow, sel()).warnings.some(w => /not equipped/.test(w)));
  row.equipped = false;
  check("unequipped bow: greyed (partActive false) and a warning on use", !partActive(syl, bow) && resolveSelection(syl, bow, sel()).warnings.some(w => /Shortbow is not equipped/.test(w)));
  row.equipped = true;
  // a magic ring: sheet bonus counts only while equipped and attuned
  const ring = { id: uid(), name: "Ring of Protection", qty: 1, equipped: true, attunement: true };
  syl.equipment.push(ring);
  syl.options.push(makeOption({ name: "Ring of Protection", applies: { mode: "none", tags: [], actionIds: [] }, modifiers: [{ target: "ac", op: "add", value: 1 }], source: { type: "item", name: ring.name, itemId: ring.id } }));
  const ac0 = computeAC(syl);
  check("attunement item not attuned: no AC", computeStat(syl, "ac").total === ac0 && !alwaysOnOptions(syl).some(o => o.name === "Ring of Protection"));
  ring.attuned = true;
  check("attuned: +1 AC", computeStat(syl, "ac").total === ac0 + 1);
  ring.equipped = false;
  check("attuned but taken off: no AC", computeStat(syl, "ac").total === ac0);
  // a Fire Spear: one item, two parts reach every attack of the item
  const sp = addWeaponItem(syl, "Spear", { name: "Fire Spear" });
  const spRow = itemOf(syl, sp);
  const flames = makeOption({ name: "Fire Spear: extra damage", applies: { mode: "item", tags: [], actionIds: [], itemId: spRow.id }, requires: "attack", defaultOn: true,
    effects: { dice: [{ expr: "1d6", type: "fire" }] }, source: { type: "item", name: "Fire Spear", itemId: spRow.id } });
  syl.options.push(flames);
  check("Fire Spear row: base Spear, attack linked", spRow.base === "Spear" && sp.name === "Fire Spear" && sp.weapon === "Spear");
  check("'item' options apply to that item's attacks only", optionApplies(flames, sp) && !optionApplies(flames, bow));
  const burst = featureAction({ name: "Fire Spear: power", kind: "weapon", attack: "save", saveAbility: "dex", saveHalf: true, dcFixed: 15, damage: [{ expr: "3d6", type: "fire" }],
    source: { type: "item", name: "Fire Spear", itemId: spRow.id } });
  syl.actions.push(burst);
  const rb = resolveSelection(syl, burst, sel());
  check("fixed DC 15 on the item power; extra damage (needs an attack roll) doesn't apply", rb.save.dc === 15 && !optionApplies(flames, burst));
  check("item parts listed", itemParts(syl, spRow).actions.length === 2 && itemParts(syl, spRow).options.length === 1);
}

// --- v11: one place for a magic +N ---
{
  const c = seedRogue(); migrateCharacterV9(c); migrateCharacterV10(c);
  const bow = c.actions.find(a => a.name === "Shortbow"), row = itemOf(c, bow);
  bow.attackExtra = 1; bow.damage.push({ expr: "1", type: "piercing" });
  const arrows = makeOption({ name: "Silver Arrows", applies: { mode: "actions", tags: [], actionIds: [bow.id] }, requires: "attack", effects: { note: "silvered" }, source: { type: "custom", name: "" } });
  c.options.push(arrows);
  const sel = { opts: new Set(), slotLevel: null, optSlots: {}, useFree: false };
  const look = () => { const r = resolveSelection(c, bow, sel); return `${r.attackBonus} ${r.stats.min}-${r.stats.max}`; };
  const before = look();
  migrateCharacterV11(c);
  check("v11: attackExtra 1 + damage row '1' → the item's Magic bonus +1, numbers unchanged", row.bonus === 1 && bow.attackExtra === 0 && bow.damage.length === 1 && look() === before, look() + " vs " + before);
  check("v11: an option ticked only onto the bow becomes a part of it", arrows.source.itemId === row.id && arrows.applies.mode === "item" && optionApplies(arrows, bow));
  migrateCharacterV11(c);
  check("v11: idempotent", row.bonus === 1 && look() === before);
  const dg = c.actions.find(a => a.name === "Dagger"); dg.attackExtra = 2; dg.damage[0].expr = "1d4+MOD+2";
  const dBefore = resolveSelection(c, dg, sel).stats.max;
  migrateCharacterV11(c);
  check("v11: '1d4+MOD+2' with +2 to hit → Magic bonus +2", itemOf(c, dg).bonus === 2 && dg.damage[0].expr === "1d4+MOD" && resolveSelection(c, dg, sel).stats.max === dBefore);
  // a "+1 bonus" option made by the old item panel folds in too
  const ls = addWeaponItem(c, "Longsword"), lrow = itemOf(c, ls);
  c.options.push(makeOption({ name: "Longsword +1", applies: { mode: "item", tags: [], actionIds: [], itemId: lrow.id }, requires: "attack", defaultOn: true,
    effects: { attackBonus: 1, dice: [{ expr: "1", type: "" }] }, source: { type: "item", name: "Longsword", itemId: lrow.id } }));
  const lBefore = (() => { const s2 = { opts: new Set(c.options.filter(o => o.name === "Longsword +1").map(o => o.id)), slotLevel: null, optSlots: {}, useFree: false }; const r = resolveSelection(c, ls, s2); return `${r.attackBonus} ${r.stats.max}`; })();
  migrateCharacterV11(c);
  check("v11: a pure '+1' item option becomes the Magic bonus (same numbers, option gone)", lrow.bonus === 1 && !c.options.some(o => o.name === "Longsword +1")
    && (r => `${r.attackBonus} ${r.stats.max}`)(resolveSelection(c, ls, sel)) === lBefore);
  check("magic bonus only while equipped; not on a save mode", (lrow.equipped = false, resolveSelection(c, ls, sel).attackBonus === resolveSelection(c, ls, sel).ctx.mod + resolveSelection(c, ls, sel).ctx.pb)
    && (lrow.equipped = true, ls.modes = [{ name: "Shock", attack: "save", saveAbility: "con", damage: [{ expr: "2d6", type: "thunder" }] }], resolveSelection(c, effectiveAction(c, ls, actionModes(c, ls).length - 1), sel).stats.max === 12));
  // armor and shield +N
  const fz = Object.assign(blankCharacter("F"), { classes: [{ cls: "Fighter", subclass: "", level: 3 }] }); fz.abilities.dex = 10;
  fz.equipment.push({ id: uid(), name: "Plate Armor", qty: 1, equipped: true, bonus: 1 }, { id: uid(), name: "Shield", qty: 1, equipped: true, bonus: 1 });
  check("+1 Plate and a +1 Shield: AC 18 + 1 + 3 = 22, both in the breakdown", computeAC(fz) === 22 && statBreakdown(fz, "ac").rows.some(r => /magic \+1/.test(r.label)) && statBreakdown(fz, "ac").rows.some(r => r.label === "Shield +1" && r.value === 3));
  check("audit: an extra +1 option on a +1 item weapon is flagged", (() => { c.options.push(makeOption({ name: "Lucky +1", applies: { mode: "actions", tags: [], actionIds: [bow.id] }, requires: "attack", effects: { attackBonus: 1 }, source: { type: "custom", name: "" } }));
    return auditCharacter(c).some(x => x.area === "Items" && /Lucky \+1/.test(x.text)); })());
}

// --- attack modes and item charges (docs/plan-items.md) ---
{
  const c = seedRogue(); migrateCharacterV9(c); migrateCharacterV10(c);
  const spear = addWeaponItem(c, "Spear", { name: "Fire Spear" }), row = itemOf(c, spear);
  const names = a => actionModes(c, a).map(m => m.name).join(" | ");
  check("Spear modes from the library: one-handed, two-handed 1d8, thrown", names(spear) === "One-handed | Two-handed (1d8) | Thrown (20/60 ft)", names(spear));
  check("Dagger: melee / thrown; Longbow: no modes", names(c.actions.find(a => a.name === "Dagger")) === "Melee | Thrown (20/60 ft)" && actionModes(c, addWeaponItem(c, "Longbow")).length === 1);
  const sel = mode => ({ opts: new Set(), slotLevel: null, optSlots: {}, useFree: false, mode });
  const two = effectiveAction(c, spear, 1);
  check("two-handed: 1d8 + MOD, same id, mode in the name", two.damage[0].expr === "1d8+MOD" && two.id === spear.id && /Two-handed/.test(two.name)
    && resolveSelection(c, two, sel(1)).damage[0].terms.some(x => x.size === 8));
  check("thrown: the note says so", resolveSelection(c, effectiveAction(c, spear, 2), sel(2)).notes.some(n => /Thrown: a ranged attack/.test(n)));
  row.charges = { max: 3, reset: "dawn", regain: "2" };
  spear.modes = [{ name: "Flame Burst", attack: "save", saveAbility: "dex", saveHalf: true, dcFixed: 15, damage: [{ expr: "3d6", type: "fire" }], charges: 1 }];
  const flames = makeOption({ name: "Fire Spear: extra damage", applies: { mode: "item", tags: [], actionIds: [], itemId: row.id }, requires: "attack", defaultOn: true,
    effects: { dice: [{ expr: "1d6", type: "fire" }] }, source: { type: "item", name: "Fire Spear", itemId: row.id } });
  c.options.push(flames);
  const burst = effectiveAction(c, spear, 3), rb = resolveSelection(c, burst, sel(3));
  check("custom mode Flame Burst: DEX save DC 15, 3d6 fire, costs 1 charge; the hit-only extra damage drops out",
    rb.save && rb.save.dc === 15 && rb.damage[0].type === "fire" && rb.costs.some(x => x.kind === "charges" && x.amount === 1) && !optionApplies(flames, burst) && optionApplies(flames, spear));
  for (let k = 0; k < 3; k++) commitSelection(c, burst, sel(3), resolveSelection(c, burst, sel(3)));
  check("three bursts spend all charges; the next one warns", chargesLeft(c, row) === 0 && resolveSelection(c, burst, sel(3)).warnings.some(w => /Not enough charges/.test(w)));
  shortRest(c);
  check("dawn charges don't come back on a Short Rest", chargesLeft(c, row) === 0);
  longRest(c);
  check("…at dawn (Long Rest) they regain 2", chargesLeft(c, row) === 2);
  row.charges.reset = "short"; c.state.charges[row.id] = 3; shortRest(c);
  check("short-rest charges refill on a Short Rest", chargesLeft(c, row) === 3);
}

// --- what you need on the d20 (DC / AC) ---
{
  const n = d20Need(15, 5, 0, false);
  check("DC 15 with +5: 10+ on the d20, 55%; Advantage 80%, Disadvantage 30%", n.need === 10 && Math.abs(n.p - 0.55) < 1e-9
    && Math.abs(d20Need(15, 5, 1, false).p - 0.7975) < 1e-9 && Math.abs(d20Need(15, 5, -1, false).p - 0.3025) < 1e-9);
  check("meeting the DC is enough: DC 12 with +2 needs a 10 (total 12 succeeds)", d20Need(12, 2, 0, false).need === 10);
  check("attacks: a natural 1 misses even vs AC 5 (95%), a 20 hits AC 30 (5%); saves have no automatic results",
    d20Need(5, 7, 0, true).need === 2 && Math.abs(d20Need(5, 7, 0, true).p - 0.95) < 1e-9 && Math.abs(d20Need(30, 3, 0, true).p - 0.05) < 1e-9
    && d20Need(5, 7, 0, false).text === "any roll" && d20Need(30, 3, 0, false).p === 0);
  const c = seedRogue(); migrateCharacterV9(c); migrateCharacterV10(c);
  const blind = featureAction({ name: "Blinding Shot", kind: "weapon", attack: "save", saveAbility: "con", dcFixed: 12 });
  check("save step: 'a total of 12 or higher succeeds (meeting the DC is enough)'", resolveSelection(c, blind, { opts: new Set(), slotLevel: null, optSlots: {}, useFree: false })
    .steps.some(s => /DC 12<\/b>: a total of <b>12 or higher<\/b> succeeds \(meeting the DC is enough\)/.test(s)));
}

// --- QoL: dice roller (#21), blocked actions (#11) ---
{
  let ok = true;
  for (let k = 0; k < 200; k++) {
    const a = rollFreeform("4d6kh3"), b = rollFreeform("2d20kh1 + 5"), c = rollFreeform("3d8-2"), d = rollFreeform("d20");
    ok = ok && a.total >= 3 && a.total <= 18 && (a.detail.match(/~/g) || []).length === 2 && b.total >= 6 && b.total <= 25 && c.total >= 1 && c.total <= 22 && d.total >= 1 && d.total <= 20;
  }
  check("dice roller: 4d6kh3, 2d20kh1+5, 3d8-2, d20 within range; the dropped die marked", ok);
  check("dice roller: errors for nonsense and too many dice", !!rollFreeform("4x6").error && !!rollFreeform("1000d6").error && rollFreeform("") === null);
  const c = seedRogue(); migrateCharacterV9(c); migrateCharacterV10(c);
  const bow = c.actions.find(a => a.name === "Shortbow");
  check("actions not blocked at the start", actionBlocked(c, bow) === "");
  c.state.econ.action = true;
  check("Action used → blocked", actionBlocked(c, bow) === "Action used");
  const wz = seedWizard(); migrateCharacterV9(wz);
  const mm = wz.actions.find(a => a.kind === "spell" && a.spellLevel >= 1);
  wz.state.slotsUsed = slotsFor(wz).slice();
  check("leveled spell with no slot left → blocked; a free cast unblocks it", actionBlocked(wz, mm) === "no slot left"
    && (mm.freeCast = { uses: 1, reset: "long" }, actionBlocked(wz, mm) === ""));
}

// --- inventory sorting: where does a dragged row land? ---
{
  const rows = [0, 1, 2, 3].map(i => ({ i, top: i * 40, height: 40 }));   // mids 20, 60, 100, 140
  const others = f => rows.filter(r => r.i !== f);
  check("drag row 3 up to y=50 → lands at 1; to y=5 → at 0; row 0 down to y=105 → at 2; a small wiggle stays",
    sortDropIndex(others(3), 50, 3) === 1 && sortDropIndex(others(3), 5, 3) === 0 && sortDropIndex(others(0), 105, 0) === 2 && sortDropIndex(others(1), 62, 1) === 1);
}

// --- journal ---
{
  const s = { stats: { rest_long: 1, rest_short: 2, uses: { Shortbow: 7, Fireball: 2 }, damage: 47, heal: 12, down: 1, nat20: 3, level: ["Rogue 6"], item: ["Fire Spear"] } };
  check("session summary in words", JSON.stringify(sessionSummary(s)) === JSON.stringify(["1 long rest, 2 short rests", "used Shortbow ×7, Fireball ×2", "took 47 damage", "healed 12", "dropped to 0 HP", "3 natural 20s", "level up: Rogue 6", "new: Fire Spear"]), JSON.stringify(sessionSummary(s)));
  const ch = blankCharacter("J"), j = journalOf(ch);
  j.people.push({ id: "p1", name: "Brom", role: "innkeeper" }, { id: "p2", name: "Lady Seraphine" });
  j.quests.push({ id: "q1", title: "The Silver Key", status: "open" });
  j.places.push({ id: "l1", name: "Waterdeep" });
  const m = mentions(ch, "We met brom and LADY SERAPHINE in Waterdeep; the silver key is gone. Bromley laughed.").map(x => x.id).sort().join();
  check("mentions: whole names, any case; 'Bromley' isn't Brom", m === "l1,p1,p2,q1" && !mentions(ch, "Bromley").length, m);
  track(ch, "use", "Dagger"); logEvent(ch, "nothing");
  check("no session running: nothing is collected", !j.sessions.length);
  j.sessions.push({ id: "s1", n: 1, recap: "Brom lied.", next: "", title: "", events: [], stats: {} }); j.active = "s1";
  track(ch, "use", "Dagger"); track(ch, "use", "Dagger"); track(ch, "damage", 5); logEvent(ch, "🎲 Stealth: 17");
  check("running: counters and the Log line land in the session", j.sessions[0].stats.uses.Dagger === 2 && j.sessions[0].stats.damage === 5 && j.sessions[0].events.some(e => e.msg === "🎲 Stealth: 17"));
  check("Brom is mentioned in session 1", sessionsMentioning(ch, "Brom").map(x => x.id).join() === "s1");
}

// --- journal at the table: lists, quick add, formatting, people filters and groups (#57 / #59 / #60 / #61 / #68) ---
{
  const ap = (v, r) => r ? v.slice(0, r.from) + r.text + v.slice(r.to) : null;
  let v = "Met:\n- Brom";
  check("Enter on a bullet: the next bullet", ap(v, bulletEnter(v, v.length, v.length)) === "Met:\n- Brom\n- ");
  v = "Met:\n- Brom\n- ";
  check("Enter on an empty bullet: the marker goes, the list ends", ap(v, bulletEnter(v, v.length, v.length)) === "Met:\n- Brom\n");
  v = "  * Brom lied";
  check("indent and marker kept (also * and •); Enter mid-line splits the bullet", ap(v, bulletEnter(v, 8, 8)) === "  * Brom\n  *  lied" && ap("• a", bulletEnter("• a", 3, 3)) === "• a\n• ");
  check("plain Enter: no bullet, a selection, the cursor in the marker, '-5 HP'",
    bulletEnter("Brom", 4, 4) === null && bulletEnter("- Brom", 2, 4) === null && bulletEnter("- Brom", 1, 1) === null && bulletEnter("-5 HP", 5, 5) === null);
  check("• Bullet button: a new bullet below the line, an empty line becomes one",
    ap("Brom lied", bulletInsert("Brom lied", 4)) === "Brom lied\n- " && ap("a\n\nb", bulletInsert("a\n\nb", 2)) === "a\n- \nb" && ap("", bulletInsert("", 0)) === "- ");
  check("quick add parse: 'Name: who', ' – ', no text, '10:30' stays whole",
    JSON.stringify(quickAddParse("Romit: innkeeper, owes us")) === '{"name":"Romit","notes":"innkeeper, owes us"}' &&
    JSON.stringify(quickAddParse("Jean-Luc – a knight")) === '{"name":"Jean-Luc","notes":"a knight"}' &&
    quickAddParse("  Waterdeep  ").name === "Waterdeep" && quickAddParse("Meet at 10:30").name === "Meet at 10:30");

  const ch = blankCharacter("Q"), j = journalOf(ch);
  check("quick add without a session: added, nothing noted", quickAdd(ch, "people", "Brom: smith").created && !j.sessions.length);
  j.sessions.push({ id: "s1", n: 1, title: "", recap: "", next: "", events: [], stats: {} }); j.active = "s1";
  const a = quickAdd(ch, "people", "Romit: innkeeper"), b = quickAdd(ch, "people", "romit: owes us 10 gp");
  check("quick add: a person with the first notes line; the same name again adds a line, no double",
    a.created && !b.created && j.people.filter(p => p.name === "Romit").length === 1 && a.x.notes === "innkeeper\nowes us 10 gp" && a.x.status === "alive", JSON.stringify(a.x));
  const pl = quickAdd(ch, "places", "Yawning Portal: tavern"), qu = quickAdd(ch, "quests", "Find the ring"), gp = quickAdd(ch, "people", "Mara", { group: "harpers" });
  check("quick add: place, quest, the session notes them, its timeline says so, a group joins",
    pl.x.notes === "tavern" && qu.x.title === "Find the ring" && qu.x.status === "open" && j.sessions[0].noted.join() === [a.x.id, pl.x.id, qu.x.id, gp.x.id].join() &&
    j.sessions[0].events.some(e => /👤 New: Romit — innkeeper/.test(e.msg)) && gp.x.group === "harpers" && !quickAdd(ch, "people", "   ") && /notes/.test(b.msg));
  check("noted entries list the session ('In:'); places too", sessionsNoting(ch, a.x, a.x.name).map(s => s.id).join() === "s1" && sessionsAtPlace(ch, pl.x).map(s => s.id).join() === "s1"
    && !sessionsNoting(ch, j.people.find(p => p.name === "Brom"), "Brom").length);

  const links = journalLinks(j);
  const h = richText("We met **Romit** at the Yawning  Portal.\n- <b>loot</b> & gold\n- Find the ring\n\n### Next\nRomit's debt. Romitos isn't him.", links);
  check("formatting: paragraphs, bullets, heading, bold; escaped first",
    /^<p>We met <b>/.test(h) && /<ul><li>&lt;b&gt;loot&lt;\/b&gt; &amp; gold<\/li><li>/.test(h) && /<h4>Next<\/h4>/.test(h) && !/<b>loot/.test(h), h);
  check("formatting: names become links (bold too, any spacing); whole words as mentions() finds them",
    (h.match(/jGo\('people','[^']+'\)">Romit</g) || []).length === 1 && /jGo\('places','[^']+'\)">Yawning  Portal</.test(h) && /jGo\('quests'/.test(h) && /<p>Romit&#39;s debt\. Romitos isn&#39;t him\.<\/p>/.test(h), h);
  check("formatting: one line break stays, no text → nothing, no links → plain", richText("a\nb") === "<p>a<br>b</p>" && richText("") === "" && richText("**x**", []) === "<p><b>x</b></p>");
  check("mentions still find names in formatted text", mentions(ch, "- **Romit** lied\n### Yawning Portal").length === 2);

  // open threads (#55) and the write-up with Claude (#62)
  {
    const ch = blankCharacter("Sylas Vane"), j = journalOf(ch), th = re => j.threads.find(t => re.test(t.text));
    check("threads: added, the same text again is the same one, empty = none; no session → nothing noted",
      addThread(ch, "Who sent the letter?").created && !addThread(ch, " who sent  the letter? ").created && j.threads.length === 1 && !addThread(ch, "  ") && !j.threads[0].sessionId);
    j.sessions.push({ id: "s1", n: 1, title: "", date: "2026-12-30", recap: "", next: "", events: [], stats: {} }); j.active = "s1";
    const t2 = addThread(ch, "Why is the bridge guarded?").x;
    solveThread(ch, th(/letter/).id, true, "Brom did");
    check("threads in a session: from it, solved with an answer, counted, in the timeline",
      t2.sessionId === "s1" && th(/letter/).answer === "Brom did" && th(/letter/).solvedIn === "s1" && sessionSummary(j.sessions[0]).includes("1 new thread, 1 thread solved")
      && j.sessions[0].events.some(e => e.msg === "❓ New thread: Why is the bridge guarded?") && j.sessions[0].events.some(e => e.msg === "✓ Solved: Who sent the letter? — Brom did"));
    solveThread(ch, th(/letter/).id, false);
    check("unticking reopens it, the answer stays", !th(/letter/).done && !th(/letter/).solvedIn && th(/letter/).answer === "Brom did");
    check("quick add: the Thread kind", quickAdd(ch, "threads", "Who is the masked man?").created && j.threads[0].text === "Who is the masked man?" && /already/.test(quickAdd(ch, "threads", "who is the masked man?").msg));

    j.people.push({ id: "p1", name: "Brom", role: "smith", status: "alive", notes: "Owes us.", group: "Harpers" });
    j.places.push({ id: "pl1", name: "Waterdeep", notes: "", parentId: null });
    j.quests.push({ id: "q1", title: "Find the ring", status: "open", giver: "", notes: "" });
    ch.equipment.push({ id: "e1", name: "Rope", qty: 1 }, { id: "e2", name: "Potion of Healing", qty: 2 });
    const s = j.sessions[0]; s.recap = "Brom hat uns verraten. Wir trafen Romit im Yawning Portal."; j.overview = "We're in Waterdeep.";
    const pr = buildWriteupPrompt(ch, "s1");
    check("prompt: the session's notes, the known lists, the inventory, the overview, the schema and rules",
      /Brom hat uns verraten/.test(pr) && /- Brom \(alive, Harpers, smith\) — Owes us\./.test(pr) && /\n- Waterdeep\n/.test(pr) && /- Find the ring \(open\)/.test(pr) && /- Why is the bridge guarded\?/.test(pr)
      && /- Potion of Healing ×2/.test(pr) && /"threadsSolved"/.test(pr) && /We're in Waterdeep\./.test(pr) && /"you" is Sylas Vane/.test(pr) && /JSON only/.test(pr) && !/Previous chapter/.test(pr));
    const ans = "Sure! Here it is:\n```json\n" + JSON.stringify({
      chapter: { title: "Session 1: Betrayal at the Bridge", body: "Brom betrayed you.\n\nYou met **Romit** at the Yawning Portal." },
      people: [{ name: "Romit", notes: "Innkeeper of the Yawning Portal.", status: "alive", group: "harpers", role: "innkeeper" }, { name: "brom", notes: "Sold you out at the bridge.", status: "dead" }, { name: "Sylas" }],
      places: [{ name: "Yawning Portal", notes: "A tavern.", in: "Waterdeep" }],
      quests: [{ title: "Stop the cult", notes: "", giver: "Romit" }],
      updates: [{ kind: "quest", name: "Find the ring", add: "", status: "done" }, { kind: "person", name: "Nobody", add: "x" }, { kind: "place", name: "Waterdeep", add: "The guard is bribed." }, { kind: "person", name: "Brom", status: "done" }],
      threadsNew: ["Who pays Brom?", "why is the bridge guarded?"],
      threadsSolved: [{ old: "Why is the bridge guarded? (Session 1)", answer: "The cult watches it." }, { old: "Who stole the moon?", answer: "?" }],
      itemsGained: [{ name: "Potions of Healing", qty: 2, note: "From Romit" }, { name: "Dagger", qty: 1 }, { name: "Silver Key", qty: 1, note: "Opens the crypt" }],
      itemsGone: [{ name: "rope", reason: "lost" }, { name: "Lantern", reason: "used" }],
      overview: "The cult watches the bridge.", junk: 42 }, null, 1).replace(/\n}$/, ",\n}") + "\n```\nLet me know!";
    const pa = parseWriteupAnswer(ans);
    check("answer: code fence, text around it and a trailing comma forgiven; unknown fields dropped",
      pa.ok && pa.data.people.length === 3 && pa.data.updates.length === 4 && !("junk" in pa.data) && pa.data.itemsGained[0].qty === 2 && pa.data.updates[0].kind === "quests", pa.error);
    check("answer errors: empty, no JSON, broken JSON, nothing in it",
      /first/.test(parseWriteupAnswer("  ").error) && /no JSON/.test(parseWriteupAnswer("Sorry, I can't.").error) && /isn't complete JSON/.test(parseWriteupAnswer('{"chapter": {"title": "x"}, "people": [ }').error)
      && /nothing in it/.test(parseWriteupAnswer('{"people": [], "overview": ""}').error) && !parseWriteupAnswer("[1, 2]").ok);
    const plan = planWriteup(ch, "s1", pa.data), L = plan.changes.map(c => c.label);
    check("plan: the chapter (no 'Session 1:', it'll be the session title too); a new person in the group's spelling; a known 'new' person → its fact and status",
      /^Chapter “Betrayal at the Bridge” · \d+ words \(also the session's title\)$/.test(L[0]) && L.includes("New person: Romit (alive, Harpers)") && L.includes("Brom: + Sold you out at the bridge.") && L.includes("Brom: status → dead"), L.join(" | "));
    check("plan: your own character left out; a place inside a known one; a quest; updates (quest done, place fact); unknown names and statuses left out",
      !L.some(l => /Sylas/.test(l)) && plan.skipped.some(x => /your character/.test(x)) && L.includes("New place: Yawning Portal (in Waterdeep)") && L.includes("New quest: Stop the cult (from Romit)")
      && L.includes("Find the ring: status → done") && L.includes("Waterdeep: + The guard is bribed.") && plan.skipped.some(x => /Nobody: not in the journal/.test(x)) && plan.skipped.some(x => /unknown status “done”/.test(x)), plan.skipped.join(" | "));
    check("plan: threads (a known one isn't new again, solved by its text without '(Session 1)', unknown left out), items (merge, weapon, new; gone matched, unknown left out), overview",
      L.includes("New thread: Who pays Brom?") && !L.some(l => /New thread: why is the bridge/i.test(l)) && L.includes("Thread solved: Why is the bridge guarded?") && plan.skipped.some(x => /moon/.test(x))
      && L.includes("Inventory: + 2 Potions of Healing (you have 2)") && L.includes("Inventory: + Dagger") && L.includes("Inventory: + Silver Key") && L.includes("Inventory: Rope → Gone (lost)")
      && plan.skipped.some(x => /Lantern: not in the inventory/.test(x)) && L.includes("“Where things stand” rewritten"), L.join(" | "));
    const np = plan.changes.find(c => c.type === "newPerson");
    check("plan: a change's checklist section isn't the person's group", np.section === "People" && np.group === "Harpers" && plan.changes.every(c => ["Chapter", "People", "Places", "Quests", "Threads", "Inventory", "Where things stand"].includes(c.section)));
    plan.changes.find(c => c.label === "Brom: status → dead").on = false;
    const done = applyWriteup(ch, "s1", plan.changes), romit = j.people.find(p => p.name === "Romit"), yp = j.places.find(p => p.name === "Yawning Portal"), brom = j.people.find(p => p.id === "p1");
    check("apply: only the ticked ones; the chapter on the session (its title too), the recap kept",
      done.length === plan.changes.length - 1 && s.chapter.startsWith("Brom betrayed you.") && s.chapterTitle === "Betrayal at the Bridge" && s.title === "Betrayal at the Bridge" && /verraten/.test(s.recap));
    check("apply: people (group spelling, noted in the session), Brom alive with the new fact, the place inside Waterdeep, quest done, threads",
      romit && romit.group === "Harpers" && romit.role === "innkeeper" && s.noted.includes(romit.id) && brom.status === "alive" && /Owes us\.\nSold you out/.test(brom.notes)
      && yp.parentId === "pl1" && j.quests.find(q => q.id === "q1").status === "done" && j.quests.some(q => q.title === "Stop the cult" && q.giver === "Romit")
      && th(/bridge/).done && th(/bridge/).answer === "The cult watches it." && th(/bridge/).solvedIn === "s1" && j.threads.some(t => t.text === "Who pays Brom?" && t.sessionId === "s1"));
    const eq = n => ch.equipment.filter(e => !e.gone && itemNameKey(e.name) === itemNameKey(n));
    check("apply: potions merged (4) with the note, a dagger with its attack, a key with its note, the rope gone (lost); the overview and its date",
      eq("Potion of Healing").length === 1 && eq("Potion of Healing")[0].qty === 4 && /From Romit/.test(eq("Potion of Healing")[0].notes) && ch.actions.some(a => a.name === "Dagger" && a.source.itemId === eq("Dagger")[0].id)
      && eq("Silver Key")[0].notes === "Opens the crypt" && ch.equipment.find(e => e.id === "e1").gone === "lost" && j.overview === "The cult watches the bridge." && j.overviewAt > 0);
    j.sessions.push({ id: "s2", n: 2, title: "", recap: "More.", next: "", events: [], stats: {} });
    check("the next session's prompt carries this chapter for style", /Previous chapter \(Session 1: Betrayal at the Bridge\)/.test(buildWriteupPrompt(ch, "s2")) && /Brom betrayed you\./.test(buildWriteupPrompt(ch, "s2")));
    check("the chapter counts for 'In:' (Romit is in it)", sessionsMentioning(ch, "Romit").some(x => x.id === "s1"));
  }
  const P = [{ name: "A", status: "dead", group: "Harpers" }, { name: "B", group: " harpers " }, { name: "C", status: "missing", group: "Zhentarim" }, { name: "D", status: "weird" }, { name: "E" }];
  check("status counts: unset / unknown values count as alive", JSON.stringify(statusCounts(P)) === '{"all":5,"alive":3,"dead":1,"missing":1,"unknown":0}');
  check("groups: case and spaces ignored, first spelling, by name", JSON.stringify(peopleGroups(P)) === '[{"key":"harpers","name":"Harpers","n":2},{"key":"zhentarim","name":"Zhentarim","n":1}]');
  check("a typed group takes the spelling in use; new names stay; empty = none",
    canonGroup(P, "HARPERS ") === "Harpers" && canonGroup(P, "Lords' Alliance") === "Lords' Alliance" && canonGroup(P, "  ") === "" && canonGroup([P[0]], "harpers", P[0]) === "harpers");
  check("filters: status and group together, No group",
    P.filter(p => personPasses(p, { status: "alive", group: "harpers" })).map(p => p.name).join() === "B" &&
    P.filter(p => personPasses(p, { status: "all", group: NOGROUP })).map(p => p.name).join() === "D,E" && P.filter(p => personPasses(p, {})).length === 5);
  check("sections: groups by name, No group last, people by name", peopleSections(P).map(s => s.name + ":" + s.list.map(p => p.name).join("")).join(" ") === "Harpers:AB Zhentarim:C No group:DE");
}

// --- temporary effects (roadmap #41) ---
{
  const w = seedWizard(); migrateCharacterV9(w);
  const use = (name, patch) => {
    let a = w.actions.find(x => x.name === name);
    if (!a) { a = spellFromLibrary(name, w); w.actions.push(a); }
    const sel = Object.assign({ opts: new Set(), slotLevel: a.spellLevel || null, optSlots: {}, useFree: false, applyEffect: true }, patch || {});
    commitSelection(w, a, sel, resolveSelection(w, a, sel));
    return a;
  };
  const speed0 = computeStat(w, "speed").total, ac0 = computeStat(w, "ac").total;
  use("Longstrider");
  check("Longstrider on me: Speed +10, named in the breakdown", computeStat(w, "speed").total === speed0 + 10 && statBreakdown(w, "speed").rows.some(r => r.label === "Longstrider" && r.value === 10));
  use("Longstrider");
  check("re-cast replaces, doesn't stack", activeEffects(w).filter(e => e.name === "Longstrider").length === 1 && computeStat(w, "speed").total === speed0 + 10);
  w.state.effects = [];
  use("Longstrider", { applyEffect: false });
  check("cast on someone else: no effect on me", computeStat(w, "speed").total === speed0);
  use("Shield");
  check("Shield: +5 AC until New turn", computeStat(w, "ac").total === ac0 + 5);
  newTurn(w);
  check("…gone after New turn", computeStat(w, "ac").total === ac0);
  const mira = seedCleric(); migrateCharacterV9(mira);
  const useM = name => { const a = spellFromLibrary(name, mira); mira.actions.push(a); const sel = { opts: new Set(), slotLevel: a.spellLevel, optSlots: {}, useFree: false, applyEffect: true }; commitSelection(mira, a, sel, resolveSelection(mira, a, sel)); };
  const mAc = computeStat(mira, "ac").total;
  useM("Shield of Faith");
  check("Shield of Faith (Concentration): +2 AC", computeStat(mira, "ac").total === mAc + 2 && activeEffects(mira)[0].conc === "Concentration: Shield of Faith");
  useM("Bless");
  check("Bless takes over Concentration → Shield of Faith ends, Bless note shows", computeStat(mira, "ac").total === mAc && activeEffects(mira).map(e => e.name).join() === "Bless");
  mira.state.flags = [];
  check("Concentration gone → Bless gone", activeEffects(mira).length === 0);
  const old = spellFromLibrary("Mage Armor", w); delete old.effect; w.actions.push(old);
  check("old spell action without an effect field: library effect used", actionEffect(old) && actionEffect(old).modifiers[0].op === "base");
  use("Mage Armor");
  check("Mage Armor via effect: base 13 + DEX", computeStat(w, "ac").total === 13 + mod(w.abilities.dex), computeStat(w, "ac").total);
  use("Bless");
  check("Bless: +1d4 die on saves (not summed) and on the to-hit step", computeStat(w, "save.wis").dice.some(x => x.label === "Bless" && x.expr === "1d4")
    && computeStat(w, "save.wis").total === saveMod(w, "wis") && statBreakdown(w, "save.wis").rows.some(r => r.label === "Bless" && /\+1d4/.test(r.note)));
  const fb = w.actions.find(a => a.attack === "attack") || spellFromLibrary("Fire Bolt", w);
  check("Bless on the attack step: '1d20 +N + 1d4 (Bless)'", resolveSelection(w, fb, { opts: new Set(), slotLevel: null, optSlots: {}, useFree: false }).steps.some(s => /1d20 [+-]\d+ \+ 1d4<\/b> <span class="muted">\(Bless\)/.test(s)));
  addEffect(w, { name: "Aid (5)", modifiers: [], hpMax: 5 }); w.state.hp = w.maxHp + 5;
  check("Aid: Hit Point maximum +5", hpMax(w) === w.maxHp + 5);
  w.state.effects = w.state.effects.filter(e => e.name !== "Aid (5)"); clampHp(w);
  check("Aid ends: HP back to the normal maximum", w.state.hp === w.maxHp && hpMax(w) === w.maxHp);
  longRest(w);
  check("Long Rest ends every effect", activeEffects(w).length === 0 && computeStat(w, "ac").total === ac0);
  const off = w.actions.find(x => x.name === "Longstrider"); off.effect = null;
  use("Longstrider");
  check("effect: null switches it off", computeStat(w, "speed").total === speed0);
}

// --- conditions (PHB appendix C) ---
{
  const ch = seedRogue();
  const bow = ch.actions.find(a => a.name === "Shortbow");
  const noSel = { opts: new Set(), slotLevel: null, optSlots: {} };
  const base = { pp: passivePerception(ch), speed: computeStat(ch, "speed").total };
  ch.state.conditions = ["Poisoned"];
  let r = resolveSelection(ch, bow, noSel);
  check("Poisoned: Disadvantage on attacks, with the source named", r.advState === -1 && r.notes.some(n => n.includes("Disadvantage from Poisoned")), r.notes);
  check("Poisoned: Disadvantage on checks (Stealth DIS, passive −5)", skillEffects(ch, "Stealth").roll === -1 && passivePerception(ch) === base.pp - 5);
  check("Poisoned: saves untouched", computeStat(ch, "save.dex").roll === 0);
  ch.state.conditions = ["Poisoned", "Invisible"];
  check("Invisible + Poisoned cancel on attacks", resolveSelection(ch, bow, noSel).advState === 0);
  ch.state.conditions = ["Restrained"];
  check("Restrained: Speed 0, DEX saves DIS", computeStat(ch, "speed").total === 0 && computeStat(ch, "save.dex").roll === -1);
  ch.state.conditions = ["Paralyzed"];
  check("Paralyzed implies Incapacitated", hasCondition(ch, "Incapacitated") && activeConditions(ch).find(c => c.name === "Incapacitated").via === "Paralyzed");
  check("Paralyzed: STR/DEX saves auto-fail, CON doesn't", computeStat(ch, "save.str").fail && computeStat(ch, "save.dex").fail && !computeStat(ch, "save.con").fail);
  check("Incapacitated: Initiative DIS + warning on actions", computeStat(ch, "init").roll === -1 &&
    resolveSelection(ch, bow, noSel).warnings.some(w => /Incapacitated \(Paralyzed\)/.test(w)));
  ch.state.conditions = ["Unconscious"];
  check("Unconscious implies Incapacitated + Prone", hasCondition(ch, "Incapacitated") && hasCondition(ch, "Prone"));
  ch.state.conditions = ["Grappled"];
  check("Grappled: Speed 0 and a note on attacks", computeStat(ch, "speed").total === 0 && resolveSelection(ch, bow, noSel).notes.some(n => /Grappled/.test(n)));
  ch.state.conditions = [];
  check("no conditions: back to normal", computeStat(ch, "speed").total === base.speed && passivePerception(ch) === base.pp);
}

// --- free casts (Elven Lineage, Magic Initiate, Favored Enemy) ---
{
  const ch = seedRogue();                                   // no spell slots at all
  const ls = spellFromLibrary("Longstrider", ch); ls.freeCast = { uses: 1, reset: "long" }; ch.actions.push(ls);
  const free = { opts: new Set(), slotLevel: 1, optSlots: {}, useFree: true };
  let r = resolveSelection(ch, ls, free);
  check("free cast: no slot cost, no slot warning", r.costs.some(c => c.kind === "free") && !r.costs.some(c => c.kind === "slot") && !r.warnings.length, r.warnings);
  commitSelection(ch, ls, free, r);
  check("free cast: spent (0 left)", freeCastLeft(ch, ls) === 0);
  r = resolveSelection(ch, ls, free);
  check("free cast used up → warning", r.warnings.some(w => /No free cast/.test(w)));
  const slot = resolveSelection(ch, ls, { opts: new Set(), slotLevel: 1, optSlots: {}, useFree: false });
  check("choosing a slot instead → slot cost (and no slot left for a Rogue)", slot.costs.some(c => c.kind === "slot") && slot.warnings.some(w => /slot/.test(w)));
  shortRest(ch);
  check("short rest doesn't restore a long-rest free cast", freeCastLeft(ch, ls) === 0);
  longRest(ch);
  check("long rest restores it", freeCastLeft(ch, ls) === 1);
  ls.freeCast = { uses: "PB", reset: "short" };
  check("uses as an expression (PB = 3)", freeCastMax(ch, ls) === 3);
  ch.classes.push({ cls: "Ranger", subclass: "", level: 5 });
  const hm = spellFromLibrary("Hunter's Mark", ch); hm.freeCast = { uses: "ceil(RANGER/4)+1", reset: "long" };
  check("Favored Enemy scaling: Ranger 5 → 3 free casts", freeCastMax(ch, hm) === 3);
}

// --- Exhaustion (condition, PHB p. 366) ---
{
  const ch = seedRogue();
  const bow = ch.actions.find(a => a.name === "Shortbow");
  const noSel = { opts: new Set(), slotLevel: null, optSlots: {} };
  const before = { stealth: skillMod(ch, "Stealth"), dex: saveMod(ch, "dex"), init: computeStat(ch, "init").total,
    pp: passivePerception(ch), hit: resolveSelection(ch, bow, noSel).attackBonus };
  ch.state.exhaustion = 2;
  check("exhaustion 2: checks/skills −4", skillMod(ch, "Stealth") === before.stealth - 4);
  check("exhaustion 2: saves −4", saveMod(ch, "dex") === before.dex - 4);
  check("exhaustion 2: initiative −4", computeStat(ch, "init").total === before.init - 4);
  check("exhaustion 2: speed −10", computeStat(ch, "speed").total === ch.speed - 10);
  check("exhaustion 2: passive Perception unchanged (not a d20 Test)", passivePerception(ch) === before.pp);
  const r = resolveSelection(ch, bow, noSel);
  check("exhaustion 2: attack roll −4, with a note", r.attackBonus === before.hit - 4 && r.notes.some(n => n.includes("Exhaustion 2")), r.notes);
  check("exhaustion 2: death saves −4", computeStat(ch, "save.death").total === -4);
  ch.state.exhaustion = 9;
  check("exhaustion clamps at 6; speed never below 0", exhaustionLevel(ch) === 6 && computeStat(ch, "speed").total === 0);
  ch.state.exhaustion = 2; longRest(ch);
  check("long rest removes one level", ch.state.exhaustion === 1);
  ch.state.exhaustion = 6; longRest(ch);
  check("long rest doesn't undo death (level 6 stays)", ch.state.exhaustion === 6);
}

// --- generic modifiers (v7, docs/plan-effects.md) ---
{
  const ch = seedRogue();          // DEX 18, CHA 8, WIS 13, Stealth expertise
  const opt = (name, ...modifiers) => makeOption({ name, applies: { mode: "none", tags: [], actionIds: [] }, modifiers });
  const base = { stealth: skillMod(ch, "Stealth"), init: computeStat(ch, "init").total, wisSave: saveMod(ch, "wis"), speed: computeStat(ch, "speed").total };
  ch.options.push(opt("Two adds", { target: "skill.Stealth", op: "add", value: 1 }, { target: "skill.Stealth", op: "add", value: 2 }));
  check("mods: adds stack", skillMod(ch, "Stealth") === base.stealth + 3);
  ch.options.push(opt("DEX checks", { target: "check.dex", op: "add", value: 1 }, { target: "check.dex", op: "advantage" }));
  check("mods: check.dex reaches Stealth (+1, ADV)", skillMod(ch, "Stealth") === base.stealth + 4 && skillEffects(ch, "Stealth").roll === 1);
  check("mods: check.dex reaches Initiative (a DEX check)", computeStat(ch, "init").total === base.init + 1 && computeStat(ch, "init").roll === 1);
  ch.options.push(opt("Clumsy", { target: "d20.all", op: "disadvantage" }));
  check("mods: ADV + DIS cancel", skillEffects(ch, "Stealth").roll === 0);
  ch.options.push(opt("Aura", { target: "save.all", op: "add", value: "max(1,CHA)" }));
  check("mods: flat expression max(1,CHA) with CHA −1 → +1", saveMod(ch, "wis") === base.wisSave + 1, saveMod(ch, "wis"));
  check("mods: save total keeps its parts", computeStat(ch, "save.wis").parts.some(p => p.label === "Aura" && p.value === 1));
  ch.options.push(opt("Exhaustion-ish", { target: "speed", op: "add", value: -5 }));
  check("mods: speed add", computeStat(ch, "speed").total === base.speed - 5);
  ch.options.push(opt("Grappled", { target: "speed", op: "set", value: 0 }));
  check("mods: set beats add", computeStat(ch, "speed").total === 0);
  check("mods: PB symbol", modValue(ch, "PB") === 3 && modValue(ch, "1d6") === 0);

  const legacy = { name: "Old", options: [ { name: "Old cloak", effects: { acBonus: 1, saveBonus: 2,
    skills: [{ skill: "Stealth", roll: "adv", bonus: 1 }, { skill: "Athletics", roll: "dis", bonus: 0 }] } } ] };
  migrateCharacterV7(legacy);
  const once = JSON.stringify(legacy);
  migrateCharacterV7(legacy);
  check("v7 migration: converts all three old fields", legacy.options[0].modifiers.length === 5 && !("acBonus" in legacy.options[0].effects) && !("skills" in legacy.options[0].effects), JSON.stringify(legacy.options[0]));
  check("v7 migration: idempotent", JSON.stringify(legacy) === once);
}

const plus1 = makeOption(JSON.parse(JSON.stringify(ITEM_TEMPLATES[0].o)));
plus1.applies.actionIds.push(ibow.id);
itemRogue.options.push(plus1);
check("+1 weapon applies to its bow only", optionApplies(plus1, ibow) && !optionApplies(plus1, itemRogue.actions.find(a => a.name === "Shortsword")));
const rPlus = resolveSelection(itemRogue, ibow, { opts: new Set([plus1.id]), slotLevel: null, optSlots: {} });
check("+1 weapon: +8 to hit, 1d6+5", rPlus.attackBonus === 8 && rPlus.stats.min === 6 && rPlus.stats.max === 11 && rPlus.damage.length === 1, JSON.stringify(rPlus.stats));
const flame = makeOption(JSON.parse(JSON.stringify(ITEM_TEMPLATES[3].o)));
itemRogue.options.push(flame);
const rFlame2 = resolveSelection(itemRogue, ibow, { opts: new Set([flame.id]), slotLevel: null, optSlots: {} });
check("extra-damage weapon adds a fire group", rFlame2.damage.some(g => g.type === "fire") && rFlame2.stats.max === 16, JSON.stringify(rFlame2.stats));


// --- multiclassing (2024 PHB ch. 2) ---
{
const mc = (classes, extra) => Object.assign(blankCharacter("MC"), { classes }, extra || {});
check("single-class slots unchanged (Wizard 5)", JSON.stringify(slotsFor(mc([{ cls: "Wizard", subclass: "", level: 5 }]))) === "[4,3,2]");
check("Rogue 5 has no slots", slotsFor(mc([{ cls: "Rogue", subclass: "Assassin", level: 5 }])).length === 0);
const rr = mc([{ cls: "Rogue", subclass: "Assassin", level: 5 }, { cls: "Ranger", subclass: "", level: 1 }]);
check("Rogue 5 / Ranger 1 = a level-1 Ranger's slots [2]", JSON.stringify(slotsFor(rr)) === "[2]", JSON.stringify(slotsFor(rr)));
const at = mc([{ cls: "Rogue", subclass: "Arcane Trickster", level: 5 }, { cls: "Ranger", subclass: "", level: 1 }]);
check("Arcane Trickster 5 / Ranger 1 = caster level 2 → [3]", multiclassCasterLevel(at) === 2 && JSON.stringify(slotsFor(at)) === "[3]", JSON.stringify(slotsFor(at)));
const pr = mc([{ cls: "Paladin", subclass: "", level: 3 }, { cls: "Ranger", subclass: "", level: 2 }]);
check("Paladin 3 / Ranger 2: halves round UP → caster level 3 → [4,2]", JSON.stringify(slotsFor(pr)) === "[4,2]", JSON.stringify(slotsFor(pr)));
const rs = mc([{ cls: "Ranger", subclass: "", level: 4 }, { cls: "Sorcerer", subclass: "", level: 3 }]);
check("PHB example Ranger 4 / Sorcerer 3 → [4,3,2]", JSON.stringify(slotsFor(rs)) === "[4,3,2]", JSON.stringify(slotsFor(rs)));
const wl = mc([{ cls: "Warlock", subclass: "", level: 3 }, { cls: "Rogue", subclass: "", level: 4 }]);
check("Pact Magic follows Warlock level, not total", pactFor(wl).n === 2 && pactFor(wl).lvl === 2 && slotsFor(wl).length === 0);
check("manual caster type still uses total level", JSON.stringify(slotsFor(mc([{ cls: "Rogue", subclass: "", level: 5 }], { casterType: "half" }))) === "[4,2]");

// class-level symbols: Sneak Attack counts Rogue levels only
const rr6 = mc([{ cls: "Rogue", subclass: "", level: 6 }, { cls: "Ranger", subclass: "", level: 1 }]);
const c6 = contextOf(rr6, null);
check("ROGUE symbol = rogue level", resolveSymbol("ROGUE", c6) === 6 && resolveSymbol("RANGER", c6) === 1 && resolveSymbol("WIZARD", c6) === 0);
check("Rogue 6 / Ranger 1: Sneak Attack 3d6, not 4d6", parseDice("ceil(ROGUE/2)d6", c6).terms[0].count === 3);
check("L stays total level", resolveSymbol("L", c6) === 7);
check("{ROGUE} note token", noteTokens("+{ROGUE} dmg, L{L}", c6) === "+6 dmg, L7");
check("seed Sneak Attack uses ROGUE", seedRogue().options.find(o => o.name === "Sneak Attack").effects.dice[0].expr === "ceil(ROGUE/2)d6");

// migration v5: old saved data
const old = seedRogue();
old.options.find(o => o.name === "Sneak Attack").effects.dice[0].expr = "ceil(L/2)d6";
const assn = old.options.find(o => o.name.startsWith("Assassinate"));
assn.effects.dice[0].expr = "L"; assn.effects.note = "Extra {L} damage";
const custom = makeOption({ name: "My homebrew", effects: { dice: [{ expr: "Ld4", type: "" }] } });
old.options.push(custom);
old.state.hitDiceUsed = 2; delete old.state.hdUsed;
migrateCharacterV5(old);
check("v5: Sneak Attack L → ROGUE", old.options.find(o => o.name === "Sneak Attack").effects.dice[0].expr === "ceil(ROGUE/2)d6");
check("v5: Assassinate L → ROGUE (expr + note)", assn.effects.dice[0].expr === "ROGUE" && assn.effects.note === "Extra {ROGUE} damage");
check("v5: non-class options untouched", custom.effects.dice[0].expr === "Ld4");
check("v5: hitDiceUsed → hdUsed", old.state.hdUsed.d8 === 2 && old.state.hitDiceUsed === undefined);
migrateCharacterV5(old);
check("v5: idempotent", old.options.find(o => o.name === "Sneak Attack").effects.dice[0].expr === "ceil(ROGUE/2)d6" && old.state.hdUsed.d8 === 2);
const lohCh = mc([{ cls: "Paladin", subclass: "", level: 3 }]);
lohCh.actions.push(featureAction({ name: "Lay On Hands (1)", procedure: "Pool {L} × 5", damage: [{ expr: "Ld6", type: "healing" }] }));
migrateCharacterV5(lohCh);
check("v5: Ld6 count rewritten too", lohCh.actions[0].damage[0].expr === "PALADINd6" && lohCh.actions[0].procedure === "Pool {PALADIN} × 5");
check("PALADINd6 parses", parseDice("PALADINd6", contextOf(lohCh, null)).terms[0].count === 3);

// Hit Dice pools + 2024 Long Rest
check("single class: one pool from ch.hitDie", JSON.stringify(hitDicePools(seedRogue()).map(p => p.die + p.max)) === '["d85"]');
const pools = hitDicePools(rr6);
check("Rogue 6 / Ranger 1: 6d8 + 1d10", pools.length === 2 && pools[0].die === "d8" && pools[0].max === 6 && pools[1].die === "d10" && pools[1].max === 1, JSON.stringify(pools));
rr6.state.hdUsed = { d8: 4, d10: 1 };
longRest(rr6);
check("Long Rest restores ALL Hit Dice (2024)", hitDicePools(rr6).every(p => p.used === 0));

// prerequisites
const fin = mc([{ cls: "Rogue", subclass: "", level: 5 }], { abilities: { str: 10, dex: 18, con: 14, int: 12, wis: 12, cha: 8 } });
const pre = multiclassPrereqs(fin, [{ cls: "Rogue" }, { cls: "Ranger" }]);
check("Ranger needs WIS 13: WIS 12 fails, DEX ok", pre.filter(p => !p.ok).map(p => p.abilities.join()).join() === "wis", JSON.stringify(pre));
check("Fighter: STR or DEX", multiclassPrereqs(fin, [{ cls: "Fighter" }])[0].ok === true);

// per-class spellcasting ability (only with 2+ casting classes)
const cw = mc([{ cls: "Cleric", subclass: "", level: 3 }, { cls: "Wizard", subclass: "", level: 2 }], { spellAbility: "wis", abilities: { str: 10, dex: 10, con: 10, int: 16, wis: 14, cha: 10 } });
const mm = spellFromLibrary("Magic Missile", cw), gb = spellFromLibrary("Guiding Bolt", cw);
check("library spell gets its class", mm.spellClass === "Wizard" && gb.spellClass === "Cleric");
check("Wizard spell uses INT, Cleric spell WIS", contextOf(cw, mm).spellMod === 3 && contextOf(cw, gb).spellMod === 2);
const solo = mc([{ cls: "Wizard", subclass: "", level: 2 }], { spellAbility: "cha" });
check("single caster keeps the editable ability", contextOf(solo, spellFromLibrary("Magic Missile", solo)).abilityKey === "cha");

// level-up preview (pure)
fin.abilities.wis = 13; fin.maxHp = 38; fin.state.hp = 38;
const before = JSON.stringify(fin);
const lp = levelUpPreview(fin, "Ranger");
check("preview leaves the character untouched", JSON.stringify(fin) === before);
check("preview: new class, total 6, Ranger 1", lp.isNew && lp.totalAfter === 6 && lp.classLevel === 1);
check("preview: +8 HP (d10 fixed 6 + CON 2)", lp.hp.die === "d10" && lp.hp.gain === 8, JSON.stringify(lp.hp));
check("preview: slots none → [2]", lp.slotsBefore.length === 0 && JSON.stringify(lp.slotsAfter) === "[2]");
check("preview: spell ability becomes WIS", lp.spellAbility === "wis");
check("preview: prereqs ok at WIS 13", lp.prereqOk);
check("preview: Ranger level-1 features listed", ["Spellcasting (Ranger)", "Favored Enemy", "Weapon Mastery (Ranger)"].every(n => lp.features.some(f => f.name === n)));
check("preview: multiclass proficiencies", /Martial weapons/.test(lp.profs));
check("preview: PB stays +3 at 6", lp.pbBefore === 3 && lp.pbAfter === 3);
const lpR = levelUpPreview(fin, "Rogue");
check("preview Rogue 6: d8 → +7 HP, no prereqs", !lpR.isNew && lpR.hp.gain === 7 && lpR.prereqs.length === 0);

// Ranger library
check("Ranger class library present", CLASS_LIBRARY.Ranger.features.length >= 15);
const rangerL1 = ["Alarm","Animal Friendship","Cure Wounds","Detect Magic","Detect Poison and Disease","Ensnaring Strike","Entangle","Fog Cloud","Goodberry","Hail of Thorns","Hunter's Mark","Jump","Longstrider","Speak with Animals"];
const onList = SPELL_LIBRARY.filter(s => s.level === 1 && s.classes.includes("ranger")).map(s => s.name).sort();
check("all 14 level-1 Ranger spells tagged", JSON.stringify(onList) === JSON.stringify(rangerL1.slice().sort()), JSON.stringify(onList));
}

// Character-creation data (roadmap #37, phase 1): every reference must resolve.
{
const classNames = Object.keys(CLASSES);
check("CLASS_CORE covers all 12 classes", classNames.every(c => CLASS_CORE[c] && CLASS_INFO[c] && STANDARD_ARRAY_BY_CLASS[c]));
const badSkills = [];
for (const [c, core] of Object.entries(CLASS_CORE)) {
  if (core.skills.from !== "any") core.skills.from.forEach(s => { if (!SKILLS[s]) badSkills.push(c + ": " + s); });
  if (core.skills.from !== "any" && core.skills.from.length <= core.skills.choose) badSkills.push(c + ": list too short");
}
for (const [sp, ch] of Object.entries(SPECIES_CHOICES))
  if (ch.skill && ch.skill.from !== "any") ch.skill.from.forEach(s => { if (!SKILLS[s]) badSkills.push(sp + ": " + s); });
check("every class/species skill exists", badSkills.length === 0, badSkills.join(", "));
const sorted = a => a.slice().sort((x, y) => x - y).join(",");
check("every class array is the standard array", Object.values(STANDARD_ARRAY_BY_CLASS).every(a => sorted(a) === sorted(STANDARD_ARRAY)));
check("standard array costs exactly 27 points", STANDARD_ARRAY.reduce((s, v) => s + POINT_COSTS[v], 0) === POINT_BUDGET);
// Equipment: anything that sounds like a weapon or armor must hit the libraries exactly.
const known = new Set([...WEAPON_LIBRARY, ...ARMOR_LIBRARY].map(x => x.name).concat("Shield"));
const gear = Object.entries(CLASS_CORE).flatMap(([c, core]) => core.equipment.flatMap(o => o.items.map(i => [c, i[0]])));
const looksLikeWeaponOrArmor = n => /Armor|Mail|Shirt|axe|sword|bow|Dagger|Spear|Javelin|Mace|Sickle|Flail|Scimitar|Shield/i.test(n) && !/Focus|Pack/.test(n);
const missing = gear.filter(([, n]) => looksLikeWeaponOrArmor(n) && !known.has(n));
check("starting weapons/armor match the libraries", missing.length === 0, JSON.stringify(missing));
check("every class has an all-gold option", Object.values(CLASS_CORE).every(core => core.equipment.some(o => !o.items.length && o.gp > 0)));
const spellNames = new Set(SPELL_LIBRARY.map(s => s.name));
const lineageSpells = Object.values(SPECIES_CHOICES).flatMap(ch => [
  ...(ch.cantrips || []),
  ...((ch.lineage && ch.lineage.options) || []).flatMap(o => [...(o.cantrips || []), ...Object.values(o.spells || {}), ...(o.freeSpells || []).map(f => f.name)])]);
const noSpell = lineageSpells.filter(n => !spellNames.has(n));
check("every species/lineage spell is in SPELL_LIBRARY", noSpell.length === 0, JSON.stringify(noSpell));
check("every species has a choices entry", SPECIES_LIBRARY.every(s => SPECIES_CHOICES[s.name]));
check("every species has a height for each size it offers", SPECIES_LIBRARY.every(s => (SPECIES_CHOICES[s.name].sizes || [s.size]).every(z => /^\d–\d$/.test((SPECIES_CHOICES[s.name].heights || {})[z] || ""))));
check("Dragonborn ancestry: 10 dragons", SPECIES_CHOICES.Dragonborn.lineage.options.length === 10 && SPECIES_CHOICES.Dragonborn.lineage.options.every(o => DAMAGE_TYPES.includes(o.damage)));
check("Wood Elf: Speed 35, Druidcraft, Longstrider at 3", (o => o.speed === 35 && o.cantrips[0] === "Druidcraft" && o.spells[3] === "Longstrider")(SPECIES_CHOICES.Elf.lineage.options.find(o => o.name === "Wood Elf")));
check("Faerie Fire and Hellish Rebuke added", spellNames.has("Faerie Fire") && spellNames.has("Hellish Rebuke"));
const hr = SPELL_LIBRARY.find(s => s.name === "Hellish Rebuke");
check("Hellish Rebuke: reaction, DEX half, 2d10 fire", hr.time === "reaction" && hr.saveAbility === "dex" && hr.saveHalf && hr.damage[0].expr === "2d10");
check("Rogue level 1: Thieves' Cant + 1 language, 2 Expertise", CLASS_CORE.Rogue.level1.languages[0] === "Thieves' Cant" && CLASS_CORE.Rogue.extraLanguages[1] === 1 && CLASS_CORE.Rogue.expertise[1] === 2);
check("9 alignments", ALIGNMENTS.length === 9);
}

// v8: the Initiative bonus field becomes an option modifier — same number, named source.
{
const c8 = blankCharacter("Init"); c8.abilities.dex = 14; c8.initExtra = 4;
const before8 = mod(c8.abilities.dex) + 4;
migrateCharacterV8(c8);
check("v8: initExtra gone, option added", !("initExtra" in c8) && c8.options.length === 1 && c8.options[0].modifiers[0].target === "init");
check("v8: Initiative unchanged (+6), breakdown names it", computeStat(c8, "init").total === before8 && statBreakdown(c8, "init").rows.some(r => /Initiative bonus/.test(r.label)), JSON.stringify(statBreakdown(c8, "init").rows));
migrateCharacterV8(c8);
check("v8: idempotent", c8.options.length === 1);
const c0 = blankCharacter("Zero"); migrateCharacterV8(c0);
check("v8: no field, no option", c0.options.length === 0);
}

// Character creation, phase 2: validateDraft + buildCharacter (pure).
{
const empty = validateDraft(emptyDraft());
check("empty draft: problems in start/class/background/species", !empty.ok && ["start", "class", "background", "species"].every(s => empty.steps[s].length), JSON.stringify(empty.steps));

// A Wood Elf Rogue 5 Assassin, built the way the book says (same choices as the user's real character).
const elf = () => Object.assign(emptyDraft(), {
  name: "Wood Elf Assassin", level: 5, cls: "Rogue", subclass: "Assassin",
  skills: ["Acrobatics", "Athletics", "Deception", "Investigation"], expertise: ["Stealth", "Sleight of Hand"],
  equipment: "A", background: "Criminal", bgEquipment: "A", bonus: { dex: 2, int: 1 },
  species: "Elf", lineage: "Wood Elf", spellAbility: "wis", speciesSkills: ["Insight"],
  languages: ["Common", "Elvish", "Dwarvish", "Halfling"],
  method: "points", base: { str: 12, dex: 15, con: 13, int: 12, wis: 10, cha: 8 },
  levels: [{ level: 4, feat: "Sharpshooter", abilities: { dex: 1 } }], masteries: ["Shortbow", "Dagger"], alignment: "Chaotic Good" });
const v = validateDraft(elf());
check("Wood Elf Assassin draft is valid", v.ok, JSON.stringify(v.problems));
const ch = buildCharacter(elf());
check("built: abilities 12/18/13/13/10/8", JSON.stringify(ABILITIES.map(a => ch.abilities[a])) === "[12,18,13,13,10,8]", JSON.stringify(ch.abilities));
check("built: skills + Expertise", ch.skills.Stealth === 2 && ch.skills["Sleight of Hand"] === 2 && ["Acrobatics", "Athletics", "Deception", "Investigation", "Insight"].every(s => ch.skills[s] === 1) && Object.keys(ch.skills).length === 7, JSON.stringify(ch.skills));
check("built: Wood Elf Speed 35, Leather worn, AC 15", ch.speed === 35 && wornArmor(ch).name === "Leather Armor" && computeAC(ch) === 15);
check("built: HP 8+1 then 4 × (5+1) = 33", ch.maxHp === 33 && ch.state.hp === 33, ch.maxHp);
check("built: Alert puts +PB into Initiative (+7)", computeStat(ch, "init").total === 7, computeStat(ch, "init").total);
check("built: languages incl. Thieves' Cant", JSON.stringify(ch.languages) === JSON.stringify(["Common", "Elvish", "Dwarvish", "Halfling", "Thieves' Cant"]), JSON.stringify(ch.languages));
const act = n => ch.actions.find(a => a.name === n);
check("built: lineage spells — Druidcraft, Longstrider + Pass without Trace free 1/LR",
  act("Druidcraft") && act("Longstrider").freeCast.uses === 1 && act("Pass without Trace").freeCast.reset === "long" && act("Longstrider").source.type === "species" && act("Longstrider").source.sub === "Wood Elf");
check("built: Rogue weapons, all proficient", ["Shortsword", "Dagger", "Shortbow"].every(n => act(n) && act(n).proficient) && ch.actions.filter(a => a.name === "Dagger").length === 1);
check("built: weapons linked to their rows (Dagger ×4 = one row, one attack)", ["Shortsword", "Dagger", "Shortbow"].every(n => itemOf(ch, act(n)) && itemOf(ch, act(n)).name === n && itemOf(ch, act(n)).equipped)
  && itemOf(ch, act("Dagger")).qty === 4);
check("built: Thieves' Tools proficient (class + background, qty 2)", (t => t && t.prof && t.qty === 2)(ch.equipment.find(e => e.name === "Thieves' Tools")));
check("built: Dagger ×4 in the pack (class 2 + background 2)", ch.equipment.find(e => e.name === "Dagger").qty === 4);
check("built: Assassin's Tools adds proficient Disguise + Poisoner's Kit", ["Disguise Kit", "Poisoner's Kit"].every(n => (e => e && e.prof && e.qty === 1)(ch.equipment.find(e => e.name === n))));
check("built: coins 8 + 16 GP", ch.coins.gp === 24, ch.coins.gp);
check("built: Alert via Criminal, Sharpshooter via Rogue 4", ch.options.some(o => o.name === "Alert (feat)" && o.source.via === "Criminal") && ch.options.some(o => o.name === "Sharpshooter (feat)" && o.source.via === "Rogue 4"));
check("built: Rogue + Assassin features up to 5", ["Sneak Attack", "Steady Aim", "Assassinate"].every(n => ch.options.some(o => o.name === n || o.name.startsWith(n))) && act("Uncanny Dodge (5)"));
check("built: origin recorded", ch.origin.lineage === "Wood Elf" && ch.origin.background === "Criminal" && ch.origin.alignment === "Chaotic Good");
check("built: saves DEX/INT", saveMod(ch, "dex") === 7 && saveMod(ch, "int") === 4);

const bad = (patch, step, re) => {
  const d = Object.assign(elf(), patch), r = validateDraft(d);
  return !r.ok && r.steps[step].some(p => re.test(p)) || (console.log("   got:", JSON.stringify(r.steps[step])), false);
};
check("rule: point buy over 27", bad({ base: { str: 15, dex: 15, con: 15, int: 12, wis: 10, cha: 8 } }, "abilities", /points spent/));
check("rule: point buy above 15", bad({ base: { str: 16, dex: 15, con: 8, int: 8, wis: 8, cha: 8 } }, "abilities", /8 to 15/));
check("rule: standard array used once", bad({ method: "standard", base: { str: 15, dex: 15, con: 13, int: 12, wis: 10, cha: 8 } }, "abilities", /Standard Array/));
check("rule: bonus only on the background's abilities", bad({ bonus: { str: 2, dex: 1 } }, "abilities", /raises only/));
check("rule: bonus is +2/+1 or +1/+1/+1", bad({ bonus: { dex: 2, int: 2 } }, "abilities", /\+2 and \+1/));
check("rule: skill count", bad({ skills: ["Acrobatics"] }, "class", /Choose 4/));
check("rule: skill off the class list", bad({ skills: ["Acrobatics", "Athletics", "Deception", "Arcana"] }, "class", /isn't on the Rogue/));
check("rule: class skill already from the background", bad({ skills: ["Acrobatics", "Athletics", "Deception", "Stealth"] }, "class", /already comes from the Criminal/));
check("rule: Expertise count at Rogue 6", bad({ level: 6 }, "class", /Choose 4 skills for Expertise/));
check("rule: Expertise needs proficiency", bad({ expertise: ["Stealth", "Arcana"] }, "class", /Arcana isn't one of your skills/));
check("rule: subclass at level 3+", bad({ subclass: "" }, "class", /subclass/));
check("rule: Keen Senses from its list only", bad({ speciesSkills: ["Arcana"] }, "species", /Insight, Perception, Survival/));
check("rule: lineage required", bad({ lineage: "" }, "species", /Elven Lineage/));
check("rule: languages = Common + 2 + Rogue's 1", bad({ languages: ["Common", "Elvish"] }, "languages", /Choose 3 languages/));
check("rule: origin languages are Standard", bad({ languages: ["Common", "Abyssal", "Infernal", "Elvish"] }, "languages", /Standard Languages/));
check("rule: ASI or feat at level 4", bad({ levels: [] }, "levels", /Level 4/));
check("rule: ASI is +2 or +1/+1", bad({ levels: [{ level: 4, feat: "Ability Score Improvement", abilities: { dex: 1 } }] }, "levels", /\+2 to one score/));
check("rule: no feat at a level without one", bad({ levels: [{ level: 4, feat: "Sharpshooter", abilities: { dex: 1 } }, { level: 5, feat: "Tough" }] }, "levels", /Level 5 grants no feat/));
check("rule: scores max 20", bad({ level: 8, levels: [{ level: 4, feat: "Ability Score Improvement", abilities: { dex: 2 } }, { level: 8, feat: "Ability Score Improvement", abilities: { dex: 2 } }] }, "levels", /Dexterity would be 21/));
check("rule: rolled scores must be the rolls", bad({ method: "roll", rolls: [16, 14, 12, 11, 9, 7] }, "abilities", /rolled totals/));
check("rule: rolled scores ok", validateDraft(Object.assign(elf(), { method: "roll", rolls: [12, 15, 13, 12, 10, 8] })).steps.abilities.length === 0);
check("background gold: 50 GP, no gear, tool still proficient", (c => c.coins.gp === 58 && !c.equipment.some(e => e.name === "Crowbar"))(buildCharacter(Object.assign(elf(), { bgEquipment: "gold" }))));

// Phase 4: higher starting levels — feats with prerequisites, ability choices, HP rolls, spells.
check("feat data: 43 General + 12 Epic Boon carry req/asi", FEAT_LIBRARY.filter(f => f.req).length === 55 && FEAT_LIBRARY.filter(f => f.cat === "General").every(f => f.req.level === 4 && f.asi));
check("Sharpshooter: DEX 13+, raises DEX; Boon of Spell Recall: Spellcasting", (f => f.req.abilities.join() === "dex" && f.asi.join() === "dex")(findFeat("Sharpshooter")) && findFeat("Boon of Spell Recall").req.other === "Spellcasting Feature");
check("rule: feat ability prerequisite", bad({ base: { str: 12, dex: 11, con: 13, int: 14, wis: 10, cha: 8 }, method: "points", bonus: { int: 2, con: 1 } }, "levels", /needs Dexterity 13\+/));
check("rule: feat raises only its scores", bad({ levels: [{ level: 4, feat: "Sharpshooter", abilities: { str: 1 } }] }, "levels", /can't raise Strength/));
check("rule: feat needs its one +1", bad({ levels: [{ level: 4, feat: "Alert", abilities: { dex: 1 } }] }, "levels", /raises no ability score/));
check("rule: armor-training prerequisite", bad({ levels: [{ level: 4, feat: "Heavy Armor Master", abilities: { str: 1 } }] }, "levels", /needs Heavy Armor Training/));
check("rule: casting prerequisite", bad({ levels: [{ level: 4, feat: "War Caster", abilities: { int: 1 } }] }, "levels", /Spellcasting or Pact Magic/));
check("rule: Epic Boon needs level 19", featProblems(elf(), findFeat("Boon of Fate"), 16, { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, []).some(p => /level 19/.test(p)));
check("rule: no feat twice (ASI may repeat)", bad({ level: 8, expertise: ["Stealth", "Sleight of Hand", "Acrobatics", "Athletics"], levels: [{ level: 4, feat: "Sharpshooter", abilities: { dex: 1 } }, { level: 8, feat: "Sharpshooter", abilities: { dex: 1 } }] }, "levels", /already taken/)
  && validateDraft(Object.assign(elf(), { level: 8, expertise: ["Stealth", "Sleight of Hand", "Acrobatics", "Athletics"], levels: [{ level: 4, feat: "Ability Score Improvement", abilities: { str: 1, con: 1 } }, { level: 8, feat: "Ability Score Improvement", abilities: { con: 2 } }] })).ok);
check("rule: Resilient only on a save you lack", bad({ levels: [{ level: 4, feat: "Resilient", abilities: { dex: 1 } }] }, "levels", /can't raise Dexterity/));
const resil = buildCharacter(Object.assign(elf(), { levels: [{ level: 4, feat: "Resilient", abilities: { con: 1 } }] }));
check("built: Resilient (CON) adds the save", saveProfs(resil).join() === "dex,int,con" && resil.abilities.con === 14);
check("rule: rolled HP within the die", bad({ hp: [9, 3, 4, 5] }, "levels", /Level 2: the Hit Point roll must be 1–8/));
const rolledHp = buildCharacter(Object.assign(elf(), { hp: [1, 8, 4, 5] }));
check("built: rolled HP 9 + (1+1)+(8+1)+(4+1)+(5+1) = 31", rolledHp.maxHp === 31, rolledHp.maxHp);
check("rule: subclass text for a class without library subclasses", bad({ cls: "Ranger", subclass: "", level: 3 }, "class", /Ranger subclass/) && !validateDraft(Object.assign(elf(), { cls: "Ranger", subclass: "Hunter", level: 3 })).steps.class.some(p => /subclass/.test(p)));
const caster = (cls, level, subclass) => draftMaxSpellLevel({ cls, level, subclass: subclass || "" });
check("max spell level: Cleric 5 → 3, Paladin 5 → 2, Warlock 5 → 3, Rogue 5 → 0, Arcane Trickster 7 → 2",
  caster("Cleric", 5) === 3 && caster("Paladin", 5) === 2 && caster("Warlock", 5) === 3 && caster("Rogue", 5) === 0 && caster("Rogue", 7, "Arcane Trickster") === 2);
const clericHi = d => validateDraft(Object.assign(emptyDraft(), { name: "C", level: 3, cls: "Cleric", subclass: "Life Domain", spells: d })).steps.spells;
check("rule: spell level capped by the class table", clericHi(["Animate Dead"]).some(p => /casts up to level 2/.test(p)) && clericHi(["Bless", "Aid"]).length === 0, JSON.stringify(clericHi(["Bless", "Aid"])));

// Phase 5: spell tables (roadmap #6) and the audit.
check("spell tables: 8 casting classes × 20 levels, never decreasing", Object.values(SPELL_COUNTS).every(t => t.prepared.length === 20 && (!t.cantrips || t.cantrips.length === 20)
  && t.prepared.every((n, i) => !i || n >= t.prepared[i - 1]) && (!t.cantrips || t.cantrips.every((n, i) => !i || n >= t.cantrips[i - 1]))));
check("spell tables agree with CLASS_CORE level 1", Object.entries(SPELL_COUNTS).every(([c, t]) => t.prepared[0] === CLASS_CORE[c].level1.prepared && (t.cantrips ? t.cantrips[0] : 0) === (CLASS_CORE[c].level1.cantrips || 0)));
check("spellCounts: Wizard 16 prepares 21, spellbook 36; Thaumaturge +1 cantrip", (w => w.prepared === 21 && w.spellbook === 36)(spellCounts("Wizard", 16)) && spellCounts("Cleric", 1, { "Divine Order": "Thaumaturge" }).cantrips === 4);
check("rule: too many prepared spells at level 3", (() => {
  const d = Object.assign(emptyDraft(), { name: "C", level: 3, cls: "Paladin", subclass: "Oath of Devotion",
    spells: SPELL_LIBRARY.filter(s => s.classes.includes("paladin") && s.level >= 1 && s.level <= 1).slice(0, 5).map(s => s.name) });
  return validateDraft(d).steps.spells.some(p => /5 spells chosen — a level-3 Paladin prepares 4/.test(p));
})());
const elfAudit = auditCharacter(buildCharacter(elf()));
check("audit: a built character has no warnings", !elfAudit.some(f => f.level === "warn"), JSON.stringify(elfAudit.filter(f => f.level === "warn")));
const worse = buildCharacter(elf());
worse.languages = ["Common"]; worse.skills.Stealth = 1; worse.equipment.find(e => e.name === "Thieves' Tools").prof = false; worse.maxHp = 99; worse.abilities.dex = 22;
worse.actions = worse.actions.filter(a => !/^Uncanny Dodge/.test(a.name));
const wf = auditCharacter(worse).filter(f => f.level === "warn").map(f => f.area + ": " + f.text).join(" | ");
check("audit: catches languages, Expertise, tool PROF, HP, a score > 20, a missing feature",
  /Languages: 1 languages/.test(wf) && /Expertise; your class levels give 2/.test(wf) && /Thieves' Tools isn't marked/.test(wf) && /99 is outside/.test(wf) && /Dexterity 22/.test(wf) && /Uncanny Dodge/.test(wf), wf);
const cl = buildCharacter(Object.assign(emptyDraft(), { name: "C", level: 1, cls: "Cleric", skills: ["History", "Medicine"], choices: { "Divine Order": "Protector" },
  background: "Soldier", bonus: { str: 2, dex: 1 }, species: "Dwarf", languages: ["Common", "Dwarvish", "Giant"], base: crSuggestedForTest("Cleric"),
  spells: ["Guidance", "Bless", "Cure Wounds"] }));
check("prepared summary: Cleric 1 — 2/4 prepared, 1/3 cantrips", (r => r.prepared === 2 && r.wantPrepared === 4 && r.cantrips === 1 && r.wantCantrips === 3)(preparedSummary(cl)[0]), JSON.stringify(preparedSummary(cl)));
const ranger = Object.assign(blankCharacter("R"), { classes: [{ cls: "Ranger", subclass: "", level: 1 }] });
applyClassFeatures(ranger, "Ranger", "", 1);
check("prepared summary: Hunter's Mark from Favored Enemy doesn't count", preparedSummary(ranger)[0].prepared === 0 && ranger.actions.some(a => a.name === "Hunter's Mark"));
function crSuggestedForTest(cls) { return Object.fromEntries(ABILITIES.map((ab, i) => [ab, STANDARD_ARRAY_BY_CLASS[cls][i]])); }

// Phase 6: level-up dialog on the creation pieces (roadmap #39).
{
const lu = patch => Object.assign(emptyLevelUp(), patch || {});
const r5 = buildCharacter(elf());                                     // Rogue 5 Assassin, Wood Elf
const v6 = validateLevelUp(r5, "Rogue", lu());
check("Rogue 6: two more Expertise, no feat", v6.ctx.expertise === 2 && !v6.ctx.asi && v6.problems.some(p => /Choose 2 skills for Expertise/.test(p.text)));
check("Rogue 6 with Expertise picks is valid", validateLevelUp(r5, "Rogue", lu({ expertise: ["Acrobatics", "Deception"] })).ok);
check("Expertise twice is refused", validateLevelUp(r5, "Rogue", lu({ expertise: ["Stealth", "Deception"] })).problems.some(p => /Stealth already has Expertise/.test(p.text)));
check("HP: fixed 5 + CON 1 = 6", levelUpHp(r5, v6.ctx, lu()).gain === 6);
const r7 = buildCharacter(Object.assign(elf(), { level: 7, expertise: ["Stealth", "Sleight of Hand", "Acrobatics", "Deception"] }));
const v8 = f => validateLevelUp(r7, "Rogue", lu(f));
check("Rogue 8: feat level", v8().ctx.asi && v8().problems.some(p => /choose an Ability Score Improvement/.test(p.text)));
check("level-up feat: no repeat, training checked", v8({ feat: "Sharpshooter", abilities: { dex: 1 } }).problems.some(p => /already taken/.test(p.text))
  && v8({ feat: "Heavy Armor Master", abilities: { str: 1 } }).problems.some(p => /Heavy Armor Training/.test(p.text)));
check("level-up ASI: +2 DEX valid at 18, refused past 20", v8({ feat: "Ability Score Improvement", abilities: { dex: 2 } }).ok
  && (() => { const c = JSON.parse(JSON.stringify(r7)); c.abilities.dex = 19; return validateLevelUp(c, "Rogue", lu({ feat: "Ability Score Improvement", abilities: { dex: 2 } })).problems.some(p => /would be 21/.test(p.text)); })());
const conUp = v8({ feat: "Ability Score Improvement", abilities: { con: 1, dex: 1 } });
check("HP: CON 13→14 raises the earlier 7 levels too: 5+2 + 7 = 14", levelUpHp(r7, conUp.ctx, lu({ feat: "Ability Score Improvement", abilities: { con: 1, dex: 1 } })).gain === 14);
check("HP: Tough newly taken = +2 × 8", levelUpHp(r7, v8().ctx, lu({ feat: "Tough" })).parts.some(([l, x]) => /Tough \(new\)/.test(l) && x === 16));
check("HP: rolled value must fit the die", validateLevelUp(r5, "Rogue", lu({ expertise: ["Acrobatics", "Deception"], hp: 9 })).problems.some(p => /1–8/.test(p.text)));
check("DM rules: a bonus feat at Rogue 6 is refused normally, accepted with DM rules",
  validateLevelUp(r5, "Rogue", lu({ expertise: ["Acrobatics", "Deception"], feat: "Lucky" })).problems.some(p => /grants no feat/.test(p.text))
  && validateLevelUp(r5, "Rogue", lu({ expertise: ["Acrobatics", "Deception"], feat: "Lucky", dm: true })).ok);
check("DM rules: Tough as a bonus feat counts its HP (+2 × 6)", (v => v.ok)(validateLevelUp(r5, "Rogue", lu({ expertise: ["Acrobatics", "Deception"], feat: "Tough", dm: true })))
  && levelUpHp(r5, v6.ctx, lu({ feat: "Tough", dm: true })).gain === 6 + 12);
// lineage spells on an old-style sheet: inferred from Druidcraft
const r2 = buildCharacter(Object.assign(elf(), { level: 2, levels: [] }));
delete r2.origin; r2.actions = r2.actions.filter(a => a.name !== "Longstrider");
const v3 = validateLevelUp(r2, "Rogue", lu({ subclass: "Assassin" }));
check("old sheet: Wood Elf inferred, Longstrider due at character level 3", v3.ctx.lin && v3.ctx.lin.name === "Wood Elf" && v3.ctx.lineageSpells.map(x => x.name).join() === "Longstrider");
check("subclass required at 3", validateLevelUp(r2, "Rogue", lu()).problems.some(p => /choose a subclass/.test(p.text)) && v3.ok, JSON.stringify(v3.problems));
const hi = JSON.parse(JSON.stringify(r2)); hi.actions = hi.actions.filter(a => a.name !== "Druidcraft");
check("lineage unknown → asked once", validateLevelUp(hi, "Rogue", lu({ subclass: "Assassin" })).problems.some(p => /Which Elven Lineage/.test(p.text))
  && validateLevelUp(hi, "Rogue", lu({ subclass: "Assassin", lineage: "High Elf" })).ctx.lineageSpells[0].name === "Detect Magic");
// spells: Cleric 1 → 2 can prepare one more; level-2 spells only from Cleric 3
const c1 = buildCharacter(Object.assign(emptyDraft(), { name: "C", level: 1, cls: "Cleric", skills: ["History", "Medicine"], choices: { "Divine Order": "Thaumaturge" },
  background: "Soldier", bonus: { str: 2, dex: 1 }, species: "Dwarf", languages: ["Common", "Dwarvish", "Giant"], base: crSuggestedForTest("Cleric"),
  spells: ["Guidance", "Sacred Flame", "Thaumaturgy", "Light", "Bless", "Cure Wounds", "Guiding Bolt", "Shield of Faith"] }));
const vc = validateLevelUp(c1, "Cleric", lu());
check("Cleric 2: one more prepared spell, no new cantrip (Thaumaturge counted)", vc.ctx.newPrepared === 1 && vc.ctx.newCantrips === 0 && vc.ctx.maxSpell === 1, JSON.stringify([vc.ctx.newPrepared, vc.ctx.newCantrips, vc.ctx.have]));
check("Cleric 2: Aid (level 2) refused, two new spells refused", validateLevelUp(c1, "Cleric", lu({ spells: ["Aid"] })).problems.some(p => /casts up to level 1/.test(p.text))
  && validateLevelUp(c1, "Cleric", lu({ spells: ["Command", "Sanctuary"] })).problems.some(p => /2 new spells — you can prepare 1 more/.test(p.text)));
check("Hunter's Mark (Favored Enemy) is never a pick: level-up and creation",
  validateLevelUp(r5, "Ranger", lu({ skills: ["Survival"], spells: ["Hunter's Mark"] })).problems.some(p => /comes with this level's features/.test(p.text))
  && validateDraft(Object.assign(emptyDraft(), { name: "R", level: 1, cls: "Ranger", spells: ["Hunter's Mark"] })).steps.spells.some(p => /comes with a Ranger feature/.test(p)));
check("Ranger multiclass: 2 new prepared spells for a sheet whose lineage spells were added by hand",
  (() => { const c = JSON.parse(JSON.stringify(r5)); c.actions.forEach(a => { if (a.kind === "spell" && a.source && a.source.type === "species") { a.source = { type: "spell", name: a.name }; delete a.freeCast; } }); delete c.origin;
    return validateLevelUp(c, "Ranger", lu()).ctx.newPrepared === 2; })());
// multiclass into Rogue: one Rogue skill, Expertise at Rogue 1, Thieves' Cant + 1 language
const vm = validateLevelUp(c1, "Rogue", lu());
check("multiclass Rogue 1: skill, 2 Expertise, Thieves' Cant + 1 language", vm.ctx.mc && vm.ctx.expertise === 2 && vm.ctx.fixedLanguages.join() === "Thieves' Cant" && vm.ctx.languages === 1
  && ["Multiclassing into Rogue", "Expertise", "language"].every(w => vm.problems.some(p => p.text.includes(w))));
}

// --- Weapon Mastery ---
{
  const mk = (cls, level, abil) => { const c = Object.assign(blankCharacter(cls), { classes: [{ cls, subclass: "", level }] }); Object.assign(c.abilities, abil || {}); return c; };
  check("mastery counts: Barbarian 2/3/4 at 1/4/10, Fighter 6 at 16, Rogue 2, Wizard 0",
    [1, 4, 10].map(l => masteryCount(mk("Barbarian", l))).join() === "2,3,4" && masteryCount(mk("Fighter", 16)) === 6 && masteryCount(mk("Rogue", 9)) === 2 && masteryCount(mk("Wizard", 5)) === 0);
  const wm = mk("Rogue", 4); wm.actions.push(featFeature("Weapon Master"));
  check("Weapon Master feat: +1", masteryCount(wm) === 3);
  const names = c => masteryEligible(c).map(w => w.name);
  check("who may master what: Barbarian melee only, Rogue finesse/light, Rogue+Ranger martial",
    !names(mk("Barbarian", 1)).includes("Longbow") && names(mk("Barbarian", 1)).includes("Greataxe")
    && names(mk("Rogue", 1)).includes("Rapier") && !names(mk("Rogue", 1)).includes("Longsword")
    && names(Object.assign(mk("Rogue", 5), { classes: [{ cls: "Rogue", subclass: "", level: 5 }, { cls: "Ranger", subclass: "", level: 1 }] })).includes("Longsword"));
  const r = buildCharacter(elf());
  const sel0 = { opts: new Set(), slotLevel: null, optSlots: {}, useFree: false };
  const notes = (c, a) => resolveSelection(c, a, sel0).notes.join(" | ");
  const bow = r.actions.find(a => a.name === "Shortbow"), sword = r.actions.find(a => a.name === "Shortsword");
  check("mastered Shortbow: Vex note (once, not the old procedure too); Shortsword not mastered: none",
    /Mastery \(Vex\)/.test(notes(r, bow)) && notes(r, bow).split("Vex").length === 2 && !/Mastery/.test(notes(r, sword)));
  const f = mk("Fighter", 5, { str: 16, dex: 10 }); f.masteries = ["Quarterstaff", "Greatsword"];
  const qs = addWeaponItem(f, "Quarterstaff"), gs = addWeaponItem(f, "Greatsword");
  check("Topple DC worked out (8 + STR 3 + PB 3 = 14); Graze damage (3 slashing)", /DC 14/.test(notes(f, qs)) && /3 slashing damage/.test(notes(f, gs)), notes(f, qs));
  delete f.masteries;
  check("not chosen yet: the property shows with a reminder", /if you chose Quarterstaff/.test(notes(f, qs)));
  f.masteries = ["Quarterstaff"]; qs.modes = [{ name: "Shockwave", attack: "save", saveAbility: "con", damage: [{ expr: "2d6", type: "thunder" }] }];
  check("no mastery in a save mode", !/Mastery/.test(notes(f, effectiveAction(f, qs, actionModes(f, qs).findIndex(m => m.name === "Shockwave")))));
  check("creation: mastery count and eligibility", (v => v.steps.class.some(p => /Choose 2 weapon kinds/.test(p)))(validateDraft(Object.assign(elf(), { masteries: [] })))
    && validateDraft(Object.assign(emptyDraft(), { name: "B", cls: "Barbarian", masteries: ["Longbow", "Greataxe"] })).steps.class.some(p => /aren't trained with Longbow \(Barbarians master melee weapons\)/.test(p)));
  check("built: masteries on the sheet", r.masteries.join() === "Shortbow,Dagger");
  const f3 = mk("Fighter", 3); f3.masteries = ["Longsword", "Shortbow", "Greatsword"];
  check("level-up Fighter 4: one more mastery", validateLevelUp(f3, "Fighter", Object.assign(emptyLevelUp(), { feat: "Ability Score Improvement", abilities: { str: 2 } })).ctx.masteryNeed === 1);
  check("audit: masteries not chosen → warning", auditCharacter(mk("Rogue", 3)).some(x => x.area === "Weapon Mastery" && x.level === "warn"));
}

// Spell details: required materials, C / R / M
{
  check("20 library spells with a required material (Revivify: diamond 300+ GP, consumed)", SPELL_LIBRARY.filter(s => s.material).length === 20
    && /diamond worth 300\+ GP, consumed/.test(SPELL_LIBRARY.find(s => s.name === "Revivify").material));
  const w = seedWizard();
  const old = spellFromLibrary("Bless", w); delete old.material; delete old.range; delete old.ritual;
  const m = spellMeta(old);
  check("old Bless action: material, range and C from the library", /Holy Symbol worth 5\+ GP/.test(m.material) && m.range === "30 ft" && m.conc && !m.ritual);
  const dm = spellMeta(spellFromLibrary("Detect Magic", w));
  check("Detect Magic: Concentration and Ritual, no required material", dm.conc && dm.ritual && !dm.material);
}

// Places: tree, paths, links; the map viewer's maths
{
  const j = { people: [{ id: "p1", name: "Brom", where: "the docks" }, { id: "p2", name: "Mirt", where: "Waterdeep" }], quests: [], sessions: [],
    places: [{ id: "a", name: "Waterdeep" }, { id: "b", name: "Docks", parentId: "a" }, { id: "c", name: "Abbey", parentId: "a" }, { id: "d", name: "Sword Coast" }, { id: "x", name: "Loop1", parentId: "y" }, { id: "y", name: "Loop2", parentId: "x" }] };
  check("placePath: outermost first; a loop in the data stops", placePath(j, j.places[1]).map(p => p.id).join() === "a,b" && placePath(j, j.places[4]).length === 2);
  check("placeTree: parents first, children under them by name; looped places still listed",
    placeTree(j).map(x => x.p.id + x.depth).join() === "d0,a0,c1,b1,x0,y1");
  linkWhere(j);
  check("linkWhere: a 'where' that names a place links (any case); other text stays", j.people[1].placeId === "a" && !j.people[1].where && j.people[0].where === "the docks" && !j.people[0].placeId);
  check("isInside: a place is inside itself and its parents, not its children", isInside(j, j.places[1], "a") && isInside(j, j.places[1], "b") && !isInside(j, j.places[0], "b"));
  const v = mapFit(2000, 1000, 500, 500);
  check("mapFit: the whole picture, centred", v.s === 0.25 && v.tx === 0 && v.ty === 125);
  const z = mapZoom(v, 2, 250, 250);
  check("mapZoom: the point under the finger stays put", z.s === 0.5 && JSON.stringify(mapToFrac(z, 250, 250, 2000, 1000)) === JSON.stringify(mapToFrac(v, 250, 250, 2000, 1000)));
  check("mapZoom: limited to 0.8× … 8× the fitted size", mapZoom(v, 0.01, 0, 0).s === 0.2 && mapZoom(v, 1000, 0, 0).s === 3);
  check("mapClamp: at least 60 px of the picture stays on screen", mapClamp(Object.assign({}, v, { tx: -5000, ty: 900 }), 2000, 1000, 500, 500).tx === 60 - 500 && mapClamp(Object.assign({}, v, { tx: -5000, ty: 900 }), 2000, 1000, 500, 500).ty === 440);
  check("mapIdsIn: the map ids of all characters' places", mapIdsIn([{ journal: { places: [{ map: { id: "m1" } }, {}] } }, {}, { journal: { places: [{ map: { id: "m2" } }] } }]).join() === "m1,m2");
}

// Backups: when to remind, snapshot rotation
{
  const D = 24 * 3600 * 1000, now = Date.parse("2026-12-30T12:00:00Z");
  check("reminder: never backed up → due; 2 days ago → not; 8 days ago → due",
    backupDue({}, 0, now) && !backupDue({ lastBackup: now - 2 * D }, 0, now) && backupDue({ lastBackup: now - 8 * D }, 0, now));
  check("reminder: a session ended since the last backup → due; snoozed or automatic file → not",
    backupDue({ lastBackup: now - D }, now - 3600e3, now) && !backupDue({ lastBackup: now - D, backupSnooze: now + D }, now - 3600e3, now)
    && !backupDue({ lastBackup: now - 9 * D, autoBackupFile: "x.json", autoBackupOk: true }, 0, now));
  let list = [];
  for (let k = 0; k < 14; k++) list = rotateSnapshots(list, { savedAt: new Date(now + k * D).toISOString(), characters: [] });
  list = rotateSnapshots(list, { savedAt: new Date(now + 13 * D + 3600e3).toISOString(), characters: [1] });
  check("snapshots: one per day, the newest 10, the same day replaced", list.length === 10 && list[0].characters.length === 1 && new Set(list.map(s => s.savedAt.slice(0, 10))).size === 10);
}

// Official-sheet sections: size, identity, weapon training
{
  const e = buildCharacter(elf());
  check("size: the Wood Elf is Medium; identity line 'Wood Elf · Medium · Criminal'", sizeOf(e) === "Medium" && identityLine(e) === "Wood Elf · Medium · Criminal", identityLine(e));
  const h = buildCharacter(Object.assign(emptyDraft(), { name: "H", cls: "Fighter", species: "Human", size: "Small", background: "Soldier" }));
  check("size: chosen at creation (Small Human), set by hand wins", sizeOf(h) === "Small" && (h.size = "Medium", sizeOf(h) === "Medium"));
  check("weapon training: Rogue 'Simple weapons; Martial weapons with Finesse or Light'", weaponTrainingText(e) === "Simple weapons; Martial weapons with Finesse or Light", weaponTrainingText(e));
  const mc = JSON.parse(JSON.stringify(e)); mc.classes.push({ cls: "Ranger", subclass: "", level: 1 });
  check("…plus a Ranger level: 'Simple weapons; Martial weapons'", weaponTrainingText(mc) === "Simple weapons; Martial weapons");
}

// Every class at level 1: standard array by class, option A, a Dwarf Soldier.
const results = [];
for (const cls of Object.keys(CLASS_CORE)) {
  const core = CLASS_CORE[cls], bg = BACKGROUND_LIBRARY.find(b => b.name === "Soldier");
  const from = core.skills.from === "any" ? Object.keys(SKILLS) : core.skills.from;
  const arr = STANDARD_ARRAY_BY_CLASS[cls];
  const d = Object.assign(emptyDraft(), { name: cls + " test", level: 1, cls, equipment: "A",
    skills: from.filter(s => !bg.skills.includes(s)).slice(0, core.skills.choose),
    tools: core.tools.choose ? ["Lute", "Flute", "Drum"].slice(0, core.tools.choose) : [],
    choices: Object.fromEntries((core.level1.choices || []).map(c => [c.name, c.options ? c.options[0].name : c.feat ? "Defense" : "Pact of the Tome"])),
    background: "Soldier", bonus: { str: 2, dex: 1 }, species: "Dwarf",
    languages: ["Common", "Dwarvish", "Giant"].concat(countUpTo(core.extraLanguages, 1) ? ["Orc"] : []),
    method: "standard", base: Object.fromEntries(ABILITIES.map((a, i) => [a, arr[i]])) });
  d.expertise = d.skills.slice(0, countUpTo(core.expertise, 1));
  d.masteries = draftMasteryEligible(d).slice(0, draftMasteryCount(d)).map(w => w.name);
  const r = validateDraft(d);
  if (!r.ok) { results.push(cls + ": " + r.problems.join("; ")); continue; }
  const c = buildCharacter(d);
  const die = +CLASS_INFO[cls].hitDie.slice(1);
  if (c.maxHp !== die + mod(c.abilities.con) + 1) results.push(`${cls}: HP ${c.maxHp}`);
  results.push(`${cls}=${computeAC(c)}`);
}
const acs = Object.fromEntries(results.filter(r => /=/.test(r)).map(r => r.split("=")).map(([k, v]) => [k, +v]));
check("all 12 classes build at level 1", Object.keys(acs).length === 12, results.filter(r => !/=/.test(r)).join(" | "));
check("level-1 AC: Fighter 16, Cleric 14, Barbarian 14, Monk 15, Wizard 11, Paladin 18",
  acs.Fighter === 16 && acs.Cleric === 14 && acs.Barbarian === 14 && acs.Monk === 15 && acs.Wizard === 11 && acs.Paladin === 18, JSON.stringify(acs));
}

// Prepare spells (roadmap #48): unprepared spells, always-prepared lists, limits, the spellbook
{
  const mc = (classes, extra) => Object.assign(blankCharacter("MC"), { classes }, extra || {});
  const names = c => classAlwaysSpells(c).map(x => x.name).join();
  check("always prepared: Life Domain at Cleric 3 / 5 (by class level)", names({ cls: "Cleric", subclass: "Life Domain", level: 3 }) === "Aid,Bless,Cure Wounds,Lesser Restoration"
    && names({ cls: "Cleric", subclass: "Life Domain", level: 5 }) === "Aid,Bless,Cure Wounds,Lesser Restoration,Mass Healing Word,Revivify");
  check("always prepared: Paladin 2 Divine Smite, Ranger 1 Hunter's Mark, Abjurer 10 Counterspell + Dispel Magic",
    names({ cls: "Paladin", subclass: "", level: 2 }) === "Divine Smite" && names({ cls: "Ranger", subclass: "", level: 1 }) === "Hunter's Mark"
    && /Counterspell,Dispel Magic/.test(names({ cls: "Wizard", subclass: "Abjurer", level: 10 })) && names({ cls: "Wizard", subclass: "", level: 20 }) === "");
  const m = seedCleric(); migrateCharacterV7(m);                          // Life Cleric 5: Cure Wounds is a domain spell
  check("prepared count: a domain spell doesn't count", preparedSummary(m)[0].prepared === 3, JSON.stringify(preparedSummary(m)));
  const gb = m.actions.find(a => a.name === "Guiding Bolt");
  check("untick: the action stays, flagged, hidden from the sheet lists", setSpellPrepared(m, "Cleric", "Guiding Bolt", false) === "" && gb.unprepared
    && m.actions.includes(gb) && !sheetActions(m).includes(gb) && preparedSummary(m)[0].prepared === 2 && actionBlocked(m, gb) === "not prepared");
  check("tick again: the same action is back", setSpellPrepared(m, "Cleric", "Guiding Bolt", true) === "" && !gb.unprepared && sheetActions(m).includes(gb));
  check("an always-prepared spell can't be unticked", /always prepared/.test(setSpellPrepared(m, "Cleric", "Cure Wounds", false)) && !m.actions.find(a => a.name === "Cure Wounds").unprepared);
  check("tick a library spell: a new action, counted", setSpellPrepared(m, "Cleric", "Command", true) === "" && m.actions.some(a => a.name === "Command" && a.kind === "spell") && preparedSummary(m)[0].prepared === 4);
  const fill = SPELL_LIBRARY.filter(s => s.classes.includes("cleric") && s.level >= 1 && s.level <= 3 && !m.actions.some(a => a.name === s.name) && !classAlwaysSpells(m.classes[0]).some(x => x.name === s.name));
  fill.slice(0, 5).forEach(s => setSpellPrepared(m, "Cleric", s.name, true));
  check("Cleric 5 full at 9 / 9: one more is refused with the count", preparedSummary(m)[0].prepared === 9 && /Prepared 9 \/ 9 — untick one first/.test(setSpellPrepared(m, "Cleric", fill[5].name, true)) && !m.actions.some(a => a.name === fill[5].name));
  check("cantrips: 2 / 4, a third one fits", setSpellPrepared(m, "Cleric", "Guidance", true) === "" && preparedSummary(m)[0].cantrips === 3);
  const plan = preparePlan(m).sections[0];
  check("plan: Bless is always prepared (Life Domain) though not on the sheet; spells up to level 3", (r => r && r.state === "always" && !r.a && r.from === "Life Domain")(plan.rows.find(r => r.name === "Bless")) && plan.max === 3
    && !plan.rows.some(r => r.level > 3));
  check("addAlwaysSpell: Bless onto the sheet with a class source, still uncounted", (a => a && a.source.type === "class" && a.source.sub === "Life Domain")(addAlwaysSpell(m, "Cleric", "Bless")) && preparedSummary(m)[0].prepared === 9);
  check("rule lines: Cleric changes any after a Long Rest, Paladin one, Bard on a level", /After a Long Rest you may change any of your prepared spells \(p\. 69\)/.test(plan.rule)
    && /replace one prepared spell \(p\. 110\)/.test(prepareRuleText({ cls: "Paladin", level: 3 })) && /When you gain a Bard level/.test(prepareRuleText({ cls: "Bard", level: 1 })));
  check("after a rest: Cleric long yes, short no; Wizard 5 short = Memorize Spell; Bard never",
    prepareAfterRest(m, "long").join() === "Cleric: any of them" && !prepareAfterRest(m, "short").length
    && /Memorize Spell/.test(prepareAfterRest(seedWizard(), "short").join()) && !prepareAfterRest(mc([{ cls: "Bard", subclass: "", level: 3 }]), "long").length);
  // v7's source guess matched feats by prefix (Shield spell → "feat: Shield Master"); v12 repairs stored sheets
  {
    const w7 = seedWizard(); migrateCharacterV7(w7);
    const sh = w7.actions.find(a => a.name === "Shield");
    check("v7 guess: the Shield spell is a spell, not the Shield Master feat", sh && sh.source.type === "spell" && sh.source.name === "Shield");
    check("v7 guess: feats are still found by their plain name", inferSource(w7, { name: "Alert", tags: [] }).name === "Alert"
      && inferSource(w7, { name: "Sharpshooter (feat)", tags: [] }).type === "feat" && inferSource(w7, { name: "Archery (fighting style)", tags: [] }).name === "Archery");
    sh.source = { type: "feat", name: "Shield Master" };                                   // what migrated sheets carry
    w7.actions.push({ id: "mi", name: "Guidance", kind: "spell", tags: [], source: { type: "feat", name: "Magic Initiate" } });
    w7.actions.push({ id: "lt", name: "Light", kind: "spell", spellLevel: 0, tags: [], source: { type: "feat", name: "Lightly Armored" } });
    w7.options.push({ id: "smf", name: "Shield Master (feat)", tags: [], source: { type: "feat", name: "Shield Master" } });
    migrateCharacterV12(w7); migrateCharacterV12(w7);
    check("v12: Shield and Light back to spells; a real feat spell and the feat itself untouched; idempotent",
      sh.source.type === "spell" && sh.source.name === "Shield" && w7.actions.find(a => a.id === "lt").source.type === "spell" && w7.actions.find(a => a.id === "mi").source.name === "Magic Initiate"
      && w7.options.find(o => o.id === "smf").source.name === "Shield Master");
    check("v12: Shield counts as a prepared spell again (not always prepared)", !alwaysPreparedTest(w7)(sh));
  }
  // Wizard: the spellbook is the Wizard's spell actions; copying adds an unprepared one
  const wz = seedWizard(); migrateCharacterV7(wz);
  const ws = preparePlan(wz).sections[0];
  check("Wizard: spellbook = its 4 level 1+ spells (Shield counts: a spell, not the Shield Master feat)", ws.book === 4 && ws.prepared === 4 && ws.wantBook === 14
    && !ws.rows.some(r => r.level > 0 && !wz.actions.some(a => a.name === r.name)) && ws.copyable.some(s => s.name === "Sleep"));
  const sleep = copyToSpellbook(wz, "Sleep");
  check("copy Sleep into the spellbook: unprepared until ticked", sleep && sleep.unprepared && preparePlan(wz).sections[0].book === 5
    && setSpellPrepared(wz, "Wizard", "Sleep", true) === "" && !sleep.unprepared);
  // built Wizard: six spellbook spells, four prepared
  const wd = Object.assign(emptyDraft(), { name: "W", level: 1, cls: "Wizard", skills: ["Arcana", "History"], background: "Sage", bonus: { int: 2, con: 1 },
    species: "Dwarf", languages: ["Common", "Dwarvish", "Elvish"], base: crSuggestedForTest("Wizard"),
    spells: ["Fire Bolt", "Light", "Mage Hand", "Magic Missile", "Shield", "Sleep", "Detect Magic", "Mage Armor", "Thunderwave"] });
  const bw = buildCharacter(wd), bws = bw.actions.filter(a => a.kind === "spell" && a.spellLevel > 0);
  check("built Wizard 1: 6 spells in the book, 4 prepared, the last 2 unprepared; no spell warnings", bws.length === 6 && bws.filter(a => a.unprepared).map(a => a.name).join() === "Mage Armor,Thunderwave"
    && preparedSummary(bw)[0].prepared === 4 && !auditCharacter(bw).some(f => f.area === "Spells" && f.level === "warn"), JSON.stringify(preparedSummary(bw)));
  check("level-up Wizard 2: two new spellbook spells, the rest of the table stays the user's choice", validateLevelUp(bw, "Wizard", Object.assign(emptyLevelUp(), {})).ctx.newPrepared === 2);
  // multiclass: one section per casting class (each as if single-classed), a spell counts for its class
  const cw2 = mc([{ cls: "Cleric", subclass: "", level: 3 }, { cls: "Wizard", subclass: "", level: 2 }], { spellAbility: "wis" });
  check("multiclass Cleric 3 / Wizard 2: two sections (levels 2 and 1); the Wizard's list is its (empty) spellbook",
    (p => p.length === 2 && p[0].max === 2 && p[1].max === 1 && p[1].book === 0 && p[1].copyable.some(s => s.name === "Detect Magic"))(preparePlan(cw2).sections));
  const cp = mc([{ cls: "Cleric", subclass: "", level: 3 }, { cls: "Paladin", subclass: "", level: 2 }], { spellAbility: "wis" });
  check("tick Cure Wounds as Cleric: counts for Cleric, shows 'prepared as Cleric' for the Paladin", setSpellPrepared(cp, "Cleric", "Cure Wounds", true) === ""
    && cp.actions.find(a => a.name === "Cure Wounds").spellClass === "Cleric" && preparedSummary(cp)[0].prepared === 1 && preparedSummary(cp)[1].prepared === 0
    && (r => r && r.state === "other" && r.other === "Cleric")(preparePlan(cp).sections[1].rows.find(r => r.name === "Cure Wounds"))
    && /prepared as a Cleric spell/.test(setSpellPrepared(cp, "Paladin", "Cure Wounds", true)));
}

// --- inventory: quick add with a count (#49), the Gone list (#50), stats lines (#52) ---
{
  const pi = s => { const r = parseItemInput(s); return `${r.qty}|${r.name}`; };
  check("quick add: '3 torches', 'torch x3', '2× potion of healing', 'Rope ×12', '3 xylophones'",
    pi("3 torches") === "3|Torches" && pi("torch x3") === "3|Torch" && pi("2× potion of healing") === "2|Potion of healing" && pi("Rope ×12") === "12|Rope" && pi("3 xylophones") === "3|Xylophones",
    [pi("3 torches"), pi("torch x3"), pi("2× potion of healing"), pi("Rope ×12"), pi("3 xylophones")]);
  check("quick add: a number before a unit stays in the name; no number = 1; names keep their case",
    pi("50 feet of rope") === "1|50 feet of rope" && pi("10 gp gem") === "1|10 gp gem" && pi("Thieves' Tools") === "1|Thieves' Tools" && pi("  ") === "1|");
  check("same item: plural, case, apostrophe", itemNameKey("Torches") === itemNameKey("torch") && itemNameKey("thieves tools") === itemNameKey("Thieves' Tools")
    && itemNameKey("Potions of Healing") === itemNameKey("potion of healing") && itemNameKey("Glasses") === itemNameKey("glass") && itemNameKey("Daggers") === itemNameKey("Dagger")
    && itemNameKey("Rope") !== itemNameKey("Ropes of Climbing"));

  const c = seedRogue(); migrateCharacterV9(c); migrateCharacterV10(c); migrateCharacterV11(c);
  const leather = c.equipment.find(e => e.name === "Leather Armor"), bow = c.actions.find(a => a.name === "Shortbow"), bowRow = itemOf(c, bow);
  const ac0 = computeAC(c);
  check("merge target: a plain row of the same name; a weapon row with only its attack; not a magic item",
    findItemRow(c, "arrow") && findItemRow(c, "arrow").name === "Arrows" && findItemRow(c, "shortbows") === bowRow
    && (bowRow.bonus = 1, !findItemRow(c, "Shortbow")) && (delete bowRow.bonus, true));
  leather.gone = "sold";
  check("gone armor: not worn any more, AC falls back to 10 + DEX", !wornArmor(c) && computeAC(c) === 10 + mod(c.abilities.dex) && computeAC(c) < ac0);
  check("returnItem: back from Gone, worn again", returnItem(c, leather) === "" && !leather.gone && wornArmor(c).name === "Leather Armor" && computeAC(c) === ac0);
  bowRow.gone = "lost";
  check("gone weapon: its attack is inactive with the reason; the Use dialog says where it is", !partActive(c, bow) && itemState(c, bowRow).why === "lost"
    && resolveSelection(c, bow, { opts: new Set(), slotLevel: null, optSlots: {}, useFree: false }).warnings.some(x => /Shortbow is in Gone \(lost\)/.test(x)));
  check("a gone row is found again by a quick add (it comes back)", findItemRow(c, "Shortbow") === bowRow);
  delete bowRow.gone;
  // attunement: a gone attuned item doesn't count; coming back over the limit drops the attunement
  const rings = [1, 2, 3, 4].map(n => ({ id: uid(), name: `Ring ${n}`, qty: 1, equipped: true, attunement: true, attuned: true }));
  c.equipment.push(...rings); rings[3].gone = "given";
  check("gone item doesn't count against 3 attunements", attunedCount(c) === 3);
  check("back over the limit: not attuned, said why", /not attuned/.test(returnItem(c, rings[3])) && !rings[3].attuned && attunedCount(c) === 3);
  // one armor at a time when it comes back
  const chain = { id: uid(), name: "Chain Shirt", qty: 1, equipped: true, gone: "lost" };
  c.equipment.unshift(chain);
  check("armor back while other armor is worn: it isn't worn", /not worn/.test(returnItem(c, chain)) && !chain.equipped && wornArmor(c).name === "Leather Armor");
  // #52 stats lines
  check("attackNumbers = the attacks card's numbers (Shortbow +7, 1d6+4)", (n => n.hit === "+7" && n.dmg === "1d6 + 4 piercing" && n.isAttack)(attackNumbers(c, bow)), attackNumbers(c, bow));
  delete c.masteries;
  check("weapon stats: to-hit, damage, properties; no mastery text before masteries are chosen",
    itemStatsLine(c, bowRow) === "+7 to hit · 1d6 + 4 piercing · Ammunition (80/320), Two-Handed", itemStatsLine(c, bowRow));
  c.masteries = ["Shortbow"];
  const dRow = itemOf(c, c.actions.find(a => a.name === "Dagger"));
  check("weapon stats: Mastery ✓ / not mastered", /Mastery: Vex ✓$/.test(itemStatsLine(c, bowRow)) && /Nick \(not mastered\)$/.test(itemStatsLine(c, dRow)), [itemStatsLine(c, bowRow), itemStatsLine(c, dRow)]);
  bowRow.equipped = false;
  check("weapon stats show the numbers in hand, even unequipped", /^\+7 to hit/.test(itemStatsLine(c, bowRow)));
  bowRow.equipped = true; bowRow.bonus = 1;
  check("weapon stats include the magic +1", /^\+8 to hit · 1d6 \+ 4 \+ 1 piercing/.test(itemStatsLine(c, bowRow)), itemStatsLine(c, bowRow));
  delete bowRow.bonus;
  check("armor stats: Leather 'AC 11 + DEX · Light armor'", itemStatsLine(c, leather) === "AC 11 + DEX · Light armor", itemStatsLine(c, leather));
  const plate = { id: uid(), name: "Plate Armor", qty: 1 }; c.equipment.push(plate);
  check("armor stats: Plate needs STR 15, Stealth DIS, no Heavy training for a Rogue",
    itemStatsLine(c, plate) === `AC 18 · Heavy armor · needs STR 15 (you have ${c.abilities.str}) · Stealth DIS · no Heavy armor training`, itemStatsLine(c, plate));
  const sh = { id: uid(), name: "Shield", qty: 1 }; c.equipment.push(sh);
  check("shield stats: +0 AC without Shield training (Rogue)", itemStatsLine(c, sh) === "+0 AC — no Shield training");
  check("plain items: no stats line", itemStatsLine(c, c.equipment.find(e => e.name === "Arrows")) === "");
  check("audit: a gone worn armor isn't 'more than one armor worn'", (() => { const extra = { id: uid(), name: "Hide Armor", qty: 1, equipped: true, gone: "sold" };
    c.equipment.push(extra); const ok = !auditCharacter(c).some(f => /More than one armor/.test(f.text)); c.equipment.pop(); return ok; })());
}

// Theme (#66) and portraits (#67): the pure parts
{
  check("theme: System follows the OS, Light / Dark don't; anything else = System",
    resolveTheme("system", true) === "dark" && resolveTheme("system", false) === "light" && resolveTheme("light", true) === "light" && resolveTheme("dark", false) === "dark"
    && themeChoice({}) === "system" && themeChoice({ theme: "sepia" }) === "system" && themeChoice({ theme: "dark" }) === "dark" && themeChoice(undefined) === "system");
  const PNG = "data:image/png;base64,iVBORw0KGgo=";
  PORTRAITS.cache.p1 = PNG;
  check("portraitSrc: inline picture, a stored one, a missing one, never anything else",
    portraitSrc({ portrait: PNG }) === PNG && portraitSrc({ portrait: "pic:p1" }) === PNG && portraitSrc({ portrait: "pic:zz" }) === ""
    && portraitSrc({ portrait: null }) === "" && portraitSrc({ portrait: "data:text/html;base64,PHNjcmlwdD4=" }) === "" && portraitSrc({}) === "");
  const ref = { name: "R", portrait: "pic:p1" }, out = withPortrait(ref);
  check("withPortrait: the picture inline in a copy; the character keeps its reference", out.portrait === PNG && ref.portrait === "pic:p1" && withPortrait({ portrait: PNG }).portrait === PNG
    && withPortrait({ portrait: "pic:zz" }).portrait === "pic:zz");
  check("portraitIdsIn: references only, each once", JSON.stringify(portraitIdsIn([ref, { portrait: "pic:p1" }, { portrait: PNG }, { portrait: "pic:p2" }, null])) === JSON.stringify(["p1", "p2"]));
  check("picturesToSweep: unused map and portrait keys only (other keys stay)",
    JSON.stringify(picturesToSweep(["portrait:p1", "portrait:p9", "map:m9", "snapshots", "backupHandle"], [ref], [], [])) === JSON.stringify(["portrait:p9", "map:m9"]));
  delete PORTRAITS.cache.p1;
}

// ---------- #31 edit in place: where each part of a computed number is changed (statWhere) ----------
{
  const c = seedRogue(); [migrateCharacterV7, migrateCharacterV8, migrateCharacterV9, migrateCharacterV10, migrateCharacterV11, migrateCharacterV12].forEach(f => f(c));
  const where = (t, label) => (statWhere(c, t).find(w => w.label === label) || {}).where || "";
  const armor = wornArmorRow(c);
  check("statWhere AC: the worn armor (WORN in the Equipment card) and the DEX score", armor && /WORN in the Equipment card/.test(where("ac", armor.name)) && /DEX box/.test(where("ac", "DEX score")));
  check("statWhere AC without armor: tick WORN on an armor", (armor.equipped = false, /no armor worn/.test(statWhere(c, "ac")[0].where)) && (armor.equipped = true));
  const ring = makeOption({ name: "Ring of Protection", applies: { mode: "none", tags: [], actionIds: [] }, modifiers: [{ target: "ac", op: "add", value: 1 }], source: { type: "custom", name: "" } });
  c.options.push(ring);
  check("statWhere: a sheet option is changed in Edit → Options", where("ac", "Ring of Protection") === "an option: Edit → Options");
  ring.source = { type: "item", name: armor.name, itemId: armor.id };
  check("statWhere: an item's option points at that item's ⚙", new RegExp(`belongs to ${armor.name}`).test(where("ac", "Ring of Protection")));
  c.options.pop();
  check("statWhere skill: score, expertise dot (Stealth)", /DEX box/.test(where("skill.Stealth", "DEX score")) && /tap Stealth in the Skills card/.test(where("skill.Stealth", "Proficiency")));
  check("statWhere save: score and the save dot", /CON box/.test(where("save.con", "CON score")) && /Saving Throws card/.test(where("save.con", "Proficiency")));
  c.state.conditions = ["Poisoned"]; c.state.exhaustion = 1;
  check("statWhere: conditions and Exhaustion → the Conditions card", where("skill.Stealth", "Poisoned") === "the Conditions card" && where("skill.Stealth", "Exhaustion 1") === "the Conditions card");
  c.state.effects = [{ id: "fx", name: "Longstrider", modifiers: [{ target: "speed", op: "add", value: 10 }], until: "manual" }];
  check("statWhere speed: base speed box and a temporary effect", /Speed box/.test(where("speed", "Base speed")) && /✕ End/.test(where("speed", "Longstrider")));
  check("statWhere init / passive: DEX and WIS scores", /DEX box/.test(where("init", "DEX score")) && /WIS box/.test(where("passive.Perception", "WIS score")));
}

// --- share by link (#18): async (CompressionStream), so it runs before the summary ---
const shareChecks = (async () => {
  const syl = seedCharacters()[0];
  syl.name = "Fëanor «the Bold» 🗡";
  const p = sharePayload(syl);
  check("share payload: no portrait, no Log, no journal by default", p.portrait === null && p.state.log.length === 0 && !("journal" in p) && syl.portrait);
  const z = await encodeShare(p), j = await encodeShare(p, { compress: false });
  check("encode: compressed '1z' where CompressionStream exists, plain '1j' on request; both base64url", z.startsWith("1z") && j.startsWith("1j") && /^[A-Za-z0-9_-]+$/.test(z + j) && z.length < j.length);
  check("decode: both round-trip exactly (non-ASCII names too)", JSON.stringify(await decodeShare(z)) === JSON.stringify(p) && JSON.stringify(await decodeShare(j)) === JSON.stringify(p));
  check("decode: trailing punctuation from a messenger is ignored", JSON.stringify(await decodeShare(z + ").")) === JSON.stringify(p));
  const why = async s => { try { await decodeShare(s); return "no error"; } catch (e) { return e.message; } };
  check("decode: a cut-off link says it's broken", /broken/.test(await why(z.slice(0, z.length >> 1))) && /broken/.test(await why(j.slice(0, j.length >> 1))));
  check("decode: not a link / a newer format say so", /isn't a character link/.test(await why("hello")) && /newer version/.test(await why("2zAAAA")));
  check("seed links stay well under the long-link warning", (await Promise.all(seedCharacters().map(c => encodeShare(sharePayload(c))))).every(s => s.length < SHARE_WARN / 2));
  syl.journal = { sessions: [{ id: "s1", n: 1, events: Array.from({ length: 80 }, (_, i) => ({ t: i, msg: "a long timeline entry " + i })) }],
    active: "s1", people: [{ id: "p1", name: "Brom" }], quests: [], pages: [], places: [{ id: "pl", name: "Waterdeep", map: { id: "m1", w: 10, h: 10 }, pins: [{ id: "x", x: 0.5, y: 0.5, placeId: "pl" }] }] };
  const pj = sharePayload(syl, { journal: true });
  check("with the journal: people kept; map, pins, running session and a long timeline left out", pj.journal.people[0].name === "Brom" && !pj.journal.places[0].map
    && !pj.journal.places[0].pins && pj.journal.active === null && !pj.journal.sessions[0].events && syl.journal.places[0].map);
})();

shareChecks.catch(e => { fails++; console.log("EXCEPTION:", e && e.message); }).then(() => {
  console.log(fails ? `\n${fails} FAILURES` : "\nALL TESTS PASSED");
  process.exit(fails ? 1 : 0);
});
