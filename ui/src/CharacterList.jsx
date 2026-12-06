import { useCallback, useEffect, useRef, useState } from 'react';
import { loadList } from '../js/lists.js';
import { Combo } from './Combo.jsx';
import { Tooltip } from './Tooltip.jsx';

// All character data comes fully resolved from lists/characters.json (baked by
// `xi mv update`): races with base skeleton + per-weapon-type battle-idle
// DATs, per-race gear/face items, and actions (Basic + Battle styles + weapon
// skills) with every motion DAT already attached. No CSV/spec parsing here.

const SLOTS = [
  { key: 'face', label: 'Face', section: null },
  { key: 'main', label: 'Main', section: 'Weapon' },
  { key: 'sub', label: 'Sub', section: 'Weapon' },
  { key: 'range', label: 'Ranged', section: 'Weapon' },
  { key: 'head', label: 'Head', section: 'Armor' },
  { key: 'body', label: 'Body', section: 'Armor' },
  { key: 'hands', label: 'Hands', section: 'Armor' },
  { key: 'legs', label: 'Legs', section: 'Armor' },
  { key: 'feet', label: 'Feet', section: 'Armor' },
];

// Look string (20-byte little-endian blob, hex-encoded to 40 chars).
// size=1 (equipped), face, race number, then 8 slot words each = (slotIdx << 12) | modelId.
const RACE_LOOK_NUM = {
  HumeM: 1, HumeF: 2, ElvaanM: 3, ElvaanF: 4, Tarutaru: 5, Mithra: 7, Galka: 8,
};
const LOOK_SLOT_ORDER  = ['head', 'body', 'hands', 'legs', 'feet', 'main', 'sub', 'range'];
const LOOK_SLOT_IDX    = { head: 1, body: 2, hands: 3, legs: 4, feet: 5, main: 6, sub: 7, range: 8 };
const LOOK_SLOT_OFFSET = { head: 0x04, body: 0x06, hands: 0x08, legs: 0x0A, feet: 0x0C, main: 0x0E, sub: 0x10, range: 0x12 };

// An item's `id` is "<rowIndex>:<spec>" (e.g. "12:137/11"), so parseInt(id) yields the
// ROW INDEX, not the model id — those only coincide for faces, whose rows happen to be
// sequential. Every item carries its real equipment model id as `mid` (baked in by
// `xi mv update --only gear`); use it.
//
// `useAlt` selects the alternate equipment table: Tarutaru is one viewer race spanning two
// look races (5 male / 6 female — its "gender" is only the face), and the two tables assign
// DIFFERENT model ids to the same armour DAT, so a female-faced Taru must encode the female
// table's ids (`midAlt`) throughout.
const modelIdOf = (item, useAlt) => {
  if (!item) return 0;
  const id = useAlt && Number.isFinite(item.midAlt) ? item.midAlt : item.mid;
  return Number.isFinite(id) ? id : 0;
};

// ---------------------------------------------------------------------------

// The three colour variants are one family with three dye jobs, and as separate
// sections they were three near-identical eleven-item lists. Only used by the
// label fallback below — the data spells the merged name out itself.
const EBUR_SECTION = 'Ebur / Furia / Ebon';

/**
 * Sectioning comes from characters.json (`gearSections`, written by
 * `xi mv update --only gear-sets`), so a new set needs no change here: add it to
 * the generator and it appears. This is the shape, and the floor for an older
 * list that predates the field — not a list to extend by hand.
 */
const DEFAULT_SECTIONS = { order: [], standardLabel: 'Standard', other: null };

/** A-Z, but "None" stays pinned to the top of its group rather than sorting
 *  into the N's. Numeric collation keeps the id-style labels ("29/21",
 *  "183/67") in count order instead of 1-before-2-before-9. */
const isNone = (it) => it.label?.toLowerCase() === 'none';
/**
 * Everyday animation categories, listed first in this order; the rest follow A-Z.
 *
 * "WS (Unreleased)" is the extended weapon-skill bank (animations 256-271, see
 * xi-tools docs/anim/weapon-skills.md) — clips the client can play that retail
 * never named. It is pinned last so the find-me-anything categories stay at the
 * top and the curiosity sits right above the rule, not buried in the W's.
 */
const PINNED_ACTION_GROUPS = ['General', 'Basic', 'Battle', 'Emote', 'WS (Unreleased)'];

/**
 * True names for the battle stances, per race, by weapon animation type.
 *
 * A `syn:btlN` action is battle stance N — the DAT the client picks for a
 * weapon whose `info.weaponAnimationType` is N (see `battleByType`). That type
 * lives in the weapon's own race-specific model, and the races do NOT agree on
 * it: a great katana is type 6 on Hume Male, 4 on Hume Female (which gives it
 * the great sword's stance) and 8 on Galka. So there is no one table — each row
 * is what that race's own weapon DATs report, and reading Hume Male's row for
 * everyone put a Hume Female great katana in the katana stance, one-handed.
 *
 * The baked labels were wrong in the same way (they named Hume Male's types
 * for every race), and are corrected here rather than in characters.json,
 * which `xi mv update` overwrites. Types absent from a row resolve to the same
 * DAT as type 0, so the bake never emits an action for them; 10 is the empty
 * hand everywhere. Regenerate after a client update with:
 *
 *   XI_GAME_DIR="…/FINAL FANTASY XI" node scripts/gen_battle_stances.mjs
 */
const BATTLE_STANCE_NAMES = {
  HumeM: { 0: 'Axe / Club', 1: 'Sword', 2: 'Hand-to-Hand', 3: 'Dagger', 4: 'Great Sword', 5: 'Great Axe / Scythe / Staff', 6: 'Great Katana', 7: 'Katana', 8: 'Polearm', 10: 'Unarmed' },
  HumeF: { 0: 'Sword / Club', 1: 'Axe / Club', 2: 'Dagger', 3: 'Hand-to-Hand', 4: 'Great Sword / Great Katana', 5: 'Great Axe / Scythe / Staff', 6: 'Katana', 7: 'Polearm', 10: 'Unarmed' },
  ElvaanM: { 0: 'Hand-to-Hand', 1: 'Axe / Club', 2: 'Sword', 3: 'Katana', 4: 'Great Sword', 5: 'Scythe', 6: 'Great Katana', 7: 'Great Axe / Staff', 8: 'Polearm', 9: 'Dagger', 10: 'Unarmed' },
  ElvaanF: { 0: 'Dagger / Sword / Axe / Club', 1: 'Hand-to-Hand', 2: 'Great Sword', 3: 'Polearm', 5: 'Katana', 6: 'Great Axe / Scythe / Staff', 7: 'Great Katana', 10: 'Unarmed' },
  Tarutaru: { 0: 'Hand-to-Hand', 1: 'Dagger / Sword / Club', 2: 'Great Sword / Great Axe / Scythe / Great Katana', 3: 'Katana', 4: 'Axe / Club', 5: 'Polearm / Staff', 10: 'Unarmed' },
  Mithra: { 0: 'Sword', 1: 'Hand-to-Hand', 2: 'Axe / Club', 3: 'Katana', 4: 'Great Sword / Great Katana', 5: 'Great Axe', 6: 'Polearm / Staff', 7: 'Scythe', 8: 'Dagger / Sword', 10: 'Unarmed' },
  Galka: { 0: 'Hand-to-Hand', 1: 'Dagger / Sword / Club', 2: 'Axe / Club', 3: 'Great Sword', 4: 'Katana', 5: 'Polearm / Staff', 6: 'Great Axe', 7: 'Scythe', 8: 'Great Katana', 10: 'Unarmed' },
};

const BATTLE_PREFIX = 'Battle: ';

/**
 * The weapon classes a `Battle: …` label names — "Great Sword / Great Katana"
 * → both. Used to carry a stance across a race switch: the same class sits on
 * a different animation type per race, so neither the id nor the whole label
 * survives, but the weapon does.
 */
const stanceClasses = (label) => (label?.startsWith(BATTLE_PREFIX)
  ? label.slice(BATTLE_PREFIX.length).split(' / ')
  : []);

/**
 * The race's Battle entries, renamed — plus the unarmed stance.
 *
 * `xi mv update` only walks types 0-8, so the empty-hand stance every race has
 * at `battleByType[10]` never made the list. It is a real, distinct DAT (it is
 * what the game shows with nothing equipped), so it is synthesised here in the
 * same shape as the baked entries.
 */
function withBattleStances(actions, battleByType, raceId) {
  const names = BATTLE_STANCE_NAMES[raceId] ?? {};
  const out = actions.map((a) => {
    const m = /^syn:btl(\d+)$/.exec(a.id);
    const name = m && names[+m[1]];
    return name ? { ...a, label: BATTLE_PREFIX + name } : a;
  });
  // Skipped where type 10 is just the type 0 fallback — that is not a stance
  // of its own, and listing the same DAT twice only reads as a duplicate.
  const unarmed = battleByType?.[10];
  if (unarmed && unarmed !== battleByType[0] && !out.some((a) => a.id === 'syn:btl10')) {
    // After the last baked stance; at the end if a race lists none, so the
    // insert can never take over slot 0 (which is the default action).
    const after = out.findLastIndex((a) => /^syn:btl\d+$/.test(a.id));
    out.splice(after < 0 ? out.length : after + 1, 0, {
      id: 'syn:btl10',
      label: BATTLE_PREFIX + (names[10] ?? 'Unarmed'),
      group: 'Battle',
      paths: [unarmed],
      motionPaths: [],
    });
  }
  return out;
}

const collate = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

function byLabel(a, b) {
  if (isNone(a) !== isNone(b)) return isNone(a) ? -1 : 1;
  return collate(a.label, b.label);
}

/**
 * Sort inside each group without moving the groups themselves — they stay in
 * the order they first appear, so weapon types keep their run and stay
 * contiguous (groupRows only heads a section when the group *changes*).
 */
function sortWithinGroups(items) {
  const order = [];
  const groups = new Map();
  for (const it of items) {
    const key = it.group ?? '';
    if (!groups.has(key)) { groups.set(key, []); order.push(key); }
    groups.get(key).push(it);
  }
  return order.flatMap((key) => groups.get(key).sort(byLabel));
}

/**
 * Which section an item belongs to, or null for plain gear.
 *
 * `set` is authoritative: `xi mv update --only gear-sets` writes it, and it
 * covers families no label convention can express — Abjuration, Limbus and the
 * Mythic/Aeonic/Prime weapons are matched by item name, not by a suffix.
 *
 * The label parse stays as the fallback for rows the set pass has not reached
 * (newly-added model ids still labelled "NEW - mid N"). Note it only works on
 * the older "Fighter's Lorica (WAR Artifact)" spelling; once labels are
 * rewritten to "WAR - Fighter's Lorica" the tier lives solely in `set`.
 */
function gearSection(item) {
  if (item?.set) return item.set;
  const label = item?.label ?? '';
  // Reforged sets carry job + tier in a trailing parenthetical. One entry reads
  // "(RUN AF@)" — the same Artifact tier, mis-typed in the source list.
  const tier = label.match(/\(\w+ (Artifact|Relic|Empyrean|AF@)\)$/);
  if (tier) return tier[1] === 'AF@' ? 'Artifact' : tier[1];
  const family = label.match(/^(Ebur|Furia|Ebon)\b/);
  return family ? EBUR_SECTION : null;
}

/**
 * Plain gear first, then one section per family, everything A-Z within its own
 * section. The families can't just be labelled where they lie: the three colour
 * variants are stored piece by piece, so Ebon/Furia/Ebur alternate all the way
 * down the list and only gathering them makes a section.
 *
 * Sorts a copy throughout — the source arrays live in raceData and are re-read
 * on every race switch.
 */
function orderSlotItems(items, slotKey, sections = DEFAULT_SECTIONS) {
  const listed = sections.order ?? [];
  const other = sections.other;
  // On the slots `other.slots` names (the weapon ones), the leftovers — the
  // odd "Unidentified"/missing-DAT groups plus everything ungrouped — collapse
  // into one bucket that sorts last, instead of a big "Standard" run and two
  // one-item curiosities. Armour slots aren't listed, so they keep theirs.
  const otherHere = other?.slots?.includes(slotKey) ? other : null;
  const otherGroups = new Set(otherHere?.groups ?? []);

  const found = new Map();
  const plain = [];
  const push = (name, it) => {
    if (!found.has(name)) found.set(name, []);
    found.get(name).push({ ...it, group: name });
  };

  for (const it of items) {
    const name = gearSection(it);
    if (name) { push(name, it); continue; }
    // "None" is the unequip row and pins to the top; it never gets swept up.
    const ungrouped = !it.group || it.group.startsWith('---');
    if (otherHere && !isNone(it) && (otherGroups.has(it.group) || (ungrouped && otherHere.includeUngrouped))) {
      push(otherHere.label, it);
      continue;
    }
    // The source splits each armour list in half with a rule of dashes. It has
    // no name to head a section with, so that run just reads as plain gear.
    plain.push(ungrouped && !isNone(it) ? { ...it, group: null } : it);
  }

  if (otherHere) {
    // Weapon slots read A-Z, types and set families alike, so a type is found
    // by eye rather than by knowing the skill order the data comes in. "None"
    // stays pinned on top; the catch-all still sinks to the bottom. Every other
    // plain row here carries a type group (the ungrouped ones went to it).
    const none = plain.filter(isNone);
    for (const it of plain) if (!isNone(it)) push(it.group, it);
    const names = [...found.keys()].filter((n) => n !== otherHere.label).sort(collate);
    if (found.has(otherHere.label)) names.push(otherHere.label);
    return [...none, ...names.flatMap((name) => found.get(name).sort(byLabel))];
  }

  // Armour: listed sections in their given order, then anything else the data
  // carried, alphabetically — an unrecognised set surfaces instead of being
  // dropped.
  const extras = [...found.keys()].filter((n) => !listed.includes(n)).sort();
  const order = [...listed.filter((n) => found.has(n)), ...extras];
  return [
    ...sortWithinGroups(plain),
    ...order.flatMap((name) => found.get(name).sort(byLabel)),
  ];
}

/** The composed look as the client numbers it: look race, face, and per slot the
 *  equipment word `(slotIdx << 12) | modelId`. null until the lists are in. */
function buildLook(race, sel, slots, raceInfo) {
  const faceItem = slots?.face?.find((it) => it.id === sel.face);
  // The face can override the look race (Tarutaru); otherwise the race's own byte.
  const raceNum = faceItem?.lookRace ?? raceInfo?.lookRace ?? RACE_LOOK_NUM[race];
  if (!raceNum || !slots) return null;
  const useAlt = raceNum !== (raceInfo?.lookRace ?? RACE_LOOK_NUM[race]);
  const words = {};
  for (const key of LOOK_SLOT_ORDER) {
    const item = slots[key]?.find((it) => it.id === sel[key]);
    words[key] = ((LOOK_SLOT_IDX[key] << 12) | (modelIdOf(item, useAlt) & 0x0FFF)) >>> 0;
  }
  return { race: raceNum, face: modelIdOf(faceItem, useAlt) & 0xFF, words };
}

function buildLookHex(look) {
  if (!look) return null;
  const buf = new Uint8Array(20);
  const dv  = new DataView(buf.buffer);
  dv.setUint16(0x00, 1, true);   // size = 1 (equipped)
  buf[0x02] = look.face;
  buf[0x03] = look.race;
  for (const key of LOOK_SLOT_ORDER) dv.setUint16(LOOK_SLOT_OFFSET[key], look.words[key], true);
  return Array.from(buf).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// DressUp (Windower addon) keeps profiles in its data/settings.xml as exactly these
// numbers — race, face, and the same per-slot words — under <profiles><name>, and
// `//du load <name>` applies one. Its item tables never identified ranged models, so
// a profile is the only way to set one there.
const DRESSUP_SLOT_KEY = {
  head: 'head', body: 'body', hands: 'hands', legs: 'legs', feet: 'feet', main: 'main', sub: 'sub', range: 'ranged',
};

/** `//du load` lower-cases its words and joins them with no space, and the name is an
 *  XML tag in settings.xml, so a reachable profile name is [a-z0-9_] only. */
const dressUpSlug = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9_]/g, '');
const dressUpProfileName = (text) => {
  const s = dressUpSlug(text) || 'viewer';
  return /^[0-9]/.test(s) ? `set${s}` : s;
};

/** One profile element, indented and key-sorted the way DressUp writes its own, to
 *  paste inside the existing <profiles> — never a second <profiles>, which the
 *  settings parser would let replace the first and every profile in it. */
function buildDressUpProfile(look, name) {
  if (!look) return null;
  const vals = { race: look.race, face: look.face };
  for (const key of LOOK_SLOT_ORDER) vals[DRESSUP_SLOT_KEY[key]] = look.words[key];
  const pad = ' '.repeat(12);
  return [
    `${pad}<${name}>`,
    ...Object.keys(vals).sort().map((k) => `${pad}    <${k}>${vals[k]}</${k}>`),
    `${pad}</${name}>`,
  ].join('\n');
}

const DRESSUP_NAME_KEY = 'pcDressUpName';

// ---------------------------------------------------------------------------

/**
 * Character composer state. Owns the race index, the per-race slot/action
 * lists, and the current selections; assembles the merged DAT path list and
 * calls onLoad whenever it changes. Lives in App so the Animation panel
 * and the left panel share one instance.
 */
const PC_STATE_KEY = 'pcState';
const GEARSETS_KEY = 'pcGearSets';

/** Persisted composer selections: { race, sel, actionGroup, action }. */
function loadPcState(key = PC_STATE_KEY) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? {}; } catch { return {}; }
}

/**
 * Gear set library (localStorage → app data in the Tauri shell).
 * sets: { id, name, race, gear: { slotKey: SlotRef }, updatedAt }
 *
 * A SlotRef names one pick: { fileId, path, mid, midAlt?, label }. `fileId`
 * and `path` identify the exact DAT — unique within a slot list and never
 * shared between races — so a set restores byte-for-byte on the race it was
 * saved on. `mid` is the equipment model id, the one key that survives a race
 * switch (Pumpkin Head is model 50 for everyone; its DAT is not). `label` is
 * display text and the only key a v2 set (bare label string) carries.
 */
function loadGearSets() {
  try {
    const raw = JSON.parse(localStorage.getItem(GEARSETS_KEY) || 'null');
    if (!raw) return [];
    // v1 had folders — keep every set, drop folder metadata.
    if (Array.isArray(raw.sets)) return raw.sets.map(({ id, name, race, gear, updatedAt }) => (
      { id, name, race, gear, updatedAt }
    )).filter((s) => s?.id && s?.name && s?.race && s?.gear);
    if (Array.isArray(raw)) return raw;
    return [];
  } catch {
    return [];
  }
}

/**
 * Built-in gear sets: retail artifact / relic armor and a few classic looks,
 * named by item label (identical on every playable race, so one table serves
 * all — matchSlotRef resolves a bare label). Slots a preset doesn't name keep
 * the current pick, so a body-only look layers over what is worn. Read-only:
 * they cannot be renamed, overwritten or deleted, and they never persist.
 */
const AF = (job, head, body, hands, legs, feet) => ({
  head: `${job} - ${head}`, body: `${job} - ${body}`, hands: `${job} - ${hands}`, legs: `${job} - ${legs}`, feet: `${job} - ${feet}`,
});
export const BUILTIN_GEARSETS = [
  // Artifact (AF1) + the job's relic weapon
  { name: 'AF · WAR Fighter\'s', gear: { ...AF('WAR', "Fighter's Mask", "Fighter's Lorica", "Fighter's Mufflers", "Fighter's Cuisses", "Fighter's Calligae"), main: 'Bravura' } },
  { name: 'AF · MNK Temple', gear: { ...AF('MNK', 'Temple Crown', 'Temple Cyclas', 'Temple Gloves', 'Temple Gaiters', 'Temple Hose'), main: 'Spharai' } },
  { name: 'AF · WHM Cleric\'s', gear: { ...AF('WHM', "Cleric's Cap", "Cleric's Briault", "Cleric's Mitts", "Cleric's Pantaloons", "Cleric's Duckbills"), main: 'Mjollnir' } },
  { name: 'AF · BLM Sorcerer\'s', gear: { ...AF('BLM', "Sorcerer's Petasos", "Sorcerer's Coat", "Sorcerer's Gloves", "Sorcerer's Tonban", "Sorcerer's Sabots"), main: 'Claustrum' } },
  { name: 'AF · RDM Warlock\'s', gear: { ...AF('RDM', "Warlock's Chapeau", "Warlock's Tabard", "Warlock's Gloves", "Warlock's Tights", "Warlock's Boots"), main: 'Excalibur' } },
  { name: 'AF · THF Rogue\'s', gear: { ...AF('THF', "Rogue's Bonnet", "Rogue's Vest", "Rogue's Armlets", "Rogue's Culotte", "Rogue's Poulaines"), main: 'Mandau' } },
  { name: 'AF · PLD Gallant', gear: { ...AF('PLD', 'Gallant Coronet', 'Gallant Surcoat', 'Gallant Gauntlets', 'Gallant Breeches', 'Gallant Leggings'), main: 'Excalibur', sub: 'Aegis' } },
  { name: 'AF · DRK Chaos', gear: { ...AF('DRK', 'Chaos Burgeonet', 'Chaos Cuirass', 'Chaos Gauntlets', 'Chaos Flanchard', 'Chaos Sollerets'), main: 'Apocalypse' } },
  { name: 'AF · BST Beast', gear: { ...AF('BST', 'Beast Helm', 'Beast JackCoat', 'Beast Gloves', 'Beast Trousers', 'Beast Gaiters'), main: 'Guttler' } },
  { name: 'AF · BRD Choral', gear: { ...AF('BRD', 'Choral Roundlet', 'Choral Jstcorps', 'Choral Cuffs', 'Choral Cannions', 'Choral Slippers'), range: 'Gjallarhorn' } },
  { name: 'AF · RNG Hunter\'s', gear: { ...AF('RNG', "Hunter's Beret", "Hunter's Justaucorps", "Hunter's Bracers", "Hunter's Braccae", "Hunter's Socks"), range: 'Annihilator' } },
  { name: 'AF · SAM Myochin', gear: { ...AF('SAM', 'Myochin Kabuto', 'Myochin Domaru', 'Myochin Kote', 'Myochin Haidate', 'Myochin Sune-Ate'), main: 'Amanomurakumo' } },
  { name: 'AF · NIN Ninja', gear: { ...AF('NIN', 'Ninja Hatsuburi', 'Ninja Chainmail', 'Ninja Tekko', 'Ninja Hakama', 'Ninja Kyahan'), main: 'Kikoku', sub: 'Kikoku' } },
  { name: 'AF · DRG Drachen', gear: { ...AF('DRG', 'Drachen Armet', 'Drachen Mail', 'Drachen Finger Gauntlets', 'Drachen Brais', 'Drachen Greaves'), main: 'Gungnir' } },
  { name: 'AF · SMN Evoker\'s', gear: { ...AF('SMN', "Evoker's Horn", "Evoker's Doublet", "Evoker's Bracers", "Evoker's Spats", "Evoker's Pigaches"), main: 'Nirvana' } },
  { name: 'AF · SCH Argute', gear: { ...AF('SCH', 'Argute Mortarboard', 'Argute Gown', 'Argute Bracers', 'Argute Pants', 'Argute Loafers'), main: 'Tupsimati' } },
  // Relic (AF2)
  { name: 'Relic · MNK Melee', gear: AF('MNK', 'Melee Crown', 'Melee Cyclas', 'Melee Gloves', 'Melee Hose', 'Melee Gaiters') },
  { name: 'Relic · RDM Duelist\'s', gear: AF('RDM', "Duelist's Chapeau", "Duelist's Tabard", "Duelist's Gloves", "Duelist's Tights", "Duelist's Boots") },
  { name: 'Relic · THF Assassin\'s', gear: AF('THF', "Assassin's Bonnet", "Assassin's Vest", "Assassin's Armlets", "Assassin's Culotte", "Assassin's Poulaines") },
  { name: 'Relic · PLD Valor', gear: AF('PLD', 'Valor Coronet', 'Valor Surcoat', 'Valor Gauntlets', 'Valor Breeches', 'Valor Leggings') },
  { name: 'Relic · DRK Abyss', gear: AF('DRK', 'Abyss Burgeonet', 'Abyss Cuirass', 'Abyss Gauntlets', 'Abyss Flanchard', 'Abyss Sollerets') },
  { name: 'Relic · BST Monster', gear: AF('BST', 'Monster Helm', 'Monster JackCoat', 'Monster Gloves', 'Monster Trousers', 'Monster Gaiters') },
  { name: 'Relic · BRD Bard\'s', gear: AF('BRD', "Bard's Roundlet", "Bard's Justaucorps", "Bard's Cuffs", "Bard's Cannions", "Bard's Slippers") },
  { name: 'Relic · RNG Scout\'s', gear: AF('RNG', "Scout's Beret", "Scout's Jerkin", "Scout's Bracers", "Scout's Braccae", "Scout's Socks") },
  { name: 'Relic · SAM Saotome', gear: AF('SAM', 'Saotome Kabuto', 'Saotome Domaru', 'Saotome Kote', 'Saotome Haidate', 'Saotome Sune-Ate') },
  { name: 'Relic · NIN Koga', gear: AF('NIN', 'Koga Hatsuburi', 'Koga Chainmail', 'Koga Tekko', 'Koga Hakama', 'Koga Kyahan') },
  { name: 'Relic · DRG Wyrm', gear: AF('DRG', 'Wyrm Armet', 'Wyrm Mail', 'Wyrm Finger Gauntlets', 'Wyrm Brais', 'Wyrm Greaves') },
  { name: 'Relic · SMN Summoner\'s', gear: AF('SMN', "Summoner's Horn", "Summoner's Doublet", "Summoner's Bracers", "Summoner's Spats", "Summoner's Pigaches") },
  // Classic looks
  { name: 'Koenig + Ragnarok', gear: { head: 'Koenig Schaller', body: 'Koenig Cuirass', hands: 'Koenig Handschuhs', legs: 'Koenig Diechlings', feet: 'Koenig Schuhs', main: 'Ragnarok' } },
  { name: 'Crimson + Apocalypse', gear: { head: 'Crimson Mask', body: 'Crimson Scale Mail', hands: 'Crimson Finger Gauntlets', legs: 'Crimson Cuisses', feet: 'Crimson Greaves', main: 'Apocalypse' } },
  { name: 'Hachiryu + Amanomurakumo', gear: { body: 'Hachiryu Haramaki', hands: 'Hachiryu Kote', legs: 'Hachiryu Haidate', feet: 'Hachiryu Sune-Ate', main: 'Amanomurakumo' } },
  { name: 'Homam', gear: { head: 'Homam Zucchetto', body: 'Homam Corazza', hands: 'Homam Manopolas', legs: 'Homam Cosciales', feet: 'Homam Gambieras' } },
  { name: 'Nashira', gear: { head: 'Nashira Turban', body: 'Nashira Manteel', hands: 'Nashira Gages', legs: 'Nashira Seraweels', feet: 'Nashira Crackows' } },
  { name: 'Sha\'ir', gear: { head: "Sha'ir Turban", body: "Sha'ir Manteel", hands: "Sha'ir Gages", legs: "Sha'ir Seraweels", feet: "Sha'ir Crackows" } },
  { name: 'Zenith + Dalmatica', gear: { head: 'Zenith Crown', body: 'Dalmatica', hands: 'Zenith Mitts', legs: 'Zenith Slacks', feet: 'Zenith Pumps', main: 'Claustrum' } },
  { name: 'Kirin\'s Osode (body)', gear: { body: "Kirin's Osode" } },
  { name: 'Scorpion Harness (body)', gear: { body: 'Scorpion Harness' } },
  { name: 'Haubergeon (body)', gear: { body: 'Haubergeon' } },
].map((g, i) => ({ id: `builtin:${i}`, builtin: true, ...g }));

function saveGearSets(sets) {
  try { localStorage.setItem(GEARSETS_KEY, JSON.stringify({ version: 3, sets })); } catch { /* quota */ }
}

/** Build the SlotRef for a slot item (see loadGearSets). */
function slotRef(item) {
  if (!item) return null;
  const ref = { label: item.label ?? '' };
  if (Number.isFinite(item.fileId)) ref.fileId = item.fileId;
  if (item.paths?.[0]) ref.path = item.paths[0];
  if (Number.isFinite(item.mid)) ref.mid = item.mid;
  if (Number.isFinite(item.midAlt)) ref.midAlt = item.midAlt;
  return ref;
}

/**
 * Resolve a SlotRef (or v2 label string) against a slot list: exact DAT
 * first, then model id for cross-race sets, then label as a last resort.
 * null when nothing matches, so the caller keeps its current pick.
 */
function matchSlotRef(items, ref) {
  if (!items?.length || !ref) return null;
  if (typeof ref === 'string') return items.find((it) => it.label === ref) ?? null;
  if (Number.isFinite(ref.fileId)) {
    const hit = items.find((it) => it.fileId === ref.fileId);
    if (hit) return hit;
  }
  if (ref.path) {
    const hit = items.find((it) => it.paths?.[0] === ref.path);
    if (hit) return hit;
  }
  // Tarutaru spans two look races that number the same DAT differently, so
  // either of an item's ids may stand in for either of the ref's. Several
  // entries share model 0 ("None" and unnamed DATs): label breaks the tie.
  const ids = [ref.mid, ref.midAlt].filter(Number.isFinite);
  if (ids.length) {
    const same = items.filter((it) => ids.includes(it.mid) || ids.includes(it.midAlt));
    if (same.length) return same.find((it) => it.label === ref.label) ?? same[0];
  }
  return (ref.label && items.find((it) => it.label === ref.label)) || null;
}

function newId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** The action group whose motions are emotes (characters.json `group`). */
export const EMOTE_GROUP = 'Emote';
/** A DAT path as a comparable key: `ROM\\37\\13.DAT`, `rom/37/13` → `ROM/37/13.DAT`. */
export const datKey = (p) => {
  const k = String(p ?? '').replace(/\\/g, '/').toUpperCase();
  return k.endsWith('.DAT') ? k : `${k}.DAT`;
};

/** Snapshot the current look as race + per-slot SlotRefs (exact DATs; portable across races). */
function snapshotLoadout(race, sel, slots) {
  const gear = {};
  for (const s of SLOTS) {
    const it = slots?.[s.key]?.find((x) => x.id === sel[s.key]);
    if (it) gear[s.key] = slotRef(it);
  }
  return { race, gear };
}

export function useCharacter({ enabled, onLoad, onError, onIsolationChange, storageKey = PC_STATE_KEY }) {
  const saved = useRef(loadPcState(storageKey));
  const [races, setRaces] = useState(null);
  const [race, setRaceState] = useState(saved.current.race ?? '');
  const [slots, setSlots] = useState(null);     // { slotKey: items[] | null }
  // Race id the current slots/sel/actions belong to. Load waits until this
  // matches `race` so a switch never merges the new base onto the previous
  // race's face/gear (shared labels like "F1A" make that easy to miss).
  const [slotsRace, setSlotsRace] = useState('');
  const [sel, setSel] = useState({});           // slotKey -> item id
  const [actions, setActions] = useState([]);
  const [actionGroup, setActionGroupState] = useState('');
  const [action, setAction] = useState('');
  // Slot keys (incl. 'race') currently isolated — empty = show everything.
  const [isolated, setIsolated] = useState(() => new Set());
  const isolatedRef = useRef(isolated);
  isolatedRef.current = isolated;
  const lastKey = useRef('');
  const lastRace = useRef('');                  // race of the last onLoad (camera keep)
  // Action of the last onLoad, as `group|label` so it survives a race switch
  // (ids are per-race). '' before the first load — booting is not a change.
  const lastAction = useRef('');
  const restored = useRef(false);               // saved selections applied?
  const isoCbRef = useRef(onIsolationChange);
  isoCbRef.current = onIsolationChange;
  // Latest parts list from the last assemble (for isolation path lookup).
  const partsRef = useRef([]);
  const carry = useRef({ gear: {}, actionKey: null });   // selections to carry across a race switch
  const pendingGear = useRef(null);             // gear-set labels to apply after race/slots ready
  const pendingAction = useRef(null);           // { actionGroup, action } to apply after race/slots ready
  const prevSelRef = useRef(null);              // sel snapshot from the last onLoad (for displayPath)
  const raceData = useRef(new Map());           // race id -> full characters.json entry
  const sectionCfg = useRef(DEFAULT_SECTIONS);  // characters.json `gearSections`
  const prevEnabled = useRef(false);
  // This load puts the same look and action back on stage rather than
  // answering a new pick: a return to the view, or a caller asking for the
  // current look again. `loadedOnce` keeps the very first load out of it.
  const revisit = useRef(false);
  const loadedOnce = useRef(false);
  const cbRef = useRef({});
  cbRef.current = { onLoad, onError };
  // Bumped by reload(): re-runs the assemble even when nothing changed.
  const [reloadTick, setReloadTick] = useState(0);

  /** UI race pick: invalidate slot ownership in the same event so the load
   *  effect cannot run one frame with the new race + old face/gear paths. */
  const setRace = (id) => {
    if (id === race) return;
    setSlotsRace('');
    lastKey.current = '';
    lastRace.current = '';
    prevSelRef.current = null;
    setIsolated(new Set());
    isoCbRef.current?.(new Set(), []);
    setRaceState(id);
  };

  const groupOf = (a) => a.group ?? 'Other';
  // Everyday categories first, then a rule and the rest A-Z — the data lists
  // them in skill order, which reads as random.
  const allGroups = [...new Set(actions.map(groupOf))];
  const pinnedGroups = PINNED_ACTION_GROUPS.filter((g) => allGroups.includes(g));
  const restGroups = allGroups.filter((g) => !PINNED_ACTION_GROUPS.includes(g)).sort(collate);
  const actionGroups = [...pinnedGroups, ...restGroups];
  // Combo rows: a dash-rule group draws the divider (see Combo optionRows).
  const actionGroupItems = [
    ...pinnedGroups.map((g) => ({ id: g, label: g })),
    ...restGroups.map((g) => ({ id: g, label: g, group: '---' })),
  ];
  const actionEntries = actions.filter((a) => groupOf(a) === actionGroup);

  /** Switching category also selects its first entry. */
  const setActionGroup = (g) => {
    setActionGroupState(g);
    setAction(actions.find((a) => groupOf(a) === g)?.id ?? '');
  };

  // Character data (once, on first enable)
  useEffect(() => {
    if (!enabled || races !== null) return;
    (async () => {
      try {
        const data = await loadList('characters.json');
        raceData.current = new Map(data.races.map((r) => [r.id, r]));
        sectionCfg.current = {
          ...DEFAULT_SECTIONS,
          ...(data.gearSections ?? {}),
          rangedDisplay: data.rangedDisplay ?? null,
          engagedDisplay: data.engagedDisplay ?? null,
          emotePaths: new Set(data.races.flatMap((r) => (r.actions ?? [])
            .filter((a) => a.group === EMOTE_GROUP)
            .flatMap((a) => [...(a.paths ?? []), ...(a.motionPaths ?? [])].map(datKey)))),
        };
        const rs = data.races.map((r) => ({ id: r.id, label: r.label, base: r.base,
                                            lookRace: r.lookRace }));
        setRaces(rs);
        setRaceState((r) => (rs.some((x) => x.id === r) ? r : rs[0]?.id || ''));
      } catch (err) {
        cbRef.current.onError?.(`Failed to load character lists: ${err.message ?? err}`);
        setRaces([]);
      }
    })();
  }, [enabled, races]);

  // Mirror the current selections as SlotRefs so a race switch can carry them
  // over (item ids are race-specific, model ids are shared). Deps exclude race,
  // so this holds the previous race's picks while the per-race effect reloads.
  useEffect(() => {
    const gear = {};
    for (const s of SLOTS) {
      const it = slots?.[s.key]?.find((x) => x.id === sel[s.key]);
      if (it) gear[s.key] = slotRef(it);
    }
    const a = actions.find((x) => x.id === action);
    carry.current = { gear, actionKey: a ? `${a.group ?? ''}|${a.label}` : null };
  }, [slots, sel, actions, action]);

  // Per-race lists (all in memory once characters.json is loaded); defaults:
  // the slot's "None" entry when it has one, else first.
  useEffect(() => {
    if (!race || !races?.length) return;
    const entry = raceData.current.get(race);
    if (!entry) return;

    const slotMap = {};
    const defaults = {};
    for (const s of SLOTS) {
      const raw = entry.slots?.[s.key] ?? null;
      const items = raw?.length ? orderSlotItems(raw, s.key, sectionCfg.current) : raw;
      slotMap[s.key] = items;
      if (items?.length) {
        const none = items.find((it) => it.label.toLowerCase() === 'none');
        defaults[s.key] = (none ?? items[0]).id;
      }
    }
    const acts = withBattleStances(entry.actions ?? [], entry.battleByType, race);

    // Restore the saved selections once, and only for the race they belong to
    // (gear lists are race-specific; a manual race switch carries by model id).
    // A pending gear-set load wins over both (refs resolved after slots exist).
    const s = saved.current;
    const restoring = !restored.current && s.race === race;
    restored.current = true;
    const startSel = { ...defaults };
    let startGroup = acts[0]?.group ?? (acts.length ? 'Other' : '');
    let startAction = acts[0]?.id ?? '';
    const applyRefs = (refs) => {
      if (!refs) return;
      for (const s2 of SLOTS) {
        const hit = matchSlotRef(slotMap[s2.key], refs[s2.key]);
        if (hit) startSel[s2.key] = hit.id;
      }
    };
    const fromSet = !!pendingGear.current;
    if (fromSet) {
      applyRefs(pendingGear.current);
      pendingGear.current = null;
    }
    if (pendingAction.current) {
      const p = pendingAction.current;
      pendingAction.current = null;
      const byId = p.action && acts.find((a) => a.id === p.action);
      if (byId) { startGroup = byId.group ?? 'Other'; startAction = byId.id; }
      else if (p.actionGroup && acts.some((a) => (a.group ?? 'Other') === p.actionGroup)) {
        startGroup = p.actionGroup;
        startAction = acts.find((a) => (a.group ?? 'Other') === p.actionGroup)?.id ?? startAction;
      }
    } else if (restoring) {
      for (const [k, id] of Object.entries(s.sel ?? {})) {
        if (slotMap[k]?.some((it) => it.id === id)) startSel[k] = id;
      }
      const act = acts.find((a) => a.id === s.action);
      if (act) { startGroup = act.group ?? 'Other'; startAction = act.id; }
    } else if (carry.current.actionKey || Object.keys(carry.current.gear).length) {
      // Race switch: carry gear + action over (item ids differ per race). When a
      // gear set just filled the slots, painting the previous look over it would
      // undo the apply — only the action carries then.
      if (!fromSet) applyRefs(carry.current.gear);
      const [g, l] = (carry.current.actionKey ?? '').split('|');
      const want = stanceClasses(l);
      const inGroup = (match) => acts.find((a) => (a.group ?? '') === g && match(a));
      // The same label first; then, for a battle stance, whichever one names
      // the weapon that was showing — "Great Katana" is its own stance on Hume
      // Male but shares the great sword's on Hume Female, so a label carries
      // no better than the type index does. Failing both, stay in the category
      // rather than dropping to the first action in the list.
      const act = inGroup((a) => a.label === l)
        ?? (want.length
          ? inGroup((a) => stanceClasses(a.label).some((c) => want.includes(c)))
          : undefined)
        ?? inGroup(() => true);
      if (act) { startGroup = act.group ?? 'Other'; startAction = act.id; }
    }

    setSlots(slotMap);
    setSlotsRace(race);
    setSel(startSel);
    setActions(acts);
    setActionGroupState(startGroup);
    setAction(startAction);
  }, [race, races]);

  // Persist selections (restored on next launch).
  useEffect(() => {
    if (!races?.length || !race) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ race, sel, actionGroup, action }));
    } catch { /* quota / private mode */ }
  }, [races, race, sel, actionGroup, action, storageKey]);

  // Re-enter the Characters view: allow a reload (and a camera re-fit) even if
  // selections didn't change — another view may have replaced the model.
  useEffect(() => {
    if (enabled && !prevEnabled.current) {
      lastKey.current = '';
      lastRace.current = '';
      // Nothing the user picked changed while they were away, so the reload
      // has to put the motion they left running back on the character rather
      // than lead with the action's own routine (App's `resume`).
      revisit.current = loadedOnce.current;
    }
    prevEnabled.current = enabled;
  }, [enabled]);

  // Assemble + load. Skips while selections still point at another race's lists
  // (race updates one render before the per-race effect rebuilds slots/sel —
  // loading then would merge the new base onto the previous race's face/gear).
  useEffect(() => {
    if (!enabled || !races?.length || !slots || slotsRace !== race) return;
    const r = races.find((x) => x.id === race);
    if (!r) return;
    // The base DAT holds only the lower-body motion slot; motionExtra adds the
    // upper-body + waist companion packs (baked by `xi mv update`) so
    // locomotion animates the whole body, not just the legs. They stay out of
    // focusPaths so they feed playback without flooding the Animation lists.
    const motionExtra = raceData.current.get(race)?.motionExtra ?? [];
    const paths = [r.base, ...motionExtra];
    const weaponSlots = {};
    // A fishing rod in the Ranged slot is a rigged prop, not a weapon mesh:
    // it goes to App as rodPaths (grafted onto the actor) and stays out of the
    // ranged re-parenting.
    let rodPaths = null;
    // Per-part breakdown for the Details panel (label + which DATs each slot contributed).
    const parts = [{ key: 'race', label: 'Race', itemLabel: r.label, paths: [r.base] }];
    for (const s of SLOTS) {
      const items = slots[s.key];
      if (!items?.length) continue;
      const item = items.find((it) => it.id === sel[s.key]);
      if (!item) return;
      if (s.key === 'range' && item.rod) {
        rodPaths = item.paths;
      } else {
        paths.push(...item.paths);
        // main/sub drive the hand re-parenting; range rides along so App can stow
        // the bow when it isn't in use (it has no grip joint to re-parent).
        if (s.key === 'main' || s.key === 'sub' || s.key === 'range') weaponSlots[s.key] = item.paths;
      }
      // Always list every equipped slot in Details / Data Struct — including
      // None placeholders (they still have a DAT) and empty-path stubs.
      parts.push({
        key: s.key,
        label: s.section === 'Weapon' ? `Weapon: ${s.label}` : s.label,
        itemLabel: item.label,
        paths: item.paths ?? [],
      });
    }
    const act = actions.find((a) => a.id === action);
    if (action && !act) return;
    // Focus = the schedule DATs only. Motion packs still load (schedules
    // resolve clips out of them) but must not flood the Animation lists.
    const focusPaths = act ? [...act.paths] : [];
    const motionPaths = act?.motionPaths ?? [];
    if (act) paths.push(...focusPaths, ...motionPaths);
    // A ranged item is on show for its own skill groups, or for a named action
    // (Fishing draws the rod).
    const rcfg = sectionCfg.current.rangedDisplay;
    const rangedInUse = (rcfg?.showForActionGroups ?? []).includes(actionGroup)
      || (rcfg?.showForActions ?? []).includes(act?.label ?? '');
    // Motion / schedule packs must load from game (or pivot), never HD — HD
    // stubs empty the Anim list and break weapon skills when HD is enabled.
    const animOnlyPaths = [...motionExtra, ...focusPaths, ...motionPaths];

    const unique = [...new Set(paths)];
    // Prefix race so a shared face label never collapses two skeletons into one
    // key, and carry the action id: two actions can share a DAT set (a Battle
    // stance and the weapon that uses it), and switching between them still
    // has to reload so the motion is re-picked and restarted.
    const key = `${race}|${unique.join('|')}|${(rodPaths ?? []).join('|')}|${action}`;
    if (key === lastKey.current) return;
    lastKey.current = key;

    // A deliberate action pick, as opposed to a gear swap, a race switch that
    // carried the action over, or the first load. App restarts playback from
    // frame 0 for one — picking a weapon skill and getting the idle it was
    // already showing, parked, read as the click not having landed.
    const actionKey = act ? `${act.group ?? ''}|${act.label}` : '';
    const actionChanged = !!lastAction.current && actionKey !== lastAction.current;
    lastAction.current = actionKey;

    // Determine the most informative path for the status bar. On a gear swap
    // (same race), find which slot changed and show its DAT. On a race change
    // or first entry, show the race skeleton.
    const isGearSwap = lastRace.current === race;
    let displayPath = r.base;
    let slotChanged = false;
    if (isGearSwap && prevSelRef.current) {
      for (const s of SLOTS) {
        if (sel[s.key] !== prevSelRef.current[s.key]) {
          const item = slots[s.key]?.find((it) => it.id === sel[s.key]);
          if (item?.paths?.[0]) { displayPath = item.paths[0]; slotChanged = true; }
        }
      }
    }
    // A picked action (animation) is the most recent DAT load, so it leads the
    // status bar — unless the user just swapped a gear slot, where that DAT wins.
    if (act && !slotChanged) displayPath = motionPaths[0] ?? focusPaths[0] ?? displayPath;
    prevSelRef.current = { ...sel };

    partsRef.current = parts;
    const isRevisit = revisit.current;
    revisit.current = false;
    loadedOnce.current = true;
    cbRef.current.onLoad?.({
      name: r.label,
      paths: unique,
      displayPath,
      focusPaths,
      animOnlyPaths,
      weaponSlots,
      // The equipped weapon rests in its own battle stance (btl): App resolves
      // the right entry by the weapon's animation type after parsing it.
      battleTable: raceData.current.get(race)?.battleByType ?? null,
      // Parallel waist packs (btl2) for each weapon-type battle DAT.
      skirtByType: raceData.current.get(race)?.skirtByType ?? null,
      raceId: race,
      parts,
      // Drawn vs stowed: a ranged action holds the weapon, so App re-parents its
      // back-mount bone onto the bow hand. Same source as the stowing rule.
      rangedInUse,
      rangedHandRef: rcfg?.handRef ?? null,
      rodPaths,
      keepCamera: isGearSwap,
      actionChanged,
      revisit: isRevisit,
    });
    lastRace.current = race;
    // Re-apply current isolation against the new part paths (gear/race swap).
    isoCbRef.current?.(isolatedRef.current, parts);
  }, [enabled, races, race, slots, slotsRace, sel, actions, action, reloadTick]);

  /** Load the current look again — for a caller that replaced the model. */
  const reload = useCallback(() => {
    lastKey.current = '';
    // The same look again for a caller that replaced the model — not a pick.
    revisit.current = loadedOnce.current;
    setReloadTick((t) => t + 1);
  }, []);

  const toggleIsolate = useCallback((key) => {
    setIsolated((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      // Defer notify so state is consistent; paths from latest assemble.
      queueMicrotask(() => isoCbRef.current?.(next, partsRef.current));
      return next;
    });
  }, []);

  /** Apply a saved gear set (race + slot refs). Switches race if needed. */
  const applyGearSet = useCallback((entry) => {
    if (!entry?.race || !entry.gear) return;
    if (!raceData.current.has(entry.race)) {
      cbRef.current.onError?.(`Gear set race “${entry.race}” is not available.`);
      return;
    }
    if (entry.action != null || entry.actionGroup != null) {
      pendingAction.current = { actionGroup: entry.actionGroup, action: entry.action };
    }
    if (entry.race !== race) {
      pendingGear.current = entry.gear;
      setSlotsRace('');
      lastKey.current = '';
      lastRace.current = '';
      prevSelRef.current = null;
      setRaceState(entry.race);
      return;
    }
    // Same race — resolve refs → ids on the live slot lists.
    if (!slots || slotsRace !== race) {
      pendingGear.current = entry.gear;
      return;
    }
    setSel((prev) => {
      const next = { ...prev };
      for (const s of SLOTS) {
        const hit = matchSlotRef(slots[s.key], entry.gear[s.key]);
        if (hit) next[s.key] = hit.id;
      }
      return next;
    });
    if (pendingAction.current) {
      const p = pendingAction.current;
      pendingAction.current = null;
      const byId = p.action && actions.find((a) => a.id === p.action);
      if (byId) { setActionGroupState(byId.group ?? 'Other'); setAction(byId.id); }
      else if (p.actionGroup) {
        setActionGroupState(p.actionGroup);
        const first = actions.find((a) => (a.group ?? 'Other') === p.actionGroup);
        if (first) setAction(first.id);
      }
    }
  }, [race, slots, slotsRace, actions]);

  return {
    races, race, setRace, slots, sel, setSel,
    actionGroups, actionGroupItems, actionGroup, setActionGroup, actionEntries, action, setAction,
    actions,
    applyGearSet, reload,
    isolated, toggleIsolate,
    // Read from characters.json alongside the races; the list is already
    // ordered by then, so this only names the fold-up of ungrouped rows.
    standardLabel: sectionCfg.current.standardLabel,
    // Ranged weapons are stowed (scaled to 0 in game) unless the current action
    // is one of these groups. App gates the mesh on it.
    rangedDisplay: sectionCfg.current.rangedDisplay ?? null,
    // Action groups whose motions play with the weapons drawn (the client's
    // engaged state) — App's engagedFor. Same source, characters.json.
    engagedDisplay: sectionCfg.current.engagedDisplay ?? null,
    // An emote puts the hand weapons away while the character is engaged (App's
    // weapon rules): true for the current action, and every race's emote DATs for a
    // motion that arrives by path (the Ability Mixer's motion lanes).
    actionIsEmote: actionGroup === EMOTE_GROUP,
    emotePaths: sectionCfg.current.emotePaths ?? null,
    rangedPaths: slots?.range?.find((it) => it.id === sel.range)?.paths ?? null,
    // The hand weapons' DATs, per slot: the scheduler shows and hides weapons
    // by slot (wep0 main, wep1 sub, wep2 ranged — js/weaponVis.js).
    mainPaths: slots?.main?.find((it) => it.id === sel.main)?.paths ?? [],
    subPaths: slots?.sub?.find((it) => it.id === sel.sub)?.paths ?? [],
    actionLabel: actions.find((a) => a.id === action)?.label ?? '',
    snapshot: () => {
      const gear = {};
      for (const s of SLOTS) {
        const it = slots?.[s.key]?.find((x) => x.id === sel[s.key]);
        if (it) gear[s.key] = slotRef(it);
      }
      return { race, gear, actionGroup, action };
    },
  };
}

// ---------------------------------------------------------------------------

export function CharacterList({ pc }) {
  const {
    races, race, setRace, slots, sel, setSel, applyGearSet,
    isolated, toggleIsolate, standardLabel,
  } = pc;
  const raceItems = (races ?? []).map((r) => ({ id: r.id, label: r.label }));
  const pick = (key) => (id) => setSel((s) => ({ ...s, [key]: id }));

  const [copied, setCopied] = useState(false);
  const look = races?.length
    ? buildLook(race, sel, slots, races.find((r) => r.id === race))
    : null;
  const lookHex = buildLookHex(look);
  const copyLook = () => {
    if (!lookHex) return;
    navigator.clipboard.writeText(lookHex).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  // DressUp profile: the name is what `//du load` takes, so it is shown in that
  // shape as it is typed. Picking a gear set names the profile after it.
  const [duName, setDuNameRaw] = useState(() => {
    try { return dressUpSlug(localStorage.getItem(DRESSUP_NAME_KEY)); } catch { return ''; }
  });
  const setDuName = (text) => {
    const s = dressUpSlug(text);
    setDuNameRaw(s);
    try { localStorage.setItem(DRESSUP_NAME_KEY, s); } catch { /* quota */ }
  };
  const duProfile = dressUpProfileName(duName);
  const [duCopied, setDuCopied] = useState(false);
  const copyDressUp = () => {
    const xml = buildDressUpProfile(look, duProfile);
    if (!xml) return;
    navigator.clipboard.writeText(xml).then(() => {
      setDuCopied(true);
      setTimeout(() => setDuCopied(false), 1500);
    });
  };
  const applySet = (entry) => {
    applyGearSet(entry);
    if (entry?.name) setDuName(entry.name);
  };

  const isoBtn = (key, { disabled = false } = {}) => (
    <Tooltip content={disabled
      ? 'Nothing equipped'
      : isolated?.has(key) ? 'Show all (clear isolation)' : 'Isolate this DAT'}
    >
      <button
        type="button"
        className={`pc-iso${isolated?.has(key) ? ' on' : ''}${disabled ? ' disabled' : ''}`}
        aria-label="Isolate"
        aria-pressed={isolated?.has(key) ? 'true' : 'false'}
        disabled={disabled}
        onClick={() => { if (!disabled) toggleIsolate?.(key); }}
      >
        <span className="icon">visibility</span>
      </button>
    </Tooltip>
  );

  // Clear isolation when a slot is switched to None (no mesh to show alone).
  useEffect(() => {
    if (!slots || !isolated?.size) return;
    for (const s of SLOTS) {
      if (!isolated.has(s.key)) continue;
      const item = slots[s.key]?.find((it) => it.id === sel[s.key]);
      const isNone = !item
        || /^none$/i.test(item.label ?? '')
        || !(item.paths?.length);
      if (isNone) toggleIsolate?.(s.key);
    }
  }, [sel, slots, isolated, toggleIsolate]);

  const slotCtrl = (s) => {
    const items = slots?.[s.key];
    if (!items?.length) return null;
    // Weapon + armor: type first (Katana / Artifact / …), then the piece.
    const typed = s.section === 'Weapon' || s.section === 'Armor';
    const item = items.find((it) => it.id === sel[s.key]);
    const isNone = !item
      || /^none$/i.test(item.label ?? '')
      || !(item.paths?.length);
    return (
      <div className="pc-ctrl" key={s.key}>
        <span className="pc-ctrl-label">{s.label}</span>
        <Combo value={sel[s.key]} items={items} onChange={pick(s.key)} groupByType={typed}
          standardLabel={standardLabel} />
        {isoBtn(s.key, { disabled: isNone })}
      </div>
    );
  };

  const section = (name) => {
    const ctrls = SLOTS.filter((s) => s.section === name).map(slotCtrl).filter(Boolean);
    if (ctrls.length === 0) return null;
    return (
      <>
        <div className="side-separator">{name}</div>
        {ctrls}
      </>
    );
  };

  return (
    <div id="tree" className="panel pc-panel">
      <div className="pc-scroll">
        {races === null && <div className="side-note">Loading character lists…</div>}
        {races?.length === 0 && <div className="side-note">No PC lists found.</div>}
        {races?.length > 0 && (
          <>
            <div className="pc-ctrl">
              <span className="pc-ctrl-label">Race</span>
              <Combo value={race} items={raceItems} onChange={setRace} />
            </div>
            {slotCtrl(SLOTS[0]) /* Face */}
            {section('Weapon')}
            {section('Armor')}
            {lookHex && (
              <>
                <label className="form-label pc-look-label">Look string</label>
                <div className="pc-look-field">
                  <input
                    className="pc-look-input"
                    type="text"
                    readOnly
                    value={lookHex}
                    onClick={(e) => e.target.select()}
                  />
                  <Tooltip content={copied ? 'Copied!' : 'Copy'}>
                    <button className="pc-look-copy" onClick={copyLook}>
                      <span className="icon">{copied ? 'check' : 'content_copy'}</span>
                    </button>
                  </Tooltip>
                </div>
                <label className="form-label pc-look-label" htmlFor="pc-dressup-name">DressUp profile</label>
                <div className="pc-look-field">
                  <input
                    id="pc-dressup-name"
                    className="pc-look-input"
                    type="text"
                    spellCheck={false}
                    autoComplete="off"
                    placeholder="viewer"
                    aria-label="DressUp profile name"
                    value={duName}
                    onChange={(e) => setDuName(e.target.value)}
                  />
                  <Tooltip content={duCopied
                    ? 'Copied!'
                    : `Copy as a DressUp profile (race, face and all eight slots). Unload DressUp first (//lua u dressup): it reads data/settings.xml only when it loads and rewrites it after every //du command, so an edit made while it runs is lost. Paste this inside <profiles> there, then //lua l dressup and //du load ${duProfile}`}
                  >
                    <button className="pc-look-copy" aria-label="Copy DressUp profile" onClick={copyDressUp}>
                      <span className="icon">{duCopied ? 'check' : 'content_copy'}</span>
                    </button>
                  </Tooltip>
                </div>
              </>
            )}
            <GearSetsPanel
              race={race}
              sel={sel}
              slots={slots}
              races={races}
              onApply={applySet}
            />
          </>
        )}
      </div>
    </div>
  );
}

// ── Gear sets (flat saved looks) ─────────────────────────────────────────────

function GearSetsPanel({ race, sel, slots, races, onApply }) {
  const [sets, setSets] = useState(loadGearSets);
  const [activeSet, setActiveSet] = useState(null);
  const [draft, setDraft] = useState('');
  // null | 'save' | { rename: id }
  const [mode, setMode] = useState(null);
  const [tab, setTab] = useState('custom');   // 'custom' (saved looks) | 'presets' (built in)
  const draftRef = useRef(null);

  const persist = (next) => {
    setSets(next);
    saveGearSets(next);
  };

  useEffect(() => {
    if (mode && draftRef.current) {
      draftRef.current.focus();
      draftRef.current.select?.();
    }
  }, [mode]);

  const raceLabel = (id) => races.find((r) => r.id === id)?.label ?? id;

  const beginSave = () => { setMode('save'); setDraft(''); };
  const beginRename = (id, name) => { setMode({ rename: id }); setDraft(name); };
  const cancelMode = () => { setMode(null); setDraft(''); };

  const commitDraft = () => {
    const name = draft.trim();
    if (!name) { cancelMode(); return; }
    if (mode === 'save') {
      const snap = snapshotLoadout(race, sel, slots);
      const entry = {
        id: newId('set'),
        name,
        race: snap.race,
        gear: snap.gear,
        updatedAt: Date.now(),
      };
      persist([...sets, entry]);
      setActiveSet(entry.id);
      cancelMode();
      return;
    }
    if (mode?.rename) {
      persist(sets.map((s) => (s.id === mode.rename ? { ...s, name } : s)));
      cancelMode();
    }
  };

  const deleteSet = (id) => {
    persist(sets.filter((s) => s.id !== id));
    if (activeSet === id) setActiveSet(null);
  };

  const overwriteSet = (id) => {
    const snap = snapshotLoadout(race, sel, slots);
    persist(sets.map((s) => (s.id === id
      ? { ...s, race: snap.race, gear: snap.gear, updatedAt: Date.now() }
      : s)));
  };

  return (
    <div className="gs-panel">
      <div className="gs-head">
        <span className="gs-title">GearSets</span>
        <span className="gs-spacer" />
        <div className="pc-tgroup">
          <Tooltip content="Save the current look as a gear set" placement="left">
            <button type="button" className="pc-tbtn" aria-label="Save gear set" onClick={beginSave}><span className="icon">save</span></button>
          </Tooltip>
        </div>
      </div>
      <div className="seg-tabs gs-tabs" role="tablist" aria-label="Gear sets">
        {[['custom', 'Custom'], ['presets', 'Presets']].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id}
            className={`seg-tab${tab === id ? ' on' : ''}`} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      {(mode === 'save' || mode?.rename) && (
        <form className="gs-draft" onSubmit={(e) => { e.preventDefault(); commitDraft(); }}>
          <input
            ref={draftRef}
            className="gs-draft-input"
            value={draft}
            placeholder={mode === 'save' ? 'Name' : 'Rename'}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') cancelMode(); }}
          />
          <Tooltip content="Confirm" placement="left">
            <button type="submit" className="gs-tool" aria-label="Confirm"><span className="icon">check</span></button>
          </Tooltip>
          <Tooltip content="Cancel" placement="left">
            <button type="button" className="gs-tool" aria-label="Cancel" onClick={cancelMode}><span className="icon">close</span></button>
          </Tooltip>
        </form>
      )}

      <div className="gs-list">
        {tab === 'presets' && BUILTIN_GEARSETS.map((s) => (
          <Tooltip key={s.id} content="Built-in look — slots it doesn't name keep the current pick" placement="left">
            <div
              className={`gs-row gs-builtin${activeSet === s.id ? ' on' : ''}`}
              onClick={() => { setActiveSet(s.id); onApply({ ...s, race }); }}
            >
              <span className="icon gs-kind">auto_awesome</span>
              <span className="gs-name">{s.name}</span>
              <span className="gs-meta">preset</span>
            </div>
          </Tooltip>
        ))}
        {tab === 'custom' && sets.length === 0 && !mode && (
          <div className="gs-empty">Save the current look to add your own.</div>
        )}
        {tab === 'custom' && sets.map((s) => (
          <div
            key={s.id}
            className={`gs-row${activeSet === s.id ? ' on' : ''}`}
            onClick={() => { setActiveSet(s.id); onApply(s); }}
            onDoubleClick={(e) => { e.stopPropagation(); beginRename(s.id, s.name); }}
          >
            <span className="icon gs-kind">person</span>
            <span className="gs-name">{s.name}</span>
            <span className="gs-meta">{raceLabel(s.race)}</span>
            <span className="gs-acts" onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
              <Tooltip content="Overwrite with current look" placement="top" delay={[250, 0]}>
                <button type="button" className="gs-tool" aria-label="Overwrite" onClick={() => overwriteSet(s.id)}>
                  <span className="icon">sync</span>
                </button>
              </Tooltip>
              <Tooltip content="Rename" placement="top" delay={[250, 0]}>
                <button type="button" className="gs-tool" aria-label="Rename" onClick={() => beginRename(s.id, s.name)}>
                  <span className="icon">edit</span>
                </button>
              </Tooltip>
              <Tooltip content="Delete" placement="top" delay={[250, 0]}>
                <button type="button" className="gs-tool" aria-label="Delete" onClick={() => deleteSet(s.id)}>
                  <span className="icon">close</span>
                </button>
              </Tooltip>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
