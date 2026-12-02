/**
 * Makeshift "database" over the client's raw record DATs.
 *
 * Two record formats live here:
 *
 *  - Item DATs — fixed-size blocks, each byte rotated left 3 bits (Windower's
 *    ResourceExtractor calls the inverse "rotate right 5"). A legacy install
 *    (any client before the 10 September 2026 update) uses 0xC00-byte blocks;
 *    retail since that update uses 0x1400-byte blocks with a wider header
 *    (flags became a u32, and the equipment layouts gained a pad after races).
 *    The stride is detected per file (detectItemStride) and the header
 *    offsets follow it (HEADER_OFFSETS), so both installs decode the same.
 *    The plaintext block is a small typed header (layout differs per category:
 *    weapons keep DMG/Delay, armor keeps Level/Slots/Jobs, …), a string block
 *    (u32 count, count × {offset u32, flag u32}; flag 0 = text sub-string
 *    with a 0x1C prefix, flag 1 = a bare number) and, at 0x280, the 32×32
 *    paletted icon in the same texture header the models use. A few of the
 *    high-id DATs are not items at all (slip contents, position lists, id
 *    lists) and get their own small decoders below.
 *
 *  - d_msg string tables — the fixed-stride variant (quests, missions, key
 *    items, titles) and the variable-stride variant (job names, status
 *    names, equipment slots). Header byte 0x0A says whether the payload is
 *    XOR 0xFF. Each block is n × {offset, flag} then sub-strings: marker u32,
 *    and when marker === 1, 0x18 meta bytes and a NUL-terminated cp932 string.
 *    A sub-string whose marker !== 1 is a number (quest id, key-item id, …).
 *
 *  - The spell and ability records of ROM/118/114.DAT (a `menu` container:
 *    a 0x20-byte header, then sections — 4-char tag, u32 (length in 16-byte
 *    units << 7 | resource type), 8 zero bytes, payload). `mgc_` holds the
 *    0x64-byte spell records, `comm` the 0x30-byte command records; each
 *    record is rotated on its own (MP cost, cast and recast, job levels, TP,
 *    range …). One file for every client language; names and help come from
 *    the language's d_msg tables.
 *
 *  - Name lists in the event-message ("dialog") container — the monster
 *    ability names of ROM/27/80.DAT (EN) / ROM/27/79.DAT (JP). Bytes 0-2 are
 *    the length (file size − 4), byte 3 = 0x10 means every byte from offset 4
 *    on is XOR 0x80; then a u32 offset table (each value + 4 is a file
 *    offset, the first one also where the table ends) and NUL-terminated
 *    cp932 strings. Row i is id i + `firstId`. The same container holds the
 *    battle, emote and system message tables of ROM/27 (`decode: 'event'`
 *    renders their control codes the way the zone dialog view does).
 *
 *  - A few record DATs with a layout of their own (status descriptions, the
 *    auto-translate dictionary, zone weather, job point tables) are `grid`
 *    tables: `parser` names a decoder in dbExtra.js, which returns its own
 *    columns.
 *
 * `xi mv database` (xi-tools, src/xi/mv/xi_database.py) writes the same rows
 * out as JSON so the viewer can skip the 20 MB DAT reads; keep the two in
 * step when a layout changes. Nothing here touches the DOM.
 */

import { decodeEventString } from './dat/zonedat.js';

// ── registry ────────────────────────────────────────────────────────────────

/**
 * Item tables. `parts` are the DATs merged into one table, in id order.
 * `layout` picks the typed header decoder (see readItemHeader) or one of the
 * special block decoders for the non-item DATs.
 */
export const ITEM_TABLES = [
  {
    key: 'general', label: 'General', layout: 'general',
    parts: [
      { en: 'ROM/118/106.DAT', jp: 'ROM/0/4.DAT', range: [0, 4095] },
      { en: 'ROM/301/115.DAT', jp: 'ROM/301/114.DAT', range: [8704, 10239] },
    ],
  },
  {
    key: 'usable', label: 'Consumables', layout: 'usable',
    parts: [{ en: 'ROM/118/107.DAT', jp: 'ROM/0/5.DAT', range: [4096, 8191] }],
  },
  {
    key: 'puppet', label: 'Automaton', layout: 'puppet',
    parts: [{ en: 'ROM/118/110.DAT', jp: 'ROM/0/8.DAT', range: [8192, 8703] }],
  },
  {
    key: 'armor', label: 'Armor', layout: 'armor',
    parts: [
      { en: 'ROM/118/109.DAT', jp: 'ROM/0/7.DAT', range: [10240, 16383] },
      { en: 'ROM/286/73.DAT', jp: 'ROM/286/72.DAT', range: [23040, 28671] },
    ],
  },
  {
    key: 'weapons', label: 'Weapons', layout: 'weapon',
    parts: [{ en: 'ROM/118/108.DAT', jp: 'ROM/0/6.DAT', range: [16384, 23039] }],
  },
  {
    key: 'maze', label: 'Maze Mongers', layout: 'maze',
    parts: [{ en: 'ROM/217/21.DAT', jp: 'ROM/217/20.DAT', range: [28672, 29695] }],
  },
  {
    key: 'monst1', label: 'Monstrosity Instincts', layout: 'instinct',
    parts: [{ en: 'ROM/288/80.DAT', jp: 'ROM/288/79.DAT', range: [29696, 30719] }],
  },
  {
    // Added by the 10 September 2026 retail update: a fresh 1024-slot general
    // table, all placeholders at launch. A legacy install has no such file.
    // Hidden from the Database tree until the table has a real entry; the
    // registry row stays so the DAT browser can badge and open the files.
    key: 'items7', label: 'Items 7 (Sept 10, 2026)', layout: 'general', hidden: true,
    parts: [{ en: 'ROM/387/14.DAT', jp: 'ROM/387/13.DAT', range: [30720, 31743] }],
  },
  {
    key: 'roeObj', label: 'RoE Objectives', layout: 'roe',
    parts: [{ en: 'ROM/307/16.DAT', jp: 'ROM/307/15.DAT', range: [57344, 61431] }],
  },
  {
    // Listed as "Storage Slips" in the community DAT index, but the blocks
    // are (instinct item id, cost) pairs — the Monstrosity instinct pages.
    key: 'items3', label: 'Instinct Lists', layout: 'instinctList',
    parts: [{ en: 'ROM/314/89.DAT', jp: 'ROM/314/89.DAT', range: [61432, 61439] }],
  },
  {
    key: 'monst2', label: 'Monstrosity Species', layout: 'species',
    parts: [{ en: 'ROM/288/67.DAT', jp: 'ROM/288/66.DAT', range: [61440, 61951] }],
  },
  {
    key: 'roeCat', label: 'RoE Categories', layout: 'roeCat',
    parts: [{ en: 'ROM/307/24.DAT', jp: 'ROM/307/23.DAT', range: [61952, 62975] }],
  },
  {
    key: 'items4', label: 'Positions', layout: 'positions',
    parts: [{ en: 'ROM/320/26.DAT', jp: 'ROM/320/26.DAT', range: [62976, 62995] }],
  },
  {
    key: 'items5', label: 'Command Groups', layout: 'idlist',
    parts: [{ en: 'ROM/332/49.DAT', jp: 'ROM/332/47.DAT', range: [63008, 63023] }],
  },
  {
    key: 'items6', label: 'Commands', layout: 'general',
    parts: [{ en: 'ROM/332/48.DAT', jp: 'ROM/332/46.DAT', range: [63024, 63263] }],
  },
  {
    key: 'gil', label: 'Currency', layout: 'general',
    parts: [{ en: 'ROM/174/48.DAT', jp: 'ROM/0/9.DAT', range: [65535, 65535] }],
  },
];

/** d_msg tables. `subs` names the sub-strings when the layout is known. */
const QUEST_SUBS = ['id', 'name', 'description'];
// The help tables hold one sub-string, the text, in both clients.
const HELP_SUBS = ['help'];

/** `subsJp` where the Japanese table's sub-strings differ from the English one's. */
const dm = (key, label, en, jp, subs, subsJp) => ({ key, label, subs, subsJp, parts: [{ en, jp }] });

/** An event-message table (ROM/27 and friends): kind 'names', control codes decoded. */
const ev = (key, label, en, jp) => ({ key, label, kind: 'names', decode: 'event', parts: [{ en, jp }] });
/** A record DAT decoded by `parser` in dbExtra.js. A part without `jp` is shared by both languages. */
const grid = (key, label, parser, parts) => ({ key, label, kind: 'grid', parser, parts });

/** The sub-string names of a d_msg table in one language. */
export function subNamesFor(table, lang = 'en') {
  return (lang === 'jp' && table?.subsJp) || table?.subs || [];
}

export const DMSG_GROUPS = [
  {
    key: 'quests', label: 'Quests', icon: 'assignment',
    tables: [
      dm('q_sandoria', "San d'Oria", 'ROM/176/60.DAT', 'ROM/176/46.DAT', QUEST_SUBS),
      dm('q_bastok', 'Bastok', 'ROM/176/61.DAT', 'ROM/176/47.DAT', QUEST_SUBS),
      dm('q_windurst', 'Windurst', 'ROM/176/62.DAT', 'ROM/176/48.DAT', QUEST_SUBS),
      dm('q_jeuno', 'Jeuno', 'ROM/176/63.DAT', 'ROM/176/49.DAT', QUEST_SUBS),
      dm('q_other', 'Other Areas', 'ROM/176/64.DAT', 'ROM/176/50.DAT', QUEST_SUBS),
      // Kazham, Norg, Rabao and Voidwatch quests; the client's internal code is "FR".
      dm('q_outlands', 'Outlands', 'ROM/176/65.DAT', 'ROM/176/51.DAT', QUEST_SUBS),
      dm('q_toau', 'Aht Urhgan', 'ROM/176/66.DAT', 'ROM/176/52.DAT', QUEST_SUBS),
      dm('q_wotg', 'Wings of the Goddess', 'ROM/196/6.DAT', 'ROM/196/3.DAT', QUEST_SUBS),
      dm('q_abyssea', 'Abyssea', 'ROM/242/64.DAT', 'ROM/242/63.DAT', QUEST_SUBS),
      dm('q_assault', 'Assault', 'ROM/176/72.DAT', 'ROM/176/58.DAT', QUEST_SUBS),
      dm('q_campaign', 'Campaign Ops', 'ROM/196/8.DAT', 'ROM/196/5.DAT', QUEST_SUBS),
      dm('q_adoulin', 'Adoulin', 'ROM/293/70.DAT', 'ROM/293/67.DAT', QUEST_SUBS),
      dm('q_coalition', 'Coalition Assignments', 'ROM/293/71.DAT', 'ROM/293/68.DAT', QUEST_SUBS),
    ],
  },
  {
    key: 'missions', label: 'Missions', icon: 'flag',
    tables: [
      dm('m_sandoria', "San d'Oria", 'ROM/176/67.DAT', 'ROM/176/53.DAT', QUEST_SUBS),
      dm('m_bastok', 'Bastok', 'ROM/176/68.DAT', 'ROM/176/54.DAT', QUEST_SUBS),
      dm('m_windurst', 'Windurst', 'ROM/176/69.DAT', 'ROM/176/55.DAT', QUEST_SUBS),
      dm('m_zilart', 'Rise of the Zilart', 'ROM/176/70.DAT', 'ROM/176/56.DAT', QUEST_SUBS),
      dm('m_cop', 'Chains of Promathia', 'ROM/176/71.DAT', 'ROM/176/57.DAT', QUEST_SUBS),
      dm('m_toau', 'Aht Urhgan', 'ROM/176/73.DAT', 'ROM/176/59.DAT', QUEST_SUBS),
      dm('m_wotg', 'Wings of the Goddess', 'ROM/196/7.DAT', 'ROM/196/4.DAT', QUEST_SUBS),
      dm('m_acp', 'A Crystalline Prophecy', 'ROM/222/18.DAT', 'ROM/222/17.DAT', QUEST_SUBS),
      dm('m_amk', "A Moogle Kupo d'Etat", 'ROM/223/12.DAT', 'ROM/223/10.DAT', QUEST_SUBS),
      dm('m_asa', 'A Shantotto Ascension', 'ROM/223/13.DAT', 'ROM/223/11.DAT', QUEST_SUBS),
      dm('m_adoulin', 'Seekers of Adoulin', 'ROM/293/69.DAT', 'ROM/293/66.DAT', QUEST_SUBS),
      dm('m_rov', "Rhapsodies of Vana'diel", 'ROM/333/4.DAT', 'ROM/333/3.DAT', QUEST_SUBS),
      dm('m_tvr', 'The Voracious Resurgence', 'ROM/364/36.DAT', 'ROM/364/35.DAT', QUEST_SUBS),
    ],
  },
  {
    key: 'strings', label: 'Names & Text', icon: 'text_snippet',
    tables: [
      dm('keyitems', 'Key Items', 'ROM/175/35.DAT', 'ROM/175/34.DAT', ['id', 'category', 'unk2', 'unk3', 'name', 'plural', 'description'],
        ['id', 'name', 'description']),
      dm('titles', 'Titles', 'ROM/180/78.DAT', 'ROM/180/77.DAT', ['name']),
      dm('jobs', 'Jobs', 'ROM/165/86.DAT', 'ROM/165/64.DAT', ['name']),
      // Row = zone id (same order as Windower's zones).
      dm('zones', 'Zone Names', 'ROM/165/84.DAT', 'ROM/165/63.DAT', ['name']),
      dm('spells', 'Spell Names', 'ROM/181/73.DAT', 'ROM/181/69.DAT', ['name']),
      dm('spellHelp', 'Spell Help', 'ROM/181/75.DAT', 'ROM/181/71.DAT', HELP_SUBS),
      dm('abilities', 'Ability Names', 'ROM/181/72.DAT', 'ROM/181/68.DAT', ['name']),
      dm('abilityHelp', 'Ability Help', 'ROM/181/74.DAT', 'ROM/181/70.DAT', HELP_SUBS),
      dm('bluHelp', 'Blue Magic Help', 'ROM/166/116.DAT', 'ROM/166/115.DAT', HELP_SUBS),
      dm('status', 'Status Names', 'ROM/180/102.DAT', 'ROM/180/101.DAT', ['name', 'adjective'], ['name']),
      dm('mounts', 'Mounts', 'ROM/351/84.DAT', 'ROM/351/82.DAT', ['name', 'keyItem']),
      dm('mountHelp', 'Mount Help', 'ROM/351/85.DAT', 'ROM/351/83.DAT', HELP_SUBS),
      dm('monsterFamilies', 'Monster Families', 'ROM/188/38.DAT', 'ROM/188/37.DAT', ['name', 'plural']),
      // Not a d_msg file: an event-message container (kind 'names'). Row i names
      // the server's mob_skill_id i + 256 (3,353 of CatsEyeXI's 3,593 mob_skills from id 256 match).
      {
        key: 'mobSkills', label: 'Mob Skill Names', kind: 'names', firstId: 256,
        parts: [{ en: 'ROM/27/80.DAT', jp: 'ROM/27/79.DAT' }],
      },
      dm('slots', 'Equipment Slots', 'ROM/175/33.DAT', 'ROM/175/32.DAT', ['name']),
      dm('augments', 'Augment Attributes', 'ROM/220/58.DAT', 'ROM/220/57.DAT', ['format']),
      dm('merits', 'Merit Points', 'ROM/169/75.DAT', 'ROM/169/74.DAT', ['text']),
      dm('jobPoints', 'Job Points', 'ROM/314/62.DAT', 'ROM/314/61.DAT', ['text']),
      dm('jobGifts', 'Job Point Gifts', 'ROM/324/59.DAT', 'ROM/324/58.DAT', ['text']),
      dm('soulplates', 'Soulplate Attributes', 'ROM/187/70.DAT', 'ROM/187/67.DAT', ['text']),
      dm('trust', 'Trust Messages', 'ROM/311/74.DAT', 'ROM/311/73.DAT', ['text']),
      dm('emoteHelp', 'Emote Help', 'ROM/327/124.DAT', 'ROM/327/123.DAT', ['text']),
      dm('chatHelp', 'Chat Commands', 'ROM/173/89.DAT', 'ROM/173/88.DAT', ['text']),
      dm('mazeRunes', 'Maze Rune Help', 'ROM/219/86.DAT', 'ROM/219/85.DAT', HELP_SUBS),
      dm('headings', 'Headings', 'ROM/165/81.DAT', 'ROM/165/67.DAT', ['name']),
      dm('servers', 'Server Names', 'ROM/333/34.DAT', 'ROM/333/33.DAT', ['name']),
      // Chocobo races, item info formats and every Mog Bonanza's name, as item text quotes them.
      dm('eventNames', 'Event Names', 'ROM/187/69.DAT', 'ROM/187/66.DAT', ['name']),
    ],
  },
  {
    // Event-message containers (kind 'names'): one string per id, FFXI control
    // codes rendered as {actor}-style placeholders. Lower file number = Japanese.
    key: 'messages', label: 'Messages', icon: 'chat',
    tables: [
      ev('battleMessages', 'Battle Messages', 'ROM/27/72.DAT', 'ROM/27/71.DAT'),
      ev('systemMessages', 'System Messages', 'ROM/27/76.DAT', 'ROM/27/75.DAT'),
      ev('emoteMessages', 'Emote Messages', 'ROM/27/70.DAT', 'ROM/27/69.DAT'),
      ev('battlePopups', 'Battle Pop-ups', 'ROM/27/68.DAT', 'ROM/27/67.DAT'),
      ev('logSkills', 'Skill Names (log)', 'ROM/27/66.DAT', 'ROM/27/65.DAT'),
      ev('logStatus', 'Status Names (log)', 'ROM/27/74.DAT', 'ROM/27/73.DAT'),
      ev('unityLines', 'Unity Leader Lines', 'ROM/337/68.DAT', 'ROM/337/67.DAT'),
      // Anniversary minigame text (objectives, quiz states, Moogle tips, the event song).
      dm('eventMinigames', 'Event Minigames', 'ROM/333/16.DAT', 'ROM/333/15.DAT', ['text']),
    ],
  },
  {
    // Record DATs with a layout of their own, decoded by dbExtra.js (kind 'grid').
    key: 'gamedata', label: 'Game Data', icon: 'dataset',
    tables: [
      grid('statusInfo', 'Status Descriptions', 'statusInfo', [{ en: 'ROM/119/57.DAT', jp: 'ROM/0/12.DAT' }]),
      grid('autoTranslate', 'Auto-Translate', 'autoTranslate', [{ en: 'ROM/168/25.DAT', jp: 'ROM/168/24.DAT' }]),
      grid('zoneWeather', 'Zone Weather', 'zoneWeather', [
        { en: 'ROM/27/77.DAT' }, { en: 'ROM/27/78.DAT' }, { en: 'ROM/188/66.DAT' }, { en: 'ROM/188/67.DAT' },
      ]),
      grid('jobPointCategories', 'Job Point Categories', 'jobPointCategories', [
        { en: 'ROM/314/59.DAT' }, { en: 'ROM/314/60.DAT' },
      ]),
      grid('jobGiftUnlocks', 'Job Point Gift Unlocks', 'jobGiftUnlocks', [
        { en: 'ROM/324/59.DAT', jp: 'ROM/324/58.DAT' }, { en: 'ROM/324/60.DAT' },
      ]),
    ],
  },
];

/**
 * The spell and ability records of ROM/118/114.DAT. `names` / `help` are the
 * d_msg tables (keys above) the rows take their names and help text from.
 */
export const MENU_DAT = 'ROM/118/114.DAT';
export const MENU_TABLES = [
  {
    key: 'spellData', label: 'Spell Data', menuKind: 'spell', tag: 'mgc_', stride: 0x64,
    names: 'spells', help: 'spellHelp', parts: [{ en: MENU_DAT, jp: MENU_DAT }],
  },
  {
    key: 'abilityData', label: 'Ability Data', menuKind: 'command', tag: 'comm', stride: 0x30,
    names: 'abilities', help: 'abilityHelp', parts: [{ en: MENU_DAT, jp: MENU_DAT }],
  },
];

/** Tree shown in the explorer: Items, Spells & Abilities, then the d_msg groups (and the name lists among them). `hidden` tables stay out of it. */
export const DB_TREE = [
  {
    key: 'items', label: 'Items', icon: 'inventory_2',
    tables: ITEM_TABLES.filter((t) => !t.hidden).map((t) => ({ ...t, kind: 'items' })),
  },
  {
    key: 'magic', label: 'Spells & Abilities', icon: 'auto_awesome',
    tables: MENU_TABLES.map((t) => ({ ...t, kind: 'menu' })),
  },
  ...DMSG_GROUPS.map((g) => ({ ...g, tables: g.tables.map((t) => ({ ...t, kind: t.kind ?? 'dmsg' })) })),
];

/** Quest / mission tables: the d_msg ones whose rows get a `repeatable` column. */
export const isQuestTable = (table) => table?.subs === QUEST_SUBS;

export function findDbTable(key) {
  for (const g of DB_TREE) {
    const t = g.tables.find((x) => x.key === key);
    if (t) return { ...t, group: g.key, groupLabel: g.label };
  }
  return null;
}

/** Game-relative DAT paths for a table in one language. */
export function tablePaths(table, lang = 'en') {
  return table.parts.map((p) => p[lang] || p.en);
}

// ── item enums ──────────────────────────────────────────────────────────────

export const JOB_ABBR = [
  'NONE', 'WAR', 'MNK', 'WHM', 'BLM', 'RDM', 'THF', 'PLD', 'DRK', 'BST', 'BRD',
  'RNG', 'SAM', 'NIN', 'DRG', 'SMN', 'BLU', 'COR', 'PUP', 'DNC', 'SCH', 'GEO', 'RUN',
];
const ALL_JOBS_MASK = 0x007ffffe;

export const SLOT_NAMES = [
  'Main', 'Sub', 'Range', 'Ammo', 'Head', 'Body', 'Hands', 'Legs', 'Feet',
  'Neck', 'Waist', 'L.Ear', 'R.Ear', 'L.Ring', 'R.Ring', 'Back',
];

export const RACE_NAMES = [
  null, 'Hume ♂', 'Hume ♀', 'Elvaan ♂', 'Elvaan ♀', 'Tarutaru ♂', 'Tarutaru ♀', 'Mithra', 'Galka',
];
const ALL_RACES_MASK = 0x1fe;

export const SKILL_NAMES = {
  0: 'None', 1: 'Hand-to-Hand', 2: 'Dagger', 3: 'Sword', 4: 'Great Sword', 5: 'Axe',
  6: 'Great Axe', 7: 'Scythe', 8: 'Polearm', 9: 'Katana', 10: 'Great Katana', 11: 'Club',
  12: 'Staff', 25: 'Archery', 26: 'Marksmanship', 27: 'Throwing', 41: 'Fishing',
  48: 'Fishing Rod', 49: 'Ammo', 50: 'Instrument', 51: 'Bait', 52: 'Grip', 53: 'Pet Food',
  54: 'Handbell', 55: 'Bell',
};

export const ITEM_TYPES = {
  0: 'Nothing', 1: 'Item', 2: 'Quest Item', 3: 'Fish', 4: 'Weapon', 5: 'Armor', 6: 'Linkshell',
  7: 'Usable', 8: 'Crystal', 10: 'Furnishing', 11: 'Plant', 12: 'Flowerpot', 13: 'Puppet Item',
  14: 'Mannequin', 15: 'Book', 16: 'Racing Form', 17: 'Betting Slip', 18: 'Soul Plate',
  19: 'Reflector', 20: 'Log', 21: 'Lottery Ticket', 22: 'Maze Tabula M', 23: 'Maze Tabula R',
  24: 'Maze Voucher', 25: 'Maze Rune', 26: 'Evolith', 27: 'Storage Slip', 28: 'Legion Pass',
  29: 'Meeble Burrows', 30: 'Instinct', 31: 'Chocobo Food', 33: 'Monipulator',
};

/** Item flag bits — the server's ITEM_FLAG enum (LandSandBoat src/map/items/item.h); same bits in the DAT. */
export const ITEM_FLAGS = [
  [0x0001, 'Wall Hanging'], [0x0002, 'Flag 0x02'], [0x0004, 'Mystery Box'], [0x0008, 'Mog Garden'],
  [0x0010, 'Mail to Account'], [0x0020, 'Inscribable'], [0x0040, 'No Auction'], [0x0080, 'Scroll'],
  [0x0100, 'Linkshell'], [0x0200, 'Can Use'], [0x0400, 'Can Trade NPC'], [0x0800, 'Can Equip'],
  [0x1000, 'No Sale'], [0x2000, 'No Delivery'], [0x4000, 'Ex'], [0x8000, 'Rare'],
];

/** Element icons the client draws for 0xEF 0x1F..0x26 in item text. */
export const ELEMENT_GLYPHS = ['Fire', 'Ice', 'Wind', 'Earth', 'Lightning', 'Water', 'Light', 'Dark'];

export function jobsLabel(mask) {
  if (!mask) return '';
  if ((mask & ALL_JOBS_MASK) === ALL_JOBS_MASK) return 'All Jobs';
  const out = [];
  for (let i = 1; i < JOB_ABBR.length; i++) if (mask & (1 << i)) out.push(JOB_ABBR[i]);
  return out.join(' ');
}

export function slotsLabel(mask) {
  if (!mask) return '';
  const out = [];
  for (let i = 0; i < SLOT_NAMES.length; i++) if (mask & (1 << i)) out.push(SLOT_NAMES[i]);
  return out.join(' / ');
}

export function racesLabel(mask) {
  if (!mask) return '';
  if ((mask & ALL_RACES_MASK) === ALL_RACES_MASK) return 'All Races';
  const out = [];
  for (let i = 1; i < RACE_NAMES.length; i++) if (mask & (1 << i)) out.push(RACE_NAMES[i]);
  return out.join(', ');
}

export function flagsLabel(flags) {
  return ITEM_FLAGS.filter(([bit]) => flags & bit).map(([, name]) => name).join(', ');
}

// ── bytes & text ────────────────────────────────────────────────────────────

/** Legacy record stride — every client before the 10 September 2026 update. */
export const ITEM_BLOCK = 0xc00;
/** Retail record stride from 10 September 2026 on. */
export const ITEM_BLOCK_RETAIL = 0x1400;
export const ITEM_STRIDES = [ITEM_BLOCK_RETAIL, ITEM_BLOCK];
const ICON_OFFSET = 0x280;
/** Every record ends in 0xFF — before and after the rotate cipher. */
const RECORD_TERMINATOR = 0xff;

export function itemFormat(stride) {
  return stride === ITEM_BLOCK_RETAIL ? 'retail' : 'legacy';
}

function terminatorRatio(bytes, stride) {
  const count = Math.floor(bytes.length / stride);
  if (!count) return 0;
  let hits = 0;
  for (let i = stride - 1; i < bytes.length; i += stride) if (bytes[i] === RECORD_TERMINATOR) hits++;
  return hits / count;
}

function idsSequential(bytes, stride, probe = 8) {
  const count = Math.min(probe, Math.floor(bytes.length / stride));
  if (count < 2) return false;
  let prev = null;
  for (let k = 0; k < count; k++) {
    const o = k * stride;
    const id = decodeItemBlock(bytes.subarray(o, o + 4));
    const v = (id[0] | (id[1] << 8) | (id[2] << 16) | (id[3] << 24)) >>> 0;
    if (prev != null && v !== prev + 1) return false;
    prev = v;
  }
  return true;
}

/**
 * Record stride of an item DAT from its bytes: 0x1400 (retail) or 0xC00
 * (legacy), or 0 when the size fits neither. File size decides when only one
 * stride divides it; sizes both divide (multiples of 15360) fall back to the
 * record-terminator census, then to the record ids counting up by one.
 */
export function detectItemStride(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const n = u8.length;
  const cands = ITEM_STRIDES.filter((s) => n >= s && n % s === 0);
  if (cands.length === 1) return cands[0];
  if (!cands.length) return 0;
  const scored = cands.map((s) => [terminatorRatio(u8, s), s]).sort((a, b) => b[0] - a[0]);
  if (scored[0][0] > 0 && scored[0][0] > scored[1][0]) return scored[0][1];
  for (const s of cands) if (idsSequential(u8, s)) return s;
  return ITEM_BLOCK;
}

/**
 * Does this look like an item DAT at all? Size fits a stride and the record
 * terminators are where that stride says (or the ids count up). Used by the
 * DAT browser's sniff for files the registry does not name.
 */
export function sniffItemDat(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const stride = detectItemStride(u8);
  if (!stride) return 0;
  if (terminatorRatio(u8, stride) >= 0.5) return stride;
  return idsSequential(u8, stride) ? stride : 0;
}

/**
 * Header field offsets per record format. The retail change is mechanical —
 * flags widened to a u32 at 0x04 (everything after it moves by 2) and the
 * equipment layouts gained a 2-byte pad after races (everything after moves
 * by 4) — but the spots differ per layout, so they are tabulated. Verified
 * field by field against 30,000+ records present in both formats.
 */
const HEADER_OFFSETS = {
  legacy: {
    common: { flags: 0x04, stack: 0x06, type: 0x08, resourceId: 0x0a, targets: 0x0c },
    equip: { level: 0x0e, slots: 0x10, races: 0x12, jobs: 0x14, superiorLevel: 0x18 },
    armor: { shieldSize: 0x1a, maxCharges: 0x1c, castTime: 0x1e, useDelay: 0x20, reuseDelay: 0x22, itemLevel: 0x26 },
    weapon: {
      damage: 0x1c, delay: 0x1e, dps: 0x20, skill: 0x22, jugSize: 0x23,
      maxCharges: 0x28, castTime: 0x2a, useDelay: 0x2c, reuseDelay: 0x2e, baseItemId: 0x30, itemLevel: 0x32,
    },
    usable: { castTime: 0x0e },
    puppet: { puppetSlot: 0x0e, elementCharge: 0x10 },
    instinct: { level: 0x0e, instinctCost: 0x18 },
  },
  retail: {
    common: { flags: 0x04, stack: 0x08, type: 0x0a, resourceId: 0x0c, targets: 0x0e },
    equip: { level: 0x10, slots: 0x12, races: 0x14, jobs: 0x18, superiorLevel: 0x1c },
    armor: { shieldSize: 0x1e, maxCharges: 0x20, castTime: 0x22, useDelay: 0x24, reuseDelay: 0x26, itemLevel: 0x2a },
    weapon: {
      damage: 0x20, delay: 0x22, dps: 0x24, skill: 0x26, jugSize: 0x27,
      maxCharges: 0x2c, castTime: 0x2e, useDelay: 0x30, reuseDelay: 0x32, baseItemId: 0x34, itemLevel: 0x36,
    },
    usable: { castTime: 0x10 },
    puppet: { puppetSlot: 0x10, elementCharge: 0x14 },
    instinct: { level: 0x10, instinctCost: 0x1c },
  },
};

/** Rotate every byte left by 3 (the client's item "encryption"). */
export function decodeItemBlock(src, dst = new Uint8Array(src.length)) {
  for (let i = 0; i < src.length; i++) {
    const b = src[i];
    dst[i] = ((b << 3) | (b >> 5)) & 0xff;
  }
  return dst;
}

/** cp932 decode with graceful fallback. */
export function decodeCp932(u8) {
  if (!u8?.length) return '';
  try {
    return new TextDecoder('shift_jis').decode(u8);
  } catch {
    let s = '';
    for (let i = 0; i < u8.length; i++) {
      const c = u8[i];
      if (c >= 0x20 && c < 0x7f) s += String.fromCharCode(c);
      else if (c === 0x0a) s += '\n';
    }
    return s;
  }
}

/**
 * Item text carries client-side glyph codes that are not Shift-JIS: 0xEF
 * 0x1F..0x26 are the eight element icons ("� -20" in a naive decode is
 * Ice-20). Anything else in the 0xEF/0xFD lead-byte space is dropped rather
 * than left as U+FFFD. A Shift-JIS character's second byte is stepped over,
 * so a kanji whose trail byte happens to be 0xEF or 0xFD (会 = 89 EF) stays
 * whole.
 */
const isSjisLead = (c) => (c >= 0x81 && c <= 0x9f) || (c >= 0xe0 && c <= 0xfc);

export function decodeItemText(u8) {
  if (!u8?.length) return '';
  let out = '';
  let run = 0;
  const flush = (end) => {
    if (end > run) out += decodeCp932(u8.subarray(run, end));
  };
  for (let i = 0; i < u8.length; i++) {
    const c = u8[i];
    if (c === 0xef && i + 1 < u8.length && u8[i + 1] < 0x40) {
      const k = u8[i + 1] - 0x1f;
      flush(i);
      if (k >= 0 && k < ELEMENT_GLYPHS.length) out += ELEMENT_GLYPHS[k];
      i += 1;
      run = i + 1;
    } else if (isSjisLead(c) && c !== 0xfd && i + 1 < u8.length) {
      i += 1;
    } else if (c === 0xfd && i + 1 < u8.length) {
      // Auto-translate bracket; the payload is a 4-byte id we can't resolve.
      flush(i);
      i += Math.min(4, u8.length - 1 - i);
      run = i + 1;
    }
  }
  flush(u8.length);
  return out;
}

function cstrBytes(block, at) {
  if (at >= block.length) return null;
  let end = at;
  while (end < block.length && block[end] !== 0) end++;
  return block.subarray(at, end);
}

/** Hex dump of block[start, start+len) as space-separated bytes. */
export function hexOf(block, start = 0, len = 0x40) {
  const end = Math.min(block.length, start + len);
  let s = '';
  for (let i = start; i < end; i++) s += (i > start ? ' ' : '') + block[i].toString(16).padStart(2, '0');
  return s;
}

export function bytesToBase64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) {
    s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

export function base64ToBytes(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// ── item blocks ─────────────────────────────────────────────────────────────

/** Sub-string layouts per client language. EN: name, article flag, log name, plural, description. */
const EN_SUBS = ['name', 'article', 'logName', 'logPlural', 'description'];
const JP_SUBS = ['name', 'description'];

/**
 * Locate the item string block: the first offset whose u32 count is small and
 * whose first entry points straight past the entry table. Layouts differ per
 * DAT (general 0x18, usable 0x1C, armor 0x2C, weapon 0x38, …) but this sniff
 * works for all of them, including the ones with no known header.
 */
function findStringBlock(dv) {
  for (let off = 0x08; off <= 0x80; off += 2) {
    const n = dv.getUint32(off, true);
    if (n < 1 || n > 8) continue;
    const first = dv.getUint32(off + 4, true);
    if (first !== 4 + n * 8) continue;
    let ok = true;
    for (let i = 0; i < n; i++) {
      const o = dv.getUint32(off + 4 + i * 8, true);
      const f = dv.getUint32(off + 8 + i * 8, true);
      if (o < first || off + o + 4 > ICON_OFFSET || f > 1) { ok = false; break; }
    }
    if (ok) return { off, n };
  }
  return null;
}

function readStrings(dv, block, sb) {
  const subs = [];
  for (let i = 0; i < sb.n; i++) {
    const o = dv.getUint32(sb.off + 4 + i * 8, true);
    const f = dv.getUint32(sb.off + 8 + i * 8, true);
    if (f === 0) subs.push(decodeItemText(cstrBytes(block, sb.off + o + 0x1c)));
    else subs.push(dv.getUint32(sb.off + o, true));
  }
  return subs;
}

/**
 * Every record of an item DAT, whatever its layout: row, byte offset, the id
 * the record carries and its text sub-strings (name first). An unused slot
 * (no name, or '.') has no texts. For the DAT browser's Data Struct view.
 */
export function itemDatRecords(bytes, stride = detectItemStride(bytes)) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!stride) return [];
  const block = new Uint8Array(stride);
  const dv = new DataView(block.buffer);
  const out = [];
  for (let i = 0, n = Math.floor(u8.length / stride); i < n; i++) {
    decodeItemBlock(u8.subarray(i * stride, (i + 1) * stride), block);
    const sb = findStringBlock(dv);
    const texts = sb ? readStrings(dv, block, sb).filter((s) => typeof s === 'string') : [];
    const unused = !texts.length || !texts[0].trim() || /^\.+$/.test(texts[0].trim());
    out.push({ index: i, offset: i * stride, id: dv.getUint32(0, true), texts: unused ? [] : texts });
  }
  return out;
}

const u16 = (dv, o) => dv.getUint16(o, true);
const u32 = (dv, o) => dv.getUint32(o, true);
const i32 = (dv, o) => dv.getInt32(o, true);

/** Layouts that are real item records (header + strings + icon). */
export const ITEM_LAYOUTS = new Set(['general', 'usable', 'puppet', 'armor', 'weapon', 'maze', 'instinct', 'roe']);

/**
 * Typed header fields for a decoded block; layout name from ITEM_TABLES,
 * `fmt` the record format ('legacy' | 'retail'). The RoE objective table is
 * the one layout whose header did not move in the retail update.
 */
function readItemHeader(dv, layout, fmt = 'legacy') {
  const T = (fmt === 'retail' && layout !== 'roe') ? HEADER_OFFSETS.retail : HEADER_OFFSETS.legacy;
  const c = T.common;
  const h = {
    id: u32(dv, 0x00),
    flags: u16(dv, c.flags),
    stack: u16(dv, c.stack),
    type: u16(dv, c.type),
    resourceId: u16(dv, c.resourceId),
    targets: u16(dv, c.targets),
  };
  if (layout === 'armor' || layout === 'weapon') {
    const e = T.equip;
    h.level = u16(dv, e.level);
    h.slots = u16(dv, e.slots);
    h.races = u16(dv, e.races);
    h.jobs = u32(dv, e.jobs);
    h.superiorLevel = u16(dv, e.superiorLevel);
  }
  if (layout === 'armor') {
    const a = T.armor;
    h.shieldSize = u16(dv, a.shieldSize);
    h.maxCharges = u16(dv, a.maxCharges);
    h.castTime = u16(dv, a.castTime);
    h.useDelay = u16(dv, a.useDelay);
    h.reuseDelay = u16(dv, a.reuseDelay);
    h.itemLevel = u16(dv, a.itemLevel);
  } else if (layout === 'weapon') {
    const w = T.weapon;
    h.damage = u16(dv, w.damage);
    h.delay = u16(dv, w.delay);
    h.dps = u16(dv, w.dps);
    h.skill = dv.getUint8(w.skill);
    h.jugSize = dv.getUint8(w.jugSize);
    h.maxCharges = u16(dv, w.maxCharges);
    h.castTime = u16(dv, w.castTime);
    h.useDelay = u16(dv, w.useDelay);
    h.reuseDelay = u16(dv, w.reuseDelay);
    // Relic/mythic/empyrean tiers all point at the chain's first item here
    // (every Excalibur → 18276); 0 for everything else.
    h.baseItemId = u16(dv, w.baseItemId);
    h.itemLevel = u16(dv, w.itemLevel);
  } else if (layout === 'usable') {
    h.castTime = u16(dv, T.usable.castTime);
  } else if (layout === 'puppet') {
    h.puppetSlot = u16(dv, T.puppet.puppetSlot);
    h.elementCharge = u32(dv, T.puppet.elementCharge);
  } else if (layout === 'instinct') {
    h.level = u16(dv, T.instinct.level);
    h.instinctCost = u16(dv, T.instinct.instinctCost);
  }
  return h;
}

/**
 * Raw (un-derived) row for one decoded item block, or null for an unused
 * slot. This is exactly what `xi mv database` writes to JSON; hydrateItemRow
 * adds the display fields.
 */
export function rawItemRow(block, layout, lang = 'en', fmt = itemFormat(block.byteLength)) {
  const dv = new DataView(block.buffer, block.byteOffset, block.byteLength);
  if (ITEM_LAYOUTS.has(layout)) {
    const h = readItemHeader(dv, layout, fmt);
    const sb = findStringBlock(dv);
    if (!sb) return null;
    const subs = readStrings(dv, block, sb);
    const strings = {};
    const subNames = lang === 'jp' ? JP_SUBS : EN_SUBS;
    subs.forEach((s, k) => { strings[subNames[k] ?? `sub${k}`] = s; });
    const name = typeof strings.name === 'string' ? strings.name : '';
    if (!name || /^\.+$/.test(name.trim())) return null;
    return { ...h, strings, stringOffset: sb.off };
  }
  const id = u32(dv, 0x00);
  if (!id) return null;
  return { id, block: bytesToBase64(block) };
}

/**
 * Stats the client only states in prose ("DEF:123 HP+57 STR+26 …"). Pulled
 * out so armor/weapon rows can carry DEF/HP/STR… columns; everything else
 * the regex catches lands in `other`.
 */
const CORE_STATS = ['DEF', 'DMG', 'Delay', 'HP', 'MP', 'STR', 'DEX', 'VIT', 'AGI', 'INT', 'MND', 'CHR'];
const STAT_RE = /("[^"]+"|[A-Za-z][A-Za-z.' ]{0,28}?)\s*([:+-])\s*([+-]?)(\d+)(%?)/g;

export function parseStats(desc) {
  const stats = {};
  const other = [];
  if (!desc) return { stats, other };
  const text = desc.replace(/\n/g, ' ');
  let m;
  STAT_RE.lastIndex = 0;
  while ((m = STAT_RE.exec(text))) {
    const name = m[1].replace(/^"|"$/g, '').trim();
    if (!name) continue;
    const sign = (m[2] === '-' || m[3] === '-') ? -1 : 1;
    const value = sign * Number(m[4]);
    const shown = (sign < 0 ? '-' : (m[2] === ':' && !m[3] ? '' : '+')) + m[4] + m[5];
    const core = CORE_STATS.find((c) => c.toLowerCase() === name.toLowerCase());
    if (core) {
      if (stats[core] == null) stats[core] = value;
    } else {
      other.push(`${name}${m[2] === ':' ? ':' : ''}${shown}`);
    }
  }
  return { stats, other };
}

// ── special (non-item) block decoders ───────────────────────────────────────

/**
 * Structured view of one non-item block. Returns { summary, columns, rows,
 * name? } — `rows` are plain objects keyed by `columns[].key`.
 */
export function decodeSpecialBlock(block, layout) {
  const dv = new DataView(block.buffer, block.byteOffset, block.byteLength);
  switch (layout) {
    case 'instinctList': {
      // u16 count at 0x04, then count × (u16 instinct item id, u16 cost) —
      // ids resolve in the Monstrosity Instincts table (29699 = Rabbit Ins. I).
      const count = u16(dv, 0x04);
      const rows = [];
      for (let i = 0; i < count && 0x08 + i * 4 + 4 <= block.length; i++) {
        rows.push({ n: i, instinctId: u16(dv, 0x08 + i * 4), cost: u16(dv, 0x0a + i * 4) });
      }
      return {
        summary: `${count} instincts`,
        columns: [{ key: 'n', label: '#' }, { key: 'instinctId', label: 'Instinct id' }, { key: 'cost', label: 'Cost' }],
        rows,
      };
    }
    case 'positions': {
      // 0x14-byte records from 0x08: u16 zone, u16 seq, i32 x, i32 y, i32 z, u32 n.
      const rows = [];
      for (let o = 0x08; o + 0x14 <= block.length; o += 0x14) {
        const zone = u16(dv, o);
        if (!zone) break;
        rows.push({
          zone, seq: u16(dv, o + 2),
          x: i32(dv, o + 4) / 1000, y: i32(dv, o + 8) / 1000, z: i32(dv, o + 12) / 1000,
          n: u32(dv, o + 16),
        });
      }
      return {
        summary: `${rows.length} positions`,
        columns: [
          { key: 'zone', label: 'Zone' }, { key: 'seq', label: 'Seq' },
          { key: 'x', label: 'X' }, { key: 'y', label: 'Y' }, { key: 'z', label: 'Z' }, { key: 'n', label: 'N' },
        ],
        rows,
      };
    }
    case 'idlist': {
      // u16 unk, u16 count at 0x04, then count × u32 item id.
      const unk = u16(dv, 0x04);
      const count = u16(dv, 0x06);
      const rows = [];
      for (let i = 0; i < count && 0x08 + i * 4 + 4 <= block.length; i++) {
        rows.push({ n: i, itemId: u32(dv, 0x08 + i * 4) });
      }
      return {
        summary: `${count} ids (flag ${unk})`,
        columns: [{ key: 'n', label: '#' }, { key: 'itemId', label: 'Item id' }],
        rows,
      };
    }
    case 'roeCat': {
      // u32 count at 0x04, then 0x10-byte records: u32 id, u16 a, u16 b.
      const count = u32(dv, 0x04);
      const rows = [];
      for (let i = 0; i < count && 0x08 + i * 0x10 + 0x10 <= block.length; i++) {
        const o = 0x08 + i * 0x10;
        rows.push({ n: i, id: u32(dv, o), a: u16(dv, o + 4), b: u16(dv, o + 6) });
      }
      return {
        summary: `${count} objectives`,
        columns: [{ key: 'n', label: '#' }, { key: 'id', label: 'Id' }, { key: 'a', label: 'A' }, { key: 'b', label: 'B' }],
        rows,
      };
    }
    case 'species': {
      // u16 at 0x04, ASCII name at 0x06, stat table from 0x2E.
      const nameBytes = cstrBytes(block, 0x06);
      const name = nameBytes ? decodeCp932(nameBytes) : '';
      const rows = [];
      for (let o = 0x2e; o + 2 <= 0x80; o += 2) {
        const v = u16(dv, o);
        if (v) rows.push({ off: `0x${o.toString(16)}`, value: v, hex: v.toString(16).padStart(4, '0') });
      }
      return {
        name,
        summary: name || `species ${u32(dv, 0)}`,
        columns: [{ key: 'off', label: 'Offset' }, { key: 'value', label: 'Value' }, { key: 'hex', label: 'Hex' }],
        rows,
      };
    }
    default:
      return { summary: '', columns: [], rows: [] };
  }
}

// ── rows ────────────────────────────────────────────────────────────────────

/**
 * Display fields for a raw item row. `raw` is what rawItemRow returned (or
 * the same shape from the JSON database); `part`/`idx` say where the block
 * lives so the icon can be pulled from the DAT later.
 */
export function hydrateItemRow(raw, layout, part, idx, stride = ITEM_BLOCK) {
  const row = { ...raw, part, idx, offset: idx * stride, stride, format: itemFormat(stride), layout };
  if (ITEM_LAYOUTS.has(layout)) {
    const s = raw.strings || {};
    row.name = typeof s.name === 'string' ? s.name : '';
    row.logName = s.logName ?? '';
    row.logPlural = s.logPlural ?? '';
    row.description = typeof s.description === 'string' ? s.description : '';
    const { stats, other } = parseStats(row.description);
    row.stats = stats;
    row.other = other.join('  ');
    row.typeName = ITEM_TYPES[raw.type] ?? `#${raw.type}`;
    row.jobsText = raw.jobs != null ? jobsLabel(raw.jobs) : '';
    row.slotsText = raw.slots != null ? slotsLabel(raw.slots) : '';
    row.racesText = raw.races != null ? racesLabel(raw.races) : '';
    row.skillName = raw.skill != null ? (SKILL_NAMES[raw.skill] ?? `#${raw.skill}`) : '';
    row.flagsText = flagsLabel(raw.flags);
    return row;
  }
  const block = typeof raw.block === 'string' ? base64ToBytes(raw.block) : raw.block;
  row._block = block;
  delete row.block;
  const special = decodeSpecialBlock(block, layout);
  row.special = special;
  row.name = special.name || '';
  row.summary = special.summary;
  row.hex = hexOf(block, 0, 0x40);
  return row;
}

/**
 * Parse one item DAT (one `part`) into raw rows: [{ idx, raw }]. The record
 * stride is detected from the bytes (legacy 0xC00 / retail 0x1400) and
 * returned so callers can find a row's block again.
 */
export function parseItemDatRaw(buffer, layout, lang = 'en') {
  const bytes = new Uint8Array(buffer instanceof ArrayBuffer ? buffer : buffer.buffer);
  const stride = detectItemStride(bytes) || ITEM_BLOCK;
  const fmt = itemFormat(stride);
  const count = Math.floor(bytes.length / stride);
  const out = [];
  const block = new Uint8Array(stride);
  for (let i = 0; i < count; i++) {
    decodeItemBlock(bytes.subarray(i * stride, (i + 1) * stride), block);
    const raw = rawItemRow(block, layout, lang, fmt);
    if (raw) out.push({ idx: i, raw });
  }
  return { rows: out, blocks: count, stride, format: fmt };
}

/**
 * Build the item table document from its parts' buffers (in registry order).
 * `buffers[i]` may be null for a missing part.
 */
export function parseItemTable(buffers, table, lang = 'en') {
  const layout = table.layout || 'general';
  const rows = [];
  const strides = [];
  let blocks = 0;
  buffers.forEach((buf, part) => {
    if (!buf) { strides.push(null); return; }
    const r = parseItemDatRaw(buf, layout, lang);
    strides.push(r.stride);
    blocks += r.blocks;
    for (const { idx, raw } of r.rows) rows.push(hydrateItemRow(raw, layout, part, idx, r.stride));
  });
  const stride = strides.find(Boolean) ?? ITEM_BLOCK;
  return { kind: 'items', layout, rows, blocks, stride, strides, format: itemFormat(stride), table };
}

/**
 * Same document from the JSON `xi mv database` wrote. Older JSON (before the
 * stride was recorded) is legacy-format by construction.
 */
export function itemTableFromJson(json, table) {
  const layout = table.layout || 'general';
  const strides = Array.isArray(json.strides) ? json.strides : [];
  const stride = json.stride ?? strides.find(Boolean) ?? ITEM_BLOCK;
  const strideFor = (part) => strides[part] ?? stride;
  const rows = (json.rows || []).map((r) => hydrateItemRow(r.raw ?? r, layout, r.part ?? 0, r.idx, strideFor(r.part ?? 0)));
  return { kind: 'items', layout, rows, blocks: json.blocks ?? rows.length, stride, strides, format: itemFormat(stride), table };
}

/**
 * Decode the 32×32 icon at 0x280 of a decoded block. Same header as the model
 * textures (type 0x91, 8-bit palette, bottom-up rows); palette alpha is the
 * client's 0..0x80 range so it is doubled on the way out.
 */
export function decodeItemIcon(block) {
  const dv = new DataView(block.buffer, block.byteOffset, block.byteLength);
  const size = dv.getUint32(ICON_OFFSET, true);
  if (!size || size < 0x40) return null;
  let p = ICON_OFFSET + 4;
  const type = block[p]; p += 1;
  if (type !== 0x91 && type !== 0x81 && type !== 0xb1 && type !== 0x01) return null;
  p += 0x10;                 // name
  p += 4;                    // 0x28
  const width = dv.getInt32(p, true); p += 4;
  const height = dv.getInt32(p, true); p += 4;
  p += 2;                    // 1
  const bitCount = dv.getUint16(p, true); p += 2;
  p += 5 * 4;                // zeros
  const paletteBits = dv.getUint32(p, true); p += 4;
  if (type === 0xb1) p += 4;
  if (width <= 0 || height <= 0 || width > 128 || height > 128) return null;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const put = (x, y, c) => {
    const o = ((height - 1 - y) * width + x) * 4;
    pixels[o] = (c >>> 16) & 0xff;
    pixels[o + 1] = (c >>> 8) & 0xff;
    pixels[o + 2] = c & 0xff;
    pixels[o + 3] = Math.min(255, ((c >>> 24) & 0xff) * 2);
  };
  if (bitCount === 32) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) { put(x, y, dv.getUint32(p, true)); p += 4; }
    }
  } else {
    const palette = new Uint32Array(256);
    if (paletteBits === 0x10) {
      for (let i = 0; i < 256; i++) {
        const v = dv.getUint16(p, true); p += 2;
        const a = (v >>> 15) & 1 ? 0x80 : 0x00;
        const cr = (((v >>> 10) & 0x1f) * 255 / 31) | 0;
        const cg = (((v >>> 5) & 0x1f) * 255 / 31) | 0;
        const cb = ((v & 0x1f) * 255 / 31) | 0;
        palette[i] = ((a << 24) | (cr << 16) | (cg << 8) | cb) >>> 0;
      }
    } else {
      for (let i = 0; i < 256; i++) { palette[i] = dv.getUint32(p, true); p += 4; }
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (p >= block.length) return null;
        put(x, y, palette[block[p++]]);
      }
    }
  }
  return { width, height, data: pixels };
}

/**
 * Decoded block for one row (for the icon and the raw hex view). `stride` is
 * the DAT's record stride; when unknown it is detected from the buffer.
 */
export function itemBlockAt(buffer, idx, stride = 0) {
  const bytes = new Uint8Array(buffer instanceof ArrayBuffer ? buffer : buffer.buffer);
  const step = stride || detectItemStride(bytes) || ITEM_BLOCK;
  const start = idx * step;
  if (start + step > bytes.length) return null;
  return decodeItemBlock(bytes.subarray(start, start + step));
}

// ── d_msg ───────────────────────────────────────────────────────────────────

const DMSG_META = 0x18;

function dmsgSubs(blk) {
  const dv = new DataView(blk.buffer, blk.byteOffset, blk.byteLength);
  if (blk.length < 4) return [];
  const n = dv.getUint32(0, true);
  if (n <= 0 || n > 64) return [];
  const subs = [];
  for (let i = 0; i < n; i++) {
    const eo = 4 + i * 8;
    if (eo + 8 > blk.length) break;
    const off = dv.getUint32(eo, true);
    if (off < 4 || off + 4 > blk.length) { subs.push(null); continue; }
    const marker = dv.getUint32(off, true);
    if (marker === 1) subs.push(decodeItemText(cstrBytes(blk, off + 4 + DMSG_META)));
    else subs.push(marker);
  }
  return subs;
}

/** Name the sub-strings of a d_msg row from the table registry. */
export function hydrateDmsgRow(row, table, lang = 'en') {
  const subNames = subNamesFor(table, lang);
  row.fields = {};
  (row.subs || []).forEach((s, k) => { row.fields[subNames[k] ?? `sub${k}`] = s; });
  const firstText = (row.subs || []).find((s) => typeof s === 'string' && s.trim());
  row.name = typeof row.fields.name === 'string' ? row.fields.name : (firstText ?? '');
  // Quest and mission logs mark a repeatable entry with a leading "+".
  if (table?.subs === QUEST_SUBS) row.repeatable = row.name.startsWith('+') ? 'yes' : '';
  return row;
}

/**
 * Parse a d_msg table (fixed or variable stride) into rows of sub-strings.
 * Returns null when the buffer is not a d_msg file.
 */
export function parseDmsgTable(buffer, table = null, lang = 'en') {
  const bytes = new Uint8Array(buffer instanceof ArrayBuffer ? buffer : buffer.buffer);
  if (bytes.length < 0x40) return null;
  if (String.fromCharCode(...bytes.subarray(0, 5)) !== 'd_msg') return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const xor = bytes[0x0a] ? 0xff : 0;
  const fileSize = Math.min(dv.getUint32(0x14, true) || bytes.length, bytes.length);
  const tableOffset = dv.getUint32(0x18, true);
  const tableSize = dv.getUint32(0x1c, true);
  const stride = dv.getUint32(0x20, true);
  const num = dv.getUint32(0x28, true);
  if (tableOffset >= fileSize) return null;

  const body = bytes.slice(tableOffset, fileSize);
  if (xor) for (let i = 0; i < body.length; i++) body[i] ^= xor;
  const bdv = new DataView(body.buffer);

  const rows = [];
  let maxSubs = 0;
  const push = (i, blk, offset) => {
    const subs = dmsgSubs(blk);
    if (subs.length > maxSubs) maxSubs = subs.length;
    rows.push({ idx: i, offset, subs, length: blk.length });
  };
  if (tableSize === 0) {
    if (!(stride > 0)) return null;
    const actual = Math.min(num, Math.floor(body.length / stride));
    for (let i = 0; i < actual; i++) {
      push(i, body.subarray(i * stride, (i + 1) * stride), tableOffset + i * stride);
    }
  } else {
    const base = tableSize;
    const actual = Math.min(num, Math.floor(tableSize / 8));
    for (let i = 0; i < actual; i++) {
      const off = bdv.getUint32(i * 8, true);
      const len = bdv.getUint32(i * 8 + 4, true);
      const s = base + off;
      if (s + len > body.length) { rows.push({ idx: i, offset: tableOffset + s, subs: [], length: 0 }); continue; }
      push(i, body.subarray(s, s + len), tableOffset + s);
    }
  }
  for (const r of rows) hydrateDmsgRow(r, table, lang);
  return {
    kind: 'dmsg', variant: tableSize === 0 ? 'fixed' : 'variable', stride, xor, num,
    tableOffset, rows, maxSubs, table, lang, subNames: subNamesFor(table, lang),
  };
}

/** Same document from the JSON `xi mv database` wrote. */
export function dmsgTableFromJson(json, table) {
  const lang = json.lang || 'en';
  const rows = (json.rows || []).map((r) => hydrateDmsgRow({ ...r }, table, lang));
  const maxSubs = rows.reduce((n, r) => Math.max(n, r.subs?.length ?? 0), 0);
  return {
    kind: 'dmsg', variant: json.variant, stride: json.stride, xor: json.xor, num: json.num,
    tableOffset: json.tableOffset, rows, maxSubs, table, lang, subNames: subNamesFor(table, lang),
  };
}

// ── name lists (event-message container) ────────────────────────────────────
// xi-tools: xi.dialog.xi_dialog.raw_entry_blobs (the container),
// xi.mv.xi_database (the same rows as JSON). Keep them in step.

/**
 * Parse an event-message name list into `{ idx, id, offset, length, name }`
 * rows, every row listed (placeholders `.` included). `offset` is the file
 * offset of the row's bytes, `length` the bytes before its NUL. Returns null
 * when the buffer is not that container.
 */
export function parseNamesTable(buffer, table) {
  const src = new Uint8Array(buffer instanceof ArrayBuffer ? buffer : buffer.buffer);
  if (src.length < 8) return null;
  if ((src[0] | (src[1] << 8) | (src[2] << 16)) + 4 !== src.length) return null;
  const xor = src[3] === 0x10 ? 0x80 : 0;
  const bytes = src.slice();
  if (xor) for (let i = 4; i < bytes.length; i++) bytes[i] ^= xor;
  const dv = new DataView(bytes.buffer);
  const start = dv.getUint32(4, true) + 4;
  if (start < 8 || start > bytes.length) return null;
  const num = Math.floor((start - 4) / 4);
  const firstId = table?.firstId ?? 0;
  const rows = [];
  for (let i = 0; i < num; i++) {
    const s = dv.getUint32(4 + i * 4, true) + 4;
    const e = i + 1 < num ? dv.getUint32(8 + i * 4, true) + 4 : bytes.length;
    if (table?.decode === 'event') {
      let end = Math.min(e, bytes.length);
      while (end > s && bytes[end - 1] === 0) end--;
      const raw = s < end ? bytes.subarray(s, end) : new Uint8Array(0);
      // The closing prompt (▼) ends nearly every message; the grid does not need it.
      const name = decodeEventString(raw, { refs: true }).text.replace(/▼\s*$/, '').trimEnd();
      rows.push({ idx: i, id: i + firstId, offset: s, length: raw.length, name });
      continue;
    }
    const text = s <= e && e <= bytes.length ? cstrBytes(bytes.subarray(0, e), s) : null;
    rows.push({ idx: i, id: i + firstId, offset: s, length: text?.length ?? 0, name: decodeItemText(text) });
  }
  return { kind: 'names', firstId, num, xor, rows, table };
}

/** Same document from the JSON `xi mv database` wrote. */
export function namesTableFromJson(json, table) {
  const firstId = json.firstId ?? table?.firstId ?? 0;
  const rows = (json.rows || []).map((r) => ({ ...r, id: r.id ?? r.idx + firstId }));
  return { kind: 'names', firstId, num: json.num ?? rows.length, rows, table };
}

// ── spell & ability records (ROM/118/114.DAT) ────────────────────────────────
// xi-tools: xi.menu.xi_menu_table (fields), xi.common.xi_menu_records (rotation),
// xi.mv.xi_database.menu_rows (the same rows as JSON). Keep them in step.

/** Level columns of a spell record, in order (0xFFFF = can't learn). */
export const MENU_JOBS = ['NONE', 'WAR', 'MNK', 'WHM', 'BLM', 'RDM', 'THF', 'PLD', 'DRK', 'BST', 'BRD', 'RNG',
  'SAM', 'NIN', 'DRG', 'SMN', 'BLU', 'COR', 'PUP', 'DNC', 'SCH', 'GEO', 'RUN', 'MON'];
export const SPELL_KINDS = {
  1: 'White Magic', 2: 'Black Magic', 3: 'Summoning', 4: 'Ninjutsu', 5: 'Song', 6: 'Blue Magic',
  7: 'Geomancy', 8: 'Trust',
};
export const MENU_ELEMENTS = {
  0: 'Fire', 1: 'Ice', 2: 'Wind', 3: 'Earth', 4: 'Lightning', 5: 'Water', 6: 'Light', 7: 'Dark', 15: 'None',
};
export const MAGIC_SKILLS = {
  32: 'Divine', 33: 'Healing', 34: 'Enhancing', 35: 'Enfeebling', 36: 'Elemental', 37: 'Dark',
  38: 'Summoning', 39: 'Ninjutsu', 40: 'Singing', 41: 'String', 42: 'Wind', 43: 'Blue', 44: 'Geomancy',
  45: 'Handbell',
};
export const COMMAND_TYPES = {
  1: 'Ability', 2: 'Pet ability', 3: 'Weapon skill', 4: 'Job trait', 6: 'Blood Pact: Rage',
  8: "Corsair's Roll", 9: 'Quick Draw', 10: 'Blood Pact: Ward', 11: 'Samba', 12: 'Waltz', 13: 'Step',
  14: 'Flourish', 15: 'Stratagem', 16: 'Jig', 17: 'Flourish II', 18: 'Ready', 19: 'Flourish III',
  20: 'Monstrosity', 21: 'Rune Enchantment', 22: 'Ward', 23: 'Effusion',
};
const SPELL_FIELDS = {
  id: [0x00, 2], kind: [0x02, 2], element: [0x04, 2], targets: [0x06, 2], skill: [0x08, 2], mp: [0x0a, 2],
  cast: [0x0c, 1], recast: [0x0d, 1], menu_index: [0x3e, 2], icon: [0x40, 2], icon2: [0x42, 2],
  requirements: [0x44, 1],
};
const COMMAND_FIELDS = {
  id: [0x00, 2], type: [0x02, 1], icon: [0x03, 1], icon2: [0x04, 2], charges: [0x06, 2], targets: [0x0a, 2],
  tp: [0x0c, 2], level: [0x0f, 1], range: [0x10, 1], radius: [0x11, 1], aoe: [0x12, 1],
  valid_targets: [0x13, 2], tp_modifier: [0x15, 1],
};
const ROTATE_AMOUNTS = [1, 7, 2, 6, 3];
const popcount = (b) => { let n = 0; for (let v = b & 0xff; v; v >>= 1) n += v & 1; return n; };

/** A 114.DAT record as the client reads it: every byte but +2, +0x0B and +0x0C rotated left. */
export function decodeMenuRecord(rec) {
  const r = ROTATE_AMOUNTS[Math.abs(popcount(rec[2]) + popcount(rec[0x0c]) - popcount(rec[0x0b])) % 5];
  const out = new Uint8Array(rec.length);
  for (let i = 0; i < rec.length; i++) {
    const b = rec[i];
    out[i] = i === 2 || i === 0x0b || i === 0x0c ? b : ((b << r) | (b >> (8 - r))) & 0xff;
  }
  return out;
}

/** The payload of one section of a `menu` container: `{ start, body }`, or null. */
export function menuSection(bytes, tag) {
  if (bytes.length < 0x20 || String.fromCharCode(...bytes.subarray(0, 4)) !== 'menu') return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 0x20;
  while (off + 0x10 <= bytes.length) {
    const t = String.fromCharCode(...bytes.subarray(off, off + 4));
    const len = (dv.getUint32(off + 4, true) >>> 7) * 16;
    if (t === 'end\0' || len < 0x10 || off + len > bytes.length) return null;
    if (t === tag) return { start: off + 0x10, body: bytes.subarray(off + 0x10, off + len) };
    off += len;
  }
  return null;
}

function menuFields(kind, rec) {
  const layout = kind === 'spell' ? SPELL_FIELDS : COMMAND_FIELDS;
  const dv = new DataView(rec.buffer, rec.byteOffset, rec.byteLength);
  const out = {};
  for (const [name, [off, size]] of Object.entries(layout)) {
    out[name] = size === 1 ? rec[off] : dv.getUint16(off, true);
  }
  let levels = null;
  if (kind === 'spell') {
    levels = {};
    MENU_JOBS.forEach((job, i) => {
      const v = dv.getUint16(0x0e + i * 2, true);
      if (v !== 0xffff) levels[job] = v;
    });
  }
  return { fields: out, levels };
}

const quarterSeconds = (v) => (v == null ? null : v / 4);

/** Flat values for the grid and the filter, from a row's `fields` / `levels`. */
export function hydrateMenuRow(row, kind) {
  const f = row.fields || {};
  row.id = row.idx;
  if (kind === 'spell') {
    row.kindName = SPELL_KINDS[f.kind] ?? (f.kind ? String(f.kind) : '');
    row.elementName = MENU_ELEMENTS[f.element] ?? String(f.element);
    row.skillName = MAGIC_SKILLS[f.skill] ?? (f.skill ? String(f.skill) : '');
    row.mp = f.mp;
    row.cast = quarterSeconds(f.cast);
    row.recast = quarterSeconds(f.recast);
    row.levelsText = Object.entries(row.levels || {}).map(([j, v]) => `${j}${v}`).join(' ');
    row.menuIndex = f.menu_index;
  } else {
    row.typeName = COMMAND_TYPES[f.type] ?? (f.type ? String(f.type) : '');
    row.tp = f.tp === 0xffff ? null : f.tp;
    row.level = f.level;
    row.range = f.range;
    row.radius = f.radius;
    row.aoe = f.aoe;
    row.charges = f.charges;
  }
  row.targetsHex = `0x${(f.targets ?? 0).toString(16).padStart(4, '0')}`;
  row.icon = f.icon;
  return row;
}

const textsOf = (doc, sub = 0) => (doc?.rows || []).reduce((out, r) => {
  const v = r.subs?.[sub];
  out[r.idx] = typeof v === 'string' ? v : '';
  return out;
}, []);

/**
 * Decode one section of 114.DAT into rows, names and help from the loaded
 * d_msg documents (`namesDoc` / `helpDoc`). Records that are all zero are left out.
 */
export function parseMenuTable(buffer, table, namesDoc = null, helpDoc = null) {
  const bytes = new Uint8Array(buffer instanceof ArrayBuffer ? buffer : buffer.buffer);
  const sec = menuSection(bytes, table.tag);
  if (!sec) return null;
  const names = textsOf(namesDoc);
  const helps = textsOf(helpDoc);
  const rows = [];
  const n = Math.floor(sec.body.length / table.stride);
  for (let i = 0; i < n; i++) {
    const raw = sec.body.subarray(i * table.stride, (i + 1) * table.stride);
    if (!raw.some((b) => b)) continue;
    const rec = decodeMenuRecord(raw);
    const { fields, levels } = menuFields(table.menuKind, rec);
    const row = {
      idx: i, offset: sec.start + i * table.stride, length: table.stride,
      name: names[i] ?? '', help: helps[i] ?? '', fields, hex: hexOf(rec, 0, table.stride),
    };
    if (levels) row.levels = levels;
    rows.push(hydrateMenuRow(row, table.menuKind));
  }
  return { kind: 'menu', menuKind: table.menuKind, stride: table.stride, rows, table };
}

/** Same document from the JSON `xi mv database` wrote. */
export function menuTableFromJson(json, table) {
  const rows = (json.rows || []).map((r) => hydrateMenuRow({ ...r, length: json.stride }, table.menuKind));
  return { kind: 'menu', menuKind: table.menuKind, stride: json.stride, rows, table };
}
