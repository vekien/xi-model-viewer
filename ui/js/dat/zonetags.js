// Renderer tags (xi-tools `xi zone tags`, docs/zone/tags.md): notes about a zone's
// meshes for a custom renderer such as VanaCore, kept in one section after the root
// directory's closing 0x00, where the game's client never reads.
//
//   +0x00 section header (16 B), type 0x0D   +0x10 "XIZTAGS1"
//   +0x18 u32 JSON length   +0x1C u32 0      +0x20 JSON, zero-padded to 16 bytes
//
// The type alone isn't ours to claim (0x0D is the client's unused "Fileinfo"), so the
// magic decides.

export const ZONE_TAGS_TYPE = 0x0D;
const MAGIC = 'XIZTAGS1';
const SCHEMA = 'xi.zone-tags.v1';

/**
 * The tags in the section at `start`, or null when it isn't a tag section.
 * @returns {{ size: number, schema: string, meshes: { mesh: string, tags: string[], props: Object }[], error: string|null } | null}
 */
export function parseZoneTags(bytes, start) {
  if (start < 0 || start + 0x20 > bytes.length) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const meta = dv.getUint32(start + 4, true);
  const size = ((meta >>> 7) & 0x7ffff) * 0x10;
  if ((meta & 0x7f) !== ZONE_TAGS_TYPE || size < 0x20 || start + size > bytes.length) return null;
  for (let i = 0; i < MAGIC.length; i++) if (bytes[start + 0x10 + i] !== MAGIC.charCodeAt(i)) return null;

  const out = { size, schema: '', meshes: [], error: null };
  const length = dv.getUint32(start + 0x18, true);
  if (length > size - 0x20) {
    out.error = `says ${length} bytes of JSON, has room for ${size - 0x20}`;
    return out;
  }
  let doc;
  try {
    doc = JSON.parse(new TextDecoder().decode(bytes.subarray(start + 0x20, start + 0x20 + length)));
  } catch {
    out.error = 'not valid JSON';
    return out;
  }
  out.schema = typeof doc?.schema === 'string' ? doc.schema : '';
  if (out.schema !== SCHEMA) {
    out.error = `unknown schema ${out.schema || '(none)'}`;
    return out;
  }
  const meshes = doc.meshes && typeof doc.meshes === 'object' && !Array.isArray(doc.meshes) ? doc.meshes : {};
  for (const [mesh, rec] of Object.entries(meshes)) {
    out.meshes.push({
      mesh,
      tags: Array.isArray(rec?.tags) ? rec.tags.map(String) : [],
      props: rec?.props && typeof rec.props === 'object' && !Array.isArray(rec.props) ? rec.props : {},
    });
  }
  return out;
}

const propText = (props) => Object.entries(props).map(([k, v]) => `${k}=${v}`);

/** "funsui: mirror, reflect=0.9", the form xi-tools and the zone editor use. */
export const tagText = (m) => `${m.mesh}: ${[...m.tags, ...propText(m.props)].join(', ')}`;

/** Structure-row peek; null leaves the row as the plain 0x0D it is. */
export function peekZoneTags(bytes, dv, s) {
  const t = parseZoneTags(bytes, s.start);
  if (!t) return null;
  let text = t.error ? `unreadable: ${t.error}` : 'no meshes';
  if (!t.error && t.meshes.length) {
    const shown = t.meshes.slice(0, 2).map(tagText).join(' · ');
    text = t.meshes.length > 2 ? `${t.meshes.length} meshes · ${shown} · …` : shown;
  }
  return { text, isZoneTags: true, name: 'VanaCore Tags', icon: 'sell' };
}

/** Table-modal document for the section at `offset`, or null. */
export function parseInspectZoneTags(buffer, offset) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const t = parseZoneTags(bytes, offset | 0);
  if (!t) return null;
  const n = t.meshes.length;
  return {
    kind: 'zoneTags',
    id: 'xtag',
    type: ZONE_TAGS_TYPE,
    title: 'VanaCore Tags',
    subtitle: t.error ? 'unreadable' : `${n} mesh${n === 1 ? '' : 'es'}`,
    columns: [
      { key: 'mesh', label: 'Mesh' },
      { key: 'tags', label: 'Tags' },
      { key: 'props', label: 'Properties' },
    ],
    rows: t.meshes.map((m, idx) => ({
      idx, mesh: m.mesh, tags: m.tags.join(', ') || '—', props: propText(m.props).join(', ') || '—',
    })),
    offset: offset | 0,
    size: t.size,
    note: t.error
      ? `The tag section couldn't be read: ${t.error}.`
      : 'For a custom renderer (VanaCore); the game never reads this section. Tags go by mesh, so every placement of a mesh shares them. Set with `xi zone tags` or the zone editor.',
  };
}
