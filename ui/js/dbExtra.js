/**
 * Decoders for the Database's `grid` tables: record DATs whose layout is not
 * an item block, a d_msg table or a name list. Each decoder returns
 * `{ kind: 'grid', columns, rows, table }` — the grid shows `columns` as they
 * are, the detail card lists them plus any `row.detail` pairs.
 *
 * A decoder gets the table's part buffers (in `parts` order), the language,
 * and `need(key)`, which loads another Database table (cached) so rows can
 * borrow names from it. Nothing here touches the DOM.
 *
 * Layouts (checked against the retail client, Nov 2026):
 *
 *  - Status descriptions — ROM/119/57 (EN), ROM/0/12 (JA): 640 × 0x1800
 *    records, record i = status id i. The first 0x280 bytes are rotated like a
 *    114.DAT record (decodeMenuRecord); then u32 id, a one-entry string table
 *    at +4, the text at +0x2C. The status icon follows at +0x280 (not decoded).
 *
 *  - Auto-translate — ROM/168/25 (EN), ROM/168/24 (JA): records of
 *    `02, lang, category, index`. Index 0 = 0x4C-byte category header
 *    (display name [32] at +4, plain name [32] at +0x24, u32 count at +0x44,
 *    u32 entry bytes at +0x48). Index ≥ 1 = u8 length + text; JA (and FR)
 *    entries carry a second length + text, the kana reading. Text starting
 *    `@` is a reference: @J job id (decimal), @C spell id, @Y ability id,
 *    @A zone id (hex). In chat the phrase is `FD 02 lang category index FD`.
 *
 *  - Zone weather — ROM/27/77 + 78 (zones 0–99), ROM/188/66 + 67 (zones
 *    100–299). The zone table is 256 × u8 (pattern per zone); a pattern is
 *    2160 days × 3 bytes (usual, common, rare weather; 0xFF = none).
 *
 *  - Job point categories — ROM/314/59: 24 jobs × 32 × u32, category
 *    32·job + k; top byte = max level, next byte = cost step. ROM/314/60:
 *    per job 34 × u16 = job, job, then the 10 category ids in menu order.
 *
 *  - Job point gift unlocks — ROM/324/59 (EN) / 58 (JA) text, 22 jobs × 512
 *    entries, name at 512·job + 2·slot, description +1; ROM/324/60: 256 × u16
 *    job points spent per slot (0 = no gift), the same for every job.
 *
 *  - Alter Ego points — ROM/384/121 (EN) / 120 (JA) text, id n → name at
 *    entry 2n, help at 2n+1; ROM/384/119: 8 groups × 36 bytes (u32 group id,
 *    16 × u16 entry ids); ROM/384/118: 128 × u32 by id (u16 position in its
 *    group, u8 points per step, u8 max upgrade).
 *
 *  - XISTRING pools (ROM/165/71, 73, ROM/97, ROM/118/102–105, ROM/159/60–61):
 *    read with the DAT inspector's decoder, one row per string.
 *
 *  - Blue Magic — ROM/165/113: 256 × 6 bytes, record i = spell 512 + i:
 *    index, blue magic points (255 = no spell), index, monster family
 *    (1-based into the Labels table, entry 62 + v), level learned (255 = none),
 *    0 magical / 1 physical (Labels 82 / 83).
 *
 *  - NPC-list files outside the zone folders (ROM/27/64, ROM/342/93):
 *    32-byte records, char[28] name + u32 entity id.
 */

import { decodeItemText, decodeMenuRecord, MENU_JOBS, parseDmsgTable } from './database.js';
import { inspectXistring } from './dat/inspect.js';
import { parseNpcList } from './dat/zonedat.js';

const u8 = (buf) => (buf ? new Uint8Array(buf instanceof ArrayBuffer ? buf : buf.buffer) : null);
const textOf = (doc, idx, sub = 0) => {
  const v = doc?.rows?.[idx]?.subs?.[sub];
  return typeof v === 'string' ? v : '';
};
const doc = (table, columns, rows) => ({ kind: 'grid', columns, rows, table });

// ── status descriptions ─────────────────────────────────────────────────────

const STATUS_STRIDE = 0x1800;
const STATUS_HEAD = 0x280;

async function statusInfo(buffers, table, lang, need) {
  const bytes = u8(buffers[0]);
  if (!bytes || bytes.length < STATUS_STRIDE) throw new Error('not a status description table');
  const names = await need('status');
  const rows = [];
  const n = Math.floor(bytes.length / STATUS_STRIDE);
  for (let i = 0; i < n; i++) {
    const rec = decodeMenuRecord(bytes.subarray(i * STATUS_STRIDE, i * STATUS_STRIDE + STATUS_HEAD));
    const dv = new DataView(rec.buffer);
    let text = '';
    if (dv.getUint32(4, true) >= 1) {
      const at = 4 + dv.getUint32(8, true) + 0x1c;
      let end = at;
      while (end < rec.length && rec[end] !== 0) end++;
      text = decodeItemText(rec.subarray(at, end));
    }
    rows.push({
      idx: i, id: i, offset: i * STATUS_STRIDE, length: STATUS_STRIDE,
      name: textOf(names, i), description: text,
    });
  }
  return doc(table, [
    { key: 'id', label: 'ID', w: 64, num: true },
    { key: 'name', label: 'Name', w: 220 },
    { key: 'description', label: 'Description', w: 620 },
  ], rows);
}

// ── auto-translate ──────────────────────────────────────────────────────────

const AT_HEADER = 0x4c;
const hex2 = (v) => v.toString(16).toUpperCase().padStart(2, '0');

function cstr(bytes, from, to) {
  let end = from;
  while (end < to && bytes[end] !== 0) end++;
  return bytes.subarray(from, end);
}

async function autoTranslate(buffers, table, lang, need) {
  const bytes = u8(buffers[0]);
  if (!bytes || bytes[0] !== 0x02) throw new Error('not an auto-translate table');
  const [jobs, spells, abilities, zones] = await Promise.all(
    ['jobs', 'spells', 'abilities', 'zones'].map((k) => need(k).catch(() => null)),
  );
  const resolve = (ref) => {
    const m = /^@([JCYA])([0-9A-Fa-f]+)$/.exec(ref);
    if (!m) return null;
    const id = m[1] === 'J' ? parseInt(m[2], 10) : parseInt(m[2], 16);
    const src = { J: jobs, C: spells, Y: abilities, A: zones }[m[1]];
    return textOf(src, id) || null;
  };

  const rows = [];
  const cats = new Map();
  let p = 0;
  while (p + 4 <= bytes.length) {
    if (bytes[p] !== 0x02) throw new Error(`auto-translate record out of step at 0x${p.toString(16)}`);
    const recLang = bytes[p + 1];
    const cat = bytes[p + 2];
    const idx = bytes[p + 3];
    if (idx === 0) {
      const display = decodeItemText(cstr(bytes, p + 4, p + 0x24)).replace(/^【|】$/g, '');
      cats.set(cat, display || decodeItemText(cstr(bytes, p + 0x24, p + 0x44)));
      p += AT_HEADER;
      continue;
    }
    const offset = p;
    const len = bytes[p + 4];
    const raw = cstr(bytes, p + 5, p + 5 + len);
    p += 5 + len;
    let reading = '';
    if (recLang === 1 || recLang === 4) {
      const len2 = bytes[p];
      reading = decodeItemText(cstr(bytes, p + 1, p + 1 + len2));
      p += 1 + len2;
    }
    const text = decodeItemText(raw);
    const ref = text.startsWith('@') ? text : '';
    rows.push({
      idx: rows.length, id: (cat << 8) | idx, offset, length: p - offset,
      category: cat, categoryName: cats.get(cat) ?? '', entry: idx,
      text: ref ? (resolve(ref) ?? ref) : text, ref, reading,
      name: ref ? (resolve(ref) ?? ref) : text,
      code: `FD 02 ${hex2(recLang)} ${hex2(cat)} ${hex2(idx)} FD`,
    });
  }
  const columns = [
    { key: 'id', label: 'ID', w: 64, num: true },
    { key: 'category', label: 'Cat', w: 48, num: true },
    { key: 'categoryName', label: 'Category', w: 170 },
    { key: 'entry', label: '#', w: 48, num: true },
    { key: 'text', label: 'Text', w: 360 },
  ];
  if (rows.some((r) => r.reading)) columns.push({ key: 'reading', label: 'Reading', w: 240 });
  columns.push({ key: 'ref', label: 'Reference', w: 90, mono: true });
  columns.push({ key: 'code', label: 'Chat code', w: 160, mono: true });
  return doc(table, columns, rows);
}

// ── zone weather ────────────────────────────────────────────────────────────

const WEATHER_NAMES = [
  'Fine', 'Sunshine', 'Clouds', 'Fog', 'Hot spells', 'Heat waves', 'Rain', 'Squalls',
  'Dust storms', 'Sand storms', 'Winds', 'Gales', 'Snow', 'Blizzards', 'Thunder',
  'Thunderstorms', 'Auroras', 'Stellar glare', 'Gloom', 'Darkness',
];
const WEATHER_DAYS = 2160;
const PATTERN_BYTES = WEATHER_DAYS * 3;
const SLOT_KEYS = ['usual', 'common', 'rare'];

/**
 * Index into a pattern's 2160 days for an Earth time: Vana'diel days since the
 * clock's base, 2002-01-01 00:00 JST (Earth 1009810800 s), mod 2160 —
 * Vana'diel runs 25× Earth time. This is how LandSandBoat picks the day's
 * weather; not yet checked against retail.
 */
export function weatherDayIndex(earthMs = Date.now()) {
  const days = Math.floor(((earthMs / 1000 - 1009810800) * 25) / 86400);
  return ((days % WEATHER_DAYS) + WEATHER_DAYS) % WEATHER_DAYS;
}

/** "Sunshine 62% · Clouds 38%" for one slot of a pattern. */
function slotSummary(pat, slot) {
  const counts = new Map();
  for (let d = 0; d < WEATHER_DAYS; d++) {
    const w = pat[d * 3 + slot];
    if (w === 0xff) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([w, c]) => `${WEATHER_NAMES[w] ?? `#${w}`} ${Math.round((c / WEATHER_DAYS) * 100)}%`)
    .join(' · ');
}

async function zoneWeather(buffers, table, lang, need) {
  const [lowZones, lowPats, highZones, highPats] = buffers.map(u8);
  if (!lowZones || !lowPats || !highZones || !highPats) throw new Error('weather DATs missing');
  const zones = await need('zones').catch(() => null);
  const day = weatherDayIndex();
  const sets = [
    { zones: lowZones, pats: lowPats, first: 0, last: 99, file: 'ROM/27/78' },
    { zones: highZones, pats: highPats, first: 100, last: 299, file: 'ROM/188/67' },
  ];
  const rows = [];
  for (const s of sets) {
    const count = Math.floor(s.pats.length / PATTERN_BYTES);
    for (let z = s.first; z <= s.last; z++) {
      const pattern = s.zones[z - s.first];
      const name = textOf(zones, z);
      if (!pattern && !name) continue;
      if (pattern >= count) continue;
      const pat = s.pats.subarray(pattern * PATTERN_BYTES, (pattern + 1) * PATTERN_BYTES);
      const row = {
        idx: rows.length, id: z, offset: pattern * PATTERN_BYTES, length: PATTERN_BYTES,
        name, pattern, patternFile: `${s.file} #${pattern}`,
      };
      SLOT_KEYS.forEach((k, slot) => { row[k] = slotSummary(pat, slot); });
      // Today's three slots, e.g. "Rain / Squalls" (empty slots left out).
      row.today = [0, 1, 2]
        .map((slot) => pat[day * 3 + slot])
        .filter((w) => w !== 0xff)
        .map((w) => WEATHER_NAMES[w] ?? `#${w}`)
        .join(' / ');
      rows.push(row);
    }
  }
  return doc(table, [
    { key: 'id', label: 'Zone', w: 56, num: true },
    { key: 'name', label: 'Name', w: 220 },
    { key: 'pattern', label: 'Pattern', w: 64, num: true },
    { key: 'today', label: `Today (day ${day})`, w: 170 },
    { key: 'usual', label: 'Usual', w: 260 },
    { key: 'common', label: 'Common', w: 260 },
    { key: 'rare', label: 'Rare', w: 220 },
    { key: 'patternFile', label: 'Pattern DAT', w: 130, mono: true },
  ], rows);
}

// ── job points ──────────────────────────────────────────────────────────────

const JP_JOBS = 24;
const JP_SLOTS = 32;
const JP_ORDER_STRIDE = 68;   // 34 × u16 per job: job, job, 10 ids, padding

async function jobPointCategories(buffers, table) {
  const cats = u8(buffers[0]);
  const order = u8(buffers[1]);
  if (!cats || cats.length < JP_JOBS * JP_SLOTS * 4 || !order) throw new Error('job point DATs missing');
  const cdv = new DataView(cats.buffer, cats.byteOffset, cats.byteLength);
  const odv = new DataView(order.buffer, order.byteOffset, order.byteLength);
  const rows = [];
  for (let job = 1; job < JP_JOBS; job++) {
    const base = job * JP_ORDER_STRIDE;
    if (base + JP_ORDER_STRIDE > order.length) break;
    for (let pos = 0; pos < 10; pos++) {
      const cat = odv.getUint16(base + 4 + pos * 2, true);
      if (!cat || cat >= JP_JOBS * JP_SLOTS) continue;
      const v = cdv.getUint32(cat * 4, true);
      rows.push({
        idx: rows.length, id: cat, offset: cat * 4, length: 4,
        job: MENU_JOBS[job] ?? String(job), position: pos + 1, category: cat % JP_SLOTS,
        name: `${MENU_JOBS[job] ?? job} category ${cat % JP_SLOTS}`,
        maxLevel: v >>> 24, step: (v >>> 16) & 0xff, raw: `0x${v.toString(16).padStart(8, '0')}`,
      });
    }
  }
  return doc(table, [
    { key: 'id', label: 'ID', w: 64, num: true },
    { key: 'job', label: 'Job', w: 64 },
    { key: 'position', label: 'Menu #', w: 64, num: true },
    { key: 'category', label: 'Category', w: 72, num: true },
    { key: 'maxLevel', label: 'Max level', w: 80, num: true },
    { key: 'step', label: 'Cost step', w: 80, num: true },
    { key: 'raw', label: 'Raw', w: 110, mono: true },
  ], rows);
}

const GIFT_JOBS = 22;
const GIFT_SLOTS = 256;

async function jobGiftUnlocks(buffers, table, lang) {
  const text = parseDmsgTable(buffers[0], { subs: ['text'] }, lang);
  const spent = u8(buffers[1]);
  if (!text) throw new Error('job point gift text is not a d_msg table');
  if (!spent || spent.length < GIFT_SLOTS * 2) throw new Error('job point gift thresholds missing');
  const sdv = new DataView(spent.buffer, spent.byteOffset, spent.byteLength);
  const rows = [];
  for (let b = 0; b < GIFT_JOBS; b++) {
    for (let slot = 0; slot < GIFT_SLOTS; slot++) {
      const jp = sdv.getUint16(slot * 2, true);
      if (!jp) continue;
      const at = b * 512 + slot * 2;
      rows.push({
        idx: rows.length, id: b * GIFT_SLOTS + slot, offset: text.rows[at]?.offset ?? 0,
        length: text.rows[at]?.length ?? 0,
        job: MENU_JOBS[b + 1] ?? String(b + 1), slot, jpSpent: jp,
        name: textOf(text, at), description: textOf(text, at + 1),
      });
    }
  }
  return doc(table, [
    { key: 'id', label: 'ID', w: 64, num: true },
    { key: 'job', label: 'Job', w: 56 },
    { key: 'slot', label: 'Slot', w: 52, num: true },
    { key: 'jpSpent', label: 'JP spent', w: 76, num: true },
    { key: 'name', label: 'Name', w: 240 },
    { key: 'description', label: 'Description', w: 520 },
  ], rows);
}

// ── alter ego points ────────────────────────────────────────────────────────

const AE_GROUPS = 8;
const AE_GROUP_BYTES = 36;

async function alterEgoPoints(buffers, table, lang) {
  const text = parseDmsgTable(buffers[0], { subs: ['text'] }, lang);
  const data = u8(buffers[1]);
  const groups = u8(buffers[2]);
  if (!text) throw new Error('alter ego text is not a d_msg table');
  if (!data || !groups || groups.length < AE_GROUPS * AE_GROUP_BYTES) throw new Error('alter ego tables missing');
  const ddv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const gdv = new DataView(groups.buffer, groups.byteOffset, groups.byteLength);
  const name = (id) => textOf(text, id * 2);
  const rows = [];
  for (let g = 0; g < AE_GROUPS; g++) {
    const base = g * AE_GROUP_BYTES;
    const gid = gdv.getUint32(base, true);
    for (let k = 0; k < 16; k++) {
      const id = gdv.getUint16(base + 4 + k * 2, true);
      if (!id) continue;
      const v = id * 4 + 4 <= data.length ? ddv.getUint32(id * 4, true) : 0;
      rows.push({
        idx: rows.length, id, offset: id * 4, length: 4,
        group: name(gid) || `Group ${gid}`, position: v & 0xffff, points: (v >>> 16) & 0xff, maxUpgrade: v >>> 24,
        name: name(id), help: textOf(text, id * 2 + 1),
      });
    }
  }
  return doc(table, [
    { key: 'id', label: 'ID', w: 56, num: true },
    { key: 'group', label: 'Group', w: 130 },
    { key: 'name', label: 'Name', w: 160 },
    { key: 'position', label: 'Pos', w: 48, num: true },
    { key: 'points', label: 'Points', w: 60, num: true },
    { key: 'maxUpgrade', label: 'Max', w: 52, num: true },
    { key: 'help', label: 'Help', w: 520 },
  ], rows);
}

// ── blue magic ──────────────────────────────────────────────────────────────

const BLU_FIRST = 512;

async function blueMagic(buffers, table, lang, need) {
  const bytes = u8(buffers[0]);
  if (!bytes || bytes.length < 6) throw new Error('not a blue magic table');
  const [spells, labels] = await Promise.all(['spells', 'labels'].map((k) => need(k).catch(() => null)));
  const rows = [];
  const n = Math.floor(bytes.length / 6);
  for (let i = 0; i < n; i++) {
    const r = bytes.subarray(i * 6, i * 6 + 6);
    const [, points, , family, level, physical] = r;
    if (points === 0xff && level === 0xff) continue;
    const id = BLU_FIRST + i;
    rows.push({
      idx: i, id, offset: i * 6, length: 6,
      name: textOf(spells, id),
      points: points === 0xff ? null : points,
      level: level === 0xff ? null : level,
      family: textOf(labels, 62 + family) || (family ? `#${family}` : ''),
      kind: textOf(labels, physical ? 83 : 82) || (physical ? 'Physical' : 'Magical'),
    });
  }
  return doc(table, [
    { key: 'id', label: 'Spell', w: 64, num: true },
    { key: 'name', label: 'Name', w: 220 },
    { key: 'level', label: 'Lvl', w: 48, num: true },
    { key: 'points', label: 'Points', w: 60, num: true },
    { key: 'family', label: 'Family', w: 130 },
    { key: 'kind', label: 'Type', w: 90 },
  ], rows);
}

// ── XISTRING pools / NPC lists ──────────────────────────────────────────────

async function xistring(buffers, table) {
  const info = inspectXistring(buffers[0]);
  if (!info) throw new Error('not an XISTRING file');
  const rows = info.entries.map((e) => ({
    idx: e.index, id: e.index, offset: e.offset, length: e.byteLength, name: e.text,
  }));
  return doc(table, [
    { key: 'id', label: 'ID', w: 64, num: true },
    { key: 'name', label: 'Text', w: 720 },
  ], rows);
}

async function npcList(buffers, table) {
  const bytes = u8(buffers[0]);
  if (!bytes || bytes.length % 32) throw new Error('not an NPC list');
  const rows = parseNpcList(bytes).map((n) => ({
    idx: n.index, id: n.index, offset: n.index * 32, length: 32,
    name: n.name, entity: `0x${n.id.toString(16).padStart(8, '0')}`,
  }));
  return doc(table, [
    { key: 'id', label: '#', w: 56, num: true },
    { key: 'name', label: 'Name', w: 260 },
    { key: 'entity', label: 'Entity id', w: 110, mono: true },
  ], rows);
}

/** `table.parser` → decoder. */
export const GRID_PARSERS = {
  statusInfo, autoTranslate, zoneWeather, jobPointCategories, jobGiftUnlocks,
  alterEgoPoints, xistring, npcList, blueMagic,
};

/** Decode a grid table; `need(key)` resolves to another table's doc. */
export async function parseGridTable(buffers, table, lang, need) {
  const fn = GRID_PARSERS[table.parser];
  if (!fn) throw new Error(`no decoder for ${table.parser}`);
  return fn(buffers, table, lang, need);
}
