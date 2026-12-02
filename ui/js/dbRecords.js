/**
 * Database tables built from small headerless binary DATs, joined with the
 * d_msg name tables. Each parser returns a `records` document that carries its
 * own `columns`, so the Database grid, filter and export need no per-table code.
 *
 *  - Zone weather: two zone → pattern tables and two pattern files.
 *      ROM/188/66  256 × u8, index = zone id − 100 → pattern in ROM/188/67
 *      ROM/27/77   256 × u8, index = zone id       → pattern in ROM/27/78
 *    (ROM/188/77–78 are effect files, not weather.)
 *    A pattern is 6480 bytes: 2160 days × 3 weather ids (slot 0 always set,
 *    slots 1 and 2 0xFF when empty). Read here as normal / common / rare; the
 *    DAT holds no chances. Day index: see weatherDayIndex.
 *
 *  - Blue Magic (ROM/165/113.DAT): 256 × 6-byte records, record i = spell
 *    512 + i: [index, points (255 = no spell), index, family (1-based into the
 *    Mixed Labels rows 63–81), level (255 = none), 0 Magical / 1 Physical].
 *
 * Not baked by `xi mv database`; always read from the DATs. Nothing here
 * touches the DOM.
 */

// ── shared ──────────────────────────────────────────────────────────────────

const u8Of = (buf) => (buf instanceof Uint8Array ? buf : new Uint8Array(buf instanceof ArrayBuffer ? buf : buf.buffer));

/** idx → first text sub-string of a loaded d_msg document. */
function textMap(doc, sub = 0) {
  const m = new Map();
  for (const r of doc?.rows || []) {
    const v = r.subs?.[sub];
    if (typeof v === 'string' && v.trim()) m.set(r.idx, v);
  }
  return m;
}

// ── zone weather ────────────────────────────────────────────────────────────

/** Windower `weather` ids; used when the language's Weather table is missing. */
export const WEATHER_NAMES_EN = [
  'Clear', 'Sunshine', 'Clouds', 'Fog', 'Hot Spells', 'Heat Waves', 'Rain', 'Squalls',
  'Dust Storms', 'Sand Storms', 'Winds', 'Gales', 'Snow', 'Blizzards', 'Thunder',
  'Thunderstorms', 'Auroras', 'Stellar Glare', 'Gloom', 'Darkness',
];

export const WEATHER_DAYS = 2160;
const PATTERN_BYTES = WEATHER_DAYS * 3;
const SLOT_NAMES = ['normal', 'common', 'rare'];

/**
 * Vana'diel days since the Vana'diel clock's base, 2002-01-01 00:00 JST
 * (Earth 1009810800 s); Vana'diel runs 25× Earth time. LandSandBoat picks the
 * day's weather as this count mod 2160; not yet checked against retail.
 */
export function vanadielDaysSinceBase(earthMs = Date.now()) {
  return Math.floor(((earthMs / 1000 - 1009810800) * 25) / 86400);
}

/** Index into a pattern's 2160 days for an Earth time. */
export const weatherDayIndex = (earthMs = Date.now()) =>
  ((vanadielDaysSinceBase(earthMs) % WEATHER_DAYS) + WEATHER_DAYS) % WEATHER_DAYS;

/** Split a pattern file into its patterns (each a 6480-byte view). */
function patternsOf(buf) {
  const u8 = u8Of(buf);
  const out = [];
  for (let o = 0; o + PATTERN_BYTES <= u8.length; o += PATTERN_BYTES) out.push(u8.subarray(o, o + PATTERN_BYTES));
  return out;
}

/** The three weather ids of one day (null for an empty slot). */
export function patternDay(pattern, day) {
  const o = day * 3;
  return [0, 1, 2].map((s) => (pattern[o + s] === 0xff ? null : pattern[o + s]));
}

/** Per slot: weather id → days it appears, sorted by days descending. */
function slotCounts(pattern) {
  return [0, 1, 2].map((s) => {
    const m = new Map();
    for (let d = 0; d < WEATHER_DAYS; d++) {
      const w = pattern[d * 3 + s];
      if (w !== 0xff) m.set(w, (m.get(w) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  });
}

/**
 * Build the Zone Weather document.
 * @param {{ hiZones, hiPatterns, loZones, loPatterns }} bufs  188/66, 188/67, 27/77, 27/78 (any may be null)
 * @param {object|null} zonesDoc    Zone Names d_msg document (row idx = zone id)
 * @param {object|null} weatherDoc  Weather d_msg document (row idx = weather id)
 * @param {number} [earthMs]        clock for the Today columns
 */
export function parseZoneWeather(bufs, table, zonesDoc = null, weatherDoc = null, earthMs = Date.now()) {
  const zoneNames = textMap(zonesDoc);
  const wxNames = textMap(weatherDoc);
  const wxName = (id) => (id == null ? '' : (wxNames.get(id) ?? WEATHER_NAMES_EN[id] ?? `#${id}`));
  const day = weatherDayIndex(earthMs);

  const sets = [
    { zones: bufs.loZones, patterns: bufs.loPatterns, file: 'ROM/27/78', first: 0, last: 99, base: 0, part: 2 },
    { zones: bufs.hiZones, patterns: bufs.hiPatterns, file: 'ROM/188/67', first: 100, last: 299, base: 100, part: 0 },
  ];
  const rows = [];
  const warnings = [];
  for (const set of sets) {
    if (!set.zones || !set.patterns) { warnings.push(`${set.file} or its zone table is missing`); continue; }
    const zt = u8Of(set.zones);
    const pats = patternsOf(set.patterns);
    const stats = pats.map(slotCounts);
    for (let zone = set.first; zone <= set.last; zone++) {
      const i = zone - set.base;
      if (i >= zt.length) break;
      const p = zt[i];
      const name = zoneNames.get(zone) ?? '';
      // Pattern 0 is also what unused ids point at; keep it only for named zones.
      if (p === 0 && !name) continue;
      const pat = pats[p];
      const row = {
        // `part` / `offset`: the zone table and the byte in it (the detail card's DAT line).
        idx: zone, id: zone, part: set.part, offset: i, length: 1, name, pattern: p, patternFile: set.file,
        patternText: `${set.file.slice(4)} #${p}`,
      };
      if (!pat) {
        row.today_normal = `pattern #${p} missing (${set.file} has ${pats.length})`;
        rows.push(row);
        continue;
      }
      const today = patternDay(pat, day);
      SLOT_NAMES.forEach((s, k) => { row[`today_${s}`] = wxName(today[k]); });
      row.today = today.map(wxName).filter(Boolean).join(' / ');
      stats[p].forEach((list, k) => {
        row[`all_${SLOT_NAMES[k]}`] = list
          .map(([w, n]) => `${wxName(w)} ${Math.round((n / WEATHER_DAYS) * 100)}%`)
          .join(', ');
      });
      rows.push(row);
    }
  }
  rows.sort((a, b) => a.id - b.id);

  const columns = [
    { key: 'id', label: 'Zone', w: 56, num: true },
    { key: 'name', label: 'Name', w: 220 },
    { key: 'patternText', label: 'Pattern', w: 96 },
    { key: 'today_normal', label: 'Today', w: 110 },
    { key: 'today_common', label: 'Today (common)', w: 120 },
    { key: 'today_rare', label: 'Today (rare)', w: 120 },
    { key: 'all_normal', label: 'Normal (days)', w: 280 },
    { key: 'all_common', label: 'Common (days)', w: 280 },
    { key: 'all_rare', label: 'Rare (days)', w: 280 },
  ];
  return {
    kind: 'records', rows, columns, table, warnings,
    note: `Today = day ${day} of the ${WEATHER_DAYS}-day cycle (Vana'diel days since 2002-01-01 JST mod ${WEATHER_DAYS}, as LandSandBoat counts them; not verified against retail). Normal / common / rare are the three slots of each day; the DAT holds no chances.`,
  };
}

// ── Blue Magic ──────────────────────────────────────────────────────────────

/** Mixed Labels rows 63–81 (EN), for when that table can't be read. */
export const BLU_FAMILIES_EN = [
  'Aquans', 'Amorphs', 'Arcana', 'Undead', 'Vermin', 'Demons', 'Dragons', 'Birds', 'Beasts',
  'Plantoids', 'Lizards', 'Luminians', 'Luminions', 'Beastmen', 'Elementals', 'Empty',
  'Vorageans', 'Archaics', 'Elementals',
];
const BLU_FIRST_SPELL = 512;
const BLU_STRIDE = 6;
const FAMILY_LABEL_BASE = 62; // family v (1-based) → Mixed Labels row 62 + v
const TYPE_LABEL_BASE = 82;   // 0 Magical → row 82, 1 Physical → row 83

/**
 * Build the Blue Magic document from ROM/165/113.DAT.
 * @param {object|null} spellsDoc  Spell Names d_msg (row idx = spell id)
 * @param {object|null} labelsDoc  Mixed Labels d_msg (families, Magical/Physical)
 */
export function parseBlueMagic(buffer, table, spellsDoc = null, labelsDoc = null) {
  const u8 = u8Of(buffer);
  const spellNames = textMap(spellsDoc);
  const labels = textMap(labelsDoc);
  const rows = [];
  for (let i = 0; i * BLU_STRIDE + BLU_STRIDE <= u8.length; i++) {
    const o = i * BLU_STRIDE;
    const [, points, , family, level, type] = u8.subarray(o, o + BLU_STRIDE);
    if (points === 0xff) continue;
    const id = BLU_FIRST_SPELL + i;
    rows.push({
      idx: i, id, offset: o,
      name: spellNames.get(id) ?? '',
      points,
      level: level === 0xff ? null : level,
      family,
      familyName: family
        ? (labels.get(FAMILY_LABEL_BASE + family) ?? BLU_FAMILIES_EN[family - 1] ?? `#${family}`)
        : '',
      type,
      typeName: labels.get(TYPE_LABEL_BASE + type) ?? (['Magical', 'Physical'][type] ?? `#${type}`),
      hex: Array.from(u8.subarray(o, o + BLU_STRIDE), (b) => b.toString(16).padStart(2, '0')).join(' '),
    });
  }
  const columns = [
    { key: 'id', label: 'ID', w: 64, num: true },
    { key: 'name', label: 'Name', w: 200 },
    { key: 'points', label: 'Points', w: 60, num: true },
    { key: 'level', label: 'Lvl', w: 48, num: true },
    { key: 'familyName', label: 'Family', w: 120 },
    { key: 'typeName', label: 'Type', w: 90 },
    { key: 'hex', label: 'Record (hex)', w: 150, mono: true },
  ];
  return {
    kind: 'records', rows, columns, table, warnings: [],
    note: 'Unused ids (points 255) are left out. Unbridled spells (736–753) have 0 points; ids with points but no level are unlearnable.',
  };
}
