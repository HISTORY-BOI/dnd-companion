const { JSDOM } = require("jsdom");
const fs = require("fs");
const html = fs.readFileSync(require("path").join(__dirname, "..", "dnd-companion.html"), "utf8");
const errors = [], nativeDialogs = [];
const dom = new JSDOM(html, {
  runScripts: "dangerously",
  url: "http://localhost/app.html",
  beforeParse(window) {
    window.addEventListener("error", e => errors.push(e.message));
    // the app asks in its own dialogs (#64): a native one showing up is a bug
    window.confirm = window.alert = window.prompt = msg => { nativeDialogs.push(String(msg)); return true; };
  }
});
const w = dom.window, d = w.document;
const G = expr => w.eval(expr);
let fails = 0;
const check = (name, cond, extra) => { if (!cond) { fails++; console.log("FAIL:", name, extra ?? ""); } else console.log("ok:", name); };
const tick = () => new Promise(r => setTimeout(r, 0));
// Answer the app's own dialog layer (#dialogRoot) like a user would — true = the OK / Delete button,
// false = Cancel, a string = type it into the field first — then let the waiting code go on.
// Notices still open from earlier steps (uiAlert) are dismissed on the way.
const answer = async (reply = true) => {
  for (let n = 0; n < 10; n++) {
    await tick();
    const box = d.querySelector("#dialogRoot .dlg-layer:not(.leaving)");
    if (!box) return;
    const field = box.querySelector(".dlg-input"), cancel = box.querySelector('[data-role="cancel"]');
    if (field && typeof reply === "string") field.value = reply;
    (reply === false && cancel ? cancel : box.querySelector('[data-role="ok"]') || cancel).click();
  }
};

setTimeout(async () => {
  try {
    check("no window errors on load", errors.length === 0, errors);
    check("char select has 4 seeds", d.querySelectorAll("#charSelect option").length === 4);
    check("sheet renders HP", d.querySelector("#view-sheet").textContent.includes("38 / 38"));
    check("sheet shows AC 15", d.querySelector("#view-sheet .statrow .stat .v").textContent === "15");
    check("Sylas portrait on sheet", d.querySelector("#view-sheet img.portrait") !== null);
    check("resources hidden by default (resource-less mode)", !d.querySelector("#view-sheet").textContent.includes("Resources"));
    check("passive perception tile (Sylas 14)", [...d.querySelectorAll("#view-sheet .stat")].some(t => t.textContent.includes("Pass. Perc.") && t.textContent.includes("14")));
    check("skills card with expertise Stealth +10", [...d.querySelectorAll("#view-sheet .skill")].some(k => k.textContent.includes("Stealth") && k.textContent.includes("+10")));
    check("equipment card seeded", [...d.querySelectorAll("#view-sheet .equiprow")].length >= 5);
    check("coins shown", d.querySelector("#view-sheet .coinrow input") !== null);
    w.clearLog();
    check("clear log works", d.querySelector("#log").textContent.includes("Nothing yet"));


    G(`UI.tab="actions";render()`);
    check("rogue action list renders", d.querySelectorAll("#view-actions .actionitem").length >= 6);
    check("shows min-max damage", d.querySelector("#view-actions .dmg").textContent.trim().length > 0);

    const rogue = w.currentChar();
    const shortbow = rogue.actions.find(a => a.name === "Shortbow");
    w.openAction(shortbow.id);
    check("modal opened", d.querySelector(".modal h2") && d.querySelector(".modal h2").textContent.replace(/[☆★]/, "").trim() === "Shortbow");
    check("7 options shown (incl. Sharpshooter feat)", d.querySelectorAll(".optrow input").length === 7, d.querySelectorAll(".optrow input").length);
    check("Sharpshooter pre-checked (defaultOn)", [...d.querySelectorAll(".optrow")].some(r => r.textContent.includes("Sharpshooter") && r.querySelector("input").checked));
    check("Sharpshooter note in instructions", d.querySelector(".instructions").textContent.includes("Ignore Half/Three-Quarters Cover"));

    const sneak = rogue.options.find(o => o.name === "Sneak Attack");
    const steady = rogue.options.find(o => o.name === "Steady Aim");
    w.toggleOpt(sneak.id); w.toggleOpt(steady.id);
    const instr = d.querySelector(".instructions").textContent;
    check("instructions mention Advantage", /Advantage/.test(instr), instr.slice(0, 200));
    check("instructions mention 3d6", /3d6/.test(instr));
    check("min/avg/max shown", d.querySelector(".mmx") !== null);

    w.doAttackRoll();
    check("attack roll shown", /To hit/.test(d.querySelector(".rollout").textContent));
    w.doDamageRoll();
    check("damage roll shown", d.querySelectorAll(".rollout").length >= 2);
    w.doCommit();
    check("modal closed & back on sheet", G("UI.tab") === "sheet" && !d.querySelector(".modal"));
    check("bonus action marked used", d.querySelector(".econ.used") !== null);
    check("speed shows 0", d.querySelector("#view-sheet .statrow .stat .v.zeroed") !== null);
    check("log has entry", d.querySelector("#log").textContent.includes("Shortbow"));

    w.doNewTurn();
    check("new turn clears speed 0", d.querySelector("#view-sheet .stat .v.zeroed") === null);

    G(`DB.currentId = DB.characters.find(c=>c.name.includes("Eldrin")).id; render()`);
    check("wizard slots rendered", d.querySelectorAll("#view-sheet .slotrow").length >= 3);
    const wiz = w.currentChar();
    const fireball = wiz.actions.find(a => a.name === "Fireball");
    G(`UI.tab="actions";render()`);
    w.openAction(fireball.id);
    check("slot picker present", d.querySelector(".modal select") !== null);
    w.doCommit();
    check("fireball spent a L3 slot", wiz.state.slotsUsed[2] === 1, wiz.state.slotsUsed);

    G(`UI.tab="edit";render()`);
    check("edit: character form", d.querySelector("#view-edit fieldset") !== null);
    G(`UI.editTab="actions";renderEdit()`);
    check("edit: actions list", d.querySelectorAll("#view-edit .actionitem").length > 3);
    G('UI.editActionId="' + fireball.id + '";renderEdit()');
    check("edit: action form opens", d.querySelector("#view-edit .card textarea") !== null);
    G(`UI.editTab="options";UI.editOptionId=null;renderEdit()`);
    check("edit: options subtab renders", d.querySelector("#view-edit .btnrow") !== null);
    check("feat quick-pick present", d.querySelector("#featPick") !== null);
    const firstAction = w.currentChar().actions[0].id;
    w.eval(`UI.editTab="actions";UI.editActionId=null;renderEdit()`);
    check("drag handles present", d.querySelector("#view-edit .draghandle") !== null);
    // ▲▼ move within the item's edit group: "down" passes the next item of the SAME group
    const pair = G(`(() => { const ch = currentChar(), k = a => editGroup(ch, "actions", a).key;
      for (let i = 0; i < ch.actions.length; i++) { const j = ch.actions.findIndex((a, n) => n > i && k(a) === k(ch.actions[i])); if (j > 0) return [i, j]; }
      return null; })()`);
    const movedId = w.currentChar().actions[pair[0]].id;
    w.moveItem("actions", pair[0], 1);
    check("arrow sorting moved an action down within its group", w.currentChar().actions[pair[1]].id === movedId, pair);
    w.moveItem("actions", pair[1], -1);
    check("moved back up", w.currentChar().actions[pair[0]].id === movedId);
    w.eval(`UI.editTab="options";renderEdit()`);
    const optCountBefore = w.currentChar().options.length;
    const gwmIdx = G(`FEAT_LIBRARY.findIndex(f => f.name.startsWith("Great Weapon Master"))`);
    d.querySelector("#featPick").value = String(gwmIdx);
    w.addFeatFromLibrary();
    check("feat added as editable option", w.currentChar().options.length === optCountBefore + 1 && d.querySelector("#view-edit .card textarea") !== null);

    // Feats that change no roll land under Actions as reference cards instead.
    w.eval(`UI.editTab="options";renderEdit()`);
    const actCountBefore = w.currentChar().actions.length;
    const optCountBefore2 = w.currentChar().options.length;
    const toughIdx = G(`FEAT_LIBRARY.findIndex(f => f.name.startsWith("Tough"))`);
    d.querySelector("#featPick").value = String(toughIdx);
    w.addFeatFromLibrary();
    check("reference feat added as feature action",
      w.currentChar().actions.length === actCountBefore + 1 &&
      w.currentChar().options.length === optCountBefore2 &&
      w.currentChar().actions[w.currentChar().actions.length - 1].kind === "feature");
    check("feat library complete", G("FEAT_LIBRARY.length") === 75);

    // --- multiclass: hidden while single-class, preview, apply, remove ---
    w.eval(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab="edit"; UI.editTab="character"; render()`);
    const editHtml = () => d.querySelector("#view-edit").innerHTML;
    check("single class: no multiclass UI", !/Hit Die<\/span>|Multiclass requirements|Cast as/.test(editHtml()) && /Hit die <select/.test(editHtml()));
    check("level-up button present", /Level up…/.test(editHtml()));
    const sylBefore = JSON.stringify(w.currentChar());
    w.openLevelUp();
    w.eval(`UI.modal.cls = "Ranger"; renderLevelUpModal()`);
    const lv = d.querySelector("#modalRoot").textContent;
    check("preview modal shows Ranger features + slots", /Favored Enemy/.test(lv) && /2×L1/.test(lv) && /Martial weapons/.test(lv), lv.slice(0, 300));
    check("preview modal warns about WIS 13 (Sylas has 13 — ok)", /Requirements met/.test(lv));
    check("preview changes nothing", JSON.stringify(w.currentChar()) === sylBefore);
    check("Apply locked until the multiclass skill is picked", d.querySelector("#modalRoot button.primary").disabled && /choose 1 skill/.test(d.querySelector("#modalRoot").textContent));
    w.luToggle("skills", "Survival", 1);
    check("Rogue 2 + Ranger 2 = 4 mastery picks asked (none chosen yet)", /Weapon Mastery/.test(d.querySelector("#modalRoot").textContent) && w.eval("validateLevelUp(currentChar(),'Ranger',UI.modal.lu).ctx.masteryNeed") === 4);
    w.eval("validateLevelUp(currentChar(),'Ranger',UI.modal.lu).ctx.masteryPool.slice(0, 4).forEach(x => luToggle('masteries', x.name, 4))");
    check("…then unlocked", !d.querySelector("#modalRoot button.primary").disabled, w.eval("JSON.stringify(validateLevelUp(currentChar(), 'Ranger', UI.modal.lu).problems)"));
    w.applyLevelUp();
    const syl = w.currentChar();
    check("apply: Rogue 5 / Ranger 1", syl.classes.length === 2 && syl.classes[1].cls === "Ranger" && syl.classes[1].level === 1);
    check("apply: +8 max HP, spell ability WIS", syl.maxHp === 46 && syl.spellAbility === "wis", syl.maxHp + " " + syl.spellAbility);
    check("apply: Hunter's Mark spell + option added", syl.actions.some(a => a.name === "Hunter's Mark" && a.spellClass === "Ranger") && syl.options.some(o => /^Hunter's Mark: marked target/.test(o.name)));
    check("apply: no duplicate Rogue features", syl.options.filter(o => /^Sneak Attack/.test(o.name)).length === 1);
    w.eval(`UI.tab="edit"; render()`);
    check("multiclass UI appears", /d10 Hit Die/.test(editHtml()) && /Spell slots of a level-1 Ranger/.test(editHtml()) && !/Hit die <select/.test(editHtml()));
    w.eval(`UI.tab="sheet"; render()`);
    const sheet = d.querySelector("#view-sheet").textContent;
    check("sheet: split Hit Dice + 2 slot pips", /Hit dice \(d8\): 5 \/ 5/.test(sheet) && /Hit dice \(d10\): 1 \/ 1/.test(sheet) && [...d.querySelectorAll("#view-sheet .slotrow")].filter(r => r.querySelector(".lvl")).reduce((n, r) => n + r.querySelectorAll(".pip").length, 0) === 2, sheet.match(/Hit dice[^\n]*/g));
    check("Favored Enemy: Hunter's Mark has 2 free casts on the sheet", [...d.querySelectorAll("#view-sheet .slotrow")].some(r => r.textContent.includes("Hunter's Mark") && r.querySelectorAll(".pip").length === 2));
    const hm = syl.actions.find(a => a.name === "Hunter's Mark");
    const rHm = G(`resolveSelection(currentChar(), currentChar().actions.find(a => a.name === "Hunter's Mark"), { opts: new Set(), slotLevel: 1, optSlots: {} })`);
    check("Hunter's Mark: bonus action + level-1 slot", rHm.costs.some(c => c.kind === "slot" && c.level === 1) && rHm.costs.some(c => c.time === "bonus"));
    const bowR = G(`(() => { const ch = currentChar(); const bow = ch.actions.find(a => a.name === "Shortbow"); const hmo = ch.options.find(o => /^Hunter's Mark: marked/.test(o.name));
      return resolveSelection(ch, bow, { opts: new Set([hmo.id, ch.options.find(o => o.name === "Sneak Attack").id]), slotLevel: null, optSlots: {} }); })()`);
    check("Shortbow + Sneak Attack + Hunter's Mark: 3d6 sneak + 1d6 force", bowR.damage.some(g => g.type === "force") && bowR.stats.max === 6 + 4 + 18 + 6, JSON.stringify(bowR.stats));
    w.eval(`UI.tab="edit"; render()`);
    const nBefore = syl.actions.length + syl.options.length;
    w.removeClass(1); await answer();
    check("remove Ranger: back to single class, Ranger items gone", w.currentChar().classes.length === 1 &&
      !w.currentChar().actions.some(a => a.name === "Hunter's Mark") && w.currentChar().actions.length + w.currentChar().options.length < nBefore);
    check("single-class UI restored", /Hit die <select/.test(editHtml()) && !/d10 Hit Die/.test(editHtml()));

    // Features card: passive features by default, "Show on sheet" overrides, expand state survives re-render
    w.menuAction("new"); w.crBlank(); await answer();
    G(`currentChar().classes=[{cls:"Rogue",subclass:"",level:7}]; addClassFeatures("Rogue","",7,currentChar()); addSpecies("Elf"); UI.tab="sheet"; render()`);
    const featNames = () => [...d.querySelectorAll("#view-sheet .featrow summary b")].map(b => b.textContent);
    const nSpecies = G(`currentChar().actions.length + currentChar().options.length`);
    G(`addSpecies("Elf")`);
    check("adding a species twice doesn't duplicate traits", G(`currentChar().actions.length + currentChar().options.length`) === nSpecies);
    check("features card lists passives (Evasion, Darkvision)", featNames().includes("Evasion") && featNames().some(n => n.startsWith("Darkvision")), featNames());
    check("features card skips triggered ones (Cunning Action, Uncanny Dodge)", !featNames().includes("Cunning Action") && !featNames().includes("Uncanny Dodge"));
    const cunning = G(`currentChar().actions.find(a=>a.name.startsWith("Cunning Action"))`);
    G(`UI.tab="edit"; UI.editTab="actions"; UI.editActionId="${cunning.id}"; render()`);
    const sheetBox = [...d.querySelectorAll("#view-edit label")].find(l => l.textContent.trim().startsWith("Show on sheet"));
    check("Show on sheet checkbox in action editor (unticked for Cunning Action)", sheetBox && sheetBox.querySelector("input").checked === false);
    w.updAction(cunning.id, "onSheet", true);
    const evasion = G(`currentChar().actions.find(a=>a.name.startsWith("Evasion")).id`);
    w.updAction(evasion, "onSheet", false);
    G(`UI.editActionId=null; UI.tab="sheet"; render()`);
    check("ticking/unticking moves features in/out", featNames().includes("Cunning Action") && !featNames().includes("Evasion"));
    const row = d.querySelector("#view-sheet details.featrow");
    row.open = true; w.toggleFeatureRow(G(`currentChar().actions.filter(showOnSheet)[0].id`), true);
    G("renderSheet()");
    check("expanded feature stays open after re-render", d.querySelector("#view-sheet details.featrow").open === true);
    G(`addBackground("Acolyte"); currentChar().options.push(featOption("Sharpshooter")); UI.tab="sheet"; render()`);
    const groupLabels = () => [...d.querySelectorAll("#view-sheet details.featgroup > summary")].map(s => s.textContent.replace(/[›\d]/g, "").trim());
    check("features grouped: Rogue, Elf, Feats", JSON.stringify(groupLabels()) === JSON.stringify(["Rogue", "Elf", "Feats"]), groupLabels());
    const featGroup = [...d.querySelectorAll("#view-sheet details.featgroup")].find(g => g.querySelector("summary").textContent.includes("Feats"));
    check("feat option chip sits in the Feats group", featGroup.querySelector(".featchips") && featGroup.textContent.includes("Sharpshooter"));
    w.toggleFeatGroup("species", false); G("renderSheet()");
    const elfGroup = () => [...d.querySelectorAll("#view-sheet details.featgroup")].find(g => g.querySelector("summary").textContent.includes("Elf"));
    check("folded group stays folded after re-render, others open", elfGroup().open === false && d.querySelector("#view-sheet details.featgroup").open === true);
    w.toggleFeatGroup("species", true); G("renderSheet()");
    check("unfold group again", elfGroup().open === true);
    // background tool → proficient item; manual add with the Proficient checkbox
    check("background tool is proficient", G(`currentChar().equipment.find(e=>e.name==="Calligrapher's Supplies").prof`) === true);
    d.querySelector("#newEquip").value = "Thieves' Tools"; d.querySelector("#newEquipProf").checked = true; w.addEquip();
    d.querySelector("#newEquip").value = "Rope"; w.addEquip();
    const eqRow = n => [...d.querySelectorAll("#view-sheet .equiprow")].find(r => r.querySelector(".eqname").textContent.startsWith(n));
    check("PROF tag on proficient items only", !!eqRow("Thieves' Tools").querySelector(".proftag") && !eqRow("Rope").querySelector(".proftag"));
    // Heroic Inspiration: manual toggle, kept by rests, Human Resourceful regains it on a Long Rest
    w.setInspiration(true);
    check("inspiration toggle on", G("currentChar().state.inspiration") === true && d.querySelector("#view-sheet .inspo input").checked);
    G("doShortRest(); doLongRest()");
    check("rests don't clear inspiration", G("currentChar().state.inspiration") === true);
    w.setInspiration(false); G("doLongRest()");
    check("non-Human doesn't regain it on long rest", G("currentChar().state.inspiration") === false);
    G(`addSpecies("Human"); doLongRest()`);
    check("Human Resourceful: inspiration on long rest", G("currentChar().state.inspiration") === true);
    w.menuAction("delete"); await answer();

    // ---- Roadmap 1/2/4/7/8: saves, death saves, concentration, tap-to-roll, undo ----
    const realRandom = w.Math.random;
    const dice = (...d20s) => { const q = d20s.map(n => (n - 1) / 20 + 0.001); w.Math.random = () => q.length ? q.shift() : 0.5; };
    G(`DB.currentId=DB.characters.find(c=>c.name.startsWith("Sylas")).id; UI.tab="sheet"; UI.undo=null; render()`);
    const saveTile = ab => [...d.querySelectorAll("#view-sheet .save")].find(b => b.textContent.includes(ab));
    check("saves: Rogue proficient in DEX/INT (DEX +7, INT +4, STR +0)", saveTile("DEX").classList.contains("trained") &&
      saveTile("DEX").textContent.includes("+7") && saveTile("INT").textContent.includes("+4") && !saveTile("STR").classList.contains("trained"));
    dice(11); w.rollSave("dex");
    check("tap-to-roll save: 11 + 7 = 18 in the log", G("currentChar().state.log[0].msg").includes("Dexterity save: 18"), G("currentChar().state.log[0].msg"));
    dice(5, 17); w.setNextRoll(1); w.rollSkill("Stealth");
    check("next-roll ADV takes the higher d20 (17 + 10 = 27), then resets", G("currentChar().state.log[0].msg").includes("Stealth: 27") && G("UI.nextRoll") === 0, G("currentChar().state.log[0].msg"));
    dice(20); w.rollInitiative();
    check("initiative roll + natural 20 note", /Initiative: 24 .*natural 20/.test(G("currentChar().state.log[0].msg")), G("currentChar().state.log[0].msg"));
    check("rolling doesn't create an undo step", G("UI.undo") === null && d.querySelector("#undoBtn").classList.contains("hidden"));
    G(`UI.tab="edit"; UI.editTab="character"; render()`);
    w.toggleSaveProf("con", true);
    check("edit: extra save proficiency (Resilient)", JSON.stringify(G("saveProfs(currentChar())")) === JSON.stringify(["dex", "con", "int"]));
    G("updChar('saveProfs', undefined)");
    check("edit: reset save proficiencies to class default", JSON.stringify(G("saveProfs(currentChar())")) === JSON.stringify(["dex", "int"]));
    G(`UI.tab="sheet"; render()`);
    check("protection template adds +1 to saves", G(`(() => { const t = ITEM_TEMPLATES.find(t => t.label.startsWith("Protection")); return t.o.modifiers.some(m => m.target === "save.all" && m.op === "add" && m.value === 1); })()`) === true);

    // undo
    G("doLongRest(); UI.undo = null");
    const fullHp = G("currentChar().state.hp");
    w.adjustHp(-5);
    check("undo button appears after a change", !d.querySelector("#undoBtn").classList.contains("hidden") && G("currentChar().state.hp") === fullHp - 5);
    w.undoLast();
    check("undo restores HP, logs it, hides the button", G("currentChar().state.hp") === fullHp && G("currentChar().state.log[0].msg").includes("Undone: 5 damage") &&
      G("currentChar().state.log").some(l => l.msg.includes("Initiative")) && d.querySelector("#undoBtn").classList.contains("hidden"));
    G("toggleEcon('bonus'); doNewTurn(); undoLast()");
    check("undo New turn brings the spent bonus action back", G("currentChar().state.econ.bonus") === true);
    G("doNewTurn()");

    // concentration
    G(`currentChar().state.flags.push({ id: "c1", label: "Concentration: Bless", clear: "manual" }); renderSheet()`);
    w.adjustHp(-5); w.adjustHp(-17);
    check("damage while concentrating → CON save DC 11 (22 damage)", d.querySelector("#view-sheet .alertbox") && d.querySelector("#view-sheet .alertbox").textContent.includes("DC 11"));
    dice(3); w.rollConcentration();   // 3 + CON save +2 = 5 < 11
    check("failed concentration roll ends the spell", !G("currentChar().state.flags").some(f => f.label.startsWith("Concentration")) && !d.querySelector("#view-sheet .alertbox"));
    w.undoLast();
    check("undo brings the concentration back", G("currentChar().state.flags").some(f => f.label === "Concentration: Bless") && G("currentChar().state.concCheck.damage") === 22);
    w.resolveConcentration(true);
    check("'Kept it' clears the prompt, spell stays", G("currentChar().state.concCheck") === null && G("currentChar().state.flags").some(f => f.label === "Concentration: Bless"));
    G(`(() => { const ch = currentChar(); const sf = spellFromLibrary("Shield of Faith", ch); commitSelection(ch, sf, { opts: new Set(), slotLevel: 1, optSlots: {} }, resolveSelection(ch, sf, { opts: new Set(), slotLevel: 1, optSlots: {} })); })()`);
    check("a second Concentration spell replaces the first", JSON.stringify(G("concentrationFlags(currentChar()).map(f => f.label)")) === JSON.stringify(["Concentration: Shield of Faith"]));

    // death saves
    w.adjustHp(-100);
    check("dropping to 0 HP ends Concentration and shows death saves", G("concentrationFlags(currentChar()).length") === 0 && d.querySelector("#view-sheet .alertbox.death") !== null);
    dice(12); w.rollDeathSave();
    dice(1); w.rollDeathSave();
    check("death saves: 12 = success, natural 1 = two failures", JSON.stringify(G("currentChar().state.death")) === JSON.stringify({ s: 1, f: 2 }), JSON.stringify(G("currentChar().state.death")) + " " + G("currentChar().state.log.slice(0,3).map(l=>l.msg).join(' | ')") + " savestat " + JSON.stringify(G("computeStat(currentChar(),'save.death')")));
    w.adjustHp(-3);
    check("damage at 0 HP = third failure → Dead", G("currentChar().state.death.f") === 3 && d.querySelector("#view-sheet .dead") !== null);
    w.undoLast(); w.setDeathPip("f", 2);
    check("tapping the last filled pip clears it", G("currentChar().state.death.f") === 1);
    dice(20); w.rollDeathSave();
    check("natural 20: back up with 1 HP, death saves reset", G("currentChar().state.hp") === 1 && G("currentChar().state.death.f") === 0 && !d.querySelector("#view-sheet .alertbox.death"));
    // Exhaustion on the sheet
    G("doLongRest(); UI.undo = null");
    w.setExhaustion(1);
    check("saves hint names Exhaustion as the source (not 'items')", /Includes −2 Exhaustion 1|Includes -2 Exhaustion 1/.test(d.querySelector("#view-sheet").textContent));
    w.setExhaustion(1);
    w.setExhaustion(3);
    const xOn = () => d.querySelectorAll("#view-sheet .xpip.on").length;
    check("exhaustion: 3 pips, chip in the name card, speed tile reduced", xOn() === 3 &&
      d.querySelector("#view-sheet .condchip").textContent.includes("Exhaustion 3") &&
      [...d.querySelectorAll("#view-sheet .stat")].some(t => t.textContent.includes("Speed") && t.textContent.includes(String(G("currentChar().speed") - 15))));
    w.setExhaustion(3);
    check("exhaustion: tapping the current level lowers it", G("currentChar().state.exhaustion") === 2 && xOn() === 2);
    w.undoLast();
    check("exhaustion: undo", G("currentChar().state.exhaustion") === 3);
    G("doLongRest()");
    check("exhaustion: long rest −1 (logged)", G("currentChar().state.exhaustion") === 2 && G("currentChar().state.log").some(l => l.msg.includes("Exhaustion 3 → 2")));
    w.setExhaustion(6);
    check("exhaustion 6: death shown", d.querySelector("#view-sheet .condchip.dead") !== null && d.querySelector("#view-sheet .dead") !== null);
    w.setExhaustion(1); w.setExhaustion(1);
    check("exhaustion cleared", G("currentChar().state.exhaustion") === 0 && !d.querySelector("#view-sheet .condchip"));
    // Conditions on the sheet
    G(`doLongRest(); currentChar().state.conditions = []; UI.undo = null; renderSheet()`);
    const condBtn = n => [...d.querySelectorAll("#view-sheet .condbtn")].find(b => b.textContent.startsWith(n));
    check("conditions card lists the 14 toggles", d.querySelectorAll("#view-sheet .condbtn").length === 14);
    G(`currentChar().state.flags.push({ id: "cc", label: "Concentration: Bless", clear: "manual" })`);
    condBtn("Stunned").click();
    check("Stunned: Incapacitated shown 'via Stunned', Concentration broken", condBtn("Incapacitated").classList.contains("implied") &&
      condBtn("Incapacitated").textContent.includes("via Stunned") && G("concentrationFlags(currentChar()).length") === 0);
    const dexTile = [...d.querySelectorAll("#view-sheet .save")].find(b => b.textContent.includes("DEX"));
    check("Stunned: DEX save tile shows 'fail'", dexTile.querySelector(".failtag") !== null);
    w.rollSave("dex");
    check("rolling an auto-failed save logs it, no d20", /Dexterity save: automatically fails \(Stunned\)/.test(G("currentChar().state.log[0].msg")));
    check("combat bar shows the condition", d.querySelector("#view-sheet .combatbar").textContent.includes("Stunned"));
    w.undoLast(); w.undoLast();
    check("undo removes it again (and the roll took no undo step)", !G("currentChar().state.conditions").includes("Stunned"));
    G("currentChar().state.conditions = []; currentChar().state.flags = []; doLongRest()");
    w.adjustHp(-500);
    check("0 HP → Unconscious automatically", G("currentChar().state.conditions").includes("Unconscious"));
    w.adjustHp(3);
    check("healed → Unconscious ends, still Prone", !G("currentChar().state.conditions").includes("Unconscious") && G("currentChar().state.conditions").includes("Prone"));
    G("currentChar().state.conditions = []; doLongRest()");
    w.Math.random = realRandom;
    G("doLongRest()");

    // ---- coherency fixes found on a real export (Finarfin) ----
    w.menuAction("new"); w.crBlank(); await answer();
    G(`(() => { const ch = currentChar(); ch.classes = [{ cls: "Rogue", subclass: "Assassin", level: 5 }]; ch.speed = 35;
      ch.options.push(makeOption({ name: "Assassinate (first round)" })); addClassFeatures("Rogue", "Assassin", 5, ch); addSpecies("Elf"); })()`);
    check("add class features skips a feature already there under another suffix", G(`currentChar().options.filter(o => o.name.startsWith("Assassinate")).length`) === 1);
    check("adding a species never lowers a hand-set Speed (Wood Elf 35)", G("currentChar().speed") === 35);
    G(`addSpecies("Goliath")`);
    check("…but raises a lower one (Goliath 35 stays 35, Human would not lower it)", G("currentChar().speed") === 35);
    w.menuAction("delete"); await answer();

    // ---- combat bar (#27), action-economy grouping (#28), slot pips (#29), two columns (#30) ----
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "sheet"; doLongRest(); doNewTurn(); render()`);
    const bar = () => d.querySelector("#view-sheet .combatbar");
    check("combat bar shows HP and AC", bar() && bar().textContent.includes(String(G("currentChar().state.hp"))) && bar().textContent.includes(String(G("computeStat(currentChar(), \"ac\").total"))));
    bar().querySelectorAll(".cb-econ button")[1].click();
    check("combat bar B toggles the bonus action", G("currentChar().state.econ.bonus") === true && bar().querySelectorAll(".cb-econ button")[1].classList.contains("used"));
    G("doNewTurn()");
    check("sheet sits in two columns' wrappers (CSS decides the layout)", d.querySelectorAll("#view-sheet .sheetcols > .col").length === 2 && d.querySelector("main").classList.contains("wide"));
    G(`UI.tab = "actions"; DB.settings.actionsGroupBy = "economy"; toggleEcon("bonus"); render()`);
    const heads = () => [...d.querySelectorAll("#view-actions .grouphead")].map(h => h.textContent.trim());
    check("actions grouped by economy, used bonus action flagged", heads()[0].startsWith("Action") && heads().some(h => h.startsWith("Bonus Action") && h.includes("used this turn")), heads());
    G(`DB.settings.actionsGroupBy = "type"; DB.currentId = DB.characters.find(c => c.name.startsWith("Eldrin")).id; render()`);
    check("spell-level headings carry slot pips", [...d.querySelectorAll("#view-actions .grouphead")].some(h => /Level 1 Spells/.test(h.textContent) && h.querySelector(".headpips")), heads());
    check("main drops the wide class outside the sheet", !d.querySelector("main").classList.contains("wide"));
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; doNewTurn(); UI.tab = "sheet"; render()`);

    // ---- number breakdown (#22) ----
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "sheet"; render()`);
    const stealthBtn = [...d.querySelectorAll("#view-sheet .skill")].find(b => b.textContent.includes("Stealth"));
    check("skill tooltip carries the breakdown", /Stealth.*DEX modifier \+4/.test(stealthBtn.getAttribute("title")), stealthBtn.getAttribute("title"));
    stealthBtn.dispatchEvent(new w.MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    check("right-click / hold opens the breakdown sheet", /How this number is made up/.test(d.querySelector("#modalRoot").textContent) && d.querySelector("#modalRoot .bdtable") !== null);
    G("closeModal()");
    G("HOLD.fired = true");
    const logLen = G("currentChar().state.log.length");
    stealthBtn.click();
    check("the click right after a hold doesn't roll", G("currentChar().state.log.length") === logLen && G("HOLD.fired") === false);
    [...d.querySelectorAll("#view-sheet .stat")].find(b => b.textContent.includes("AC")).click();
    check("tapping AC opens its breakdown", /Armor Class/.test(d.querySelector("#modalRoot").textContent));
    G("closeModal()");

    // ---- grouped, searchable Edit lists ----
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "edit"; UI.editTab = "actions"; UI.editActionId = null; UI.editQuery = {}; render()`);
    const groupKeys = () => [...d.querySelectorAll("#view-edit details.editgroup")].map(g => g.dataset.key);
    check("edit actions grouped: weapons first, then Rogue", groupKeys()[0] === "weapons" && groupKeys().includes("class:Rogue"), groupKeys());
    const order = () => G("currentChar().actions.map(a => a.name)").join(",");
    const before = order();
    const lastWeapon = G(`currentChar().actions.map(a => a.kind).lastIndexOf("weapon")`);
    w.moveItem("actions", lastWeapon, 1);
    check("▼ on the last weapon does nothing (no other weapon below)", order() === before);
    w.filterEditList("actions", "dodge");
    const visible = [...d.querySelectorAll("#view-edit .actionitem:not(.hidden)")].map(r => r.dataset.name);
    check("search filters rows and hides empty groups", JSON.stringify(visible) === JSON.stringify(["uncanny dodge"]) &&
      d.querySelector('#view-edit details.editgroup[data-key="weapons"]').classList.contains("hidden"), visible);
    w.filterEditList("actions", "");
    w.toggleEditGroup("actions", "weapons", false); G("renderEdit()");
    check("folded group stays folded after re-render", !d.querySelector('#view-edit details.editgroup[data-key="weapons"]').open);
    G(`UI.editActionId = currentChar().actions.find(a => a.kind === "weapon").id; renderEdit()`);
    check("…but opens when one of its items is being edited", d.querySelector('#view-edit details.editgroup[data-key="weapons"]').open);
    G(`UI.editActionId = null; UI.closedEditGroups.clear(); UI.editTab = "options"; renderEdit()`);
    check("edit options grouped (Rogue, Feats)", groupKeys().includes("class:Rogue") && groupKeys().includes("feat"), groupKeys());

    // ---- free casts in the UI ----
    w.menuAction("new"); w.crBlank(); await answer();
    G(`(() => { const ch = currentChar(); ch.actions.push(spellFromLibrary("Longstrider", ch)); UI.tab = "edit"; UI.editTab = "actions"; UI.editActionId = ch.actions[0].id; render(); })()`);
    const freeBox = () => [...d.querySelectorAll("#view-edit label")].find(l => l.textContent.trim().startsWith("Free cast without a slot"));
    check("spell editor offers 'Free cast without a slot'", !!freeBox());
    freeBox().querySelector("input").checked = true; freeBox().querySelector("input").dispatchEvent(new w.Event("change"));
    check("ticking it sets 1 × per Long Rest", JSON.stringify(G("currentChar().actions[0].freeCast")) === JSON.stringify({ uses: 1, reset: "long" }));
    G(`UI.editActionId = null; UI.tab = "sheet"; render(); openAction(currentChar().actions[0].id)`);
    const modalTxt = () => d.querySelector("#modalRoot").textContent;
    check("Use dialog defaults to the free cast", /Free cast \(1\/1\)/.test(modalTxt()) && !/Cast with slot/.test(modalTxt()));
    G("doCommit()");
    check("after Use: free cast spent, pip shown on the sheet, no slot touched",
      G("freeCastLeft(currentChar(), currentChar().actions[0])") === 0 && d.querySelector("#view-sheet").textContent.includes("Free Casts") &&
      JSON.stringify(G("currentChar().state.slotsUsed")) === JSON.stringify([0,0,0,0,0,0,0,0,0]));
    w.undoLast();
    check("undo gives the free cast back", G("freeCastLeft(currentChar(), currentChar().actions[0])") === 1);
    w.menuAction("delete"); await answer();

    // ---- explicit sources (v7, roadmap #33) ----
    w.menuAction("new"); w.crBlank(); await answer();
    G(`(() => { const ch = currentChar(); ch.classes = [{ cls: "Rogue", subclass: "Assassin", level: 5 }];
      addClassFeatures("Rogue", "Assassin", 5, ch); addSpecies("Elf"); addBackground("Acolyte");
      ch.options.push(featOption("Sharpshooter")); ch.actions.push(weaponAction("Shortbow")); ch.actions.push(spellFromLibrary("Bless", ch)); })()`);
    const src = n => G(`(() => { const x = [...currentChar().actions, ...currentChar().options].find(x => x.name.startsWith(${JSON.stringify(n)})); return x && x.source; })()`);
    check("every created item has a source", G(`[...currentChar().actions, ...currentChar().options].every(x => x.source && x.source.type)`));
    check("class feature: Rogue, no sub", JSON.stringify(src("Sneak Attack")) === JSON.stringify({ type: "class", name: "Rogue" }), src("Sneak Attack"));
    check("subclass feature: sub Assassin", JSON.stringify(src("Assassinate")) === JSON.stringify({ type: "class", name: "Rogue", sub: "Assassin" }), src("Assassinate"));
    check("species trait: Elf", src("Darkvision").type === "species" && src("Darkvision").name === "Elf");
    check("background feat: via Acolyte", JSON.stringify(src("Magic Initiate")) === JSON.stringify({ type: "feat", name: "Magic Initiate", via: "Acolyte" }), src("Magic Initiate"));
    check("weapon / spell / feat sources", src("Shortbow").type === "item" && src("Bless").type === "spell" && src("Sharpshooter").type === "feat");
    check("no fromClass left on new items", !G(`[...currentChar().actions, ...currentChar().options].some(x => "fromClass" in x)`));
    G(`currentChar().classes.push({ cls: "Ranger", subclass: "", level: 1 }); addClassFeatures("Ranger", "", 1, currentChar())`);
    check("granted spell is sourced to its class", src("Hunter's Mark").type === "class" && src("Hunter's Mark").name === "Ranger");
    check("classItems reads source (Ranger items only)", G(`classItems(currentChar(), "Ranger").actions.every(a => a.source.name === "Ranger" || a.spellClass === "Ranger")`) &&
      G(`classItems(currentChar(), "Ranger").actions.length`) > 0 && !G(`classItems(currentChar(), "Ranger").actions.some(a => a.name.startsWith("Sneak"))`));
    w.menuAction("delete"); await answer();
    const oldRogue = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "fixtures", "characters-v6.json"), "utf8")).find(c => c.name.startsWith("Sylas"));
    oldRogue.id = "v6sylas"; oldRogue.name = "Imported Sylas";
    w.importJson(JSON.stringify(oldRogue));
    check("v6 import: sources inferred (Sneak Attack → Rogue)", src("Sneak Attack").name === "Rogue" && G(`currentChar().actions.every(a => a.source)`));
    w.menuAction("delete"); await answer();

    // languages (Edit → Character) and notes (sheet), v6
    G(`DB.currentId=DB.characters.find(c=>c.name.startsWith("Sylas")).id; UI.tab="edit"; UI.editTab="character"; render()`);
    check("Sylas knows Common + Thieves' Cant", JSON.stringify(G("currentChar().languages")) === JSON.stringify(["Common", "Thieves' Cant"]));
    check("languages fieldset in Edit → Character", d.querySelector("#newLang") !== null && d.querySelectorAll("#langList option").length === 17);
    w.addLanguage("Elvish"); w.addLanguage("elvish"); w.addLanguage("  ");
    check("add language (deduped, blank ignored)", G("currentChar().languages.length") === 3 && d.querySelectorAll("#view-edit .flag.lang").length === 3);
    w.removeLanguage(1);
    check("remove language", JSON.stringify(G("currentChar().languages")) === JSON.stringify(["Common", "Elvish"]));
    G(`UI.tab="sheet"; render()`);
    check("sheet shows languages", d.querySelector("#view-sheet .langline").textContent.includes("Common, Elvish"));
    const notes = d.querySelector("#view-sheet textarea.notes");
    notes.value = "Owes <Bram> 5 gp"; notes.dispatchEvent(new w.Event("input"));
    check("notes saved on input", G("currentChar().notes") === "Owes <Bram> 5 gp" && JSON.parse(w.localStorage.getItem(G("STORE_KEY"))).characters.some(c => c.notes === "Owes <Bram> 5 gp"));
    G("renderSheet()");
    check("notes survive re-render, escaped", d.querySelector("#view-sheet textarea.notes").value === "Owes <Bram> 5 gp");
    const old = G(`(() => { const c = JSON.parse(JSON.stringify(currentChar())); delete c.languages; delete c.notes; c.id = "old1"; return c; })()`);
    w.importJson(JSON.stringify(old));
    check("import of pre-v6 file backfills languages/notes", G(`currentChar().notes === "" && currentChar().languages.includes("Thieves' Cant")`));
    w.menuAction("delete"); await answer();

    w.menuAction("new"); w.crBlank(); await answer();
    check("new character created", G("DB.characters.length") === 5);
    w.menuAction("delete"); await answer();
    check("character deleted again", G("DB.characters.length") === 4);

    { // Character creation dialog (roadmap #37 phases 3-4)
    const go = k => w.crGo(G(`CR_STEPS.findIndex(s => s.key === "${k}")`));
    const nBefore = G("DB.characters.length"), dbBefore = G("JSON.stringify(DB.characters)");
    w.menuAction("new");
    const modal = () => d.querySelector("#modalRoot .modal-body");
    check("New opens the creation dialog", G("UI.modal && UI.modal.kind") === "create" && /New character/.test(modal().textContent));
    check("10 step pills, Create not offered on step 1", modal().querySelectorAll(".crstep").length === 10 && !/Create character/.test(modal().textContent));
    w.closeModal();
    check("Cancel leaves the characters untouched", G("DB.characters.length") === nBefore && G("JSON.stringify(DB.characters)") === dbBefore);
    w.menuAction("new");
    const input = modal().querySelector("input[type=text]"); input.value = "Ilsa"; input.dispatchEvent(new w.Event("input"));
    go("class"); w.crPickClass("Cleric");
    check("class step shows the Cleric traits and skill list", /Wisdom, Charisma/.test(modal().textContent) && modal().querySelectorAll(".crgrid .crcheck").length === 5);
    ["Insight", "Medicine"].forEach(s => w.crToggle("skills", s, 2));
    w.crChoice("Divine Order", "Protector");
    check("class step complete → ✓ pill", modal().querySelectorAll(".crstep")[1].classList.contains("ok"));
    go("background"); w.crPickBackground("Acolyte");
    check("background overlap greys the class skill: Insight dropped", G("UI.modal.draft.skills.join()") === "Medicine");
    go("class");
    const insight = [...modal().querySelectorAll(".crcheck")].find(l => l.textContent.startsWith("Insight"));
    check("…and is disabled with the reason", insight.classList.contains("dis") && /from Acolyte/.test(insight.textContent));
    w.crToggle("skills", "Persuasion", 2);
    go("species"); w.crPickSpecies("Dwarf");
    go("languages"); ["Dwarvish", "Giant"].forEach(l => w.crToggle("languages", l, 3));
    go("abilities");
    check("abilities preset to the Cleric's array", G("JSON.stringify(UI.modal.draft.base)") === JSON.stringify({ str: 14, dex: 8, con: 13, int: 10, wis: 15, cha: 12 }));
    w.crSwap("wis", 14);
    check("picking a score swaps it", G("UI.modal.draft.base.wis") === 14 && G("UI.modal.draft.base.str") === 15);
    w.crSwap("wis", 15);
    w.crBonusMode("21"); w.crBonusPick(2, "wis"); w.crBonusPick(1, "cha");
    check("bonus +2 WIS +1 CHA", G("JSON.stringify(UI.modal.draft.bonus)") === JSON.stringify({ wis: 2, cha: 1 }));
    w.crPickMethod("points");
    check("point cost starts at 8s, 0 spent", /0<\/b> \/ 27/.test(modal().innerHTML));
    for (let i = 0; i < 7; i++) w.crPoint("wis", 1);
    check("stepper stops at 15", G("UI.modal.draft.base.wis") === 15);
    w.crPickMethod("standard");
    w.crBonusMode("21"); w.crBonusPick(2, "wis"); w.crBonusPick(1, "cha");
    go("spells");
    check("spells step: 3 cantrips + 4 prepared to pick", /Cantrips/.test(modal().textContent) && /Prepared level-1 spells/.test(modal().textContent));
    ["Guidance", "Sacred Flame", "Thaumaturgy", "Bless", "Cure Wounds", "Guiding Bolt", "Shield of Faith"].forEach(n => w.crToggle("spells", n, 0));
    go("review");
    check("review: everything ✓, Create enabled", !modal().querySelector("button.primary").disabled && /Everything checks out/.test(modal().textContent), [...modal().querySelectorAll(".hint")].map(h => h.textContent).join(" | "));
    check("review shows HP 9+1 dwarf = 10… (d8 + CON +1 + 1)", /Hit Points\s*10/.test(modal().textContent), modal().textContent.match(/Hit Points[^A]*/));
    go("background");
    check("Back keeps the choices", G("UI.modal.draft.background") === "Acolyte" && G("UI.modal.draft.skills.length") === 2);
    go("review"); w.crCreate();
    check("Create adds the character and selects it", G("DB.characters.length") === nBefore + 1 && G("currentChar().name") === "Ilsa" && !G("UI.modal"));
    check("built Cleric: Chain Shirt + Shield, Mace, 5 spells… saved", G(`(() => { const c = currentChar(); return wornArmor(c).name === "Chain Shirt" && shieldWorn(c) && c.actions.some(a => a.name === "Mace" && a.proficient) && c.actions.filter(a => a.kind === "spell").length >= 7; })()`)
      && JSON.parse(w.localStorage.getItem(G("STORE_KEY"))).characters.some(c => c.name === "Ilsa"));
    w.menuAction("delete"); await answer();
    // phase 4: starting above level 1
    w.menuAction("new"); w.crSet("level", "5"); go("class"); w.crPickClass("Rogue");
    check("level 5: subclass chips on the class step", [...modal().querySelectorAll(".crchips")][1].querySelectorAll(".chip").length === 4);
    go("levels");
    check("Levels step: one ASI row (Rogue 4) + features list", modal().querySelectorAll(".crlevel").length === 1 && /Uncanny Dodge/.test(modal().textContent));
    w.crLevelFeat(4, "Sharpshooter");
    check("one-score feat picks its score itself", G("JSON.stringify(UI.modal.draft.levels)") === JSON.stringify([{ level: 4, feat: "Sharpshooter", abilities: { dex: 1 } }]));
    w.crLevelFeat(4, "Ability Score Improvement"); w.crLevelAsi(4, 1, "dex"); w.crLevelAsi(4, 2, "dex");
    check("ASI: same score twice = +2", G("JSON.stringify(UI.modal.draft.levels[0].abilities)") === JSON.stringify({ dex: 2 }));
    w.crLevelAsi(4, 2, "con");
    check("ASI: two scores = +1 each", G("JSON.stringify(UI.modal.draft.levels[0].abilities)") === JSON.stringify({ dex: 1, con: 1 }));
    w.crHpMode("roll"); w.crRollHp();
    check("HP rolls: one d8 per level 2-5", G("UI.modal.draft.hp.length") === 4 && G("UI.modal.draft.hp.every(r => r >= 1 && r <= 8)") && modal().querySelectorAll(".crgrid input[type=number]").length === 4);
    w.crSet("level", "3");
    check("lowering the level drops later picks and rolls", G("UI.modal.draft.levels.length") === 0 && G("UI.modal.draft.hp.length") === 2);
    w.closeModal();
    // phase 6: the level-up dialog on a dialog-built character
    G(`(() => { const c = buildCharacter(Object.assign(emptyDraft(), { name: "LU Elf", level: 5, cls: "Rogue", subclass: "Assassin",
      skills: ["Acrobatics", "Athletics", "Deception", "Investigation"], expertise: ["Stealth", "Sleight of Hand"], background: "Criminal",
      bonus: { dex: 2, int: 1 }, species: "Elf", lineage: "Wood Elf", spellAbility: "wis", speciesSkills: ["Insight"],
      languages: ["Common", "Elvish", "Dwarvish", "Halfling"], method: "points", base: { str: 12, dex: 15, con: 13, int: 12, wis: 10, cha: 8 },
      levels: [{ level: 4, feat: "Sharpshooter", abilities: { dex: 1 } }], masteries: ["Shortbow", "Dagger"] }));
      DB.characters.push(c); DB.currentId = c.id; UI.tab = "sheet"; render(); })()`);
    const hpBefore = G("currentChar().maxHp");
    w.openLevelUp();
    const lvm = () => d.querySelector("#modalRoot .modal-body");
    check("level-up dialog: Expertise section, Apply locked", /Expertise/.test(lvm().textContent) && lvm().querySelector("button.primary").disabled);
    w.luToggle("expertise", "Acrobatics", 2); w.luToggle("expertise", "Deception", 2);
    w.luHpMode("roll");
    check("roll mode waits for a roll", lvm().querySelector("button.primary").disabled && /Roll your d8/.test(lvm().textContent));
    w.luHpSet("7");
    check("rolled 7: +8 shown, Apply unlocked", /\+8 max HP/.test(lvm().textContent) && !lvm().querySelector("button.primary").disabled);
    w.applyLevelUp();
    check("applied: Rogue 6, Expertise, +8 HP, recorded", G(`(() => { const c = currentChar(); return c.classes[0].level === 6 && c.skills.Acrobatics === 2 && c.skills.Deception === 2
      && c.maxHp === ${hpBefore} + 8 && c.origin.levels.slice(-1)[0].hp === 7; })()`));
    check("applied: Rogue 6 features on the sheet, logged", G(`currentChar().state.log.some(l => /Level up: Rogue 6/.test(l.msg))`));
    w.undoLast();
    check("↶ undoes the whole level-up", G("currentChar().classes[0].level") === 5 && G("currentChar().skills.Acrobatics") === 1 && G("currentChar().maxHp") === hpBefore);
    // DM rules: Apply despite an unmet rule (no Expertise picked), after a confirmation; bonus feat recorded
    w.openLevelUp(); w.luSet("dm", true); w.luFeat(6, "Tough");
    check("DM rules: Apply enabled despite ⚠", !lvm().querySelector("button.primary").disabled && /DM rules/.test(lvm().querySelector("button.primary").textContent));
    w.applyLevelUp(); await answer();
    check("DM rules: applied with Tough as a bonus feat, flagged in the record", G(`(() => { const c = currentChar(), l = c.origin.levels.slice(-1)[0];
      return c.classes[0].level === 6 && c.options.concat(c.actions).some(x => x.name === "Tough (feat)") && l.dm && l.deviations.length > 0; })()`));
    w.menuAction("delete"); await answer();

    // armor in the inventory: wear one at a time, quick-add, AC follows
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "sheet"; render()`);
    const acNow = () => G(`computeStat(currentChar(), "ac").total`);
    const ac0 = acNow();
    w.addArmorItem("Studded Leather Armor");
    check("added armor isn't worn while other armor is", !G(`currentChar().equipment.find(e => e.name === "Studded Leather Armor").equipped`) && acNow() === ac0);
    const iStud = G(`currentChar().equipment.findIndex(e => e.name === "Studded Leather Armor")`);
    w.toggleWorn(iStud);
    check("wearing Studded Leather takes Leather off, AC +1", G(`currentChar().equipment.filter(e => e.equipped && armorEntry(e.name)).map(e => e.name).join()`) === "Studded Leather Armor" && acNow() === ac0 + 1);
    check("equipment card shows WORN and the AC line", /WORN/.test(d.querySelector("#view-sheet").textContent) && /AC\s*\d+ — Studded Leather Armor/.test(d.querySelector("#view-sheet .acline").textContent));
    w.undoLast();
    check("↶ (one step) puts Leather back on", acNow() === ac0 && !G(`currentChar().equipment.find(e => e.name === "Studded Leather Armor").equipped`));
    w.removeEquip(G(`currentChar().equipment.findIndex(e => e.name === "Studded Leather Armor")`));

    // temporary effects: Longstrider from the Use dialog, chip in the combat bar, ✕ ends it
    G(`(() => { const c = DB.characters.find(c => c.name.startsWith("Eldrin")); DB.currentId = c.id;
      if (!c.actions.some(a => a.name === "Longstrider")) c.actions.push(spellFromLibrary("Longstrider", c)); UI.tab = "sheet"; render(); })()`);
    const sp0 = G(`computeStat(currentChar(), "speed").total`);
    w.openAction(G(`currentChar().actions.find(a => a.name === "Longstrider").id`));
    check("Use dialog offers 'Effect on me' (checked)", /Effect on me:/.test(d.querySelector("#modalRoot").textContent) && d.querySelector("#modalRoot .crcheck input").checked);
    w.doCommit();
    check("Longstrider on: Speed +10 on the sheet, ⏳ chip in the combat bar", G(`computeStat(currentChar(), "speed").total`) === sp0 + 10
      && /⏳ Longstrider/.test(d.querySelector(".combatbar").textContent) && /Effects on you/.test(d.querySelector("#view-sheet").textContent));
    d.querySelector(".combatbar .cb-tag.fx button").click();
    check("✕ on the chip ends it", G(`computeStat(currentChar(), "speed").total`) === sp0 && !d.querySelector(".combatbar .cb-tag.fx"));
    w.eval(`document.querySelector("#fxName").value = "Potion of Speed"; document.querySelector("#fxTarget").value = "ac"; document.querySelector("#fxOp").value = "add"; document.querySelector("#fxValue").value = "2"`);
    w.addCustomEffect();
    check("custom effect: +2 AC until ended", G(`activeEffects(currentChar()).some(e => e.name === "Potion of Speed")`) && /Potion of Speed/.test(d.querySelector(".combatbar").textContent));
    w.endEffect(G(`activeEffects(currentChar())[0].id`));
    // effects from the party
    G(`currentChar().state.tempHp = 0`);
    w.pickSharedEffect("Inspiring Leader");
    check("Inspiring Leader asks for the number", /Temporary HP \(their level/.test(d.querySelector("#view-sheet .fxask").textContent));
    w.applySharedEffect("Inspiring Leader", "7"); w.pickSharedEffect("Inspiring Leader"); w.applySharedEffect("Inspiring Leader", "3");
    check("Temporary HP 7, then 3 doesn't replace it", G(`currentChar().state.tempHp`) === 7 && G(`currentChar().state.log[0].msg`).includes("kept your 7"));
    w.pickSharedEffect("Bardic Inspiration"); w.applySharedEffect("Bardic Inspiration", "d8");
    check("Bardic Inspiration (d8) chip", /Bardic Inspiration \(d8\)/.test(d.querySelector(".combatbar").textContent));
    w.pickSharedEffect("Guidance"); w.applySharedEffect("Guidance", "Stealth");
    check("Guidance (Stealth): +d4 tag on Stealth", [...d.querySelectorAll("#view-sheet .skill")].some(b => /Stealth/.test(b.textContent) && /\+d4/.test(b.textContent)));
    w.rollSkill("Stealth");
    check("rolling Stealth adds the d4", /\+ 1d4 Guidance \(Stealth\) \d/.test(G(`currentChar().state.log[0].msg`)), G(`currentChar().state.log[0].msg`));
    const hp0 = G(`currentChar().state.hp`), max0 = G(`currentChar().maxHp`), sp1 = G(`computeStat(currentChar(), "speed").total`), ac1 = G(`computeStat(currentChar(), "ac").total`);
    w.pickSharedEffect("Aid"); w.applySharedEffect("Aid", "5");
    check("Aid: max HP and HP +5 on the sheet", G(`hpMax(currentChar())`) === max0 + 5 && G(`currentChar().state.hp`) === hp0 + 5 && new RegExp(`/ ${max0 + 5}`).test(d.querySelector("#view-sheet .bignum").textContent));
    w.pickSharedEffect("Haste");
    check("Haste: Speed doubled, +2 AC", G(`computeStat(currentChar(), "speed").total`) === 2 * sp1 && G(`computeStat(currentChar(), "ac").total`) === ac1 + 2);
    w.doLongRest();
    check("Long Rest clears them; HP back to the normal max", G(`activeEffects(currentChar()).length`) === 0 && G(`currentChar().state.hp`) === max0);

    // items as hubs: unequip greys the attack, the item panel builds a Fire Spear
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "sheet"; render()`);
    const bowRow = () => G(`currentChar().equipment.findIndex(e => e.name === "Shortbow")`);
    check("Shortbow row: EQUIPPED tag and ⚙", /EQUIPPED/.test(d.querySelectorAll("#view-sheet .equiprow")[bowRow()].textContent) && d.querySelectorAll("#view-sheet .equiprow")[bowRow()].querySelector(".eqgear"));
    w.toggleWorn(bowRow());
    G(`UI.tab = "actions"; render()`);
    check("unequipped: the bow is greyed out in Actions", [...d.querySelectorAll("#view-actions .actionitem.inactive")].some(x => /Shortbow/.test(x.textContent) && /not equipped/.test(x.textContent)));
    G(`UI.tab = "sheet"; render()`); w.toggleWorn(bowRow());
    w.openItem(null);
    const ip = () => d.querySelector("#modalRoot .modal-body");
    check("＋ Magic item opens the item panel", G("UI.modal.kind") === "item" && /What it does/.test(ip().textContent));
    w.itemSet("name", "Fire Spear"); w.itemSet("base", "Spear");
    w.addItemPart("attack"); w.addItemPart("damage"); w.addItemPart("action");
    w.itemSet("attunement", true); w.itemSet("attuned", true);
    check("Fire Spear: attack, extra damage, power; attuned", /Fire Spear/.test(ip().textContent) && ip().querySelectorAll(".itempart").length === 3 && G(`attunedCount(currentChar())`) === 1);
    w.itemSet("notes", "Hidden in a walking cane.\nGlows faintly near fire.");
    check("item notes: kept, shown under the row", G(`currentChar().equipment.find(e => e.name === "Fire Spear").notes`).startsWith("Hidden")
      && /Hidden in a walking cane/.test([...d.querySelectorAll("#view-sheet .equiprow")].find(r => /Fire Spear/.test(r.textContent)).querySelector(".eqnote").textContent));
    w.closeModal();
    const fsId = G(`currentChar().actions.find(a => a.name === "Fire Spear").id`);
    w.openAction(fsId);
    check("Use dialog: the extra damage is pre-ticked", /Fire Spear: extra damage/.test(d.querySelector("#modalRoot").textContent) && G(`UI.modal.sel.opts.size`) >= 1);
    w.closeModal();
    // modes + charges on the Fire Spear
    w.openItem(G(`currentChar().equipment.find(e => e.name === "Fire Spear").id`));
    w.itemSetCharges("max", 3); w.addItemPart("mode");
    w.closeModal();
    w.openAction(fsId);
    const mt = () => [...d.querySelectorAll("#modalRoot .seg.modes button")].map(b => b.textContent);
    check("Use dialog: modes One-handed, Two-handed, Thrown, Special", mt().join("|") === "One-handed|Two-handed (1d8)|Thrown (20/60 ft)|Special", mt());
    w.pickMode(3);
    check("Special mode: a save, costs 1 charge, the hit-only extra damage is unticked", /Dexterity save vs\. DC 15/.test(d.querySelector("#modalRoot").textContent) && /1 charge of Fire Spear/.test(d.querySelector("#modalRoot").textContent) && G(`UI.modal.sel.opts.size`) === 0);
    w.doCommit();
    check("charge spent: ⚡ 2/3 on the Equipment row", /⚡ 2\/3/.test([...d.querySelectorAll("#view-sheet .equiprow")].find(r => /Fire Spear/.test(r.textContent)).textContent));
    w.removeEquip(G(`currentChar().equipment.findIndex(e => e.name === "Fire Spear")`)); await answer();
    check("deleting the item removes its parts (confirmed)", !G(`currentChar().actions.some(a => /^Fire Spear/.test(a.name)) || currentChar().options.some(o => /^Fire Spear/.test(o.name))`));

    // Weapon Mastery picker in Edit → Character, pill in Actions
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; delete currentChar().masteries; UI.tab = "edit"; UI.editTab = "character"; render()`);
    check("Edit → Character: Weapon Mastery 0 / 2, not chosen yet", /Weapon Mastery — 0 \/ 2/.test(d.querySelector("#view-edit").textContent) && /Not chosen yet/.test(d.querySelector("#view-edit").textContent));
    w.toggleMastery("Shortbow");
    G(`UI.tab = "actions"; render()`);
    check("mastered Shortbow: Vex pill in Actions", [...d.querySelectorAll("#view-actions .actionitem")].some(x => /Shortbow/.test(x.textContent) && x.querySelector(".pill.mastery")));
    G(`UI.tab = "sheet"; render()`);

    // what you need: DC on the sheet, AC in the Use dialog
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "sheet"; render()`);
    w.setNextDC("15");
    const dexBtn = () => [...d.querySelectorAll("#view-sheet .save")].find(b => /DEX/.test(b.textContent));
    check("vs DC 15: DEX save (+7) shows 8+", dexBtn().querySelector(".needtag").textContent === "8+");
    w.rollSave("dex");
    check("the roll reports success/failure vs DC 15, then the DC clears", /vs DC 15: (✓ success|✗ failure)/.test(G(`currentChar().state.log[0].msg`)) && !G("UI.nextDC") && !d.querySelector("#view-sheet .needtag"));
    w.openAction(G(`currentChar().actions.find(a => a.name === "Shortbow").id`));
    w.eval(`UI.modal.targetAC = 15; renderActionModal()`);
    check("Use dialog: target AC 15 → the d20 number needed", /hits on a total of 15\+ → you need \d+\+ on the d20 \(\d+%/.test(d.querySelector("#modalRoot").textContent));
    w.doAttackRoll();
    check("rolled: HIT or MISS vs AC 15", /(HIT|MISS) vs AC 15/.test(d.querySelector("#modalRoot .rollout").textContent));
    w.closeModal();

    // HP input, rest dialog
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Mira")).id; UI.tab = "sheet"; const c = currentChar(); c.state.hp = c.maxHp; c.state.tempHp = 0; render()`);
    const hpN = () => G(`currentChar().state.hp`), mx = G(`currentChar().maxHp`);
    w.eval(`document.querySelector("#hpAmount").value = "4"`); w.applyHpInput("temp");
    w.eval(`document.querySelector("#hpAmount").value = "10"`); w.applyHpInput("damage");
    check("typed damage: Temp HP 4 absorb first, then 6 from HP", G(`currentChar().state.tempHp`) === 0 && hpN() === mx - 6);
    w.eval(`document.querySelector("#hpAmount").value = "2"`); w.applyHpInput("heal");
    check("typed heal +2", hpN() === mx - 4);
    G(`currentChar().state.slotsUsed[0] = 2`);
    w.openRest("short");
    check("short rest dialog: Hit Dice to spend", /Spend Hit Point Dice/.test(d.querySelector("#modalRoot").textContent));
    const hd0 = G(`hitDicePools(currentChar())[0].used`);
    w.spendHitDie(G(`hitDicePools(currentChar())[0].die`));
    check("spending a Hit Die heals at least 1 and uses the die", hpN() > mx - 4 && G(`hitDicePools(currentChar())[0].used`) === hd0 + 1);
    w.finishRest();
    check("short rest summary in the Log: '+N HP from 1 Hit Die'", /^Short rest: \+\d+ HP from 1 Hit Die/.test(G(`currentChar().state.log[0].msg`)), G(`currentChar().state.log[0].msg`));
    G(`currentChar().state.hp = 5`);
    w.openRest("long");
    check("long rest preview: HP and the 2 spell slots", new RegExp(`\\+${mx - 5} HP`).test(d.querySelector("#modalRoot").textContent) && /2 spell slots/.test(d.querySelector("#modalRoot").textContent));
    w.finishRest();
    check("long rest done: full HP, slots back, summary logged", hpN() === mx && G(`currentChar().state.slotsUsed[0]`) === 0 && /^Long rest: \+\d+ HP/.test(G(`currentChar().state.log[0].msg`)));
    w.undoLast();
    check("↶ undoes the whole rest", hpN() === 5 && G(`currentChar().state.slotsUsed[0]`) === 2);
    // item proficiency in the panel
    const iTools = G(`currentChar().equipment.findIndex(e => !isArmorItem(e))`);
    w.openItem(G(`currentChar().equipment[${iTools}].id`)); w.itemSet("prof", true); w.closeModal();
    check("item panel: Proficient → PROF tag", !!d.querySelectorAll("#view-sheet .equiprow")[iTools].querySelector(".proftag"));

    // QoL: fold cards, favorites, greyed-out actions, dice roller
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; currentChar().state.econ = { action: false, bonus: false, reaction: false }; UI.tab = "sheet"; render()`);
    const notesCard = () => [...d.querySelectorAll("#view-sheet .card")].find(c => c.firstElementChild && c.firstElementChild.textContent.trim() === "Notes");
    notesCard().firstElementChild.click();
    G("renderSheet()");
    check("tap a card title: folded, and it stays folded after re-render", notesCard().classList.contains("collapsed") && G(`DB.settings.closedCards.includes("Notes")`));
    notesCard().firstElementChild.click();
    check("tap again: open", !notesCard().classList.contains("collapsed"));
    const sbId = G(`currentChar().actions.find(a => a.name === "Shortbow").id`);
    w.openAction(sbId); w.toggleFavorite(sbId); w.closeModal();
    check("★ favorite: Shortbow on the sheet's favorites strip", [...d.querySelectorAll("#view-sheet .favs .fav")].some(f => /Shortbow/.test(f.textContent)));
    w.openAction(sbId); w.doCommit();
    G(`UI.tab = "actions"; render()`);
    check("after using the Action: Shortbow greyed out, 'Action used'", [...d.querySelectorAll("#view-actions .actionitem.inactive")].some(x => /Shortbow/.test(x.textContent) && /Action used/.test(x.textContent)));
    G(`UI.tab = "sheet"; render()`);
    w.eval(`document.querySelector("#freeRoll").value = "4d6kh3"`); w.doFreeRoll();
    check("dice roller: '🎲 4d6kh3: N' in the Log", /^🎲 4d6kh3: \d+/.test(G(`currentChar().state.log[0].msg`)));
    w.toggleFavorite(sbId); w.closeModal && w.closeModal();

    // #12 arrange the sheet
    G(`UI.tab = "sheet"; render()`);
    w.menuAction("arrange");
    const colKeys = () => G(`currentLayout()`);
    check("arrange mode: bar and ▲▼⇄ on every card", !!d.querySelector("#view-sheet .arrangebar") && d.querySelectorAll("#view-sheet .sheetcols .card").length === d.querySelectorAll("#view-sheet .cardmove").length);
    const before = colKeys(), ni = before[1].indexOf("Notes");
    w.moveCard("Notes", "up");
    check("▲ moves Notes up one", colKeys()[1].indexOf("Notes") === ni - 1);
    w.moveCard("Notes", "side");
    G("renderSheet()");
    check("⇄ moves it to the other column, kept after re-render", colKeys()[0][0] === "Notes" && !colKeys()[1].includes("Notes"));
    w.resetLayout();
    check("Reset: back to the default order", JSON.stringify(colKeys()) === JSON.stringify(before));
    w.toggleArrange(false);
    check("Done: controls gone", !d.querySelector("#view-sheet .cardmove") && !d.querySelector("#view-sheet .arrangebar"));

    // magic bonus in the item panel, options attach to items
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "sheet"; render()`);
    const bowRowId = G(`currentChar().equipment.find(e => e.name === "Shortbow").id`), bowAct = G(`currentChar().actions.find(a => a.name === "Shortbow").id`);
    const hit0 = G(`resolveSelection(currentChar(), currentChar().actions.find(a => a.name === "Shortbow"), { opts: new Set(), slotLevel: null, optSlots: {}, useFree: false }).attackBonus`);
    w.openItem(bowRowId); w.itemSet("bonus", 1); w.closeModal();
    check("Magic bonus +1: '+1' tag on the row, +1 to hit", /\+1/.test([...d.querySelectorAll("#view-sheet .equiprow")].find(r => /Shortbow/.test(r.textContent)).querySelector(".proftag.magic").textContent)
      && G(`resolveSelection(currentChar(), currentChar().actions.find(a => a.name === "Shortbow"), { opts: new Set(), slotLevel: null, optSlots: {}, useFree: false }).attackBonus`) === hit0 + 1);
    G(`UI.tab = "edit"; UI.editTab = "actions"; UI.editActionId = "${bowAct}"; render()`);
    check("Edit → Actions: 'Part of Shortbow' with the item's +1, 'Other to-hit bonus'", /Part of Shortbow \(magic \+1/.test(d.querySelector("#view-edit").textContent) && /Other to-hit bonus/.test(d.querySelector("#view-edit").textContent));
    G(`UI.editTab = "options"; render()`);
    check("Edit → Options: no template picker any more, a pointer to the item panel", !d.querySelector("#itemPick") && /Magic items .* live in the inventory/.test(d.querySelector("#view-edit").textContent));
    const optId = G(`(() => { const o = makeOption({ name: "Cloak", applies: { mode: "none", tags: [], actionIds: [] }, modifiers: [{ target: "skill.Stealth", op: "advantage" }], source: { type: "custom", name: "" } }); currentChar().options.push(o); return o.id; })()`);
    const cloakId = G(`(() => { const e = { id: uid(), name: "Elven Cloak", qty: 1, equipped: true }; currentChar().equipment.push(e); return e.id; })()`);
    w.attachOptionToItem(optId, cloakId);
    G(`currentChar().equipment.find(e => e.id === "${cloakId}").equipped = false`);
    check("an option attached to the cloak switches off when the cloak is off", G(`skillEffects(currentChar(), "Stealth").roll`) <= 0 && G(`currentChar().options.find(o => o.id === "${optId}").source.itemId`) === cloakId);
    G(`currentChar().options = currentChar().options.filter(o => o.id !== "${optId}"); currentChar().equipment = currentChar().equipment.filter(e => e.id !== "${cloakId}"); currentChar().equipment.find(e => e.id === "${bowRowId}").bonus = 0; UI.tab = "sheet"; render()`);

    // inventory: drag the third row above the first with the ≡ handle
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "sheet"; render()`);
    const names0 = G(`currentChar().equipment.map(e => e.name)`);
    const rowsEl = [...d.querySelectorAll("#view-sheet .eqlist .equiprow")];
    rowsEl.forEach((r, k) => { r.getBoundingClientRect = () => ({ top: 100 + k * 40, height: 40, bottom: 140 + k * 40, left: 0, right: 300, width: 300 }); });
    check("every inventory row has a ≡ handle", rowsEl.every(r => r.querySelector(".draghandle")));
    const handle = rowsEl[2].querySelector(".draghandle");
    w.startPointerSort({ button: 0, clientY: 200, preventDefault() {}, target: handle, pointerId: 1 }, rowsEl[2], w.moveEquip);
    handle.dispatchEvent(new w.MouseEvent("pointermove", { clientY: 105 }));
    check("while dragging: the row is lifted, the rows it passes slide down to open the gap", rowsEl[2].classList.contains("dragging") && rowsEl[0].style.transform === "translateY(40px)" && rowsEl[1].style.transform === "translateY(40px)");
    handle.dispatchEvent(new w.MouseEvent("pointerup", { clientY: 105 }));
    const names1 = G(`currentChar().equipment.map(e => e.name)`);
    check("dropped: the third item is first now, the rest keep their order", names1[0] === names0[2] && JSON.stringify(names1.slice(1)) === JSON.stringify([names0[0], names0[1], ...names0.slice(3)]));
    w.undoLast();
    check("↶ puts it back", JSON.stringify(G(`currentChar().equipment.map(e => e.name)`)) === JSON.stringify(names0));

    // Edit lists: the same pointer sorter, within a group
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "edit"; UI.editTab = "actions"; UI.editActionId = null; render()`);
    const wg = d.querySelector('#view-edit details.editgroup[data-key="weapons"]');
    const wrows = [...wg.querySelectorAll(":scope > .actionitem")];
    wrows.forEach((r, k) => { r.getBoundingClientRect = () => ({ top: 100 + k * 50, height: 50, bottom: 150 + k * 50, left: 0, right: 300, width: 300 }); });
    const acts0 = G(`currentChar().actions.map(a => a.name)`), weap0 = wrows.map(r => r.querySelector(".nm").textContent.replace(/\s*weapon$/, "").trim());
    const eh = wrows[2].querySelector(".draghandle");
    eh.click();
    check("tapping the handle doesn't open the editor", !G("UI.editActionId"));
    w.startPointerSort({ button: 0, clientY: 220, preventDefault() {}, target: eh, pointerId: 1 }, wrows[2], (f, t) => w.moveItemTo("actions", f, t));
    eh.dispatchEvent(new w.MouseEvent("pointermove", { clientY: 105 }));
    check("Edit list: rows slide aside while dragging", wrows[2].classList.contains("dragging") && wrows[0].style.transform === "translateY(50px)");
    eh.dispatchEvent(new w.MouseEvent("pointerup", { clientY: 105 }));
    const weap1 = G(`currentChar().actions.filter(a => a.kind === "weapon").map(a => a.name)`);
    check("dropped: the third weapon is first among the weapons; other actions keep their order",
      weap1[0] === weap0[2] && JSON.stringify(G(`currentChar().actions.filter(a => a.kind !== "weapon").map(a => a.name)`)) === JSON.stringify(acts0.filter(n => !weap0.includes(n))), JSON.stringify([weap0, weap1]));
    G(`UI.tab = "sheet"; render()`);

    // Inventory (#49/#50/#52): quick add with a count, stats lines, × → Gone, ↩ Back, 🗑, used up at 0
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "sheet"; UI.goneOpen = false; render()`);
    const inv0 = G(`JSON.stringify({ e: currentChar().equipment, a: currentChar().actions, o: currentChar().options, m: currentChar().masteries })`);
    const rowOf = n => [...d.querySelectorAll("#view-sheet .eqlist .equiprow")].find(r => r.querySelector(".eqname").childNodes[0].textContent.trim() === n);
    const eqOf = n => G(`currentChar().equipment.find(e => e.name === ${JSON.stringify(n)})`);
    const idxOf = n => G(`currentChar().equipment.findIndex(e => e.name === ${JSON.stringify(n)})`);
    const goneRow = n => [...d.querySelectorAll("#view-sheet .gonerow")].find(r => r.querySelector(".gonename").textContent.startsWith(n));
    d.querySelector("#newEquip").value = "3 torches"; w.addEquip();
    check("quick add '3 torches': one row 'Torches' ×3", eqOf("Torches") && eqOf("Torches").qty === 3 && rowOf("Torches").querySelector(".eqqty").textContent === "3");
    const inp = d.querySelector("#newEquip"); inp.value = "torch x2";
    inp.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter" }));
    check("'torch x2' + Enter adds to the row (no second one), says so, the field keeps focus", eqOf("Torches").qty === 5
      && G(`currentChar().equipment.filter(e => itemNameKey(e.name) === "torch").length`) === 1 && /Torches: now 5/.test(d.querySelector("#toast").textContent) && d.activeElement === d.querySelector("#newEquip"));
    w.undoLast();
    check("↶ undoes one add", eqOf("Torches").qty === 3);
    const atkRow = () => [...d.querySelectorAll("#view-sheet .atkrow")].find(r => /Shortbow/.test(r.querySelector(".atk-n").textContent));
    const bowHit = atkRow().querySelector(".atk-b").textContent;
    check("stats line: the Shortbow's to-hit as in the attacks card, Leather's AC; none on plain items",
      rowOf("Shortbow").querySelector(".eqstats").textContent.startsWith(`${bowHit} to hit · 1d6`) && /AC 11 \+ DEX · Light armor/.test(rowOf("Leather Armor").querySelector(".eqstats").textContent)
      && !rowOf("Torches").querySelector(".eqstats"), rowOf("Shortbow").querySelector(".eqstats").textContent);
    w.goneEquip(idxOf("Torches"));
    check("× moves Torches to the open Gone list (kept, out of the sorted list), logged", !rowOf("Torches") && eqOf("Torches").gone === "gone"
      && d.querySelector("#view-sheet details.gonebox").open && /Torches ×3/.test(goneRow("Torches").textContent) && G(`currentChar().state.log[0].msg`) === "Gone: Torches");
    const why = goneRow("Torches").querySelector("select"); why.value = "sold"; why.dispatchEvent(new w.Event("change"));
    check("the reason is picked there", eqOf("Torches").gone === "sold" && goneRow("Torches").querySelector("select").value === "sold");
    goneRow("Torches").querySelector("button").click();
    check("↩ Back: in the list again with its count, Gone list gone", rowOf("Torches") && !eqOf("Torches").gone && eqOf("Torches").qty === 3 && !d.querySelector("#view-sheet .gonebox"));
    const acBefore = G(`computeStat(currentChar(), "ac").total`);
    w.goneEquip(idxOf("Leather Armor"));
    check("worn armor gone: not worn, AC lower", G(`computeStat(currentChar(), "ac").total`) < acBefore && !G("wornArmor(currentChar())"));
    w.goneEquip(idxOf("Shortbow"));
    check("gone weapon: its attack greyed out with the reason", atkRow().classList.contains("inactive") && /gone/.test(atkRow().textContent));
    w.setGoneReason(idxOf("Shortbow"), "lost");
    check("… which follows the reason (lost)", /lost/.test(atkRow().textContent));
    w.goneBack(idxOf("Leather Armor")); w.goneBack(idxOf("Shortbow"));
    check("both back: AC and the attack as before", G(`computeStat(currentChar(), "ac").total`) === acBefore && !atkRow().classList.contains("inactive"));
    d.querySelector("#newEquip").value = "Lantern"; w.addEquip();
    w.updEquipQty(idxOf("Lantern"), -1);
    check("stepping the last one down: used up, in Gone", eqOf("Lantern").gone === "used" && eqOf("Lantern").qty === 0 && goneRow("Lantern").querySelector("select").value === "used");
    d.querySelector("#newEquip").value = "2 lanterns"; w.addEquip();
    check("adding it again brings the row back from Gone with the new count", !eqOf("Lantern").gone && eqOf("Lantern").qty === 2 && G(`currentChar().equipment.filter(e => e.name === "Lantern").length`) === 1);
    w.goneEquip(idxOf("Lantern"));
    goneRow("Lantern").querySelector(".eqdel").click(); await answer();
    check("🗑 in Gone deletes it for good (after a confirmation)", !eqOf("Lantern"));
    G(`currentChar().equipment.push({ id: "tooltest", name: "Tinker's Tools", qty: 1, prof: true }); renderSheet()`);
    w.updEquipQty(idxOf("Tinker's Tools"), -1);
    check("a tool you're proficient with stays at 0 (the proficiency stays)", eqOf("Tinker's Tools").qty === 0 && !eqOf("Tinker's Tools").gone);
    G(`delete currentChar().journal; startSession()`);
    w.goneEquip(idxOf("Torches"), "sold");
    check("a running session counts it: 'gone: Torches (sold)'", /gone: Torches \(sold\)/.test(G(`sessionSummary(activeSession(currentChar())).join(" | ")`)));
    G(`endSession(); delete currentChar().journal`);
    G(`(() => { const c = currentChar(), s = ${inv0}; c.equipment = s.e; c.actions = s.a; c.options = s.o; if (s.m === undefined) delete c.masteries; else c.masteries = s.m; UI.goneOpen = false; UI.tab = "sheet"; render(); })()`);

    // Journal: a page of its own; a session collects what happens; people, quests, pages, search
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; delete currentChar().journal; const c = currentChar(); c.state.hp = c.maxHp; c.state.econ = { action: false, bonus: false, reaction: false }; UI.tab = "journal"; render()`);
    const jv = () => d.querySelector("#view-journal");
    check("Journal page: nav button, tabs, Backstory page, the sheet's Notes untouched", !!d.querySelector('nav.tabs button[data-tab="journal"]') && /Sessions/.test(jv().textContent) && /Backstory/.test(jv().textContent) && !jv().classList.contains("hidden"));
    w.startSession();
    G("renderSheet()");
    check("▶ Start session 1: running, chip in the combat bar", G(`activeSession(currentChar()).n`) === 1 && /● Session 1/.test(d.querySelector("#view-sheet .combatbar").textContent));
    w.openAction(G(`currentChar().actions.find(a => a.name === "Shortbow").id`)); w.doCommit();
    w.eval(`document.querySelector("#hpAmount").value = "7"`); w.applyHpInput("damage");
    w.rollSave("dex");
    w.endSession();
    const s1 = () => G(`currentChar().journal.sessions[0]`);
    check("■ End: the session lists what happened", /used Shortbow/.test(jv().textContent) && /took 7 damage/.test(jv().textContent) && s1().ended && !G(`activeSession(currentChar())`) && s1().events.some(e => /Dexterity save/.test(e.msg)));
    w.jAdd("people"); const pid = G(`currentChar().journal.people[0].id`);
    w.jSet("people", pid, "name", "Brom", true); w.jSet("people", pid, "attitude", "foe", true);
    w.jSet("sessions", s1().id, "recap", "Brom sold us out at the bridge.", false); w.jTab("sessions");
    check("the recap links Brom", [...jv().querySelectorAll(".jchips .chip")].some(b => /Brom/.test(b.textContent)));
    w.jTab("people");
    check("Brom: foe, 'In: Session 1'", /😠 foe/.test(jv().textContent) && /Session 1/.test(jv().querySelector(".jchips").textContent));
    // an entry tapped open must stay open when an edit re-renders the journal (hotfix)
    w.eval(`UI.jopen = null; UI.jopened = null; renderJournal()`);
    const pd = () => d.getElementById("j-" + pid);
    check("person folded until tapped, tapping is remembered", pd() && !pd().open && /jToggle/.test(pd().getAttribute("ontoggle") || ""));
    w.jToggle(pid, true); w.jSet("people", pid, "role", "Smith", true);
    check("tapped open → stays open after an edit re-renders", pd().open && /Smith/.test(pd().textContent));
    w.jToggle(pid, false); w.jSet("people", pid, "status", "dead", true);
    check("…and stays folded once closed", !pd().open);
    w.jSet("people", pid, "status", "alive", true); w.jSet("people", pid, "role", "", true);
    w.jAdd("quests"); const qid = G(`currentChar().journal.quests[0].id`); w.jSet("quests", qid, "title", "Find the Silver Key", true);
    G(`UI.tab = "sheet"; render()`);
    check("open quest on the sheet", [...d.querySelectorAll("#view-sheet .jquest")].some(b => /Silver Key/.test(b.textContent)) && !!d.querySelector("#view-sheet textarea.notes"));
    w.jSet("quests", qid, "status", "done"); G(`render()`);
    check("done → gone from the sheet", !d.querySelector("#view-sheet .jquest"));
    G(`UI.tab = "journal"; render()`);
    w.jAdd("pages"); const pg = G(`currentChar().journal.pages.slice(-1)[0].id`); w.jSet("pages", pg, "text", "The guild owes us a favour.");
    w.eval(`UI.jsearch = "favour"; renderJournal()`);
    check("search finds a page", [...jv().querySelectorAll(".jhit")].some(h => /New page/.test(h.textContent) && /favour/.test(h.textContent)));
    w.eval(`UI.jsearch = ""; renderJournal()`);

    // Places: where people are and quests happen, places inside places, "we're here", maps (docs/plan-places.md)
    const J = () => G(`currentChar().journal`);
    w.jTab("people"); w.jSetWhere("people", pid, "Waterdeep");
    check("Where: an unknown name stays text, with '＋ Make it a place'", J().people[0].where === "Waterdeep" && !J().people[0].placeId && /Make “Waterdeep” a place/.test(jv().textContent));
    w.jMakePlace("people", pid);
    const wd = G(`currentChar().journal.places.find(p => p.name === "Waterdeep").id`);
    check("… it becomes a place and Brom links to it", J().people[0].placeId === wd && !J().people[0].where && [...jv().querySelectorAll(".chip")].some(c => c.textContent === "📍 Waterdeep"));
    const yp = G(`jAddPlace(${JSON.stringify(wd)}, "Yawning Portal")`);
    w.jSetWhere("quests", qid, "yawning portal");
    check("a quest's Where: a known name (any case) links", J().quests[0].placeId === yp);
    w.jTab("places");
    const ents = () => [...jv().querySelectorAll(".jentry.place")];
    const ent = id => d.getElementById("j-" + id);
    check("Places: a tree — Yawning Portal under Waterdeep, indented, with its path",
      ents().map(e => e.id).join() === `j-${wd},j-${yp}` && ent(yp).style.marginLeft === "16px" && /Waterdeep › Yawning Portal/.test(ent(yp).querySelector(".jpath").textContent));
    check("a place lists the places, people and quests in it", /Places here:.*Yawning Portal/.test(ent(wd).textContent) && /People here:.*Brom/.test(ent(wd).textContent) && /Quests here:.*Silver Key/.test(ent(yp).textContent));
    w.jSetParent(wd, yp);
    check("a place can't go inside its own sub-place", !J().places.find(p => p.id === wd).parentId);
    w.jSet("places", wd, "name", "Waterdeep City", true); w.jTab("people");
    check("renaming the place: Brom follows", /📍 Waterdeep City/.test(jv().querySelector(".jentry summary").textContent));
    const durnan = G(`(() => { const c = currentChar(); c.journal.people.push({ id: "old1", name: "Durnan", role: "", where: "Yawning Portal", attitude: "ally", status: "alive", notes: "" }); return journalOf(c).people.find(p => p.id === "old1"); })()`);
    check("old notes: a 'where' text naming a place links up by itself", durnan.placeId === yp && !durnan.where);
    w.startSession(); w.setHere(yp);
    check("📍 We're here: logged, the session remembers it, the Journal shows it on every tab",
      /^📍 Now at Waterdeep City › Yawning Portal/.test(G(`currentChar().state.log[0].msg`)) && G(`activeSession(currentChar()).places`).includes(yp)
      && /📍 Yawning Portal · Waterdeep City/.test(jv().querySelector(".jtop").textContent));
    w.endSession(); w.jTab("places");
    check("the place: 'we're here' / 'we're inside', 'In: Session 2'", /we're here/.test(ent(yp).querySelector("summary").textContent) && /we're inside/.test(ent(wd).querySelector("summary").textContent) && /In:.*Session 2/.test(ent(yp).textContent));
    w.jTab("sessions");
    check("the session: 'Were at: Yawning Portal'", /Were at:.*Yawning Portal/.test(jv().textContent));

    const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    w.jTab("places"); w.setMapImage(wd, PNG, 1000, 500);
    const mapId = G(`currentChar().journal.places.find(p => p.id === ${JSON.stringify(wd)}).map.id`);
    const mr = () => d.querySelector("#modalRoot");
    check("🗺 a map on a place: the picture stays out of localStorage (IndexedDB / cache), the viewer opens wide",
      G(`MAPS.cache[${JSON.stringify(mapId)}]`) === PNG && !G(`localStorage.getItem(STORE_KEY)`).includes("iVBORw0KGgo") && !!mr().querySelector(".modal.wide #mapStage img") && J().places.find(p => p.id === wd).map.w === 1000);
    check("the Places tab shows a strip of maps and a thumbnail on the place", !!jv().querySelector(".jmaps .jmapcard img") && !!ent(wd).querySelector(".jmapthumb img"));
    const stage = () => d.getElementById("mapStage");
    const fake = () => { stage().getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500 }); };
    const ptr = (el, type, x, y) => el.dispatchEvent(new w.MouseEvent(type, { clientX: x, clientY: y, bubbles: true }));
    fake(); w.mapZoomBy(0);
    w.eval(`UI.modal.edit = true; renderMap()`); fake();
    ptr(stage(), "pointerdown", 300, 200); ptr(stage(), "pointerup", 300, 200);
    check("Edit pins: a tap on the map picks the spot and asks which place", G(`JSON.stringify(UI.modal.pick)`) === JSON.stringify({ x: 0.3, y: 0.4 }) && /New pin/.test(mr().textContent) && !!mr().querySelector(".mappin.pick"));
    w.mapPinPlace(yp);
    const pin = () => mr().querySelector(".mappin[data-pin]");
    check("pinned: the pin sits at 30% / 40%, labelled, green because the party is there", J().places.find(p => p.id === wd).pins.length === 1 && pin().style.left === "30%" && pin().style.top === "40%" && /Yawning Portal/.test(pin().textContent) && pin().classList.contains("here"));
    fake(); ptr(pin(), "pointerdown", 300, 200); ptr(stage(), "pointermove", 320, 210); ptr(stage(), "pointermove", 100, 100); ptr(stage(), "pointerup", 100, 100);
    check("Edit pins: dragging a pin moves it", (pn => pn.x === 0.1 && pn.y === 0.2)(J().places.find(p => p.id === wd).pins[0]));
    fake(); ptr(stage(), "pointerdown", 600, 300); ptr(stage(), "pointerup", 600, 300);
    w.mapPinNew("Castle Ward");
    const cw = G(`currentChar().journal.places.find(p => p.name === "Castle Ward")`);
    check("a new place from a pin lies in this place", !!cw && cw.parentId === wd && J().places.find(p => p.id === wd).pins.length === 2);
    // pin a place inside this one (find it by typing); only places inside the map's place are offered
    const dw = G(`jAddPlace(${JSON.stringify(wd)}, "Dock Ward")`), pinsOf = () => J().places.find(p => p.id === wd).pins;
    G(`jAddPlace(${JSON.stringify(dw)}, "Dockside Tavern")`);
    const far = G(`jAddPlace(null, "Neverwinter")`), farMarket = G(`jAddPlace(${JSON.stringify(far)}, "Market")`);
    fake(); ptr(stage(), "pointerdown", 800, 100); ptr(stage(), "pointerup", 800, 100);
    const pickList = () => mr().querySelector("#mapPickList"), picked = () => [...pickList().querySelectorAll(".mappick:not(.new)")].map(b => b.textContent.trim());
    check("new pin: only places inside Waterdeep (children first, deeper ones after), not pinned ones, not elsewhere",
      !!mr().querySelector("#mapNewName") && /Dock Ward/.test(pickList().textContent) && !/Yawning Portal|Castle Ward|Neverwinter|Market/.test(pickList().textContent)
      && picked().findIndex(s => /^📍 Dock Ward/.test(s)) < picked().findIndex(s => /Dockside Tavern/.test(s)), picked());
    w.mapPickFilter("dock");
    check("typing filters; a name you don't have offers ＋ New place", picked().length === 2 && /New place “dock”/.test(pickList().textContent), picked());
    w.mapPickEnter("dock ward");
    check("Enter on an exact name pins that place", pinsOf().length === 3 && pinsOf().some(pn => pn.placeId === dw) && J().places.find(p => p.id === dw).parentId === wd);
    fake(); ptr(stage(), "pointerdown", 700, 400); ptr(stage(), "pointerup", 700, 400);
    w.mapPinNew("Yawning Portal");
    check("a place already pinned here isn't pinned twice", pinsOf().length === 3 && !G(`UI.modal.pick`));
    fake(); ptr(stage(), "pointerdown", 650, 450); ptr(stage(), "pointerup", 650, 450);
    w.mapPinNew("Market");
    const mk = pinsOf().map(pn => J().places.find(p => p.id === pn.placeId)).find(p => p && p.name === "Market");
    check("the name of a place elsewhere (Neverwinter's Market) makes a new one here instead of pinning that one", pinsOf().length === 4 && !!mk && mk.id !== farMarket && mk.parentId === wd);
    const cwPin = pinsOf().find(pn => pn.placeId === cw.id).id;
    w.mapTap(cwPin, { x: 0, y: 0 });
    check("a pin's panel offers ↔ Change place", /Change place/.test(mr().textContent));
    w.mapRelinkStart(cwPin);
    check("↔ Change place opens the picker for that pin (pinned places not offered)", /This pin shows Castle Ward/.test(mr().textContent) && !picked().some(s => /^📍 Dock Ward/.test(s)) && picked().some(s => /Dockside Tavern/.test(s)), picked());
    w.mapPickFilter("Sea Ward"); w.mapPickNew();
    const sw = G(`currentChar().journal.places.find(p => p.name === "Sea Ward")`);
    check("…to a new place: the pin shows it, the old place stays in the journal", !!sw && sw.parentId === wd && pinsOf().find(pn => pn.id === cwPin).placeId === sw.id && J().places.some(p => p.id === cw.id));
    w.eval(`UI.modal.edit = false; UI.modal.sel = null; renderMap()`); fake();
    ptr(stage(), "pointerdown", 500, 250); ptr(stage(), "pointermove", 520, 260); ptr(stage(), "pointermove", 540, 270); ptr(stage(), "pointerup", 540, 270);
    check("dragging the map pans it", /translate\(40px, 20px\) scale\(1\)/.test(d.querySelector("#mapStage .mapinner").style.transform));
    w.mapZoomBy(2);
    check("＋ zooms around the middle, pins keep their size (--inv)", G("MAPVIEW.s") === 2 && d.querySelector("#mapStage .mapinner").style.getPropertyValue("--inv") === "0.5");
    w.mapZoomBy(0);
    w.mapTap(G(`currentChar().journal.places.find(p => p.id === ${JSON.stringify(wd)}).pins[0].id`), { x: 0, y: 0 });
    check("tapping a pin shows its place: open, we're here, remove", /Open in the journal/.test(mr().textContent) && /Remove pin/.test(mr().textContent));
    w.closeModal();
    const bp = G(`backupPayload()`), snap = G(`backupPayload(true)`);
    check("backups carry the map pictures, snapshots don't (they're in IndexedDB)", bp.maps && bp.maps[mapId] === PNG && !snap.maps);
    check("a character export carries its pictures as mapImages", G(`withMapImages(currentChar()).mapImages[${JSON.stringify(mapId)}]`) === PNG && !G(`currentChar().mapImages`));
    const bpText = JSON.stringify(bp);
    G(`MAPS.cache = {}`); G(`restoreBackup(${JSON.stringify(bpText)}, "replace")`);
    check("restore puts the pictures back", G(`MAPS.cache[${JSON.stringify(mapId)}]`) === PNG);
    const expText = G(`JSON.stringify(withMapImages(currentChar()))`), nChars = G("DB.characters.length");
    G(`MAPS.cache = {}`); w.importJson(expText);
    check("import of an exported character puts its pictures back", G("DB.characters.length") === nChars + 1 && G(`MAPS.cache[${JSON.stringify(mapId)}]`) === PNG && !G(`currentChar().mapImages`));
    G(`DB.characters.pop(); DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; saveDB(); UI.tab = "journal"; UI.jtab = "places"; render()`);
    w.jDelete("places", yp); await answer();
    check("deleting a place: the quest keeps its name as text, its pin and 'we're here' go",
      J().quests[0].where === "Yawning Portal" && !J().quests[0].placeId && J().places.find(p => p.id === wd).pins.every(pn => pn.placeId !== yp) && !J().here);
    w.eval(`UI.jsearch = ""; UI.tab = "sheet"; render()`);

    // Journal at the table: quick add, lists while typing, formatted texts, people filters and groups (#57 #59 #60 #61 #68)
    G(`DB.characters.push(blankCharacter("Jt")); DB.currentId = DB.characters[DB.characters.length - 1].id; saveDB(); UI.tab = "journal"; UI.jtab = "sessions"; render()`);
    const JT = () => G(`currentChar().journal`), byName = n => JT().people.find(p => p.name === n);
    w.startSession();
    const sid = JT().active, qa = () => d.getElementById("jqaText");
    check("running session: quick add with Person / Place / Quest / Thread", !!qa() && d.querySelectorAll(".jquick .seg button").length === 4 && /Name: who they are/.test(qa().placeholder));
    qa().value = "Romit: innkeeper at the Yawning Portal"; qa().dispatchEvent(new w.Event("input")); w.jQuickAdd();
    check("quick add: a person with notes, the input cleared and still focused, a toast",
      !!byName("Romit") && byName("Romit").notes === "innkeeper at the Yawning Portal" && qa().value === "" && d.activeElement === qa() && /Romit added to People/.test(d.querySelector("#toast").textContent));
    w.jQuickKind("places");
    check("kind switch: placeholder and suggestions follow, no re-render", /what it is/.test(qa().placeholder) && qa().getAttribute("list") === "jplaces");
    qa().value = "Yawning Portal: tavern"; w.jQuickAdd(); w.jQuickKind("people");
    check("the session: 'Noted' chips; the timeline has them", /Noted:.*Romit.*Yawning Portal/.test(jv().textContent) && JT().sessions[0].events.some(e => /New: Yawning Portal/.test(e.msg)));
    const ta = () => d.getElementById(`jt-sessions-${sid}-recap`);
    const enter = (el, shift) => { const e = new w.KeyboardEvent("keydown", { key: "Enter", shiftKey: !!shift, bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; };
    ta().focus(); ta().value = "Met:\n- Romit"; ta().setSelectionRange(ta().value.length, ta().value.length);
    const pv1 = enter(ta());
    check("Enter on a bullet: the next bullet, saved while typing", pv1 && ta().value === "Met:\n- Romit\n- " && JT().sessions[0].recap === "Met:\n- Romit\n- ");
    const pv2 = enter(ta());
    check("Enter on an empty bullet ends the list; Shift+Enter is left alone", pv2 && ta().value === "Met:\n- Romit\n" && !enter(ta(), true));
    ta().value = "Met:\n- Romit"; ta().blur(); w.jBullet(`sessions:${sid}:recap`);
    check("• Bullet: a new bullet below (the running recap stays a text box)", ta().value === "Met:\n- Romit\n- " && !!d.querySelector(`.jfield .btn[onclick*="jBullet"]`));
    await new Promise(r => setTimeout(r, 450));   // a pending deferred re-render (no click follows) has run
    w.jSet("sessions", sid, "recap", "Met **Romit** at the Yawning Portal.\n- paid 5 gp\n- <script>", false);
    w.endSession();
    const rt = () => d.querySelector(`#j-${sid} .jtext`);
    check("after the session: the recap reads formatted, escaped, names are links",
      !!rt() && !!rt().querySelector("ul li") && !!rt().querySelector("b .jlink") && /&lt;script&gt;/.test(rt().innerHTML) && !rt().querySelector("script") && [...rt().querySelectorAll(".jlink")].length === 2);
    check("…and the name chips below still work", [...jv().querySelectorAll(`#j-${sid} .jchips .chip`)].some(b => /Romit/.test(b.textContent)));
    rt().click();
    check("tap the text → a text box with it, focused", d.activeElement === ta() && /Met \*\*Romit\*\*/.test(ta().value));
    ta().value = "Short recap."; ta().dispatchEvent(new w.Event("change", { bubbles: true })); ta().blur();
    await new Promise(r => setTimeout(r, 450));
    check("leaving the text: saved, formatted again a moment later", JT().sessions[0].recap === "Short recap." && rt() && rt().textContent === "Short recap." && !ta());
    w.jTab("people");
    check("people: 'In: Session 1' through quick add", /In:.*Session 1/.test(d.getElementById("j-" + byName("Romit").id).textContent));

    // status filter (#57) and groups (#68)
    w.jAdd("people"); const brom = JT().people[0].id; w.jSet("people", brom, "name", "Brom", true); w.jSet("people", brom, "status", "dead", true);
    w.jAdd("people"); const mara = JT().people[0].id; w.jSet("people", mara, "name", "Mara", true); w.jSet("people", mara, "status", "missing", true);
    w.eval("UI.jopen = null; UI.jopened = null; renderJournal()");
    const chips = () => [...jv().querySelectorAll(".jfilter .chip")].map(c => c.textContent.replace(/\s+/g, " ").trim());
    const shownP = () => [...jv().querySelectorAll(".jentry")].map(e => e.querySelector("summary b").textContent);
    check("status chips with counts (no group chips yet)", chips().join("|") === "All 3|Alive 1|Dead 1|Missing 1", chips().join("|"));
    w.jPeopleFilter("status", "dead");
    check("Dead: only Brom", shownP().join() === "Brom");
    w.eval(`UI.jsearch = "innkeeper"; renderJournal()`);
    check("search on the People tab: the filter applies to the people found", /People found:/.test(jv().textContent) && ![...jv().querySelectorAll(".jhit b")].some(h => /👤 Romit/.test(h.textContent)) && [...jv().querySelectorAll(".jhit")].some(h => /Session 1/.test(h.textContent)));
    w.jPeopleFilter("status", "all");
    check("…All: Romit found", [...jv().querySelectorAll(".jhit b")].some(h => /👤 Romit/.test(h.textContent)));
    w.eval(`UI.jsearch = ""; renderJournal()`);
    w.jSetGroup(byName("Romit").id, "Harpers");
    check("one group: the list looks as before, the group as a tag, group chips appear",
      !jv().querySelector(".jgroup") && /Harpers/.test(d.getElementById("j-" + byName("Romit").id).querySelector(".jgtag").textContent) && chips().includes("Harpers 1") && chips().includes("No group 2"), chips().join("|"));
    w.jToggle(mara, true); w.jSetGroup(mara, " harpers "); w.jSetGroup(brom, "Zhentarim");
    const secs = () => [...jv().querySelectorAll(".jgroup")].map(s => s.querySelector("summary").textContent.replace(/\s+/g, " ").trim());
    check("two groups: sections by name with counts, the first spelling kept", secs().join("|") === "Harpers 2|Zhentarim 1" && byName("Mara").group === "Harpers", secs().join("|"));
    check("an entry stays open while you edit its group", d.getElementById("j-" + mara).open);
    w.jSetGroup(mara, "Zhentarim");
    check("…moved to another section, still open", d.getElementById("j-" + mara).open && d.getElementById("j-" + mara).closest(".jgroup").dataset.g === "zhentarim");
    w.jGroupToggle("zhentarim", false); w.renderJournal();
    check("a folded section stays folded after a re-render", !jv().querySelector('.jgroup[data-g="zhentarim"]').open && jv().querySelector('.jgroup[data-g="harpers"]').open);
    w.jGo("people", brom);
    check("jumping to someone in a folded section unfolds it", jv().querySelector('.jgroup[data-g="zhentarim"]').open && d.getElementById("j-" + brom).open);
    G(`UI.jopen = null; UI.jpgroup = "no such group"; renderJournal()`);
    check("a filter for a group that's gone is dropped", !G("UI.jpgroup") && shownP().length === 3);
    w.jGroupToggle("zhentarim", true); w.jPeopleFilter("group", "zhentarim"); w.jPeopleFilter("status", "dead");
    check("group and status together: Zhentarim + Dead = Brom; chip counts follow the other filter",
      shownP().join() === "Brom" && chips().includes("Dead 1") && chips().includes("Zhentarim 1 ✕") && chips().includes("Harpers 0"), chips().join("|"));
    w.jPeopleFilter("status", "all");
    w.jAdd("people");
    check("＋ Person while a group is shown: joins it, stays visible", JT().people[0].group === "Zhentarim" && shownP().length === 3);
    w.jPeopleFilter("group", "zhentarim");
    check("tapping the group chip again shows everyone", shownP().length === 4 && !G("UI.jpgroup"));
    G(`UI.jpgroup = "zhentarim"; UI.jtab = "sessions"; renderJournal()`);
    w.startSession(); qa().value = "Vex: spy"; w.jQuickAdd(); w.endSession();
    check("quick add during a session keeps the People group filter", byName("Vex").group === "Zhentarim");
    G(`UI.jpgroup = ""; UI.jpfilter = "all"`);
    w.jTab("page:" + JT().pages[0].id);
    G(`currentChar().journal.pages[0].text = "### Childhood\\nRaised by **Brom**."; renderJournal()`);
    check("a page reads formatted (heading, bold, link), ✎ Edit opens it", /<h4>Childhood<\/h4>/.test(jv().querySelector(".jtext.jpage").innerHTML) && !!jv().querySelector(".jtext .jlink") && /✎ Edit/.test(jv().textContent));
    // Where things stand (#54), open threads (#55), write up with Claude (#62)
    w.jTab("sessions");
    const ov = () => jv().querySelector(".jover"), ovta = () => d.getElementById("jt-journal-overview-overview");
    check("Where things stand: pinned on the Sessions tab; empty → one line to write it", !!ov() && ov().open && /Write it/.test(ov().textContent) && !ov().querySelector("textarea"));
    ov().querySelector(".linklike").click();
    check("…tap → a text box, focused", !!ovta() && d.activeElement === ovta());
    ovta().value = "We're in **Waterdeep**.\n- the cult"; ovta().dispatchEvent(new w.Event("change", { bubbles: true })); ovta().blur();
    await new Promise(r => setTimeout(r, 450));
    check("…saved, formatted (bold, list), not asking for an update", JT().overview === "We're in **Waterdeep**.\n- the cult" && !!ov().querySelector(".jtext ul") && !/update\?/.test(ov().textContent) && JT().overviewAt > 0);
    w.startSession(); w.endSession();
    check("a session ended since: 'Update?' offered as a link, no dialog", /update\?/.test(ov().querySelector("summary").textContent) && /Update “Where things stand”\?/.test(ov().textContent) && !d.querySelector("#dialogRoot .dlg-layer"));
    [...ov().querySelectorAll(".jstale .linklike")].find(b => /still right/.test(b.textContent)).click();
    check("…'It's still right' puts it away", !/update\?/.test(ov().textContent));

    w.jTab("threads");
    const thIn = () => d.getElementById("jthNew"), key = (el, k) => el.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
    thIn().value = "Who sent the letter?"; thIn().dispatchEvent(new w.Event("input")); key(thIn(), "Enter");
    const tid = JT().threads[0] && JT().threads[0].id, row = () => d.getElementById("j-" + tid);
    check("threads: Enter adds one, the field is cleared and keeps the focus; the tab counts it", JT().threads.length === 1 && thIn().value === "" && d.activeElement === thIn() && /Threads 1/.test(jv().querySelector(".jtabs").textContent));
    w.jThreadDone(tid, true);
    check("ticking: solved, the answer field opens right there, focused", JT().threads[0].done && d.activeElement === d.getElementById("jthAns") && !row().closest(".jsolved"));
    d.getElementById("jthAns").value = "Brom"; key(d.getElementById("jthAns"), "Enter");
    check("Enter files it under Solved, with the answer under the question", JT().threads[0].answer === "Brom" && !!row().closest(".jsolved") && /→\s*Brom/.test(row().textContent) && /Solved\s*\(1\)/.test(jv().textContent) && !/Threads 1/.test(jv().querySelector(".jtabs").textContent));
    w.eval(`UI.jsearch = "letter"; renderJournal()`);
    check("search finds the thread", [...jv().querySelectorAll(".jhit")].some(h => /✓ Who sent the letter\?/.test(h.textContent)));
    w.eval(`UI.jsearch = ""; renderJournal()`);
    w.jThreadDone(tid, false);
    check("unticking reopens it; the answer stays", !JT().threads[0].done && JT().threads[0].answer === "Brom" && !row().closest(".jsolved"));
    G(`UI.tab = "sheet"; render()`);
    const thBtn = () => [...d.querySelectorAll("#view-sheet .jquest")].find(b => /❓ Who sent the letter\?/.test(b.textContent));
    check("the sheet: an 'Open threads' card", !!thBtn());
    thBtn().click();
    check("…a tap opens it in the Journal, marked", G("UI.tab") === "journal" && G("UI.jtab") === "threads" && row().classList.contains("hit"));
    w.jThreadEdit(tid);
    check("tap a thread: its text in a field, focused", !!row().querySelector(".jthtext") && d.activeElement === row().querySelector(".jthtext"));
    w.jDelete("threads", tid); await answer();
    check("delete asks first, then it's gone", !JT().threads.length);

    w.jTab("sessions"); w.startSession();
    const live = JT().active;
    w.jQuickKind("threads"); qa().value = "Why the bridge?"; w.jQuickAdd();
    check("quick add 'Thread' during a session: in Threads, from this session, no name suggestions", JT().threads.some(t => t.text === "Why the bridge?" && t.sessionId === live) && /Added to Open threads/.test(d.querySelector("#toast").textContent) && qa().getAttribute("list") === null);
    w.jQuickKind("people");
    w.jSet("sessions", live, "recap", "Romit verriet uns. We got 2 healing potions.", false); w.renderJournal();
    check("a session has '✨ Write up with Claude'", [...d.querySelectorAll(`#j-${live} .btn`)].some(b => /Write up with Claude/.test(b.textContent)));
    w.openWriteup(live);
    const md = () => d.querySelector("#modalRoot .modal-body");
    check("✨ Write up: copy, paste, check; the prompt holds the recap and the open threads",
      /Copy the prompt/.test(md().textContent) && /Paste Claude's answer here/.test(md().textContent) && /Romit verriet uns/.test(md().querySelector(".wuprompt").value) && /- Why the bridge\?/.test(md().querySelector(".wuprompt").value));
    let clip2 = "";
    Object.defineProperty(w.navigator, "clipboard", { value: { writeText: t => { clip2 = t; return Promise.resolve(); } }, configurable: true });
    Object.defineProperty(w, "isSecureContext", { value: true, configurable: true });
    w.writeupCopy(); await tick();
    check("Copy the prompt: on the clipboard, step 1 ticked", /Romit verriet uns/.test(clip2) && !!md().querySelector(".wustep.done") && /Copy again/.test(md().textContent));
    delete w.navigator.clipboard; delete w.isSecureContext;
    md().querySelector("#wuAnswer").value = "Here you go:\n```json\n" + JSON.stringify({ chapter: { title: "The Betrayal", body: "Romit betrayed you." }, updates: [{ kind: "person", name: "Romit", status: "dead" }],
      threadsSolved: [{ old: "Why the bridge?", answer: "A trap." }], itemsGained: [{ name: "Potion of Healing", qty: 2 }], overview: "Romit is dead." }) + "\n```";
    w.writeupCheck();
    const wuRows = () => [...md().querySelectorAll(".wurow")];
    check("Check the answer: every change as a ticked row", wuRows().length === 5 && wuRows().every(r => r.querySelector("input").checked) && /Romit: status → dead/.test(md().textContent) && /Apply 5 changes/.test(md().textContent), md().textContent.slice(0, 300));
    w.writeupToggle(G(`UI.modal.plan.changes.find(c => /Potion/.test(c.label)).id`), false);
    check("untick one → 'Apply 4 changes'", /Apply 4 changes/.test(md().textContent) && !!md().querySelector(".wurow.off"));
    const pots = () => G(`currentChar().equipment.filter(e => /potion/i.test(e.name)).reduce((n, e) => n + e.qty, 0)`), potsBefore = pots();
    w.writeupApply();
    const sess = () => JT().sessions.find(s => s.id === live);
    check("Apply: the chapter above the recap (kept), Romit dead, the thread solved, overview rewritten, the unticked potions not added",
      sess().chapter === "Romit betrayed you." && sess().chapterTitle === "The Betrayal" && /verriet/.test(sess().recap) && !!d.querySelector(`#j-${live} .jchapter`) && byName("Romit").status === "dead"
      && JT().threads.find(t => t.text === "Why the bridge?").answer === "A trap." && JT().overview === "Romit is dead." && pots() === potsBefore && !G("UI.modal"));
    w.undoLast();
    check("↶ undoes the whole write-up in one step", !sess().chapter && byName("Romit").status === "alive" && !JT().threads.find(t => t.text === "Why the bridge?").done && JT().overview === "We're in **Waterdeep**.\n- the cult");
    w.openWriteup(live); md().querySelector("#wuAnswer").value = "Sorry, I can't help with that."; w.writeupCheck();
    check("an answer without JSON: a clear message, no checklist", /no JSON/.test(md().querySelector(".wuerr").textContent) && !md().querySelector(".wurow"));
    w.closeModal(); w.endSession();
    G(`DB.characters.pop(); DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; saveDB(); UI.tab = "sheet"; render()`);

    // quick dice at the right end of the combat bar
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "sheet"; render()`);
    const qd = n => d.querySelector(`#view-sheet .combatbar .qdie[data-sides="${n}"]`);
    check("seven quick dice at the right end of the combat bar, none in the header", [4, 6, 8, 10, 12, 20, 100].every(n => qd(n)) && d.querySelectorAll("#view-sheet .combatbar .qdie").length === 7 && !d.querySelector("header .qdie"));
    w.rollQuickDie(20, qd(20));
    const r20 = +qd(20).querySelector(".res").textContent;
    check("d20: the button shows 1–20", qd(20).classList.contains("rolled") && r20 >= 1 && r20 <= 20);
    w.rollQuickDie(6, qd(6));   // another die closes the d20 pool
    check("the d20 lands in the Log", G(`currentChar().state.log.some(l => /^🎲 d20: \\d+/.test(l.msg))`));
    w.rollQuickDie(6, qd(6)); w.finishDicePool();
    check("d6 tapped twice → one '2d6: a + b = total' line", /^🎲 2d6: (\d) \+ (\d) = (\d+)$/.test(G(`currentChar().state.log[0].msg`)) && (m => +m[1] + +m[2] === +m[3])(G(`currentChar().state.log[0].msg`).match(/(\d) \+ (\d) = (\d+)/)));
    w.eval("UI.nextRoll = 1"); w.rollQuickDie(20, qd(20)); w.finishDicePool();
    check("d20 with ADV from the roll bar: two dice, the higher kept", (m => m && +m[1] === Math.max(+m[2], +m[3]))(G(`currentChar().state.log[0].msg`).match(/^🎲 d20: (\d+) \(ADV (\d+)\/(\d+)\)/)) && !G("UI.nextRoll"));
    let d100ok = true; for (let k = 0; k < 50; k++) { w.rollQuickDie(100, null); const v = +G(`DICEPOOL.rolls[0]`); d100ok = d100ok && v >= 1 && v <= 100; w.finishDicePool(); }
    check("d100 rolls 1–100", d100ok);

    // spell table on the sheet
    G(`(() => { const c = DB.characters.find(c => c.name.startsWith("Mira")); DB.currentId = c.id; if (!c.actions.some(a => a.name === "Bless")) c.actions.push(spellFromLibrary("Bless", c)); UI.tab = "sheet"; render(); })()`);
    const sc = [...d.querySelectorAll("#view-sheet .card")].find(c => (c.querySelector("h3") || {}).textContent === "Cantrips & Prepared Spells");
    const blessRow = sc && [...sc.querySelectorAll(".splrow")].find(r => /Bless/.test(r.textContent));
    check("Cantrips & Prepared Spells: Bless row with level 1, 30 ft, C and M on", !!blessRow && blessRow.querySelector(".sp-l").textContent === "1" && /30 ft/.test(blessRow.textContent)
      && [...blessRow.querySelectorAll(".crm > span.on")].map(x => x.textContent).join("") === "CM" && /Holy Symbol/.test(blessRow.textContent));
    blessRow.click();
    check("tapping a spell row opens it", /Bless/.test(d.querySelector("#modalRoot h2").textContent)); w.closeModal();

    // creation: the species' rough height
    w.menuAction("new"); w.crGo(G(`CR_STEPS.findIndex(s => s.key === "species")`)); w.crPickSpecies("Tiefling");
    check("creation: Tiefling 'Medium (about 4–7 feet tall) or Small (about 3–4 feet tall)', size buttons with feet",
      /Medium \(about 4–7 feet tall\) or Small \(about 3–4 feet tall\)/.test(d.querySelector("#modalRoot").textContent) && [...d.querySelectorAll("#modalRoot .seg button")].some(b => b.textContent === "Small · 3–4 ft"));
    w.closeModal();

    // official-sheet sections on the sheet
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "sheet"; render()`);
    const card = title => [...d.querySelectorAll("#view-sheet .card")].find(c => (c.querySelector("h3") || {}).textContent === title);
    const atk = card("Weapons & Damage Cantrips");
    const bowRowEl = atk && [...atk.querySelectorAll(".atkrow")].find(r => /Shortbow/.test(r.textContent));
    check("Weapons & Damage Cantrips: Shortbow +7, 1d6 + 4 piercing", !!bowRowEl && bowRowEl.querySelector(".atk-b").textContent === "+7" && /1d6 \+ 4 piercing/.test(bowRowEl.querySelector(".atk-d").textContent), bowRowEl && bowRowEl.textContent);
    const tr = card("Equipment Training & Proficiencies");
    check("Training: Light ◆, Heavy ◇, Rogue weapons, tools from PROF items", !!tr && /◆ Light/.test(tr.textContent) && /◇ Heavy/.test(tr.textContent) && /Martial weapons with Finesse or Light/.test(tr.textContent));
    bowRowEl.click();
    check("tapping an attack row opens it", G("UI.modal && UI.modal.actionId") === G(`currentChar().actions.find(a => a.name === "Shortbow").id`)); w.closeModal();
    G(`UI.tab = "edit"; UI.editTab = "character"; render()`); w.updChar("size", "Small"); G(`UI.tab = "sheet"; render()`);
    check("Edit → Character: Size → shown on the name card", /Small/.test(d.querySelector("#view-sheet .namecard").textContent));
    G(`delete currentChar().size; saveDB(); render()`);

    // backups: file, reminder, restore
    w.URL.createObjectURL = () => "blob:x"; w.URL.revokeObjectURL = () => {};
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; delete DB.settings.lastBackup; delete DB.settings.backupSnooze; UI.tab = "sheet"; render()`);
    check("no backup yet → a reminder on the sheet", /No backup yet/.test((d.querySelector("#view-sheet .backupbar") || {}).textContent || ""));
    w.menuAction("backups"); await new Promise(r => setTimeout(r, 20));
    check("Backups dialog from the menu (file, automatic file note, snapshots, restore)", /Save backup now/.test(d.querySelector("#modalRoot").textContent) && /Restore from a backup file/.test(d.querySelector("#modalRoot").textContent) && /Chrome or Edge on a computer/.test(d.querySelector("#modalRoot").textContent));
    let downloaded = null; w.eval(`window.__dl = []; window.__d = download; download = (f, t) => { window.__dl.push([f, t]); }`);
    w.saveBackupNow();
    downloaded = G("window.__dl[0]");
    check("Save backup now: a dated file with all characters; reminder gone", /^dnd-companion-backup-\d{4}-\d\d-\d\d\.json$/.test(downloaded[0]) && JSON.parse(downloaded[1]).characters.length === G("DB.characters.length") && !d.querySelector("#view-sheet .backupbar"));
    w.closeModal();
    G(`(() => { const c = currentChar(); journalOf(c).sessions.unshift({ id: "sx", n: 99, title: "", date: todayIso(), started: Date.now() - 1000, ended: Date.now() + 5, recap: "", next: "", events: [], stats: {} }); saveDB(); render(); })()`);
    check("a session ended since the backup → reminder again", /you played since/.test((d.querySelector("#view-sheet .backupbar") || {}).textContent || ""));
    w.snoozeBackup();
    check("Later: snoozed", !d.querySelector("#view-sheet .backupbar"));
    const backupText = downloaded[1], n0 = G("DB.characters.length");
    G(`DB.characters = DB.characters.slice(0, 1); DB.currentId = DB.characters[0].id; saveDB(); render()`);
    const added = G(`restoreBackup(${JSON.stringify(backupText)}, "add")`);
    check("restore, add missing: the deleted characters come back, the kept one isn't doubled", added.added === n0 - 1 && G("DB.characters.length") === n0);
    G(`DB.characters.push(blankCharacter("Extra")); saveDB()`);
    const rep = G(`restoreBackup(${JSON.stringify(backupText)}, "replace")`);
    check("restore, replace: exactly the backup's characters", rep.replaced === n0 && G("DB.characters.length") === n0 && !G(`DB.characters.some(c => c.name === "Extra")`));
    check("restore: a broken file is refused", !!G(`restoreBackup("not json", "add").error`));
    w.eval(`download = window.__d`);

    // phase 5: dice, prepared line, audit
    w.menuAction("new"); go("abilities"); w.crPickMethod("roll"); w.crRoll();
    check("4d6: six rolls of four dice, the lowest struck", modal().querySelectorAll(".crroll").length === 6 && modal().querySelectorAll(".die.dropped").length === 6 && modal().querySelector(".crdice.fresh"));
    w.crSwap("str", G("UI.modal.draft.base.dex"));
    check("…and no replay on the next re-render", !modal().querySelector(".crdice.fresh"));
    w.closeModal();
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Mira")).id; UI.tab = "sheet"; render()`);
    check("sheet: Prepared n / m line in the Spell Slots card", /Prepared \d+ \/ \d+/.test(d.querySelector("#view-sheet .preparedline").textContent));
    w.menuAction("audit");
    check("audit opens from the menu with findings", G("UI.modal.kind") === "audit" && modal().querySelectorAll(".audit").length > 5 && /Check against the rules/.test(modal().textContent));
    w.closeModal();

    // #48 Prepare spells: from the Spell Slots card, untick → hidden, the Edit row, undo, the rest dialog
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Mira")).id; UI.tab = "sheet"; render()`);
    d.querySelector("#view-sheet .preparedline .prepbtn").click();
    check("Prepare spells: opens from the Spell Slots card, grouped by level, with the Cleric rule", G("UI.modal.kind") === "prepare" && /Prepare spells/.test(modal().querySelector("h2").textContent)
      && [...modal().querySelectorAll("h3.prephead")].some(h => /^Cantrips/.test(h.textContent)) && /After a Long Rest you may change any/.test(modal().textContent));
    const prow = n => [...modal().querySelectorAll(".optrow")].find(r => r.querySelector(".on") && r.querySelector(".on").textContent === n);
    check("Cure Wounds: always prepared (Life Domain), can't be unticked; Aid (not on the sheet) offers ＋ Add", prow("Cure Wounds").querySelector("input").disabled && prow("Cure Wounds").querySelector("input").checked
      && /always prepared · Life Domain/.test(prow("Cure Wounds").textContent) && /Add to the sheet/.test(prow("Aid").textContent) && !/Add to the sheet/.test(prow("Cure Wounds").textContent));
    const gbInput = prow("Guiding Bolt").querySelector("input");
    gbInput.checked = false; gbInput.dispatchEvent(new w.Event("change"));
    check("untick Guiding Bolt: kept but unprepared; gone from the sheet's spell table", G(`currentChar().actions.find(a => a.name === "Guiding Bolt").unprepared`) === true
      && ![...d.querySelectorAll("#view-sheet .splrow")].some(r => /Guiding Bolt/.test(r.textContent)) && !prow("Guiding Bolt").querySelector("input").checked);
    w.prepSearch("heal");
    check("search narrows the list", modal().querySelectorAll(".optrow").length > 0 && [...modal().querySelectorAll(".optrow")].every(r => /heal/i.test(r.textContent)));
    w.prepSearch(""); w.prepLevel("0");
    check("level chip: cantrips only", [...modal().querySelectorAll("h3.prephead")].every(h => /^Cantrips/.test(h.textContent)));
    w.closeModal();
    G(`UI.tab = "actions"; render()`);
    check("Actions list: no Guiding Bolt", ![...d.querySelectorAll("#view-actions .actionitem .nm")].some(x => /Guiding Bolt/.test(x.textContent)));
    G(`UI.tab = "edit"; UI.editTab = "actions"; UI.editActionId = null; render()`);
    const gbEdit = [...d.querySelectorAll("#view-edit .actionitem")].find(r => /Guiding Bolt/.test(r.textContent));
    check("Edit → Actions: greyed, 'not prepared', with a Prepare button", !!gbEdit && gbEdit.classList.contains("inactive") && /not prepared/.test(gbEdit.textContent) && !!gbEdit.querySelector("button.btn"));
    gbEdit.querySelector("button.btn").click();
    check("Prepare from the Edit row", G(`!currentChar().actions.find(a => a.name === "Guiding Bolt").unprepared`));
    w.undoLast();
    check("↶ undoes it", G(`currentChar().actions.find(a => a.name === "Guiding Bolt").unprepared`) === true);
    G(`UI.tab = "sheet"; render()`);
    w.openRest("long");
    check("long rest: 'Finish and change prepared spells' for a Cleric", /Finish and change prepared spells/.test(modal().textContent));
    w.finishRest(true);
    check("…goes straight on to Prepare spells", G("UI.modal && UI.modal.kind") === "prepare" && !!modal().querySelector("#prepSearch"));
    w.closeModal();
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Eldrin")).id; render()`);
    w.openPrepare();
    const book0 = G("preparePlan(currentChar()).sections[0].book");
    check("Wizard: the spellbook line and 'copy a spell in'", new RegExp(`Spellbook: ${book0} spells`).test(modal().textContent) && /Copy a spell into your spellbook/.test(modal().textContent));
    w.prepCopy("Sleep");
    check("copied Sleep: in the book, not prepared yet", (r => !!r && !r.querySelector("input").checked)(prow("Sleep")) && new RegExp(`Spellbook: ${book0 + 1} spells`).test(modal().textContent));
    w.closeModal();
    check("no window errors after the dialog", errors.length === 0, errors);
    }

    { // ---- in-app dialogs (#64) ----
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "sheet"; render()`);
    const layer = () => d.querySelector("#dialogRoot .dlg-layer");
    w.openAction(G(`currentChar().actions.find(a => a.name === "Shortbow").id`));
    const sheetBody = d.querySelector("#modalRoot .modal-body").innerHTML;
    let got = "unset"; G(`uiConfirm("Delete it?", "Gone for good.", { ok: "Delete", danger: true })`).then(v => got = v);
    check("dialog on its own layer above the open sheet, the sheet's body untouched", layer() && layer().querySelector('[role="alertdialog"]') && d.querySelector("#modalRoot .modal-body").innerHTML === sheetBody && G("UI.modal") !== null);
    check("danger confirm: red Delete, focus (so Enter) on Cancel", layer().querySelector(".dlg-btn.danger").textContent === "Delete" && d.activeElement === layer().querySelector('[data-role="cancel"]'));
    d.activeElement.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await tick();
    check("Esc cancels the dialog only — the sheet stays open", got === false && !layer() && G("UI.modal") !== null && !!d.querySelector("#modalRoot .modal-body"));
    let typed = "unset"; G(`uiPrompt("Character name?", "New Hero")`).then(v => typed = v);
    check("prompt: its field has the focus and the default text", d.activeElement === layer().querySelector(".dlg-input") && d.activeElement.value === "New Hero");
    d.activeElement.value = "Wren"; d.activeElement.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await tick();
    check("Enter in the field answers with its text", typed === "Wren" && !layer());
    G(`uiPrompt("Name?", "x")`).then(v => typed = v); await answer(false);
    check("Cancel on a prompt = null", typed === null);
    const order = []; G(`uiAlert("First")`).then(() => order.push(1)); G(`uiAlert("Second")`).then(() => order.push(2));
    check("one dialog at a time", d.querySelectorAll("#dialogRoot .dlg-layer").length === 1 && /First/.test(layer().textContent));
    await answer();
    check("…the next one after it", order.join() === "1,2" && !layer());
    w.closeModal();
    // a converted flow: Delete character asks in the page, Cancel keeps it
    w.menuAction("new"); w.crBlank(); await answer(false);
    check("Cancel on the name prompt creates nothing, the creation dialog stays", G("UI.modal && UI.modal.kind") === "create" && !G(`DB.characters.some(c => c.name === "New Hero")`));
    w.crBlank(); await answer("Doomed");
    const nC = G("DB.characters.length");
    check("blank character gets the typed name", G("currentChar().name") === "Doomed");
    w.menuAction("delete");
    check("Delete character asks first, naming it", /Delete "Doomed"\?/.test(layer().textContent) && G("DB.characters.length") === nC);
    await answer(false);
    check("Cancel keeps it", G("DB.characters.length") === nC && G("currentChar().name") === "Doomed");
    w.menuAction("delete"); await answer(true);
    check("Delete removes it", G("DB.characters.length") === nC - 1 && !G(`DB.characters.some(c => c.name === "Doomed")`));

    // ---- copy box (#65): explicit "Copy as text", pasting it back, and the fallback when saving fails ----
    G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "sheet"; render()`);
    w.menuAction("copy");
    const area = () => layer() && layer().querySelector("textarea.dlg-area");
    check("Copy character as text: the JSON in a read-only box, how to bring it back", area() && area().readOnly && JSON.parse(area().value).name === G("currentChar().name") && /Import pasted text/.test(layer().textContent));
    let clip = null;
    Object.defineProperty(w.navigator, "clipboard", { value: { writeText: t => { clip = t; return Promise.resolve(); } }, configurable: true });
    Object.defineProperty(w, "isSecureContext", { value: true, configurable: true });
    layer().querySelector('[data-role="ok"]').click(); await tick();
    check("Copy puts it on the clipboard and closes the box", clip && JSON.parse(clip).id === G("currentChar().id") && !layer());
    const nBeforePaste = G("DB.characters.length");
    w.menuAction("paste"); await answer(clip);
    check("Import pasted text adds the character (as a copy)", G("DB.characters.length") === nBeforePaste + 1 && G("currentChar().name").startsWith("Sylas"));
    G(`DB.characters.pop(); DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; saveDB(); render()`);
    w.menuAction("backups"); await tick();
    check("Backups dialog offers Copy as text", [...d.querySelectorAll("#modalRoot button")].some(b => b.textContent === "Copy as text"));
    w.copyBackupText();
    check("…the backup text: all characters, above the Backups sheet", JSON.parse(area().value).characters.length === G("DB.characters.length") && !!d.querySelector("#modalRoot .modal-body"));
    await answer(false); w.closeModal();
    w.URL.createObjectURL = () => { throw new Error("blocked"); };
    G(`download("x.json", '{"a":1}')`);
    check("a download that fails shows the text instead", /Saving a file didn't work here/.test(layer().textContent) && area().value === '{"a":1}');
    await answer(false);
    // iPhone Home Screen app: the share sheet takes the file; a cancelled share is no backup
    let shared = null, shareOk = false;
    Object.defineProperty(w.navigator, "standalone", { value: true, configurable: true });
    w.navigator.canShare = () => true;
    w.navigator.share = o => { shared = o.files[0].name; return shareOk ? Promise.resolve() : Promise.reject(Object.assign(new Error("no"), { name: "AbortError" })); };
    G(`delete DB.settings.lastBackup`);
    w.saveBackupNow(); await tick();
    check("Home Screen app: Save backup → the share sheet; cancelled = still no backup, no text box", /^dnd-companion-backup-/.test(shared) && !G("DB.settings.lastBackup") && !layer());
    shareOk = true; w.saveBackupNow(); await tick();
    check("…shared = backup done", G("DB.settings.lastBackup") > 0);
    delete w.navigator.standalone; delete w.navigator.canShare; delete w.navigator.share; delete w.navigator.clipboard;

    // ---- the field being typed in is saved when the page goes away (#63) ----
    G(`UI.tab = "edit"; UI.editTab = "character"; render()`);
    const nameField = () => [...d.querySelectorAll("#view-edit input")].find(i => i.getAttribute("onchange") === "updChar('name',this.value)");
    const oldName = G("currentChar().name");
    nameField().focus(); nameField().value = oldName + " the Bold";
    w.dispatchEvent(new w.Event("pagehide"));
    check("page hidden mid-typing: the field is saved without a change event", G("currentChar().name") === oldName + " the Bold" && JSON.parse(w.localStorage.getItem(G("STORE_KEY"))).characters.some(c => c.name === oldName + " the Bold"));
    check("…and the cursor is back in the redrawn field", d.activeElement === nameField());
    G(`window.__saves = 0; window.__sd = saveDB; saveDB = () => { window.__saves++; window.__sd(); }`);
    Object.defineProperty(d, "visibilityState", { value: "hidden", configurable: true });
    d.dispatchEvent(new w.Event("visibilitychange"));
    check("nothing new typed: leaving again saves nothing twice", G("window.__saves") === 0);
    nameField().value = oldName; d.dispatchEvent(new w.Event("visibilitychange"));
    check("visibility → hidden saves too", G("currentChar().name") === oldName && G("window.__saves") === 1);
    delete d.visibilityState; G(`saveDB = window.__sd`); nameField().blur();
    G(`UI.tab = "sheet"; render()`);

    }

    // Theme switch (#66): System / Light / Dark in the menu → <html data-theme>, theme-color, the boot key
    {
      const html = d.documentElement, bars = () => [...d.querySelectorAll('meta[name="theme-color"]')].map(m => m.getAttribute("content")).join(" ");
      check("theme: the boot script set a scheme before the app ran (jsdom: no OS dark → light)", html.getAttribute("data-theme") === "light");
      check("theme: the menu offers System / Light / Dark, System marked", d.querySelectorAll("#themeSeg button").length === 3 && d.querySelector('#themeSeg [data-theme-pick="system"]').classList.contains("on"));
      d.querySelector('#themeSeg [data-theme-pick="dark"]').click();
      check("Dark: data-theme dark, saved, mirrored for the boot script, both theme-colors black, segment on",
        html.getAttribute("data-theme") === "dark" && G("DB.settings.theme") === "dark" && w.localStorage.getItem("dnd-companion-theme") === "dark"
        && bars() === "#000000 #000000" && d.querySelector('#themeSeg [data-theme-pick="dark"]').classList.contains("on") && !d.querySelector('#themeSeg [data-theme-pick="system"]').classList.contains("on"));
      check("choosing a theme doesn't run a menu action", G("DB.characters.length") > 0 && !nativeDialogs.length);
      w.setTheme("light");
      check("Light: data-theme light, both theme-colors light", html.getAttribute("data-theme") === "light" && bars() === "#f2f2f7 #f2f2f7");
      w.setTheme("system");
      check("System: back to the OS (light here), theme-colors per media query again", html.getAttribute("data-theme") === "light" && bars() === "#f2f2f7 #000000" && G("DB.settings.theme") === "system");
      w.setTheme("dark"); G(`restoreBackup(JSON.stringify(Object.assign(backupPayload(), { settings: Object.assign({}, DB.settings, { theme: "light" }) })), "replace")`);
      check("restoring a backup brings its theme along", html.getAttribute("data-theme") === "light");
      w.setTheme("system");
    }

    // Portraits out of localStorage (#67) — with an in-memory stand-in for IndexedDB (jsdom has none)
    {
      const realGet = w.idbGet, realSet = w.idbSet, mem = new Map();
      w.idbSet = async (k, v) => { mem.set(k, v); return true; };
      w.idbGet = async k => mem.get(k);
      const settle = async () => { for (let n = 0; n < 6; n++) await tick(); };
      G(`DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; UI.tab = "sheet"; PORTRAITS.noIdb = false; render()`);
      const sylas = () => G(`currentChar()`), SYL = G("SYLAS_PORTRAIT");
      check("before: Sylas' portrait is inside the character (old data)", sylas().portrait === SYL);
      G("saveDB()"); await settle();
      const ref = sylas().portrait, pid = ref.slice(4);
      check("after a save it moves to the picture store; the character keeps a reference", /^pic:/.test(ref) && mem.get("portrait:" + pid) === SYL
        && !w.localStorage.getItem("dnd-companion-v1").includes("data:image"));
      G("renderSheet()");
      check("the sheet still shows it", d.querySelector("#view-sheet img.portrait") && d.querySelector("#view-sheet img.portrait").getAttribute("src") === SYL);
      d.querySelector("#sheetLock .lockpill").click();
      check("unlocked (edit in place, #31): the 📷 portrait shows the stored picture", G("UI.sheetEdit") === true
        && !!d.querySelector("#view-sheet .ipportrait img.portrait") && d.querySelector("#view-sheet .ipportrait img.portrait").getAttribute("src") === SYL
        && !!d.querySelector('#view-sheet .ipportrait input[type="file"]'));
      d.querySelector("#sheetLock .lockdone").click();
      check("locked again: plain portrait", !G("UI.sheetEdit") && !d.querySelector("#view-sheet .ipportrait") && d.querySelector("#view-sheet img.portrait").getAttribute("src") === SYL);
      check("exports carry the picture inline (files stay readable by older versions)", G("withMapImages(withPortrait(currentChar())).portrait") === SYL
        && G(`backupPayload().characters.find(c => c.id === currentChar().id).portrait`) === SYL && G(`backupPayload(true).characters.find(c => c.id === currentChar().id).portrait`) === SYL);
      check("daily snapshots keep the reference", G(`backupPayload(true, true).characters.find(c => c.id === currentChar().id).portrait`) === ref);
      G(`PORTRAITS.cache = {}`); await G("loadPortraits()");
      check("next start: loaded back from the store", G("portraitSrc(currentChar())") === SYL);
      // export → import round trip
      const text = G("JSON.stringify(withMapImages(withPortrait(currentChar())))"), n = G("DB.characters.length");
      w.importJson(text); await settle();
      const imp = G("currentChar()");
      check("import: a new character, its picture moved into the store as well", G("DB.characters.length") === n + 1 && /^pic:/.test(imp.portrait)
        && imp.portrait !== ref && mem.get("portrait:" + imp.portrait.slice(4)) === SYL);
      check("sweep keeps used pictures (characters, snapshots, just stored), drops the rest",
        JSON.stringify(G(`picturesToSweep(["portrait:${pid}", "portrait:gone1", "map:x", "snapshots"], DB.characters, [], [])`)) === JSON.stringify(["portrait:gone1", "map:x"])
        && G(`picturesToSweep(["portrait:old"], [], [{ characters: [{ portrait: "pic:old" }] }], [])`).length === 0
        && G(`picturesToSweep(["portrait:new"], [], [], ["new"])`).length === 0);
      G(`DB.characters.pop(); DB.currentId = DB.characters.find(c => c.name.startsWith("Sylas")).id; saveDB()`);
      // a browser without IndexedDB: the picture stays inline, as before
      w.idbSet = async () => { throw new Error("no IndexedDB"); };
      G(`currentChar().portrait = SYLAS_PORTRAIT; PORTRAITS.noIdb = false; saveDB()`); await settle();
      check("no IndexedDB: the portrait stays inside the character, nothing lost", sylas().portrait === SYL && G("PORTRAITS.noIdb") === true);
      G(`openBackups()`); await settle();
      check("Backups: the storage line says where things are", /KB of the browser's roughly 5 MB/.test(d.querySelector(".modal-body").textContent)
        && /still inside the character data/.test(d.querySelector(".modal-body").textContent));
      w.closeModal();
      check("a portrait that isn't a picture is never put into the page", G(`portraitSrc({ portrait: 'x" onerror="alert(1)' })`) === "" && G(`portraitSrc({ portrait: "javascript:alert(1)" })`) === "");
      w.idbSet = realSet; w.idbGet = realGet;
    }

    // #18 share by link: the menu makes a link; opening one asks first, then adds or replaces
    {
      G(`closeModal(); UI.tab = "sheet"; render()`);
      const srcId = G("currentChar().id"), name0 = G("currentChar().name"), n0 = G("DB.characters.length");
      w.menuAction("share"); for (let i = 0; i < 30 && G("!!(UI.modal && UI.modal.busy)"); i++) await tick();
      const link = (d.querySelector(".sharelink") || {}).value || "";
      check("share: the menu makes a link with the character in its fragment", /#import=1[zj][A-Za-z0-9_-]+$/.test(link) && /Link: /.test(d.querySelector(".modal-body").textContent), link.slice(0, 80));
      G("closeModal()");
      const dlg = async () => { for (let i = 0; i < 30; i++) { const b = d.querySelector("#dialogRoot .dlg-layer:not(.leaving)"); if (b) return b; await tick(); } return null; };
      const press = (box, re) => [...box.querySelectorAll(".dlg-btn")].find(b => re.test(b.textContent)).click();
      const open = payload => { w.history.replaceState(null, "", "#import=" + payload); return w.checkShareLink(); };
      let pending = open(link.split("#import=")[1]), box = await dlg();
      check("opening a link asks first (who, Add / Replace / Cancel); the fragment is gone, nothing added yet",
        box && box.textContent.includes(name0) && /Add as a new character/.test(box.textContent) && /Replace/.test(box.textContent)
        && w.location.hash === "" && G("DB.characters.length") === n0);
      press(box, /Add as a new character/); await pending;
      check("Add: a new character (its own id) with the same name, now current", G("DB.characters.length") === n0 + 1 && G("currentChar().name") === name0 && G("currentChar().id") !== srcId);
      const copyId = G("currentChar().id");
      G(`DB.characters.find(c => c.id === ${JSON.stringify(srcId)}).name = "Changed"`);
      pending = open(link.split("#import=")[1]); box = await dlg();
      press(box, /Replace Changed/); await pending;
      check("Replace: overwrites the same character, one undo step", G(`DB.characters.find(c => c.id === ${JSON.stringify(srcId)}).name`) === name0
        && G("DB.characters.length") === n0 + 1 && G("UI.undo && UI.undo.id") === srcId);
      G("undoLast()");
      check("↶ brings the replaced copy back", G(`DB.characters.find(c => c.id === ${JSON.stringify(srcId)}).name`) === "Changed");
      G(`DB.characters.find(c => c.id === ${JSON.stringify(srcId)}).name = ${JSON.stringify(name0)}; DB.characters = DB.characters.filter(c => c.id !== ${JSON.stringify(copyId)}); DB.currentId = ${JSON.stringify(srcId)}; saveDB(); render()`);
      const cut = link.split("#import=")[1]; pending = open(cut.slice(0, Math.floor(cut.length / 2))); box = await dlg();
      check("a cut-off link: a plain message, nothing added", box && /Couldn.t open the character link/.test(box.textContent) && /broken|can.t open/.test(box.textContent));
      await answer(); await pending;
      check("…and the characters are unchanged", G("DB.characters.length") === n0);
    }
    // #17 print: beforeprint fills the print-only sheet with the sheet's own numbers, afterprint empties it
    {
      G(`DB.currentId = DB.characters.find(c => /Eldrin/.test(c.name)).id; render()`);
      w.dispatchEvent(new w.Event("beforeprint"));
      const ps = d.querySelector("#printSheet"), txt = ps.textContent.replace(/\s+/g, " ");
      check("print: two pages, AC / spell DC / attack bonus / a weapon or cantrip row as on the sheet",
        ps.querySelectorAll(".ps-page").length === 2 && new RegExp(`Armor Class\\s*${G("computeStat(currentChar(), 'ac').total")}(?!\\d)`).test(txt)
        && new RegExp(`Spell save DC\\s*${G("contextOf(currentChar(), null).dc")}(?!\\d)`).test(txt) && new RegExp(`Passive Perception\\s*${G("passivePerception(currentChar())")}(?!\\d)`).test(txt)
        && G("attackRows(currentChar()).every(r => document.querySelector('#printSheet').textContent.includes(r.a.name))")
        && G("spellRows(currentChar()).every(r => document.querySelector('#printSheet').textContent.includes(r.a.name))"), txt.slice(0, 300));
      check("print: abilities with saves and skills, coins", /Intelligence/.test(txt) && /Saving Throw/.test(txt) && /Arcana/.test(txt) && /GP/.test(txt));
      w.dispatchEvent(new w.Event("afterprint"));
      check("afterprint empties it again", ps.innerHTML === "");
      let printed = false; w.print = () => { printed = !!d.querySelector("#printSheet .ps-page"); };
      w.menuAction("print");
      check("menu → Print fills the sheet and opens the print dialog", printed);
      w.dispatchEvent(new w.Event("afterprint"));
    }

    // ---------- #31 edit in place: the sheet's 🔒 / 🔓 ----------
    {
      const before = G(`DB.characters.length`);
      w.menuAction("new"); w.crBlank(); await answer("Inplace");
      G(`UI.tab = "sheet"; render()`);
      const ip = () => w.currentChar(), sv = () => d.querySelector("#view-sheet"), lock = () => d.querySelector("#sheetLock");
      const type = async (sel, v) => { const el = d.querySelector(sel); el.value = v; el.dispatchEvent(new w.Event("change", { bubbles: true })); await tick(); };
      check("#31 locked by default: a 🔒 Edit pill, numbers roll, no in-place fields", ip().name === "Inplace" && !lock().classList.contains("hidden")
        && !!lock().querySelector(".lockpill") && !sv().classList.contains("editing") && !d.querySelector("#ip-name") && !!sv().querySelector("button.ab"));
      lock().querySelector(".lockpill").click();
      check("#31 unlocked: tinted sheet, Done bar, fields where the values stand", G(`UI.sheetEdit`) === true && sv().classList.contains("editing")
        && !!lock().querySelector(".lockdone") && !!d.querySelector("#ip-name") && d.querySelectorAll("#view-sheet .ipab input").length === 6
        && !!d.querySelector("#ip-speed") && !!d.querySelector("#ip-maxhp") && !!d.querySelector("#ip-size") && !!d.querySelector("#ip-lang")
        && d.querySelector("#ip-ab-str").getAttribute("inputmode") === "numeric");
      await type("#ip-ab-str", "16");
      check("#31 ability score: saved, one undo step, the tile shows the new modifier", ip().abilities.str === 16 && G(`UI.undo.label`) === "STR 10 → 16"
        && d.querySelector("#ip-ab-str").closest(".ab").querySelector(".mod").textContent === "+3" && !!d.querySelector("#ip-ab-str"));
      w.undoLast(); G(`renderSheet()`);
      check("#31 ↶ undoes it", ip().abilities.str === 10 && d.querySelector("#ip-ab-str").value === "10");
      await type("#ip-ab-str", "45"); const clamped = ip().abilities.str;
      await type("#ip-ab-str", "");
      check("#31 scores clamp to 1–30; an empty box keeps the score", clamped === 30 && ip().abilities.str === 30 && d.querySelector("#ip-ab-str").value === "30");
      // the cursor is in the next box (iPhone "Next"): no re-draw under it until it leaves
      d.querySelector("#ip-ab-dex").focus();
      const dexBox = d.querySelector("#ip-ab-dex");
      await type("#ip-ab-con", "14");
      check("#31 typing on: saved at once, the sheet waits while the cursor is in the next field", ip().abilities.con === 14 && d.querySelector("#ip-ab-dex") === dexBox && d.activeElement === dexBox);
      dexBox.blur(); await tick(); await tick();
      check("#31 …and re-draws once it leaves (CON 14 → +2 on CON saves)", d.querySelector("#ip-ab-dex") !== dexBox
        && [...sv().querySelectorAll(".save")].some(b => /CON/.test(b.textContent) && /\+2/.test(b.textContent)));
      const athl = () => [...sv().querySelectorAll(".skill")].find(b => /Athletics/.test(b.textContent));
      const logA = ip().state.log.length;
      athl().click(); const l1 = ip().skills.Athletics; athl().click(); const l2 = ip().skills.Athletics; athl().click();
      check("#31 tap a skill: ○ → ● → ★ → ○, no roll", l1 === 1 && l2 === 2 && !ip().skills.Athletics && ip().state.log.length === logA);
      const save = ab => [...sv().querySelectorAll(".save")].find(b => b.textContent.includes(ab));
      const hadDex = G(`saveProfs(currentChar()).includes("dex")`);
      save("STR").click(); save("DEX").click();
      check("#31 tap a save: proficiency on / off", G(`saveProfs(currentChar()).includes("str")`) && hadDex && !G(`saveProfs(currentChar()).includes("dex")`) && G(`UI.undo.label`) === "Dexterity save: not proficient");
      ip().state.hp = 10; await type("#ip-maxhp", "8");
      check("#31 base max HP: a lower maximum lowers current HP", ip().maxHp === 8 && ip().state.hp === 8);
      await type("#ip-speed", "35");
      check("#31 base Speed", ip().speed === 35 && d.querySelector("#ip-speed").value === "35");
      await type("#ip-name", "  "); const kept = ip().name;
      await type("#ip-name", "Brightblade");
      check("#31 name: empty keeps it, a new one shows in the character picker", kept === "Inplace" && ip().name === "Brightblade"
        && [...d.querySelectorAll("#charSelect option")].some(o => o.textContent === "Brightblade"));
      await type("#ip-size", "Small");
      check("#31 Size", ip().size === "Small" && /Small/.test(sv().querySelector(".identity").textContent));
      d.querySelector("#ip-lang").value = "Elvish"; d.querySelector("#ip-lang").dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      d.querySelector("#ip-lang").value = "elvish"; d.querySelector("#ip-lang").dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      check("#31 languages: Enter adds one, the same one twice doesn't", ip().languages.filter(l => /elvish/i.test(l)).length === 1);
      [...sv().querySelectorAll(".iplangs .flag")].find(f => /Elvish/.test(f.textContent)).querySelector("button").click();
      check("#31 languages: × removes it", !ip().languages.includes("Elvish"));
      const logB = ip().state.log.length;
      [...sv().querySelectorAll(".statrow .stat")].find(b => /Initiative/.test(b.textContent)).click();
      check("#31 unlocked, a computed number opens its breakdown with where each part is changed (no roll)",
        /Where to change it/.test(d.querySelector(".modal").textContent) && /DEX box/.test(d.querySelector(".modal").textContent)
        && !/🎲 Roll/.test(d.querySelector(".modal").textContent) && ip().state.log.length === logB);
      w.closeModal();
      G(`UI.tab = "actions"; render()`);
      check("#31 the lock shows on the Sheet only", lock().classList.contains("hidden"));
      G(`UI.tab = "sheet"; render()`);
      lock().querySelector(".lockdone").click();
      check("#31 Done: locked again, plain numbers", !G(`UI.sheetEdit`) && !sv().classList.contains("editing") && !d.querySelector("#ip-name") && !!lock().querySelector(".lockpill"));
      const logC = ip().state.log.length; athl().click();
      check("#31 locked: tapping a skill rolls again", ip().state.log.length === logC + 1 && ip().state.log.some(l => /Athletics/.test(l.msg)));
      w.showBreakdown("init");
      check("#31 locked breakdown: as before (Roll button, no 'where' list)", /🎲 Roll/.test(d.querySelector(".modal").textContent) && !/Where to change it/.test(d.querySelector(".modal").textContent));
      w.closeModal();
      w.menuAction("delete"); await answer();
      check("#31 test character removed", G(`DB.characters.length`) === before);
    }

    // export path shouldn't throw (jsdom lacks URL.createObjectURL — stub it)
    w.URL.createObjectURL = () => "blob:x"; w.URL.revokeObjectURL = () => {};
    w.menuAction("export");
    check("export runs", true);

    check("no native alert / confirm / prompt — only the in-app dialogs (#64)", nativeDialogs.length === 0, nativeDialogs);
    check("no window errors at end", errors.length === 0, errors);
  } catch (e) {
    fails++; console.log("EXCEPTION:", e.message, e.stack.split("\n")[1]);
  }
  console.log(fails ? `\n${fails} UI FAILURES` : "\nALL UI TESTS PASSED");
  process.exit(fails ? 1 : 0);
}, 300);
