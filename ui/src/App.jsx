import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@headlessui/react';
import { backend } from '../js/backend.js';
import { loadList, loadListOrNull, updateListsOnBoot } from '../js/lists.js';
import { clampUiScale } from '../js/uiScale.js';
import { gameCandidates, isPosixAbs, normRel, pathKey, relFromAbs } from '../js/gamePath.js';
import { baseMotionCompanions, battleSkirtPath, weaponSkillWaistPaths } from '../js/pclists.js';
import { rangedHandRef as computeRangedHandRef } from '../js/weaponVis.js';
import { animDisplayName, groupAnimations, matchAnimRef, mergeModels, parseEntity, resolveScheduleClip } from '../js/dat.js';
import { Renderer } from '../js/renderer.js';
import { isRestingClip } from '../js/pose.js';
import { collectVis, hiddenSlotsAt, rangedRoutineId, SLOT } from '../js/weaponVis.js';
import { FileTree } from './FileTree.jsx';
import { DatabaseList } from './DatabaseList.jsx';
import { DatabaseViewer, invalidateDbCache, dbDataDir, importDbFolder } from './DatabaseViewer.jsx';
import { ScenesPanel } from './ScenesPanel.jsx';
import { ActorEditorModal } from './ActorEditorModal.jsx';
import {
  loadScenes, saveScene, renameScene, deleteScene, nextSceneName, actorsFingerprint, serializeActor,
  scenesForZone,
} from '../js/scenes.js';
import { DEFAULT_LIGHT, lightRgb } from '../js/lightUtil.js';
import { findDbTable } from '../js/database.js';
import { MenuBar } from './MenuBar.jsx';
import { NpcList } from './NpcList.jsx';
import { CharacterList, datKey, useCharacter } from './CharacterList.jsx';
import { EffectActorsPanel } from './EffectActorsPanel.jsx';
import { CreationList, useCreation } from './CreationList.jsx';
import {
  buildCreationModel, parseSqleMotion, CreationAnimator, restoreCreationBind, CREATION_CLIPS,
  creationCameraPaths, buildCreationCamera, CREATION_RACES, CREATION_SEQUENCE_META,
  parseCreationCues,
} from '../js/creation.js';
import { AnimationPanel } from './AnimationPanel.jsx';
import { Combo } from './Combo.jsx';
import { MusicList, useAudioPlayer } from './MusicList.jsx';
import { MusicPlayer } from './MusicPlayer.jsx';
import { SfxList } from './SfxList.jsx';

import { ZoneList } from './ZoneList.jsx';
import { PlacementPanel } from './PlacementPanel.jsx';
import { LoadingOverlay } from './LoadingOverlay.jsx';
import { SettingsModal } from './SettingsModal.jsx';
import { SetupWizard } from './SetupWizard.jsx';
import { TutorialBalloon } from './TutorialBalloon.jsx';
import { ExportModal, xiEnvFromSpec } from './ExportModal.jsx';
import { BatchExportModal } from './BatchExportModal.jsx';
import { ExportToast } from './ExportToast.jsx';
import { DetailsPanel } from './DetailsPanel.jsx';
import { SkeletonPanel } from './SkeletonPanel.jsx';
import { TextureModal } from './TextureModal.jsx';
import { HelpModal } from './HelpModal.jsx';
import { UpdateModal } from './UpdateModal.jsx';
import { ListsToast } from './ListsToast.jsx';
import { LightGizmo, DEFAULT_LIGHT_DIR } from './LightGizmo.jsx';

import { CameraSequencer } from './CameraSequencer.jsx';
import { parseFloorTexture } from '../js/dat.js';
import { decodeTextureSection, extractKeyTables, parseZone, parseDatTextures, parseZoneDefAt, parseZoneMeshAt, subAreaFileId } from '../js/zone.js';
import { ZoneDefModal } from './ZoneDefModal.jsx';
import { ParticlePreviewModal } from './ParticlePreviewModal.jsx';
import { MixerList } from './MixerList.jsx';
import { MixerPanel } from './MixerPanel.jsx';
import { MixerSlotsPanel } from './MixerSlotsPanel.jsx';
import { Floating } from './Floating.jsx';
import { nextZ } from './zstack.js';
import { RightRail } from './RightRail.jsx';
import { TreeResizer } from './TreeResizer.jsx';
import { ANIM_BANDS_KEY, LEGACY_MIX_SUFFIX, MIX_SUFFIX, OLD_XI_SERVER_OPTION_RX, OLD_XI_SERVER_TEXT, RACE_TO_XI, abilitiesDir, baseMotionRefs, buildCatalogArgs, castRelease, chantStages, clipBlend, composeForPreview, dbConfirmOf, dropLaneEdits, emptyRecipe, entryPathForRace, eventsFromInspect, hasTrack, holdClock, holdPlan, inlineRecipeTextures, inspectSpec, isBlockingOp, isComposed, keepCopies, keepEventFromBytes, kindOf, laneForEvent, listWsSlots, loadAnimBands, loadCatalog, makeKeepEvents, mixFilesIn, mixerDir, normalizeAnimBands, parsePublishPlan, pickStages, publishStatusParts, publishRecipe, readCategories, recipeFromImport, recipeTextures, recipeTracks, revealPublishFolder, rowOfEvent, safeRecipeName, serializeRecipe, soundIdsFromInfo, stageLoops, stageTimeline, trackLabel, trackShift, updateCategories, withIds } from '../js/mixer.js';
import { localServerErrorText, localServerProblem, normalizeLocalServer, serverCheck, writeLocalServer } from '../js/localServer.js';
import { lanesThatCarry, lanesToSync, pngPixels, seedTouched, sourceOf, syncEdits, textureSection, textureSwaps } from '../js/mixerLive.js';
import { ZoneMeshPreviewModal } from './ZoneMeshPreviewModal.jsx';
import { armGeneratorPreview } from '../js/particlePreview.js';
import { checkForUpdate, checkForUpdateManual, dismissUpdate } from '../js/update.js';
import {
  zoneDatRelPath, zoneToModel, rebuildZoneDraws, buildPlacementDraws, translatePlacementDisplay,
  clonePlacementPose, applyPlacementPose, posesEqual,
  yieldPlacementsToEffects, setZoneLodMode, mergeSubAreas, setZoneSubAreas,
} from '../js/zoneModel.js';
import { pickZoneAt, pickZoneGroundAt, pickActorAt } from '../js/zonePick.js';
import { loadDatTypeLists, makeDatTypeLookup } from '../js/dattypes.js';
import { pickGizmoAxis, axisDragDelta, pickActorGizmoAxis, ringDragAngle } from '../js/zoneGizmo.js';
import { parseEnvironments, parseEnvironmentsByRoot, resolveEnvironment, defaultWeather, listWeathers, terrainLightingFromEnv, skyDomeFromEnv, EnvironmentManager, sunDirDisplay } from '../js/environment.js';
import { parseSections } from '../js/zone.js';
import { buildDatTree, SEC } from '../js/dat/tree.js';
import { makeParsers } from '../js/dat/sections.js';
import { parseParticleGenerator } from '../js/particle/parser.js';
import { ParticleSystem } from '../js/particle/system.js';
import { LinkedDataType } from '../js/particle/types.js';
import { CASTER_OPS, parseEffectRoutines, flattenRoutine, laneSlice, routineTicks, sharedLinkLane } from '../js/effect.js';
import { graftRig } from '../js/dat.js';
import { EffectList } from './EffectList.jsx';
import { ensureXiToolsOnBoot } from '../js/toolsBoot.js';
import { WeatherAudio } from '../js/particle/audio.js';
import { toAudioBuffer, parseAudioHeader, FMT_ATRAC3 } from '../js/audio.js';
import { parseImageDat, textureForSet } from '../js/images.js';
import { inspectDat, parseInspectSkeleton, parseInspectRoute, parseInspectUiMenu, parseInspectUiElementGroup, parseInspectDataTable, parseInspectEffectRoutine, parseInspectSpriteSheet, parseInspectParticleMesh, parseInspectParticleGenerator, parseInspectKeyFrame, parseInspectPointList, parseInspectWeightedMesh, parseInspectSkeletonMesh, parseInspectInfo, parseInspectSkeletonAnimation, parseInspectZoneInteractions, parseInspectEnvironment, inspectDmsg, attachDataTableNames } from '../js/dat/inspect.js';
import { parseInspectZoneTags } from '../js/dat/zonetags.js';
import { SkeletonModal } from './SkeletonModal.jsx';
import { RouteModal } from './RouteModal.jsx';
import { UiMenuModal } from './UiMenuModal.jsx';
import { UiElementGroupModal } from './UiElementGroupModal.jsx';
import { DataTableModal } from './DataTableModal.jsx';
import { CliOutputPanel } from './CliOutputPanel.jsx';
import { DatNotesModal } from './DatNotesModal.jsx';
import { datFileKey, getNote, loadNotes } from '../js/notes.js';
import { matchTablePath, parseFileTable } from '../js/dat/ftable.js';
import { classifyDat } from '../js/dat/classify.js';
import {
  sniffGearRace, composerRaceFromFileId, composerRaceFromGearTable,
  RACE_SKELETON_RELS, RACE_SKELETON_LABELS,
} from '../js/dat/modelids.js';
import { soundPath } from '../js/particle/audio.js';
import {
  sniffZoneDat, zoneForFileId, zoneFileIds, buildZoneDatBundle, parseNpcList, npcNameMap,
  parseEventDat, parseDialogDat, dialogSpeakers, dialogConversations, EVENT_CATEGORIES,
} from '../js/dat/zonedat.js';
import { DataViewer } from './DataViewer.jsx';
import { ImageList } from './ImageList.jsx';
import { ImageSetPanel } from './ImageSetPanel.jsx';
import { ImageSpritePanel } from './ImageSpritePanel.jsx';
import { ImageViewer } from './ImageViewer.jsx';
import { WeatherPanel } from './WeatherPanel.jsx';
import { Tooltip } from './Tooltip.jsx';
import { loadZoneNavmesh } from '../js/navmesh.js';
import { launchZoneRel } from '../js/launch.js';
import { normalizeBgId, resolveBgUrl } from './bgs.js';
import {
  npcRow, decodeLook, npcVisible, npcEntryFromLook, npcDisplayPos, npcDisplayRot,
  loadZoneNpcData, loadCharacterData,
} from '../js/npcLook.js';

// Placeholder colour of the Camera Sequencer's lock actor — the camera-path
// orange, so it reads as part of the shot rather than as another cast member.
const LOCK_ACTOR_COLOR = [1.0, 0.70, 0.26];

const DEFAULT_DAT_SUFFIX = 'ROM\\5\\3.DAT';
const DEFAULT_BG = '#303438';
const LAST_DAT_KEY = 'lastDat';
const LAST_VIEW_KEY = 'lastView';
const LAST_IMAGE_KEY = 'lastImage';
// (no lastEffect key: Effects boots to a quiet stage, nothing to restore)
const ANIM_SEL_KEY = 'lastAnimSel';
/** Per-zone camera poses keyed by zone path (lowercase). */
const ZONE_CAM_KEY = 'zoneCameras';

const zoneCamKey = (zone) => String(zone?.path || zone?.id || '').replace(/\//g, '\\').toLowerCase();

function readZoneCamMap() {
  try { return JSON.parse(localStorage.getItem(ZONE_CAM_KEY) || '{}') || {}; }
  catch { return {}; }
}

function writeZoneCamera(key, snap) {
  if (!key || !snap) return;
  try {
    const map = readZoneCamMap();
    map[key] = snap;
    localStorage.setItem(ZONE_CAM_KEY, JSON.stringify(map));
  } catch { /* quota */ }
}

function readZoneCamera(key) {
  if (!key) return null;
  const snap = readZoneCamMap()[key];
  return snap && Array.isArray(snap.target) ? snap : null;
}
const VIEWS = ['files', 'database', 'npc', 'pc', 'creation', 'music', 'sfx', 'zones', 'images', 'effects', 'mixer'];
/** Views that browse individual models, where fly controls are a hindrance. */
/** The mixer view's rail, top to bottom: the Animation panel is the main one. */
const MIXER_RAIL = [
  { id: 'timeline', icon: 'timeline', label: 'Ability Mixer' },
  { id: 'library', icon: 'folder_open', label: 'Mixes' },
  { id: 'generator', icon: 'bubble_chart', label: 'Generator' },
  { id: 'actors', icon: 'groups', label: 'Actors' },
  { id: 'slots', icon: 'view_list', label: 'Weapon-skill slots' },
];
const ORBIT_VIEWS = new Set(['files', 'npc', 'pc', 'creation']);
/** Publish choices for a mix (the Timeline's Manage panel); see setMixerPublishCfg. */
const PUBLISH_CFG_DEFAULT = {
  kind: 'auto', animation: '', from: '', subdir: 20, force: false, pivot: false,
  // The local server switches and their fields (xi dats build --apply-db / --menu-record /
  // --lua-stub, --clone-from, --menu-name, --server-id), and a one-off confirmation of a
  // row this mix did not make (--db-row), cleared once a build has bound that row.
  db: false, menu: false, lua: false, cloneFrom: '', menuName: '', serverId: '', dbRow: null,
};
const MIXER_FILE_DIR_KEY = 'mixerFileDir';   // localStorage: the folder the last mix was exported to or imported from
const publishCfgKey = (name) => `mixerPublish:${name}`;   // localStorage, one per mix name
const loadPublishCfg = (name) => {
  try { return { ...PUBLISH_CFG_DEFAULT, ...JSON.parse(localStorage.getItem(publishCfgKey(name)) || '{}') }; } catch { return { ...PUBLISH_CFG_DEFAULT }; }
};
/**
 * Start a mix name's publish settings afresh, with a publish kind when it has one.
 * The kind lives outside the recipe file, so it is set here for a mix that arrives
 * with one: an import (its target.kind), or a rename or duplicate (the kind the
 * mix had — not its slot number, which stays with the name that published it).
 * Every caller names a mix new to that name, so nothing a deleted or renamed mix
 * left under it (a slot, force, the server switches and Clone from) carries over.
 */
const storePublishKind = (name, kind) => {
  const cfg = { ...PUBLISH_CFG_DEFAULT, ...(['ja', 'spell', 'ws'].includes(kind) ? { kind } : {}) };
  try { localStorage.setItem(publishCfgKey(name), JSON.stringify(cfg)); } catch { /* quota */ }
};
// Seconds of real time one in-game day takes when the day/night cycle is
// playing. 60 is what the button did before it was configurable.
const DAY_LENGTH_DEFAULT = 60;
const DAY_LENGTH_MIN = 5;
const DAY_LENGTH_MAX = 1800;
function clampDayLength(v) {
  // Number(null) and Number('') are 0, not NaN — an unset value has to be
  // caught before the clamp or it lands on the minimum instead of the default.
  if (v == null || v === '') return DAY_LENGTH_DEFAULT;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return DAY_LENGTH_DEFAULT;
  return Math.min(DAY_LENGTH_MAX, Math.max(DAY_LENGTH_MIN, n));
}
// Milliseconds a weather change takes to cross-fade — sky, fog, lighting and
// the two weathers' particles and ambient bed. 3330 is xim's 3.33s.
const WEATHER_FADE_MS_DEFAULT = 3330;
const WEATHER_FADE_MS_MIN = 0;      // 0 = snap, no cross-fade
const WEATHER_FADE_MS_MAX = 60000;
function clampWeatherFadeMs(v) {
  if (v == null || v === '') return WEATHER_FADE_MS_DEFAULT;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return WEATHER_FADE_MS_DEFAULT;
  return Math.min(WEATHER_FADE_MS_MAX, Math.max(WEATHER_FADE_MS_MIN, n));
}
// Views whose actor can carry particle VFX alongside its mesh, and so get the
// Both / Mesh / VFX control and the effect volume slider.
const FX_VIEWS = new Set(['pc', 'npc']);

/**
 * Parsed-DAT cache for the model loader, keyed by the candidate list a part
 * resolves through (game / HD / pivot, so a settings change is a new key).
 * A character is ~22 files and a gear swap changes at most 8 of them; without
 * this every swap re-read and re-parsed the skeleton, face and a dozen motion
 * packs too (56 reads, ~10 s). Parsed models are never mutated downstream —
 * mergeModels builds a fresh model over shared parts and the renderer keeps
 * its GL handles in its own maps — so sharing them is safe. Bounded LRU.
 */
const DAT_PARSE_CACHE = new Map();
const DAT_PARSE_CACHE_MAX = 64;
function datCacheGet(key) {
  const hit = DAT_PARSE_CACHE.get(key);
  if (!hit) return null;
  DAT_PARSE_CACHE.delete(key);
  DAT_PARSE_CACHE.set(key, hit);   // most recent last
  return hit;
}
function datCachePut(key, value) {
  DAT_PARSE_CACHE.set(key, value);
  while (DAT_PARSE_CACHE.size > DAT_PARSE_CACHE_MAX) DAT_PARSE_CACHE.delete(DAT_PARSE_CACHE.keys().next().value);
}
export function clearDatParseCache() { DAT_PARSE_CACHE.clear(); }
/** Views with a Details panel — model/zone stats, or an effect's sprite images. */
const DETAIL_VIEWS = new Set([...ORBIT_VIEWS, 'effects', 'zones']);
// Zone list keeps a loaded zone when staying on Zones. Other view changes tear down.
const ZONE_VIEWS = new Set(['zones']);
// The only views that own the audio player. A zone's BGM plays through the same
// player, so leaving Zones has to stop it too — hence "was it an audio view",
// not just "is it one now".
const AUDIO_VIEWS = new Set(['music', 'sfx']);
// Views that put their own content on screen as soon as they open. Restoring
// one of these at startup must not also load the last/default DAT.
const SELF_LOADING_VIEWS = new Set(['pc', 'creation', 'images', 'music', 'sfx', 'effects', 'database']);

/** DAT paths of the composer parts whose slot keys are isolated. */
function pcIsolationPaths(keys, parts) {
  const paths = [];
  for (const p of parts) {
    if (!keys.has(p.key)) continue;
    for (const path of p.paths ?? []) paths.push(path);
  }
  return paths;
}

/**
 * The character composition File > Export's "Full Pose" hands to `xi gear pose`:
 * every worn DAT, plus which one is in each hand.
 *
 * The hand slots are split out because xi has to re-parent them onto the hand joints
 * the way the client draws a weapon — listed as plain gear they would export at their
 * bind pose, which for a weapon is on the floor at the skeleton root. Everything else
 * goes in one list so the occlusion pass can see the whole set at once: a helm only
 * knows to drop the hair if the hair is in the same run.
 *
 * `motion` is the anim-only DATs, and they matter more than they look: FFXI splits a
 * clip by body region across them, so `idl0` in the race DAT is the LOWER body and
 * `idl1` in the companion pack is the upper. Export without them and every upper-body
 * joint stays at bind — which is how a shield ends up at the character's feet instead
 * of on the back.
 *
 * Null for anything that isn't a composed character — a single DAT has nothing to
 * assemble, so the tab stays hidden.
 */
function buildPoseComposition({ parts, weaponSlots, rodPaths, animOnlyPaths, rangedInUse, name }) {
  if (!parts?.length) return null;
  const key = (p) => String(p).toLowerCase();
  // A fishing rod is a separate rigged prop with its own skeleton, grafted onto the
  // actor rather than rigged to it — xi gear pose puts everything on one skeleton, so
  // it has nowhere to put the rod's own joints.
  const rods = new Set((rodPaths ?? []).map(key));
  const weaponKeys = new Set(['main', 'sub', 'range']);
  const gear = [];
  for (const p of parts) {
    if (weaponKeys.has(p.key)) continue;
    for (const path of p.paths ?? []) {
      if (!rods.has(key(path))) gear.push(path);
    }
  }
  if (!gear.length) return null;
  const hand = (k) => (weaponSlots?.[k] ?? []).filter((p) => !rods.has(key(p)));
  const worn = new Set(gear.map(key));
  return {
    stem: name || 'character',
    gear: [...new Set(gear)],
    main: hand('main'),
    sub: hand('sub'),
    ranged: hand('range'),
    // A weapon-skill / ranged action holds the bow; otherwise the game scales it to
    // zero, and so does the export.
    drawRanged: !!rangedInUse,
    motion: [...new Set((animOnlyPaths ?? []).filter((p) => !worn.has(key(p))))],
  };
}
// A schedule sequence lays segments on a timeline; a joint whose segment hasn't
// started yet would show bind pose (T-pose flash each loop). Underlay a looping
// idle so those joints rest naturally — battle idle for weapon actions if it's
// loaded, otherwise plain idle (falling back to std).
// Clips that are "at rest" (idl/std and the locomotion set) come from pose.js,
// which uses the same rule to decide whether the weapons are drawn. The battle
// stance must never underlay one of these.

function pickBaseIdle(model, { skipId = null } = {}) {
  const grouped = groupAnimations(model.animations);
  for (const id of ['btl', 'idl', 'std']) {
    if (skipId && id === skipId) continue;
    const g = grouped.find((x) => x.id === id);
    if (g && g.clip.jointTracks.size > 0) return g.clip;
  }
  return null;
}

/**
 * Battle packs only ship btl0+btl1 (legs/torso). Waist lives on race idl2.
 * Graft any idle joints the stance is missing so battle / weapon clips don't
 * leave skirts in bind pose — and so btl-as-underlay for attacks carries waist.
 */
function graftIdleWaist(grouped) {
  const idl = grouped.find((g) => g.id === 'idl')?.clip;
  if (!idl?.jointTracks?.size) return grouped;
  for (const g of grouped) {
    if (g.id === 'idl' || g.id === 'std' || !g.clip?.jointTracks) continue;
    // Partial body-region clips (btl0/btl1, at00/at01, …) — never a lone full track.
    const parts = g.clip.parts ?? [g.clip.id];
    const slotted = parts.filter((p) => /[0-2]$/.test(String(p)));
    if (slotted.length === 0) continue;
    const hasSlot2 = slotted.some((p) => String(p).endsWith('2'));
    if (hasSlot2) continue;
    let grafted = 0;
    const jt = new Map(g.clip.jointTracks);
    for (const [j, t] of idl.jointTracks) {
      if (!jt.has(j)) { jt.set(j, t); grafted += 1; }
    }
    if (grafted) g.clip = { ...g.clip, jointTracks: jt };
  }
  return grouped;
}

/**
 * Merge the waist packs (body-region slot 2) the client pairs with a look into
 * `parsed`, next to the DATs already read. Three families, one rule:
 *
 *   race skirt     base +3 / +4               idl2, wlk2, run2, …
 *   battle skirt   MotionB + n / + 2·n        btl2, at02, at12, at22, …
 *   weapon skill   body + slots / + 2·slots   wsg2 (the FFXiMain WS banks)
 *
 * The first block of each keys six waist joints and pins 5 / 21 / 23 / 25 to
 * bind; the second keys all ten. Which applies is the equipped body's
 * `waistVariant` (info byte 9, AltanaView BODYinfo): 2 → second block. A
 * long-skirted body (Seer's Tunic) is skinned to exactly the joints the first
 * block pins, so pairing it with that block froze half the skirt while the
 * legs moved — and the viewer always took the first block.
 *
 * The weapon-skill companion is the piece that was never loaded at all: a
 * skill's DAT ships wsg0 + wsg1 only, so `wsg?` never touched the waist and
 * the battle-stance underlay played its idle sway through the swing (Tachi:
 * Gekko's skirt standing in the stance while the legs lunged). The client
 * resolves it by file id, which is what the merged FTABLE map is for; with no
 * map (`tables` null) the lookup is skipped.
 *
 * `parse1(rel, true)` reads game/pivot only — motion packs never come from HD.
 */
async function mergeWaistPacks({
  parsed, parse1, settings, weaponSlots, battleTable, skirtByType, raceId, parts, focusPaths, tables,
}) {
  const key = (p) => pathKey(p, settings);
  const has = (p) => parsed.some((e) => key(e.path) === key(p));
  const loadAnimDat = async (relPath, label) => {
    if (!relPath || has(relPath)) return;
    try { parsed.push(await parse1(relPath, true)); }
    catch (err) { console.warn(`${label} ${relPath}:`, err); }
  };
  const partPaths = (k) => parts?.find((p) => p.key === k)?.paths ?? [];
  const bodyKeys = new Set(partPaths('body').map(key));
  const body = parsed.find((e) => bodyKeys.has(key(e.path)))?.model;
  const variant = body?.info?.waistVariant ?? 0;

  // Race skirt: the composer lists the +3 pack (motionExtra). Swap it for +4
  // in place so the merge order — and with it the skeleton source — holds.
  const raceBase = partPaths('race')[0];
  if (variant === 2 && raceBase) {
    const rel = relFromAbs(raceBase, settings);
    const [, first] = baseMotionCompanions(rel);
    const [, second] = baseMotionCompanions(rel, 2);
    const at = parsed.findIndex((e) => key(e.path) === key(first));
    if (at >= 0 && !has(second)) {
      try { parsed[at] = await parse1(second, true); }
      catch (err) { console.warn(`race skirt ${second}:`, err); }
    }
  }

  // The right battle idle depends on the equipped weapon's animation type,
  // only known after parsing it — resolve + merge that battle DAT now so the
  // weapon rests in its own stance (e.g. a greatsword held two-handed), not
  // the hand-to-hand fists idle. Non-focus, so it never enters the lists.
  // Waist btl2 lives in a parallel skirt pack (old viewer MotionB+num+idx /
  // xim getSkirtBattleAnimationResource) — without it mid-body freezes.
  if (battleTable && weaponSlots?.main?.length) {
    const mainSet = new Set(weaponSlots.main.map(key));
    const weapon = parsed.find((e) => mainSet.has(key(e.path)))?.model;
    const type = weapon?.info?.weaponAnimationType;
    const rel = type != null ? battleTable[type] : null;
    if (rel) {
      await loadAnimDat(rel, 'battle idle');
      // A baked skirtByType (`xi mv update`) is the first block, so it only
      // stands for the first variant; otherwise MotionB + k·num.
      let skirt = (variant !== 2 && skirtByType && type != null) ? skirtByType[type] : null;
      if (!skirt) {
        const races = ['HumeM', 'HumeF', 'ElvaanM', 'ElvaanF', 'Tarutaru', 'TaruM', 'Mithra', 'Galka'];
        if (raceId) races.unshift(raceId);
        for (const rid of races) {
          skirt = battleSkirtPath(rel, rid, variant);
          if (skirt) break;
        }
      }
      await loadAnimDat(skirt, 'battle skirt');
    }
  }

  // Weapon-skill waist companion for the action's own schedule DATs.
  if (tables) {
    for (const p of focusPaths ?? []) {
      const ws = weaponSkillWaistPaths(relFromAbs(p, settings), tables);
      if (!ws) continue;
      await loadAnimDat(variant === 2 ? (ws.b ?? ws.a) : (ws.a ?? ws.b), 'weapon-skill waist');
    }
  }
  return variant;
}

/**
 * Attach a base underlay for undriven joints (schedule gaps / plain clips).
 * Prefer battle stance when present, else idle — after graftIdleWaist, btl
 * already carries waist tracks from idl.
 *
 * A RESTING clip never takes the battle stance as its underlay. `btl` is a
 * weapon-grip pose: it drives hand joints that `idl` leaves alone (right hand
 * 66/68/71 on Hume Male), so underlaying it put battle fingers on a relaxed
 * body — the hand came out splayed and stretched the moment a weapon was
 * equipped, because equipping one is what loads the battle pack. It only ever
 * showed on weapons whose grip pose differs from the empty hand.
 */
function withBaseIdle(model, clip, { atRest = false } = {}) {
  if (!clip || !model) return clip ?? null;
  const isBtl = clip.id === 'btl'
    || (Array.isArray(clip.parts) && clip.parts.length > 0 && clip.parts.every((p) => String(p).startsWith('btl')));
  const isResting = isRestingClip(clip);
  // `atRest`: the character is not engaged (a job-ability or spell mix), so the clip
  // comes back to the plain idle even with a battle pack loaded.
  const base = pickBaseIdle(model, { skipId: (isBtl || isResting || atRest) ? 'btl' : null });
  if (!base || base === clip || base.id === clip.id) return clip;
  if (clip.baseClip === base) return clip;
  return { ...clip, baseClip: base };
}

/**
 * Base Anim: a resting clip that always plays, with the selection laid over it
 * as a montage — blend in, play through, blend back, rest again. The same shape
 * as an Unreal montage over a state machine's default state.
 *
 * Built on the schedule machinery rather than a second system: a schedule clip
 * is already "segments over a baseClip, blending back out", which is exactly
 * this. `transIn` (see pose.js) is the piece that was missing.
 */
const BASE_ANIM_BLEND = 6;   // frames of cross-fade at each end

/** Resting clip for a Base Anim mode. Falls back down the list if it's absent. */
function pickBaseAnim(model, mode) {
  if (!model || !mode || mode === 'none') return null;
  const grouped = groupAnimations(model.animations);
  for (const id of (mode === 'btl' ? ['btl', 'idl', 'std'] : ['idl', 'std'])) {
    const g = grouped.find((x) => x.id === id);
    if (g && g.clip.jointTracks.size > 0) return g.clip;
  }
  return null;
}

/**
 * Lay `clip` over the resting clip as a montage. Returns `clip` unchanged when
 * Base Anim is off, when the model has no resting clip, or when the selection
 * IS the resting clip (which just loops on its own).
 */
function asMontage(model, clip, mode) {
  const base = pickBaseAnim(model, mode);
  // Compare ids as well as identity: the selection arrives wrapped by
  // withBaseIdle, so picking the resting clip itself is not the same object.
  if (!clip || !base) return clip;
  if (clip === base || clip.baseClip === base || clip.id === base.id) return clip;
  const blend = BASE_ANIM_BLEND;
  // A tail of one base cycle, so a looping preview reads as
  // "rest, do the thing, rest, do the thing" rather than back-to-back takes.
  const tail = base.lengthInFrames || 30;

  if (clip.segments) {
    // A schedule sequences its own commands, and their per-segment transOut is
    // tuned to hand joints between them. Only the command that finishes last
    // hands back to the base — the rest hold, so the routine reads as one
    // action instead of sagging toward the resting pose between commands.
    // A command's play lasts its window when it has one (pose.js `loopFrames`).
    const segEnd = (seg) => seg.delay + (seg.loopFrames > 0 ? seg.loopFrames : seg.clip.lengthInFrames);
    let lastEnd = -Infinity;
    for (const seg of clip.segments) {
      lastEnd = Math.max(lastEnd, segEnd(seg));
    }
    const segments = clip.segments.map((seg) => ({
      ...seg,
      transOut: segEnd(seg) >= lastEnd ? blend : 0,
    }));
    return {
      ...clip,
      segments,
      baseClip: base,
      lengthInFrames: lastEnd + blend + tail,
    };
  }

  return {
    id: clip.id,
    parts: clip.parts ?? [clip.id],
    // delay 0 with transIn: the first frames ARE the base, eased across into
    // the clip, so nothing snaps at the hand-off.
    segments: [{ clip, delay: 0, transIn: blend, transOut: blend }],
    jointTracks: clip.jointTracks,
    baseClip: base,
    lengthInFrames: clip.lengthInFrames + blend + tail,
    numFrames: clip.numFrames,
    keyFrameDuration: clip.keyFrameDuration ?? 1,
    fps: clip.fps,
  };
}

function scheduleClip(model, sched) {
  const clip = resolveScheduleClip(model, sched);
  return withBaseIdle(model, clip);
}

/**
 * Yield so the loading overlay can paint before a long synchronous step.
 *
 * requestAnimationFrame alone deadlocks when the page isn't compositing — a
 * backgrounded tab, or a hidden panel — leaving the load stuck on whatever step
 * it had just announced. The timer is the escape hatch: whichever fires first
 * wins, so a visible page still yields on the frame boundary.
 */
const yieldToPaint = () => new Promise((resolve) => {
  let done = false;
  const finish = () => { if (!done) { done = true; resolve(); } };
  requestAnimationFrame(finish);
  setTimeout(finish, 100);
});

const loadSettings = (gamePath) => {
  const hdPath = localStorage.getItem('hdPath') || '';
  const pivotPath = localStorage.getItem('pivotPath') || '';
  const navmeshPath = localStorage.getItem('navmeshPath') || '';
  return {
    gamePath,
    hdPath,
    hdEnabled: !!hdPath && localStorage.getItem('hdEnabled') === '1',
    pivotPath,
    pivotEnabled: !!pivotPath && localStorage.getItem('pivotEnabled') === '1',
    navmeshPath,
    bgColor: localStorage.getItem('bgColor') || DEFAULT_BG,
    autoPlay: localStorage.getItem('autoPlay') === '1',
    autoWasdZones: localStorage.getItem('autoWasdZones') !== '0',
    autoWeatherZones: localStorage.getItem('autoWeatherZones') !== '0',
    autoFocusZoneObject: localStorage.getItem('autoFocusZoneObject') !== '0',
    closeDatNotesOnSave: localStorage.getItem('closeDatNotesOnSave') === '1',
    listsLocalOnly: localStorage.getItem('listsLocalOnly') === '1',
    dayLength: clampDayLength(localStorage.getItem('dayLength')),
    weatherFadeMs: clampWeatherFadeMs(localStorage.getItem('weatherFadeMs')),
    uiScale: clampUiScale(localStorage.getItem('uiScale')),
    reframeOnSelect: localStorage.getItem('reframeOnSelect') === '1',
    showXiConsole: localStorage.getItem('showXiConsole') !== '0',
    autoCloseXiConsole: localStorage.getItem('autoCloseXiConsole') === '1',
    xiPath: localStorage.getItem('xiPath') || '',
    blenderPath: localStorage.getItem('blenderPath') || '',
    animBands: loadAnimBands(),
    showGrid: localStorage.getItem('showGrid') === '1',
    showAxes: localStorage.getItem('showAxes') === '1',
  };
};


// Particle-DAT parsers/tree, shared by zone effects and standalone spell/ability
// DATs so both resolve links (meshes, keyframes, sprites) the same way. Effect
// DATs are static resources (zoneResource false — no x2 vertex-colour scale).
function particleParsers(zoneResource, warnings) {
  return makeParsers(
    { [SEC.EFFECT]: (b, d, s, e) => parseParticleGenerator(b, d, s, e, (m) => warnings.push(m)) },
    zoneResource,
  );
}
/**
 * DAT texture names are a 16-byte field holding an 8-byte group plus an 8-byte
 * name ("lvup    lvu1"); the trailing token is the texture's own id. Display
 * only — the raw name stays the lookup key.
 */
/**
 * Cross-fade between cast stages, and from the release back to idle, in 30fps
 * clip frames. SkeletonPose.evaluate consumes it as a segment's `transOut`.
 */
const CAST_BLEND_FRAMES = 9;   // 0.3s

/**
 * Where a mix restarts, in routine ticks (60/s).
 *
 * A recipe's `total` — the routine's own end, which compose writes to the
 * header and the timeline's loop marker edits — wins. Otherwise the last
 * thing that plays: the last generator's emit end, every motion cue's END
 * (its clip length; clips are 30fps, so doubled), the last sound plus a
 * little; then a short rest. It used to take each cue's START, so a second
 * motion added later restarted the mix before it had played.
 */
/**
 * The Ability Mixer lane of a link to `ref` (effect.js sharedLinkLane), judged
 * against the shared effects DAT as ensureGlobalEffects loaded it. Memoised per
 * call site: a pick or a preview asks about the same few links repeatedly.
 */
function linkLaneIn(globals) {
  const isAudioGen = (id) => globals?.root?.getChildRecursive?.(id, SEC.EFFECT)?.def?.particleConfiguration?.linkedDataType === LinkedDataType.Audio;
  const memo = new Map();
  return (ref) => {
    if (!memo.has(ref)) memo.set(ref, sharedLinkLane(ref, globals?.routines ?? null, isAudioGen));
    return memo.get(ref);
  };
}

function mixLoopAt({ total, windup, span, animCues, sounds }) {
  if (Number.isFinite(total) && total > 0) return Math.round(total);
  // The idle hand-back after a cast is not a motion of the mix's own.
  const cueEnd = (c) => c.delay + (c.handBack ? 0 : 2 * (c.clip?.lengthInFrames ?? 0));
  return windup + Math.max(span, ...animCues.map(cueEnd), ...sounds.map((sn) => sn.delay + 30)) + 30;
}

/**
 * How long each of a character's own routines runs (effect.js routineTicks), for the
 * hold a blocking `3C` link to one puts on the routine it is in: a race's `shbk` is one
 * tick, then it waits out ROM/0/0.DAT's `wash` (60). A name the character does not
 * have holds nothing — the game logs it and goes on. Null without a character; before
 * the shared DAT is read, null for a routine the character has, which waits on it.
 */
function actorScheduleTicks(actor, globalById = null) {
  const scheds = actor && actor.kind !== 'zone' && Array.isArray(actor.schedules) ? actor.schedules : null;
  if (!scheds) return null;
  const byId = new Map(scheds.map((s) => [s.id, s]));
  if (!globalById?.size) return (id) => (byId.has(id) ? null : 0);
  // A race routine's own links look where the game looks: 0x3B in its DAT and then the
  // shared one, 0x3C on the caster.
  const find = (id, op) => (op === 0x3c ? (byId.get(id) ?? null) : (byId.get(id) ?? globalById?.get(id) ?? null));
  const memo = new Map();
  return (id) => {
    if (!byId.has(id)) return 0;
    if (!memo.has(id)) memo.set(id, routineTicks(byId.get(id), find));
    return memo.get(id);
  };
}

/**
 * Effects view > Show Character Animation: the caster clips scheduled by a
 * routine's 0x05 commands (and its `ca*`/`sh*` actor calls), resolved against
 * THIS character's clips. A ref that doesn't resolve is dropped, which is how the
 * weapon-skill (`wz*`) refs degrade when the motion pack holding them isn't
 * loaded. The routine's delays already hold everything after a blocking link for
 * as long as the routine it runs (flattenRoutine; the mixer's holdPlan), a cast
 * release's `3C sh··` included, so a cast plays on its link's tick and the rest
 * follows it as timed. `windup` is the one shift left to the caller:
 * `visCtx.leadIn` (the Effects view) plays one cycle of the chant before the first
 * cast's release — in game the client chants for the whole cast before the
 * spell's DAT runs, and the mixer, which is that DAT, leaves it out — so
 * everything from that cast's tick (`windupFrom`) moves back by the chant.
 * Module-level so the Schedule combo and the toggle itself can re-bake the cues
 * without reloading the DAT.
 */
function buildCasterCues(actor, routine, visCtx = null) {
  // The effect DAT's own 0x2B clips come first: a composed mix carries the
  // motion it plays (compose copies the clip sections in), so a cue resolves
  // even when the character's loaded Action pack does not hold that clip —
  // an emote picked on a character whose Action is a job ability, say.
  const ownClips = visCtx?.extraClips ?? [];
  const ownIds = new Set(ownClips.map((a) => a.id));
  const animations = ownClips.concat(actor.animations.filter((a) => !ownIds.has(a.id)));
  let animCues = [];
  let windup = 0;
  // `actor.animations` entries ARE clips (id + jointTracks +
  // lengthInFrames) — there is no `.clip` wrapper. That only appears once
  // groupAnimations() buckets them for the Anim dropdown.
  const ids = animations.map((a) => a.id);
  const clipById = new Map(animations.map((a) => [a.id, a]));
  /**
   * A ref like `mb0?` matches SEVERAL clips — `mb00`, `mb01` — and those
   * are body-region layers of one motion, not alternatives. Taking the
   * first played only the half that tracked the legs. groupAnimations
   * merges them into a single layered clip, which is what the Characters
   * view feeds the renderer (see resolveScheduleClip).
   */
  const findClip = (ref) => {
    const parts = matchAnimRef(ref, ids).map((id) => clipById.get(id)).filter(Boolean);
    if (!parts.length) return null;
    return groupAnimations(parts)[0]?.clip ?? null;
  };
  // `idl` and nothing else. `std` is a stand-UP motion, not a stance. The mixer asks
  // for the battle stance under a weapon skill (visCtx.engaged), as actorIdleClip does.
  const idleClip = () => (visCtx?.engaged ? findClip('btl?') : null) ?? findClip('idl?') ?? pickBaseIdle(actor);

  // A call the effect DAT can't satisfy is a schedule on the ACTOR — this is
  // where the cast motions live: `sh··` is the release a spell's DAT opens with
  // (`shbk` black, `shnj` ninjutsu, `shwh` white; retail links it `3C` at frame
  // 0) and `ca··` the chant the client plays while it is cast.
  const schedById = new Map((actor.schedules ?? []).map((sc) => [sc.id, sc]));
  /**
   * The clip commands a cast schedule plays, on its own clock: its own — dat.js
   * folds in the `ss··` routine a release links, `mb1?` then `mb2?` twice for
   * black magic — else those of the `lc··` / `ls··` routine its StartRanged /
   * FinishRanged picks by the ranged weapon (a song, geomancy).
   */
  const castCommands = (sched) => {
    if (!sched) return [];
    if (sched.commands?.length) return sched.commands;
    const ranged = (sched.vis ?? []).find((v) => v.op === 0x76 || v.op === 0x77);
    const via = ranged ? schedById.get(rangedRoutineId(ranged.op === 0x76, ranged.subtype ?? 0, visCtx?.rangeType ?? null)) : null;
    return (via?.commands ?? []).map((c) => ({ ...c, delay: c.delay + ranged.delay }));
  };
  // The chant twin of a cast (`shbk` → `cabk`) and the clip it chants with.
  const chantOf = (scheduleId) => {
    const sched = schedById.get(`ca${scheduleId.slice(2)}`);
    const cmd = castCommands(sched)[0] ?? null;
    return cmd ? { cmd, clip: findClip(cmd.ref) } : null;
  };

  /**
   * A cast as ONE clip with `segments`, not a run of setAnimation calls. That
   * hands the whole thing to SkeletonPose.evaluate, which already cross-fades a
   * finished segment back to `baseClip` over `transOut` frames and rests
   * undriven joints there instead of the bind pose. Firing separate clips could
   * only snap.
   *
   * The segments are what the schedule plays, each in the window the client
   * plays it, a repeat laid as a segment of its own (only a lone clip loops in
   * a segment) and a looping chant cut to the cycles a pick lays; `lead` puts
   * one cycle of the chant before a release. A release the race files leave
   * empty plays its chant twin's clip family, stages 1 and 2 at their own
   * lengths (`mb0?` → `mb1?`, `mb2?`). Segment delays are 30fps clip frames;
   * the routine clock is 60/s, hence the halving.
   */
  const buildCast = (scheduleId, lead = false) => {
    // ONLY the magic-cast schedules. Everything else a routine can call —
    // res0, damg, sway, gurd, pary — is a self-contained motion this does not
    // play; walking a stage digit there invents a sequence that does not
    // exist (`res0` refs `rx0?`: rx0 → rx1 → rx2 is Raise I, II and III).
    if (!/^(ca|sh)/.test(scheduleId)) return null;
    const release = scheduleId.startsWith('sh');
    let cmds = castCommands(schedById.get(scheduleId));
    const chant = release ? chantOf(scheduleId) : null;
    if (!cmds.length && release) {
      const base = chant?.cmd.ref.slice(0, 2);
      // Belt and braces: the cast families all start with `m`.
      if (base?.startsWith('m')) cmds = [`${base}1?`, `${base}2?`].map((ref) => ({ ref, delay: null, duration: 0, maxLoops: 1 }));
    }
    const segments = [];
    let at = 0;   // clip frames: where the segments laid so far end
    const lay = (clip, delay, loopFrames, loops) => {
      const len = loopFrames > 0 ? loopFrames : (clip.lengthInFrames ?? 0);
      for (let i = 0; i < loops; i++) segments.push({ clip, delay: delay + i * len, loopFrames, transOut: CAST_BLEND_FRAMES });
      at = Math.max(at, delay + loops * len);
    };
    let leadFrames = 0;
    if (lead && chant?.clip) {
      lay(chant.clip, 0, chant.cmd.duration > 0 ? Math.max(1, chant.cmd.duration / 2) : 0, 1);
      leadFrames = at;
    }
    for (const c of cmds) {
      const clip = findClip(c.ref);
      if (!clip) continue;
      lay(clip, c.delay == null ? at : leadFrames + c.delay / 2, c.duration > 0 ? Math.max(1, c.duration / 2) : 0, stageLoops({ loops: c.maxLoops }));
    }
    if (segments.length <= (leadFrames ? 1 : 0)) return null;
    // The last one runs its window and then fades out over CAST_BLEND_FRAMES rather than cutting to idle.
    return { segments, leadFrames, endFrame: at + CAST_BLEND_FRAMES, scheduleId };
  };

  // Each cast the routine calls where the game looks for it — on the caster
  // (0x3C, 0x57; a 0x03 or 0x3B never reaches the actor, and a 0x09 plays on the
  // target) — runs on the tick it is called on, and the routine's own 0x05 clips
  // play around it. With `leadIn` the first cast chants first, and everything
  // from its tick waits for the chant.
  const casts = [];
  let windupFrom = 0;
  for (const c of routine.flat.actorCalls ?? []) {
    if (c.op != null && !CASTER_OPS.has(c.op)) continue;
    const cast = buildCast(c.scheduleId, !!visCtx?.leadIn && !casts.length);
    if (!cast) continue;
    if (!casts.length && cast.leadFrames) { windup = cast.leadFrames * 2; windupFrom = Math.max(0, c.delay || 0); }
    casts.push({ cast, at: Math.max(0, c.delay || 0) });
  }
  const later = (d) => (windup && d >= windupFrom ? d + windup : d);
  const idle = idleClip();
  const items = (routine.flat.anims ?? [])
    .map((a) => ({ a, clip: findClip(a.ref), delay: later(a.delay) }))
    .filter((x) => x.clip);
  casts.forEach((x, i) => items.push({ cast: x.cast, delay: i === 0 ? x.at : later(x.at) }));
  items.sort((x, y) => x.delay - y.delay);
  items.forEach((it, i) => {
    const next = items[i + 1];
    if (it.cast) {
      const { cast } = it;
      const jointTracks = new Map();
      for (const s of cast.segments) for (const [j, t] of s.clip.jointTracks) jointTracks.set(j, t);
      // TWO cues, not one. Stretching the cast clip to cover the effect
      // can't work: the renderer loops on lengthInFrames, and an effect
      // outlives its own emission window (particles have their own
      // lifespans), so any length guessed from the routine wrapped early
      // and replayed the wind-up over the still-running spell. Instead the
      // cast runs exactly its own length, then hands over to the idle,
      // which loops cleanly on its own until the effect re-arms and
      // re-fires cue one.
      animCues.push({
        delay: it.delay,
        // The cast schedule's weapon commands (`hwmg`: hands hidden if engaged,
        // ranged hidden), on the cue so playback can apply them (weaponVis).
        vis: visCtx ? collectVis(schedById.get(cast.scheduleId), { schedById, ...visCtx }) : [],
        clip: {
          id: 'cast',
          segments: cast.segments,
          jointTracks,
          lengthInFrames: cast.endFrame,
          numFrames: Math.max(...cast.segments.map((s) => s.clip.numFrames ?? 0)),
          keyFrameDuration: 1,
          // Undriven joints and finished segments settle here, not bind pose.
          baseClip: idle,
          parts: cast.segments.map((s) => s.clip.id),
        },
      });
      // Hand over to the looping idle the frame the cast finishes, unless the
      // next cue takes the character first.
      const end = it.delay + cast.endFrame * 2;
      if (idle && (!next || next.delay > end)) animCues.push({ delay: end, clip: idle, handBack: true });
      return;
    }
    // A 0x05 cue names its clip outright. It is laid over the idle as a
    // one-segment montage so it behaves like the game's scheduler: it plays
    // once, holds its last pose until the next cue takes the joints (Berserk's
    // wind-up waits two seconds for its hold clip), and the last one blends
    // back to the idle over the command's own transOut. A bare clip looped on
    // its own length instead, and the hold never ended.
    const { a, clip } = it;
    // One play lasts the command's `dur`, the window the client time-scales the clip
    // into (ticks, so ÷2 for clip frames; never under a frame, as the client clamps
    // it): Black Magic's Start stretches its 14-frame chant over 33 ticks. A command
    // with no `dur` plays the clip at its own length.
    const loopFrames = a.dur > 0 ? Math.max(1, a.dur / 2) : 0;
    const len = loopFrames || (clip.lengthInFrames ?? 0);
    // `loops` repeats the clip: 1 once (the default), N N times then hold, 0 forever
    // (until the next cue or the mix's loop point) — so a sustained motion, a bard
    // singing, holds instead of playing once. `cycles` 0 is the infinite case; the
    // segment (SkeletonPose.evaluate) loops the clip over `cycles × len`.
    const cycles = (a.loops ?? 1) === 1 ? 1 : (a.loops === 0 ? 0 : a.loops);
    const playLen = cycles === 0 ? len : cycles * len;
    // Scheduler ticks are 60/s, clip frames 30fps.
    const transOut = next ? 0 : Math.round((a.transOut ?? 0) / 2);
    const holdFrames = next ? (next.delay - it.delay) / 2 : playLen + transOut;
    animCues.push({
      delay: it.delay,
      clip: idle ? {
        id: clip.id,
        segments: [{ clip, delay: 0, loopFrames, transOut, loops: cycles }],
        jointTracks: clip.jointTracks,
        // One frame past the hand-over so the renderer never wraps first; an infinite
        // loop wraps on its own length so the repeat is seamless.
        lengthInFrames: cycles === 0 ? Math.max(len, 1) : Math.max(holdFrames, playLen) + 1,
        numFrames: clip.numFrames,
        keyFrameDuration: 1,
        baseClip: idle,
        parts: clip.parts ?? [clip.id],
      } : clip,
    });
    // Hand back to the idle once the clip's cycles finish — unless it loops forever
    // (cycles 0) or another cue takes the character first.
    if (!next && idle && cycles !== 0) animCues.push({ delay: it.delay + 2 * (playLen + transOut), clip: idle });
  });
  return { animCues, windup, windupFrom };
}

const texLabel = (name) => String(name ?? '').trim().split(/\s+/).pop() || String(name ?? '');

function buildParticleTree(buffer, parsers, warnings) {
  const bytes = new Uint8Array(buffer);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return buildDatTree(bytes, dv, parseSections(dv), parsers, (m) => warnings.push(m));
}

/**
 * Merged file-id ↔ DAT-path maps across every FTABLE/VTABLE pair (base +
 * ROM2-10), the way the client resolves them: lowest table wins. Cached in
 * `cacheRef` — reads ~10 table pairs once per session.
 *
 * The per-ROM catch is for expansions that aren't installed, but it cannot tell
 * those apart from "no game path yet" — and callers can run before settings
 * land. So a run that resolved nothing at all is treated as a failure and left
 * uncached, otherwise the empty result sticks for the rest of the session.
 */
async function loadMergedTables(settings, cacheRef) {
  if (cacheRef.current) return cacheRef.current;
  const byFid = new Map();
  const byPath = new Map();
  for (let rom = 1; rom <= 10; rom++) {
    const ftRel = rom === 1 ? 'FTABLE.DAT' : `ROM${rom}\\FTABLE${rom}.DAT`;
    const vtRel = rom === 1 ? 'VTABLE.DAT' : `ROM${rom}\\VTABLE${rom}.DAT`;
    try {
      const [ft, vt] = await Promise.all([
        backend.readPrefer(gameCandidates(ftRel, settings)),
        backend.readPrefer(gameCandidates(vtRel, settings)),
      ]);
      for (const e of parseFileTable(ft.data, vt.data).entries) {
        if (!byFid.has(e.id)) byFid.set(e.id, e.dat);
        const key = e.dat.toUpperCase();
        if (!byPath.has(key)) byPath.set(key, e.id);
      }
    } catch { /* expansion not installed */ }
  }
  // Not even the base FTABLE read: bad/absent game path, not an empty install.
  if (byPath.size === 0) {
    throw new Error('No file tables could be read — check the game path.');
  }
  cacheRef.current = { byFid, byPath };
  return cacheRef.current;
}

/**
 * Build the Data-view doc for a zone script DAT (NPC list / events / dialog).
 * Resolves the zone id from the file id and reads the zone's sibling DATs so
 * the views can cross-reference: NPC names label event actors, event print
 * ops attribute dialog lines to speakers, dialog text annotates opcodes.
 */
async function buildZoneDatDoc(kind, bytes, relPath, settings, tablesRef) {
  const { byFid, byPath } = await loadMergedTables(settings, tablesRef);
  const fid = byPath.get(relPath.replace(/\\/g, '/').toUpperCase()) ?? null;
  const zone = fid != null ? zoneForFileId(fid) : null;
  const zoneId = zone?.zoneId ?? null;

  const readSibling = async (sibKind) => {
    if (zoneId == null) return null;
    const sibFid = zoneFileIds(zoneId)[sibKind];
    const dat = byFid.get(sibFid);
    if (!dat) return null;
    try {
      const { data } = await backend.readPrefer(gameCandidates(dat, settings));
      return new Uint8Array(data);
    } catch { return null; }
  };

  let zoneName = null;
  if (zoneId != null) {
    try {
      const zones = await loadList('zones.json');
      zoneName = zones.find((z) => z.id === zoneId)?.name ?? null;
    } catch { /* baked list unavailable */ }
  }

  const base = { kind, fileSize: bytes.byteLength, zoneId, zoneName, fileId: fid };

  if (kind === 'npclist') {
    let npcs = [];
    try { npcs = parseNpcList(bytes); } catch { npcs = []; }
    // Per-NPC event counts from the zone's event DAT, when it parses.
    const evBytes = await readSibling('events');
    if (evBytes) {
      try {
        const counts = new Map();
        for (const a of parseEventDat(evBytes)) counts.set(a.actorId, a.events.length);
        for (const n of npcs) n.events = counts.get(n.id) ?? 0;
      } catch { /* names still render without counts */ }
    }
    return { ...base, npcs };
  }

  if (kind === 'events') {
    const npcBytes = await readSibling('npclist');
    let names = null;
    try { names = npcBytes ? npcNameMap(parseNpcList(npcBytes)) : null; } catch { names = null; }
    let actors = [];
    try { actors = parseEventDat(bytes, names); } catch { actors = []; }
    const dlgBytes = await readSibling('dialog');
    let dialogTexts = null;
    if (dlgBytes) {
      try { dialogTexts = parseDialogDat(dlgBytes).entries.map((e) => e.text); }
      catch { /* opcode rows just skip the snippet */ }
    }
    const stats = { events: 0, cutscenes: 0, categories: Object.fromEntries(EVENT_CATEGORIES.map((c) => [c, 0])) };
    for (const a of actors) {
      for (const e of a.events) {
        stats.events++;
        if (e.isCutscene) stats.cutscenes++;
        stats.categories[e.category] = (stats.categories[e.category] ?? 0) + 1;
      }
    }
    return { ...base, actors, dialogTexts, stats };
  }

  // dialog
  let entries = [];
  let obfuscated = false;
  try {
    ({ entries, obfuscated } = parseDialogDat(bytes));
  } catch {
    entries = [];
    obfuscated = false;
  }
  let conversations = null;
  const evBytes = await readSibling('events');
  if (evBytes) {
    try {
      const npcBytes = await readSibling('npclist');
      const names = npcBytes ? npcNameMap(parseNpcList(npcBytes)) : null;
      const actors = parseEventDat(evBytes, names);
      const speakers = dialogSpeakers(actors);
      for (const e of entries) e.speakers = [...(speakers.get(e.index) ?? [])];
      conversations = dialogConversations(actors);
    } catch { /* lines render unattributed, flat only */ }
  }
  return { ...base, entries, obfuscated, conversations };
}

export default function App({ launch = null }) {
  // Zone preview launch (`--zone <dat> [--minimal]`, see js/launch.js). Minimal
  // mode drops the whole app chrome — menu bar, asset panel, status bars,
  // object browser — leaving the viewport and the Zone panel (weather, time of
  // day, fog, brightness, audio). The prop never changes for a given run, so
  // everything below can branch on it freely.
  const launchRef = useRef(launch);
  const minimal = !!launch?.zone && !!launch?.minimal;

  const canvasRef = useRef(null);
  const rendererRef = useRef(null);
  // Set by the toolbar Screenshot button; consumed by the render loop right
  // after the next draw (see frame()).
  const screenshotPendingRef = useRef(false);
  // Bumps once per shot; keys the edge-flash overlay so a fresh one animates.
  const [shotFlash, setShotFlash] = useState(0);
  // Last saved screenshot path; the status bar shows it as a link that reveals
  // the file in Explorer for as long as the saved message is still up.
  const [shotSaved, setShotSaved] = useState('');
  const modelRef = useRef(null);
  // Entity (NPC/PC) still on stage after Effects — restore path UI when leaving.
  const lastEntityRef = useRef(null);
  const loadGenRef = useRef(0);       // drop stale async load results
  const overlayGenRef = useRef(0);    // which load gen owns the loading overlay
  const appliedPlayRef = useRef({ kind: null, id: '' }); // last applied anim/schedule (gear-swap resume)
  const settingsRef = useRef(null);
  const animsRef = useRef([]);
  const sourcePathRef = useRef('');
  // The DAT the status bar names, at its real casing — selectedDat is folded to
  // lower case for the tree's matching and isn't safe to hand a case-sensitive
  // filesystem. For composed characters this is the changed slot, not the last
  // DAT merged, so "show in Explorer" lands on what the user is reading.
  const shownPathRef = useRef('');
  const drag = useRef({ btn: -1, x: 0, y: 0 });
  const heldKeys = useRef(new Set());
  const wasdRef = useRef(localStorage.getItem('wasd') === '1');
  const orthoRef = useRef(localStorage.getItem('ortho') === '1');

  const [settings, setSettings] = useState(null);
  const [wasd, setWasdState] = useState(() => localStorage.getItem('wasd') === '1');
  const setWasd = useCallback((on) => {
    const next = !!on;
    wasdRef.current = next;
    setWasdState(next);
    try { localStorage.setItem('wasd', next ? '1' : '0'); } catch { /* quota */ }
    const cam = rendererRef.current?.camera;
    if (cam) cam.setMode(next ? 'fly' : 'orbit');
  }, []);
  // Orthographic projection — a view setting like Wireframe, not part of the
  // per-zone camera pose, so it is remembered globally and re-applied on load.
  const [ortho, setOrthoState] = useState(() => localStorage.getItem('ortho') === '1');
  const setOrtho = useCallback((on) => {
    const next = !!on;
    orthoRef.current = next;
    setOrthoState(next);
    try { localStorage.setItem('ortho', next ? '1' : '0'); } catch { /* quota */ }
    rendererRef.current?.camera?.setOrtho(next);
  }, []);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  // Which tab Settings opens on. Actions that fail for a fixable reason send
  // the user to the tab that fixes it (Export with no xi-tools → 'xitools').
  const [settingsTab, setSettingsTab] = useState('general');
  // What the banner is complaining about, so a fix for one thing doesn't clear
  // the message about another (a good game path must not retire "no xi-tools").
  const settingsErrorKind = useRef('');
  const showSettingsError = useCallback((text, kind = '') => {
    settingsErrorKind.current = text ? kind : '';
    setSettingsError(text);
  }, []);
  // The modal reports that the Game path field resolves; only the banner that
  // was about the game path is stale because of it.
  const onGamePathValid = useCallback(() => {
    if (settingsErrorKind.current !== 'gamepath') return;
    settingsErrorKind.current = '';
    setSettingsError('');
  }, []);
  // xi started from `toolsDir`: retire "xi-tools is not set up", and give Export a folder
  // to run in if it had none, so it works without pressing Save first.
  const onXiReady = useCallback((toolsDir) => {
    if (settingsErrorKind.current === 'xitools') {
      settingsErrorKind.current = '';
      setSettingsError('');
    }
    if (!toolsDir || (settingsRef.current?.xiPath || '').trim()) return;
    try { localStorage.setItem('xiPath', toolsDir); } catch { /* quota */ }
    setSettings((prev) => {
      if (!prev) return prev;
      const next = { ...prev, xiPath: toolsDir };
      settingsRef.current = next;
      return next;
    });
  }, []);
  // Greet first-time users with the About panel (controls + links), then never
  // auto-open it again. Startup decides: a first run with no game path gets the
  // setup wizard instead, which is the greeting on that launch and consumes the
  // 'booted' flag itself. A missing/false flag means this install has never
  // launched before.
  const [helpOpen, setHelpOpen] = useState(false);
  // First-run setup, and the balloon that points at the Assets menu afterwards.
  const [setupOpen, setSetupOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  // Whether the background boot syncs (xi-tools, DAT lists) may run this
  // launch. null until startup decides; false when the wizard is doing the
  // asking, since it installs the same things and two writers of one folder is
  // how xi-tools ends up half-extracted.
  const [bootSync, setBootSync] = useState(null);
  // A newer GitHub release than this build, once the boot check finds one.
  const [update, setUpdate] = useState(null);
  // Background update check. Deliberately its own effect and never awaited by
  // startup: the app finishes booting whether GitHub answers, is slow, or is
  // unreachable. checkForUpdate() swallows every failure and resolves to null,
  // and it already filters out versions the user has dismissed.
  useEffect(() => {
    if (minimal) return undefined;   // a zone-preview window is not the place for it
    // Dev builds always report the version committed in the manifests (1.0.1),
    // because release.yml stamps the real one at build time and never commits
    // it back. So every Start.bat run saw "1.0.8 > 1.0.1" and raised an update
    // banner for a release you already have. File > Check for Updates still
    // works — this only skips the automatic boot nag.
    if (import.meta.env.DEV) return undefined;
    let alive = true;
    checkForUpdate().then((info) => {
      if (alive && info) setUpdate(info);
    });
    return () => { alive = false; };
  }, [minimal]);

  // DAT lists refreshed from xi-tools, once the boot sync finds something.
  const [listsUpdated, setListsUpdated] = useState(null);
  // DAT lists (lists/*.json): the same background shape as the release check,
  // and for the same reason — the window must finish booting whether GitHub
  // answers or not. updateListsOnBoot() swallows every failure and resolves to
  // null, so being offline costs one dropped request and nothing else. Unlike
  // the release check this DOES run in dev: the comparison is by file hash, so
  // a dev build asks exactly what a packaged one asks.
  useEffect(() => {
    if (minimal) return undefined;   // a zone-preview window is not the place for it
    if (!bootSync) return undefined; // undecided, or the wizard is doing it
    // Settings › DAT Lists › "Local lists only": the sync is content-addressed
    // and the published copy always wins, so a list edited in the lists folder
    // to check it before publishing was overwritten one second into every
    // boot. This skips the check; the button on the Settings tab still syncs.
    if (localStorage.getItem('listsLocalOnly') === '1') return undefined;
    let alive = true;
    updateListsOnBoot().then((info) => {
      if (alive && info) setListsUpdated(info);
    });
    return () => { alive = false; };
  }, [minimal, bootSync]);

  // xi-tools: auto-install / update from GitHub (same policy as xi-zone-editor).
  // Does not block the UI; status text only when something actually changed.
  useEffect(() => {
    if (minimal) return undefined;
    if (!bootSync) return undefined; // undecided, or the wizard is doing it
    let alive = true;
    const xiPath = localStorage.getItem('xiPath') || '';
    ensureXiToolsOnBoot({ xiPath }).then((result) => {
      if (!alive || !result) return;
      const st = result.status;
      if (st?.toolsDir && result.changed) {
        try { localStorage.setItem('xiPath', st.toolsDir); } catch { /* quota */ }
        setSettings((prev) => {
          if (!prev) return prev;
          const next = { ...prev, xiPath: st.toolsDir };
          settingsRef.current = next;
          return next;
        });
      } else if (st?.toolsDir && !(localStorage.getItem('xiPath') || '').trim()) {
        try { localStorage.setItem('xiPath', st.toolsDir); } catch { /* quota */ }
        setSettings((prev) => {
          if (!prev) return prev;
          const next = { ...prev, xiPath: st.toolsDir };
          settingsRef.current = next;
          return next;
        });
      }
      if (result.changed && result.message) setStatusText(result.message);
    });
    return () => { alive = false; };
  }, [minimal, bootSync]);
  const [exportSpec, setExportSpec] = useState(null);
  /** Finished File > Export, shown as a banner until it fades or is dismissed. */
  const [exportDone, setExportDone] = useState(null);
  const [batchOpen, setBatchOpen] = useState(false);
  const batchRunningRef = useRef(false);
  const [leftView, setLeftViewState] = useState(() => {
    // A launch zone arrives on the Zones page. Set as the *initial* view, not a
    // switch: switching runs the view-change cleanup, which would unload the
    // zone mid-load. Not persisted either — a preview isn't a page the user
    // navigated to.
    if (launch?.zone) return 'zones';
    const v = localStorage.getItem(LAST_VIEW_KEY);
    return VIEWS.includes(v) ? v : 'files';
  });
  // Mirrored for the startup effect, which runs once and must see the restored
  // view without taking it as a dependency.
  const leftViewRef = useRef(leftView);
  leftViewRef.current = leftView;
  const setLeftView = useCallback((v) => {
    setLeftViewState(v);
    localStorage.setItem(LAST_VIEW_KEY, v);
  }, []);
  // What the DAT Browser last opened (zone/image/…); drives the right-hand
  // panels without leaving Assets > DAT Browser.
  const [browserKind, setBrowserKind] = useState(null);
  // Assets > Database: the picked record table and client language, persisted.
  const [dbTable, setDbTableState] = useState(() => findDbTable(localStorage.getItem('dbTable') || ''));
  const setDbTable = useCallback((t) => {
    setDbTableState(t ? findDbTable(t.key) : null);
    try { localStorage.setItem('dbTable', t?.key || ''); } catch { /* quota */ }
  }, []);
  const [dbLang, setDbLangState] = useState(() => (localStorage.getItem('dbLang') === 'jp' ? 'jp' : 'en'));
  const setDbLang = useCallback((l) => {
    setDbLangState(l);
    try { localStorage.setItem('dbLang', l); } catch { /* quota */ }
  }, []);
  const [dbCounts, setDbCounts] = useState({});
  // Bumped after `xi mv database` finishes so an open table re-reads its JSON.
  const [dbReloadTick, setDbReloadTick] = useState(0);
  const [dbExportTick, setDbExportTick] = useState(0);
  // Settings › DAT Database: update / import the prebuilt tables.
  const [dbManagerDir, setDbManagerDir] = useState('');
  const [dbManagerTick, setDbManagerTick] = useState(0);
  const [dbUpdating, setDbUpdating] = useState(false);
  const [dbXiConnected, setDbXiConnected] = useState(false);
  const dbUpdateRunningRef = useRef(false);
  // Structure owns the viewport when the DAT Browser has nothing rendered, or
  // what it opened is a plain table. Otherwise it's the status-bar overlay.
  const dataOwnsPage = browserKind === 'data' || (leftView === 'files' && !browserKind);
  // FTABLE paths for DAT Browser search (ROM\…\n.DAT).
  const [filePathIndex, setFilePathIndex] = useState(null);
  const fileIndexRef = useRef(null);
  // (path) => 'Zone' | 'Gear' | … for the tree's type badges; null until the
  // baked lists and the FTABLE map have loaded.
  const [datTypeOf, setDatTypeOf] = useState(null);
  // File → Open DAT from a non-browser view: switch to DAT Browser, then open.
  const pendingBrowserFileRef = useRef(null);
  // Browsing single models rather than a zone: fly controls put the camera
  // somewhere arbitrary and WASD swallows typing in the filter boxes, so drop
  // back to orbit on arrival. Zones (including prototype ones opened from the
  // file browser) stay in fly/WASD — same as Assets > Zones.
  useEffect(() => {
    if (browserKind === 'zone') {
      // A stand-alone prop (Mog House furniture) opens through the zone path
      // but is one small object: orbit it like a model.
      if (modelRef.current?.isProp) {
        if (wasdRef.current) setWasd(false);
        return;
      }
      if (settingsRef.current?.autoWasdZones !== false) setWasd(true);
      return;
    }
    if (ORBIT_VIEWS.has(leftView) && wasdRef.current) setWasd(false);
  }, [leftView, browserKind, setWasd]);
  // Left explorer panel (zones/files/…); toolbar toggle, persisted.
  const [explorerOpen, setExplorerOpen] = useState(() => localStorage.getItem('explorer') !== '0');
  const [statusText, setStatusText] = useState('');       // secondary detail/stats

  /**
   * Toolbar Screenshot: encode the freshly drawn canvas as PNG and drop it in
   * `<Pictures>\\xi-model-viewer\\xi-YYYYMMDD-HHMMSS.png` (browser dev, which has
   * no Pictures folder: `<user data>\\screenshots`). Called from the render loop so
   * the backbuffer is still populated.
   */
  const saveScreenshot = useCallback((canvas) => {
    if (!canvas) return;
    const stamp = (() => {
      const d = new Date();
      const p2 = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
    })();
    canvas.toBlob(async (blob) => {
      if (!blob) { setStatusText('Screenshot failed — could not read the viewport.'); return; }
      try {
        const pictures = await backend.picturesDir();
        const base = String(pictures ?? await backend.userDataDir()).replace(/[\\/]+$/, '');
        const path = `${base}\\${pictures ? 'xi-model-viewer' : 'screenshots'}\\xi-${stamp}.png`;
        await backend.writeFile(path, await blob.arrayBuffer());
        setShotSaved(path);
        setStatusText(`Screenshot saved — ${path}`);
      } catch (err) {
        setStatusText(`Screenshot failed — ${err?.message ?? err}`);
      }
    }, 'image/png');
  }, []);
  const [modelPath, setModelPath] = useState('');         // primary path of the loaded model
  const [anims, setAnims] = useState([]);        // grouped: [{ id, clip }]
  const [currentAnim, setCurrentAnim] = useState('');
  // Last picked animation/schedule — restored on launch and kept across gear
  // swaps (the actor reloads, the user's choice shouldn't reset to idle).
  const animSelRef = useRef((() => {
    try { return JSON.parse(localStorage.getItem(ANIM_SEL_KEY) || 'null') ?? {}; } catch { return {}; }
  })());
  const rememberAnimSel = (sel) => {
    animSelRef.current = sel;
    try { localStorage.setItem(ANIM_SEL_KEY, JSON.stringify(sel)); } catch { /* quota */ }
  };
  const [schedules, setSchedules] = useState([]);      // 0x07 routines
  const [currentSchedule, setCurrentSchedule] = useState('');
  const [modelInfo, setModelInfo] = useState(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [skeletonOpen, setSkeletonOpen] = useState(false);
  // Rail flags for the panels that were always on: the Animation panel of the
  // model views and the Weather panel of a zone. Remembered.
  const [animOpen, setAnimOpenState] = useState(() => { try { return localStorage.getItem('railAnimOpen') !== '0'; } catch { return true; } });
  const setAnimOpen = useCallback((v) => { setAnimOpenState(v); try { localStorage.setItem('railAnimOpen', v ? '1' : '0'); } catch { /* quota */ } }, []);
  const [weatherOpen, setWeatherOpenState] = useState(() => { try { return localStorage.getItem('railWeatherOpen') !== '0'; } catch { return true; } });
  const setWeatherOpen = useCallback((v) => { setWeatherOpenState(v); try { localStorage.setItem('railWeatherOpen', v ? '1' : '0'); } catch { /* quota */ } }, []);
  const [selectedJoint, setSelectedJoint] = useState(-1);
  const [texWindows, setTexWindows] = useState([]); // [{ id, tex }] open texture viewers
  const texIdRef = useRef(0);
  const [skelWindows, setSkelWindows] = useState([]); // [{ id, joints, title, cascade }]
  const skelIdRef = useRef(0);
  const [zdefWindows, setZdefWindows] = useState([]); // [{ id, placements, title, cascade }]
  const [zmeshWindows, setZmeshWindows] = useState([]); // [{ id, mesh, textures, title }]
  const zmeshIdRef = useRef(0);
  const zdefIdRef = useRef(0);
  const [routeWindows, setRouteWindows] = useState([]); // [{ id, route, title }]
  const routeIdRef = useRef(0);
  const [uiMenuWindows, setUiMenuWindows] = useState([]); // [{ id, menu, title }]
  const uiMenuIdRef = useRef(0);
  const [cliOutput, setCliOutput] = useState(null); // { title, text } bottom-left console
  const [datNotesOpen, setDatNotesOpen] = useState(false);
  const [datNotesTick, setDatNotesTick] = useState(0); // refresh has-note badge
  // Global stacking: opening or clicking any window — a floating panel, the mixer,
  // the sequencer, or a modal window — pulls it to the highest z, cross-type. The
  // counter is shared with the floating panels (zstack.js), so the two no longer
  // sit on separate scales that kept the panels stuck under the mixer/sequencer.
  const [modalZByKey, setModalZByKey] = useState({}); // key -> zIndex
  const raiseModal = useCallback((key) => {
    if (!key) return;
    const z = nextZ();
    setModalZByKey((prev) => (prev[key] === z ? prev : { ...prev, [key]: z }));
  }, []);
  const modalZ = useCallback(
    (key, fallback) => modalZByKey[key] ?? fallback,
    [modalZByKey],
  );
  const [uiEgWindows, setUiEgWindows] = useState([]); // [{ id, group, title }]
  const uiEgIdRef = useRef(0);
  const [dataTableWindows, setDataTableWindows] = useState([]); // [{ id, table, title }]
  const dataTableIdRef = useRef(0);
  const zonePlacementsRef = useRef(null); // raw 0x1C list from last loadZone
  const dataStructOpenRef = useRef(false); // keep loadZone in sync without TDZ
  // Data Struct ParticleGenerator preview (plays on main canvas).
  const [fxPreview, setFxPreview] = useState(null); // { genId, title, note, error, ownsScene }
  const fxPreviewTokenRef = useRef(0);
  const [selectedFloor, setSelectedFloor] = useState('');
  // Viewport > Floor Repeat: multiplier on the floor texture's tiling. Persisted,
  // and re-applied by the renderer whenever a new floor texture is loaded.
  const [floorTileScale, setFloorTileScaleState] = useState(() => {
    const v = parseFloat(localStorage.getItem('floorTileScale'));
    return Number.isFinite(v) ? Math.min(4, Math.max(0.25, v)) : 1;
  });
  // Viewport > Floor Radius / Fade Radius — disc size and soft-edge width.
  const [floorRadius, setFloorRadiusState] = useState(() => {
    const v = parseFloat(localStorage.getItem('floorRadius'));
    return Number.isFinite(v) ? Math.min(200, Math.max(2, v)) : 42;
  });
  const [floorFadeRadius, setFloorFadeRadiusState] = useState(() => {
    const v = parseFloat(localStorage.getItem('floorFadeRadius'));
    return Number.isFinite(v) ? Math.min(200, Math.max(0, v)) : 30;
  });
  // Viewport > Flat Floor: a plain untextured ground plane, and its colour. Both
  // persisted; the renderer re-applies them on boot and on every model load.
  const [flatFloor, setFlatFloorState] = useState(
    () => localStorage.getItem('flatFloor') === '1',
  );
  const [flatFloorColor, setFlatFloorColorState] = useState(
    () => localStorage.getItem('flatFloorColor') || '#8a8a94',
  );
  // Settings > Reframe camera on Actor Selection. The very first actor of the
  // session is still framed — there is no view to preserve then, and the
  // default camera may not even have the model on screen.
  const hasFramedRef = useRef(false);

  // Base Anim: 'none' | 'idl' | 'btl'. See asMontage.
  const [baseAnim, setBaseAnimState] = useState(
    () => localStorage.getItem('baseAnim') || 'none',
  );
  const baseAnimRef = useRef(baseAnim);
  baseAnimRef.current = baseAnim;
  const [playing, setPlayingState] = useState(false);
  // Stop vs Pause: both leave `playing` false, so the difference is held here.
  const [pcStopped, setPcStopped] = useState(false);
  const [pcLoop, setPcLoopState] = useState(() => localStorage.getItem('pcAnimLoop') !== '0');
  const pcLoopRef = useRef(pcLoop);
  pcLoopRef.current = pcLoop;
  // Animation playback rate, 0.1–2.0 (10%–200%). Mirrored to a ref so the
  // renderer-lifecycle effect can seed a freshly-built renderer without listing
  // it as a dependency (which would rebuild the renderer on every speed change).
  const [playbackSpeed, setPlaybackSpeedState] = useState(() => {
    const v = parseFloat(localStorage.getItem('playbackSpeed'));
    return Number.isFinite(v) && v >= 0.1 && v <= 2 ? v : 1;
  });
  const playbackSpeedRef = useRef(playbackSpeed);
  const setPlaybackSpeed = useCallback((v) => {
    const clamped = Math.min(2, Math.max(0.1, v));
    playbackSpeedRef.current = clamped;
    setPlaybackSpeedState(clamped);
    try { localStorage.setItem('playbackSpeed', String(clamped)); } catch { /* quota */ }
    if (rendererRef.current) {
      rendererRef.current.playbackSpeed = clamped;
      // An action's effect is timed against its animation — the routine is
      // re-fired from the clip's loop point — so slowing the character has to
      // slow its particles by the same factor or the two come apart. Only while
      // a character-paired effect is armed; the Effects view keeps its own
      // Speed control (effectSpeedRef) for a standalone routine.
      if (pcFxReplayRef.current) rendererRef.current.effectSpeed = clamped;
    }
  }, []);
  // Where the render loop pushes the playhead each frame. A ref, not state:
  // at 30 fps a state update would re-render the whole panel — and with it
  // every combo's option list — thirty times a second.
  const animTick = useRef(null);
  const actorAnimTick = useRef(null);   // zone-actor editor's frame scrubber (see ActorEditorModal)
  const [showTex, setShowTex] = useState(true);
  const [showWireframe, setShowWireframe] = useState(false);
  // Origin axis gizmo + world grid — persisted (Settings + View menu).
  const [showAxes, setShowAxes] = useState(() => localStorage.getItem('showAxes') === '1');
  const [showGrid, setShowGrid] = useState(() => localStorage.getItem('showGrid') === '1');
  // View › Toggle NPCs: the server's NPC placements (lists/zone_npcs.json,
  // from CatsEyeXI npc_list) standing on the loaded zone.
  const [showNpcs, setShowNpcs] = useState(() => localStorage.getItem('showZoneNpcs') === '1');
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [showAlpha, setShowAlpha] = useState(true);
  // Zone blend submeshes: LEQUAL depth (on) vs strict LESS (off). Default on.
  const [blendLequal, setBlendLequal] = useState(() => localStorage.getItem('blendLequal') !== '0');
  const [showUnlit, setShowUnlit] = useState(false);
  // Cast shadows from a single sun. Not a retail feature — a viewer toggle.
  const [showShadows, setShowShadows] = useState(() => localStorage.getItem('shadows') === '1');
  // Light trackball widget (status-bar sun icon). Only meaningful while shadows are on.
  const [lightGizmoOpen, setLightGizmoOpen] = useState(
    () => localStorage.getItem('lightGizmo') !== '0',
  );
  // Display-space sun aim from the light gizmo (null = default / zone env).
  const [customSunDir, setCustomSunDir] = useState(() => {
    try {
      const raw = localStorage.getItem('customSunDir');
      if (!raw) return null;
      const v = JSON.parse(raw);
      if (Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n))) return v;
    } catch { /* */ }
    return null;
  });
  // Light gizmo brightness (1 = 100%, up to 2 = 200%).
  const [lightGain, setLightGainState] = useState(() => {
    const v = parseFloat(localStorage.getItem('lightGain'));
    return Number.isFinite(v) ? Math.min(2, Math.max(0.25, v)) : 1;
  });
  const setLightGain = useCallback((g) => {
    const next = Math.min(2, Math.max(0.25, Number(g) || 1));
    setLightGainState(next);
    try { localStorage.setItem('lightGain', String(next)); } catch { /* quota */ }
    rendererRef.current?.setLightGain?.(next);
  }, []);
  // Graphics Settings (toolbar icon): shadow draw distance + render resolution.
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const [sequencerOpen, setSequencerOpen] = useState(false);
  // Slot in the render loop for the Camera Sequencer to set the camera pose in
  // the same frame that pose is drawn; null whenever its panel is closed.
  const camSeqTick = useRef(null);
  const [shadowDistance, setShadowDistance] = useState(() => {
    const v = parseFloat(localStorage.getItem('shadowDistance'));
    return Number.isFinite(v) && v >= 20 && v <= 600 ? v : 90;
  });
  const [fpsCap, setFpsCap] = useState(() => {
    const v = parseInt(localStorage.getItem('fpsCap'), 10);
    return v === 30 || v === 60 || v === 120 ? v : 0;
  });
  const fpsCapRef = useRef(fpsCap);
  fpsCapRef.current = fpsCap;
  const [renderHeight, setRenderHeight] = useState(() => {
    const v = parseInt(localStorage.getItem('renderHeight'), 10);
    // Only known presets — a corrupt/huge value OOMs the canvas (seen 33M×33M).
    const allowed = new Set([0, 720, 900, 1080, 1440, 1800, 2160]);
    return allowed.has(v) ? v : 0;   // 0 = follow the window
  });
  // Mirrors what the renderer actually sized its buffer to, so the Graphics
  // panel can show it. Sampled while the panel is open — resize() is the only
  // writer and it runs per frame.
  const [bufferSize, setBufferSize] = useState(null);
  const [zoneBrightness, setZoneBrightness] = useState(0); // 0 = zone default, 1 = unlit
  const [showCollision, setShowCollision] = useState(false);
  const [showEffects, setShowEffects] = useState(true);
  // Camera readouts for the toolbar. Fly speed is mirrored from the camera each
  // frame; FOV is owned here and pushed down, since nothing else writes it.
  const [flySpeed, setFlySpeed] = useState(0);
  const [fps, setFps] = useState(0);
  const [fov, setFovState] = useState(() => {
    const saved = Number(localStorage.getItem('fovDegrees'));
    return Number.isFinite(saved) && saved >= 20 && saved <= 120 ? saved : 45;
  });
  // Mirrored so the cinematic camera can restore your FOV when it hands back.
  const fovRef = useRef(fov);
  fovRef.current = fov;
  // Graphics › Render Distance — the zone far plane, persisted.
  const [renderDistance, setRenderDistanceState] = useState(() => {
    const saved = Number(localStorage.getItem('renderDistance'));
    return Number.isFinite(saved) && saved >= 250 && saved <= 10000 ? saved : 5000;
  });
  const renderDistanceRef = useRef(renderDistance);
  renderDistanceRef.current = renderDistance;
  // Graphics › Effects Distance — multiplier on DAT-authored VFX cull/fade.
  const [effectDistanceScale, setEffectDistanceScaleState] = useState(() => {
    const saved = Number(localStorage.getItem('effectDistanceScale'));
    return Number.isFinite(saved) && saved >= 1 && saved <= 20 ? saved : 1;
  });
  // Graphics › Enable LOD — draw the detail variant the DAT placed instead of
  // the highest-detail sibling. Off by default: we have no distance switching,
  // and the low variants drop geometry (see zone.js resolveMeshName).
  const [zoneLod, setZoneLodState] = useState(() => localStorage.getItem('zoneLod') === '1');
  const zoneLodRef = useRef(zoneLod);
  zoneLodRef.current = zoneLod;
  // Graphics › Sub-areas — draw each sub-area's own DAT (Ru'Aun's island
  // platforms, town interiors) in place of the stand-ins the base zone carries.
  const [zoneSubAreas, setZoneSubAreasState] = useState(() => localStorage.getItem('zoneSubAreas') !== '0');
  const zoneSubAreasRef = useRef(zoneSubAreas);
  zoneSubAreasRef.current = zoneSubAreas;
  const [showNavmesh, setShowNavmesh] = useState(false);
  // Sky, clouds and weather shells are on unless the user turned them off —
  // a zone without its weather isn't what the zone looks like.
  const [showSkybox, setShowSkyboxState] = useState(() => localStorage.getItem('skybox') !== '0');
  // Persisted skybox preference — kept across zone switches and sessions.
  const setSkybox = useCallback((on) => {
    const next = !!on;
    setShowSkyboxState(next);
    try { localStorage.setItem('skybox', next ? '1' : '0'); } catch { /* quota */ }
    if (rendererRef.current) rendererRef.current.showSkybox = next;
  }, []);
  const [hasCollision, setHasCollision] = useState(false);
  /** Zone particle effects for Objects → VFX tab. */
  const [effectGroups, setEffectGroups] = useState(null);
  const [vfxHiddenTick, setVfxHiddenTick] = useState(0);
  /** Zone positional SFX for Objects → SFX tab. */
  const [soundGroups, setSoundGroups] = useState(null);
  const [sfxListTick, setSfxListTick] = useState(0);
  const [hasNavmesh, setHasNavmesh] = useState(false);
  const [hasSkybox, setHasSkybox] = useState(false);
  const [selectedDat, setSelectedDat] = useState('');
  const [revealTarget, setRevealTarget] = useState('');
  const [objectGroups, setObjectGroups] = useState(null);   // zone object panel data
  const zoneEnvsRef = useRef(null);                         // parsed 0x2F environments (per zone)
  const zoneEnvManagerRef = useRef(null);                   // EnvironmentManager (clock + weather fades)
  const globalEffectsRef = useRef(null);                    // ROM/0/0.DAT shared effects tree

  // Weapon-slot visibility (js/weaponVis.js). `weaponBaseRef` is the static
  // part — the slot DAT paths and the config fallback — set by the view
  // effect; `weaponVisRef` the commands of the motion being played, set by the
  // motion effect or an effect cue; applyWeaponVis evaluates them at a frame
  // and pushes the deny-list when the hidden set changes.
  const weaponBaseRef = useRef(null);
  const weaponVisRef = useRef({ vis: [], end: 0, engaged: false, emote: false });
  const mixerEmoteRefsRef = useRef([]);                     // clip refs of the mix's emote motion lanes
  const mixerPreviewRef = useRef(false);                    // the Mixer's Animation Preview owns the stage
  const weaponVisKeyRef = useRef('');
  const rangedInfoRef = useRef(null);                       // ranged weapon info.rangeType → lc/ls routine
  const applyWeaponVis = useCallback((frame) => {
    const r = rendererRef.current;
    const base = weaponBaseRef.current;
    if (!r?.setHiddenSources || !base) return;
    const st = weaponVisRef.current;
    // Past the motion's own length (a montage tail) the client is back on
    // its idle: hands shown, ranged stowed.
    const past = st.end > 0 && frame >= st.end;
    let hidden;
    if (st.vis.length === 0) {
      // Nothing in the DATs says: characters.json rangedDisplay decides the
      // ranged slot (fishing, the weapon-skill packs), hands stay shown.
      hidden = base.rangedInUse ? new Set() : new Set([SLOT.range]);
    } else {
      // Tags run on 60/s ticks, the clip on 30fps frames.
      hidden = hiddenSlotsAt(past ? [] : st.vis, Math.floor(frame * 2), { engaged: st.engaged }).hidden;
    }
    // An emote puts the hand weapons away while the character is engaged, and brings
    // them back when it ends; at rest they stay where they are, sheathed. No tag says
    // so — the emote routines (em00…) are a bare PlayClip — it is what the game does.
    if (st.emote && st.engaged && !past) { hidden.add(SLOT.main); hidden.add(SLOT.sub); }
    const key = [...hidden].sort().join(',');
    if (key === weaponVisKeyRef.current) return;
    weaponVisKeyRef.current = key;
    const paths = [];
    for (const slot of hidden) paths.push(...(base.slots[slot] ?? []));
    r.setHiddenSources(paths.length ? paths : null);
  }, []);
  // The composer hook's latest value, for callbacks that outlive a render.
  const pcRef = useRef(null);
  /**
   * The client's engaged state, as far as the viewer can tell.
   *
   * In the game it is a state, not a property of a clip: the PS2 client's
   * motion machine reads the attack pack only in its engaged mode and plays
   * emotes only from idle (xiatelnet.cpp; XiAtelBuff.ExtMotionMode), a weapon
   * skill needs an engaged actor, a cast runs in either. So: Base Anim set to
   * Battle, the battle idle itself, or a motion from one of the packs
   * characters.json lists as engaged (`engagedDisplay`, from xi-tools
   * gear_sets.json). Everything else — emotes, abilities, the basic set —
   * plays disengaged, weapons sheathed.
   */
  const engagedFor = useCallback((clip) => {
    // The mixer's stage follows the mix Type: a weapon skill plays from the battle
    // stance, a job ability or spell from idle (actorIdleClip rests it the same way).
    if (leftViewRef.current === 'mixer') return mixKindRef.current === 'ws';
    if (baseAnimRef.current === 'btl') return true;
    const ids = clip ? [clip.id, ...(Array.isArray(clip.parts) ? clip.parts : [])].filter(Boolean).map(String) : [];
    if (ids.length && ids.every((id) => /^btl/i.test(id))) return true;
    const p = pcRef.current;
    return (p?.engagedDisplay?.actionGroups ?? []).includes(p?.actionGroup);
  }, []);
  /** An effect cue takes over the motion: its clip and its schedule's commands. */
  const cueWeaponVis = useCallback((a) => {
    const engaged = engagedFor(a.clip);
    if (rendererRef.current) rendererRef.current.actorEngaged = engaged;
    const ids = a.clip ? [a.clip.id, ...(a.clip.parts ?? [])].filter(Boolean).map(String) : [];
    const emote = leftViewRef.current === 'mixer'
      && mixerEmoteRefsRef.current.some((ref) => matchAnimRef(ref, ids).length > 0);
    weaponVisRef.current = {
      vis: a.vis ?? [],
      end: a.clip?.lengthInFrames ?? 0,
      engaged,
      emote,
    };
    weaponVisKeyRef.current = '';
  }, [engagedFor]);
  const weatherAudioRef = useRef(null);                     // ambient weather bed (0x3D sound pointers)

  // ── Assets > Effects (standalone spell/ability VFX) ────────────────────────
  const [effectEntry, setEffectEntry] = useState(null);     // { name, dir, file, path } | null
  const effectEntryRef = useRef(null);                      // mirror for post-actor-load re-arm
  effectEntryRef.current = effectEntry;
  const [effectRoutines, setEffectRoutines] = useState([]); // 0x07 routines in the effect DAT
  const [effectSchedule, setEffectSchedule] = useState(''); // active routine id (AltanaViewer "Schedule")
  const effectScheduleRef = useRef('');                     // mirror for the Show Character Animation toggle
  effectScheduleRef.current = effectSchedule;
  // 'playing' | 'paused' | 'stopped'. Pause freezes the stage as it is; Stop
  // clears it and rewinds — the old single Play/Stop button only ever paused.
  const [effectTransport, setEffectTransport] = useState('playing');
  const [effectSpeed, setEffectSpeedState] = useState(1);
  const effectRoutinesRef = useRef([]);                     // mirror for stable playback callbacks
  const effectClipsRef = useRef([]);                        // the loaded effect DAT's own 0x2B clips (buildCasterCues)
  const effectSpeedRef = useRef(1);
  // Master: the level over everything the app plays — effects, music, ambient.
  // Each bus multiplies it into its own volume, so the three levels stay as set.
  const [masterVolume, setMasterVolumeState] = useState(() => {
    const v = parseFloat(localStorage.getItem('masterVolume'));
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
  });
  const masterVolumeRef = useRef(masterVolume);
  const [effectVolume, setEffectVolumeState] = useState(() => {
    const v = parseFloat(localStorage.getItem('effectVolume'));
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.6;
  });
  const effectVolumeRef = useRef(effectVolume);
  // Effects loop by default — a spell preview is over in a second or two. The
  // choice sticks, and the ref is what the arming calls read.
  const [effectLoop, setEffectLoopState] = useState(
    () => localStorage.getItem('effectLoop') !== '0',
  );
  const effectLoopRef = useRef(effectLoop);
  // Called from the render loop when a non-looping routine plays itself out —
  // a ref so arming the routine never has to be redone when the callback
  // identity changes.
  const effectFinishedRef = useRef(() => {});
  // Animation panel > Show Character Animation. The effect DAT's 0x05 commands
  // name the caster's clip, so a Ninjutsu effect finds the ninjutsu motion and a
  // nuke finds the cast motion with nothing mapped by hand.
  // Off by default — only play caster clips when the user turns this on.
  const [showCharAnim, setShowCharAnimState] = useState(
    () => localStorage.getItem('showCharAnim') === '1',
  );
  const showCharAnimRef = useRef(showCharAnim);
  // Spawn TargetActor FX at the character AABB centre (default on).
  const [attachFx, setAttachFxState] = useState(
    () => localStorage.getItem('attachFxToChar') !== '0',
  );
  const attachFxRef = useRef(attachFx);
  // Manual offset for TargetActor effect attachment point (display space).
  // Lets the user place weaponskill effects where an enemy would stand.
  const [effectOffset, setEffectOffsetState] = useState(() => {
    try {
      const s = localStorage.getItem('effectOffset');
      if (s) return JSON.parse(s);
    } catch { /* ignore */ }
    return [0, 0, 0];
  });
  const effectOffsetRef = useRef(effectOffset);
  /**
   * PC view: what a weapon skill / ability shows. 'mesh' is the old behaviour
   * (character animation only), 'both' also runs the action DAT's own effect
   * routine on the actor, 'vfx' runs it with the character hidden.
   *
   * The action DAT is already loaded for its motion — a weapon skill like
   * Eagle Eye Shot carries the particle generators, keyframes and sound
   * pointers in the same file, and `loadEffect` plays it on the actor whenever
   * a renderable model is up.
   */
  const [pcFxMode, setPcFxModeState] = useState(
    () => localStorage.getItem('pcFxMode') || 'both',
  );
  const pcFxModeRef = useRef(pcFxMode);
  const pcMeshPathsRef = useRef(null);   // every DAT the current PC mesh came from
  const [actorLoadTick, setActorLoadTick] = useState(0);  // bumped when a model reaches the stage
  // Set with the tick when the load was a gear swap that kept the same clip
  // running mid-cycle. The effect hook then re-arms the action's routine
  // without firing it: the VFX plays at the clip's next loop point (or on
  // Play), not the instant a weapon is changed.
  const actorContinuedRef = useRef(false);
  const pcFxReplayRef = useRef(null);    // re-fires the action's routine on each animation loop
  const effectSfxOnRef = useRef(true);
  const effectTokenRef = useRef(0);                         // drop stale effect-load results
  const zoneMusicRef = useRef(null);                        // zone_music.json (server zone_settings)
  const zoneMusicIdRef = useRef(null);                      // zone id of the loaded zone
  const zoneCamKeyRef = useRef('');
  /** Assets view switch — one F-style reset so the next load doesn't keep a wild camera. */
  const forceCamResetOnViewRef = useRef(false);
  const [zoneTrack, setZoneTrackState] = useState(null);    // resolved BGM for this zone + time
  const zoneTrackRef = useRef(null);
  const setZoneTrack = useCallback((t) => { zoneTrackRef.current = t; setZoneTrackState(t); }, []);
  const [weatherList, setWeatherList] = useState([]);       // weather ids present in the zone
  const [weather, setWeather] = useState('');
  const [timeMinutes, setTimeMinutes] = useState(12 * 60);
  // Time-of-day auto-advance (the play button on the Zone panel's clock row).
  const [todPlaying, setTodPlaying] = useState(false);
  const [plcSelected, setPlcSelected] = useState('');       // 'mesh:…' | 'inst:…'
  const [plcOpen, setPlcOpen] = useState(false);
  // Zone actors (bottom-right › Scenes): NPCs / characters placed on the
  // terrain. Definitions live here; geometry lives in the renderer (addActor).
  const [zoneActors, setZoneActors] = useState([]);
  const zoneActorsRef = useRef([]);
  zoneActorsRef.current = zoneActors;
  // Camera Sequencer › Place Lock Actor: the one placed actor flagged as the
  // point Lock to Actor aims at in a zone. Lives with the actors (not the
  // sequencer draft) so it survives the panel closing and goes with the zone.
  const camLockActorId = zoneActors.find((a) => a.lockTarget)?.id ?? null;
  const [scenesPanelOpen, setScenesPanelOpen] = useState(false);
  // Pointer handlers read this through the ref: endPointerDrag is memoised
  // without the state in its deps, so it captured `false` forever and a click
  // never reached the actor pick.
  const scenesPanelOpenRef = useRef(false);
  scenesPanelOpenRef.current = scenesPanelOpen;
  // Which right-rail panel was last up in a zone ('objects' | 'scenes' |
  // 'none'); a zone that loads later in the session opens the same one. Every
  // launch starts at 'none' — both panels stay down until asked for.
  const rightPanelPrefRef = useRef('none');
  const rememberRightPanel = (v) => { rightPanelPrefRef.current = v; };
  // null | { forId: number|null } — waiting for a click on the terrain.
  const [actorPlacing, setActorPlacing] = useState(null);
  const actorPlacingRef = useRef(null);
  actorPlacingRef.current = actorPlacing;
  const [actorEditId, setActorEditId] = useState(null);
  const actorEditIdRef = useRef(null);
  actorEditIdRef.current = actorEditId;
  // Now that the floating panels share the window stack (see raiseModal / zstack.js),
  // a discretely-opened window has to claim the top on open, or it would appear
  // behind a panel that was clicked earlier. The modal windows already raise on
  // open; these four (the two dialogs, the sequencer, the actor editor) did not.
  useEffect(() => { if (settingsOpen) raiseModal('settings'); }, [settingsOpen, raiseModal]);
  useEffect(() => { if (helpOpen) raiseModal('about'); }, [helpOpen, raiseModal]);
  useEffect(() => { if (sequencerOpen) raiseModal('camseq'); }, [sequencerOpen, raiseModal]);
  useEffect(() => { if (actorEditId != null) raiseModal('actor'); }, [actorEditId, raiseModal]);
  const actorSeqRef = useRef(1);
  const actorLoadGenRef = useRef(new Map());
  // Actors live selection (panel header toggle): click an actor in the
  // viewport to select it and show its gizmo. 1 / 2 / 3 switch the gizmo.
  // On by default and not persisted: closing the panel clears the selection
  // but leaves the toggle as it is for next time the panel opens.
  const [actorPick, setActorPick] = useState(true);
  const actorPickRef = useRef(actorPick);
  actorPickRef.current = actorPick;
  const [actorSelectedId, setActorSelectedId] = useState(null);
  const actorSelectedIdRef = useRef(null);
  actorSelectedIdRef.current = actorSelectedId;
  const [actorGizmoMode, setActorGizmoMode] = useState('move');
  const actorGizmoModeRef = useRef('move');
  actorGizmoModeRef.current = actorGizmoMode;
  const actorGizmoDragRef = useRef(null); // { id, axis, mode, lastX, lastY }
  const lockHoverRef = useRef(false);   // cursor is currently over the lock sphere
  const actorGizmoHoverRef = useRef(null);
  const actorHoverIdRef = useRef(null);      // Actors live selection: hovered actor id
  // Saved scenes (Zone › Scenes): the list, which one the stage came from
  // (so Save updates it instead of adding another), and whether the panel
  // shows the scene list or the open scene's actors.
  const [scenes, setScenes] = useState(() => loadScenes());
  const [currentScene, setCurrentScene] = useState(null);
  const [sceneView, setSceneView] = useState('list');   // 'list' | 'actors'
  // Only the scenes created in the zone on stage — their positions are
  // zone-local, so a scene from elsewhere would not fit anyway.
  const sceneZoneName = modelInfo?.zone ? (modelInfo.zone.name || modelInfo.name || '') : null;
  const sceneZonePath = modelInfo?.zone ? (modelInfo.zone.path || '') : null;
  const zoneScenes = useMemo(
    () => (sceneZoneName == null ? [] : scenesForZone(scenes, { name: sceneZoneName, path: sceneZonePath })),
    [scenes, sceneZoneName, sceneZonePath],
  );
  // Ctrl+C / Ctrl+V: a copy of the selected actor's definition. The key
  // handler is declared before the paste logic, so it goes through refs.
  const actorClipboardRef = useRef(null);
  const copySelectedActorRef = useRef(null);
  const pasteActorRef = useRef(null);
  const [actorsOpen, setActorsOpen] = useState(() => {
    try { return localStorage.getItem('effectActorsOpen') !== '0'; } catch { return true; }
  });
  const setActorsOpenPersist = useCallback((v) => {
    const next = typeof v === 'function' ? v(actorsOpen) : !!v;
    setActorsOpen(next);
    try { localStorage.setItem('effectActorsOpen', next ? '1' : '0'); } catch { /* quota */ }
  }, [actorsOpen]);
  // Click zone viewport → select Objects row (no camera focus) + hover wireframe.
  const [liveSelection, setLiveSelection] = useState(() => {
    try { return localStorage.getItem('liveSelection') === '1'; } catch { return false; }
  });
  const liveSelectionRef = useRef(liveSelection);
  liveSelectionRef.current = liveSelection;
  const plcSelectedRef = useRef('');
  const plcHoverRef = useRef(null); // placement or null
  const gizmoHoverRef = useRef(null); // 'x'|'y'|'z'|null
  const toggleLiveSelection = useCallback(() => {
    const next = !liveSelectionRef.current;
    liveSelectionRef.current = next;
    try { localStorage.setItem('liveSelection', next ? '1' : '0'); } catch { /* quota */ }
    setLiveSelection(next);
    if (!next) {
      // Leaving Live Selection clears hover, selection, and gizmo.
      plcHoverRef.current = null;
      gizmoHoverRef.current = null;
      plcSelectedRef.current = '';
      setPlcSelected('');
      rendererRef.current?.setZonePickHighlight?.(null);
    }
  }, []);

  // Objects Live Selection only makes sense with the Objects panel up.
  useEffect(() => {
    if (!plcOpen && liveSelectionRef.current) toggleLiveSelection();
  }, [plcOpen, toggleLiveSelection]);

  // Doors: whether the loaded zone has any animated doors, and the open/close state.
  const [hasDoors, setHasDoors] = useState(false);
  const [doorsOpen, setDoorsOpen] = useState(false);
  const toggleDoors = useCallback(() => {
    setDoorsOpen((prev) => {
      const next = !prev;
      rendererRef.current?.setDoorsOpen?.(next);
      return next;
    });
  }, []);

  const gizmoDragRef = useRef(null); // { axis, placement, lastX, lastY, startPose }
  // Undo stack of pose snapshots taken *before* each completed gizmo move.
  const plcUndoRef = useRef([]);
  // First-seen pose per placement name (zone load) for "Reset object placement".
  const plcOriginalRef = useRef(new Map());
  // Bumps when poses change so the Objects list can show/hide Reset buttons.
  const [plcMovedTick, setPlcMovedTick] = useState(0);
  const bumpMoved = useCallback(() => setPlcMovedTick((n) => n + 1), []);

  const isPlacementMoved = useCallback((p) => {
    if (!p?.name) return false;
    const orig = plcOriginalRef.current.get(p.name);
    if (!orig) return false;
    return !posesEqual(clonePlacementPose(p), orig);
  }, [plcMovedTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const placementGizmoPos = (p) => {
    if (!p) return null;
    if (p.pos) return p.pos;
    if (p.bounds?.min && p.bounds?.max) {
      return [
        (p.bounds.min[0] + p.bounds.max[0]) * 0.5,
        (p.bounds.min[1] + p.bounds.max[1]) * 0.5,
        (p.bounds.min[2] + p.bounds.max[2]) * 0.5,
      ];
    }
    return null;
  };

  // Union of a group's instance bounds — the box the group gizmo pivots on.
  const combinedBounds = (items) => {
    let min = null;
    let max = null;
    for (const p of items) {
      const b = p.bounds;
      if (!b?.min || !b?.max) continue;
      if (!min) { min = b.min.slice(); max = b.max.slice(); continue; }
      for (let i = 0; i < 3; i++) {
        if (b.min[i] < min[i]) min[i] = b.min[i];
        if (b.max[i] > max[i]) max[i] = b.max[i];
      }
    }
    return min ? { min, max } : null;
  };

  // World-kind instances that make up the selected `mesh:` group.
  const groupInstancesForMesh = (mesh) => {
    const list = modelRef.current?.zonePlacements ?? [];
    return list.filter((p) => p.mesh === mesh && !p.kind && !p.userHidden);
  };

  const syncZonePickHighlight = useCallback(() => {
    const r = rendererRef.current;
    if (!r?.setZonePickHighlight) return;
    const model = modelRef.current;
    if (model?.kind !== 'zone') {
      r.setZonePickHighlight(null);
      return;
    }
    const list = model.zonePlacements ?? [];
    const key = plcSelectedRef.current;
    const gd = gizmoDragRef.current;
    let selected = null;
    let selectedBounds = null;
    let gizmoPos = null;
    if (key.startsWith('inst:')) {
      const name = key.slice(5);
      selected = list.find((p) => p.name === name) ?? null;
      const selOk = selected && !selected.userHidden;
      selectedBounds = selOk ? selected.bounds : null;
      gizmoPos = selOk ? placementGizmoPos(selected) : null;
    } else if (key.startsWith('mesh:')) {
      // Whole group: one box round every instance, gizmo on its centre. A live
      // group drag hasn't moved the meshes yet, so shift box + gizmo by the
      // accumulated offset to preview where they'll land.
      const items = groupInstancesForMesh(key.slice(5));
      const gb = combinedBounds(items);
      if (gb) {
        const o = (gd?.group && gd.offset) ? gd.offset : [0, 0, 0];
        selectedBounds = {
          min: [gb.min[0] + o[0], gb.min[1] + o[1], gb.min[2] + o[2]],
          max: [gb.max[0] + o[0], gb.max[1] + o[1], gb.max[2] + o[2]],
        };
        gizmoPos = [
          (selectedBounds.min[0] + selectedBounds.max[0]) * 0.5,
          (selectedBounds.min[1] + selectedBounds.max[1]) * 0.5,
          (selectedBounds.min[2] + selectedBounds.max[2]) * 0.5,
        ];
      }
    }
    const live = liveSelectionRef.current;
    const hover = live ? plcHoverRef.current : null;
    const activeAxis = gd?.axis ?? null;
    const hoverAxis = gizmoHoverRef.current ?? null;
    r.setZonePickHighlight({
      hover: hover && hover !== selected && !hover.userHidden ? hover.bounds : null,
      selected: selectedBounds,
      gizmo: gizmoPos ? { pos: gizmoPos, activeAxis, hoverAxis } : null,
    });
  }, []);

  const rememberOriginalPose = useCallback((placement) => {
    if (!placement?.name) return;
    if (!plcOriginalRef.current.has(placement.name)) {
      plcOriginalRef.current.set(placement.name, clonePlacementPose(placement));
    }
  }, []);

  const applyPlacementAndRebuild = useCallback((placement, snap) => {
    const model = modelRef.current;
    const r = rendererRef.current;
    if (!model || !r || !placement || !snap) return;
    applyPlacementPose(placement, snap);
    placement.dragHidden = false;
    r.setZoneMoveProxy(null);
    rebuildZoneDraws(model);
    r.reloadZoneBatches(model);
    syncZonePickHighlight();
  }, [syncZonePickHighlight]);

  /** Hide original, show move-proxy, rebuild zone batches. */
  const beginPlacementDrag = useCallback((placement) => {
    const model = modelRef.current;
    const r = rendererRef.current;
    if (!model || !r || !placement) return;
    rememberOriginalPose(placement);
    placement.dragHidden = true;
    rebuildZoneDraws(model);
    r.reloadZoneBatches(model);
    const draws = buildPlacementDraws(model, placement);
    r.setZoneMoveProxy(draws);
  }, [rememberOriginalPose]);

  const updatePlacementDragProxy = useCallback((placement) => {
    const model = modelRef.current;
    const r = rendererRef.current;
    if (!model || !r || !placement) return;
    const draws = buildPlacementDraws(model, placement);
    r.setZoneMoveProxy(draws);
    syncZonePickHighlight();
  }, [syncZonePickHighlight]);

  const endPlacementDrag = useCallback((placement, startPose) => {
    const model = modelRef.current;
    const r = rendererRef.current;
    if (!model || !r) return;
    if (placement) placement.dragHidden = false;
    r.setZoneMoveProxy(null);
    rebuildZoneDraws(model);
    r.reloadZoneBatches(model);
    // Push undo if the object actually moved.
    if (placement && startPose && !posesEqual(startPose, clonePlacementPose(placement))) {
      plcUndoRef.current.push(startPose);
      if (plcUndoRef.current.length > 100) plcUndoRef.current.shift();
      bumpMoved();
    }
    syncZonePickHighlight();
  }, [syncZonePickHighlight, bumpMoved]);

  // Commit a group move: the drag only tracked an offset (the meshes stayed put
  // for speed — a group can be hundreds of instances), so apply it to every
  // instance now and rebuild once. One undo entry restores the whole group.
  const endGroupDrag = useCallback((gd) => {
    const model = modelRef.current;
    const r = rendererRef.current;
    if (!model || !r || !gd?.placements?.length) { syncZonePickHighlight(); return; }
    const o = gd.offset || [0, 0, 0];
    if (Math.abs(o[0]) + Math.abs(o[1]) + Math.abs(o[2]) > 1e-6) {
      for (const p of gd.placements) translatePlacementDisplay(p, o[0], o[1], o[2]);
      rebuildZoneDraws(model);
      r.reloadZoneBatches(model);
      plcUndoRef.current.push({ group: true, name: gd.mesh, poses: gd.startPoses });
      if (plcUndoRef.current.length > 100) plcUndoRef.current.shift();
      bumpMoved();
      setStatusText(`Moved ${gd.mesh} · ${gd.placements.length} object${gd.placements.length === 1 ? '' : 's'}`);
    }
    syncZonePickHighlight();
  }, [syncZonePickHighlight, bumpMoved]);

  const undoPlacementMove = useCallback(() => {
    const snap = plcUndoRef.current.pop();
    if (!snap) {
      setStatusText('Nothing to undo');
      return;
    }
    const model = modelRef.current;
    if (!model) return;
    // Group move: restore every instance's pre-drag pose, then rebuild once.
    if (snap.group) {
      const r = rendererRef.current;
      let n = 0;
      for (const pose of snap.poses || []) {
        const pl = model.zonePlacements?.find((p) => p.name === pose.name);
        if (pl) { applyPlacementPose(pl, pose); n += 1; }
      }
      if (r) {
        r.setZoneMoveProxy(null);
        rebuildZoneDraws(model);
        r.reloadZoneBatches(model);
      }
      syncZonePickHighlight();
      bumpMoved();
      setStatusText(`Undo · ${snap.name} (${n} object${n === 1 ? '' : 's'})`);
      return;
    }
    const placement = model.zonePlacements?.find((p) => p.name === snap.name);
    if (!placement) {
      setStatusText('Undo failed — object gone');
      return;
    }
    applyPlacementAndRebuild(placement, snap);
    bumpMoved();
    setStatusText(`Undo · ${snap.name}`);
  }, [applyPlacementAndRebuild, bumpMoved, syncZonePickHighlight]);
  const undoPlacementMoveRef = useRef(undoPlacementMove);
  undoPlacementMoveRef.current = undoPlacementMove;

  const resetPlacementPose = useCallback((placementOrName) => {
    const model = modelRef.current;
    if (!model) return;
    const name = typeof placementOrName === 'string'
      ? placementOrName
      : placementOrName?.name;
    const placement = model.zonePlacements?.find((p) => p.name === name);
    if (!placement) return;
    const orig = plcOriginalRef.current.get(name);
    if (!orig) {
      setStatusText(`${name} · already at original placement`);
      return;
    }
    const current = clonePlacementPose(placement);
    if (posesEqual(current, orig)) {
      setStatusText(`${name} · already at original placement`);
      return;
    }
    // Undo can restore the pre-reset pose.
    plcUndoRef.current.push(current);
    applyPlacementAndRebuild(placement, orig);
    bumpMoved();
    setStatusText(`Reset · ${name}`);
  }, [applyPlacementAndRebuild, bumpMoved]);

  // Bumps so Objects list eye icons re-render after mutating placement.userHidden.
  const [plcHiddenTick, setPlcHiddenTick] = useState(0);

  const rebuildAfterVisibility = useCallback(() => {
    const model = modelRef.current;
    const r = rendererRef.current;
    if (!model || !r || model.kind !== 'zone') return;
    rebuildZoneDraws(model);
    r.reloadZoneBatches(model);
    syncZonePickHighlight();
    setPlcHiddenTick((n) => n + 1);
  }, [syncZonePickHighlight]);

  /** Toggle one placement's draw visibility (Objects list eye). */
  const togglePlacementVisible = useCallback((placement) => {
    if (!placement) return;
    placement.userHidden = !placement.userHidden;
    // Sky panel rows are particle-only — flag is UI-only.
    if (placement.kind === 'sky') setPlcHiddenTick((n) => n + 1);
    else rebuildAfterVisibility();
    setStatusText(placement.userHidden
      ? `Hidden · ${placement.name}`
      : `Shown · ${placement.name}`);
  }, [rebuildAfterVisibility]);

  /** Toggle all instances in a mesh group. If any visible → hide all; else show all. */
  const togglePlacementGroupVisible = useCallback((group) => {
    const list = group?.instances;
    if (!list?.length) return;
    const anyVisible = list.some((p) => !p.userHidden);
    for (const p of list) p.userHidden = anyVisible;
    if (group.kind === 'sky') setPlcHiddenTick((n) => n + 1);
    else rebuildAfterVisibility();
    const label = group.mesh || 'group';
    setStatusText(anyVisible ? `Hidden · ${label}` : `Shown · ${label}`);
  }, [rebuildAfterVisibility]);

  const refreshEffectGroups = useCallback(() => {
    const sys = rendererRef.current?.particleSystem;
    setEffectGroups(sys?.listEffectGroups?.() ?? []);
    setVfxHiddenTick((n) => n + 1);
  }, []);

  const toggleEffectVisible = useCallback((entry) => {
    const sys = rendererRef.current?.particleSystem;
    if (!sys || !entry?.key) return;
    const next = !(entry.userHidden || entry.hidden);
    sys.setEffectHidden(entry.key, next);
    refreshEffectGroups();
    setStatusText(next ? `Hidden · ${entry.name}` : `Shown · ${entry.name}`);
  }, [refreshEffectGroups]);

  const toggleEffectGroupVisible = useCallback((group) => {
    const sys = rendererRef.current?.particleSystem;
    const list = group?.instances;
    if (!sys || !list?.length) return;
    const anyVisible = list.some((p) => !(p.userHidden || p.hidden));
    sys.setEffectsHidden(list.map((p) => p.key).filter(Boolean), anyVisible);
    refreshEffectGroups();
    setStatusText(anyVisible ? `Hidden · ${group.name}` : `Shown · ${group.name}`);
  }, [refreshEffectGroups]);
  const [loading, setLoading] = useState(null); // { title, detail } | null

  const player = useAudioPlayer();
  // useAudioPlayer returns a fresh object literal every render, so it must never
  // appear in a dependency array — doing so gives every dependent callback a new
  // identity each render and the effects that depend on them loop forever.
  const playerRef = useRef(player);
  playerRef.current = player;

  const beginLoad = useCallback((title, detail = '') => {
    setLoading({ title, detail });
    setStatusText(detail ? `${title} — ${detail}` : title);
  }, []);
  const stepLoad = useCallback((detail) => {
    setLoading((prev) => (prev ? { ...prev, detail } : prev));
    if (detail) setStatusText(detail);
  }, []);
  const endLoad = useCallback(() => setLoading(null), []);

  settingsRef.current = settings;

  // Docked UI (Settings › Options): snap the chrome flush to the app edges.
  useEffect(() => {
    document.body.classList.toggle('docked-ui', !!settings?.dockedUi);
  }, [settings?.dockedUi]);

  // --- renderer lifecycle --------------------------------------------------

  useEffect(() => {
    // Sequencer HMR / crash can leave body.cinematic on and hide the whole UI.
    document.body.classList.remove('cinematic', 'ui-hidden');
    const canvas = canvasRef.current;
    // Recover from a runaway backing store (seen at 33M×33M — freezes the tab).
    if (canvas && (canvas.width > 8192 || canvas.height > 8192)) {
      canvas.width = 1;
      canvas.height = 1;
    }
    const renderer = new Renderer(canvas);
    renderer.screenOffsetX = 0;
    rendererRef.current = renderer;
    // Dev-only escape hatch for driving/inspecting the renderer from the
    // console (headless verification, quick probes). Not part of the app API.
    // Exposed as the ref, not the instance — StrictMode mounts twice and a
    // captured instance goes stale the moment the second one takes over.
    if (import.meta.env.DEV) window.__xiRendererRef = rendererRef;
    renderer.renderHeight = renderHeight;
    renderer.setFogOverride({ enabled: fogOn, scale: fogScale });
    renderer.showShadows = showShadows;
    renderer.shadowRange = shadowDistance;
    renderer.setCustomSunDir(customSunDir);
    renderer.setLightGain(lightGain);
    renderer.camera.fovDegrees = fov;
    renderer.camera.renderDistance = renderDistance;
    renderer.effectDistanceScale = effectDistanceScale;
    {
      const id = normalizeBgId(localStorage.getItem('bgImage') || 'none');
      const url = resolveBgUrl(id);
      if (url) renderer.setBackgroundImage(url);
    }
    renderer.setFloorTileScale(floorTileScale);
    renderer.setFloorRadius(floorRadius);
    renderer.setFloorFadeRadius(floorFadeRadius);
    renderer.setFlatFloor({
      on: localStorage.getItem('flatFloor') === '1',
      color: localStorage.getItem('flatFloorColor') || '#8a8a94',
    });
    renderer.playbackSpeed = playbackSpeedRef.current;
    renderer.animLoop = pcLoopRef.current;
    // A non-looping clip parks itself on the last frame; reflect that in the
    // transport so the button offers Play again rather than claiming Pause.
    renderer.onAnimEnd = () => setPlayingState(false);
    renderer.showSkybox = localStorage.getItem('skybox') !== '0';
    // Unplaced orphans use per-row eyes in Objects (always eligible to draw).
    renderer.showUnplaced = true;
    // Restore View > Toggle WASD from last session.
    if (wasdRef.current) renderer.camera.setMode('fly');
    // Same for View > Toggle Ortho (seeded off the framing fitCamera lands on).
    renderer.camera.setOrtho(orthoRef.current);
    renderer.attachFxToActor = attachFxRef.current;
    renderer.effectOffset.x = effectOffsetRef.current[0];
    renderer.effectOffset.y = effectOffsetRef.current[1];
    renderer.effectOffset.z = effectOffsetRef.current[2];
    // Seed the toolbar readout so it never shows 0 before the first frame.
    setFlySpeed(Math.round(renderer.camera.flySpeed));

    let raf;
    let last = performance.now();
    let lastDraw = last;
    let shownFlySpeed = -1;
    let shownFps = -1;
    let fpsFrames = 0;
    let fpsWindowStart = last;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      // FPS cap (0 = uncapped): skip the draw when under the target interval.
      // Still schedule the next rAF so the loop stays alive and input stays live.
      const cap = fpsCapRef.current;
      if (cap > 0 && (now - lastDraw) < (1000 / cap) - 0.5) return;
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      lastDraw = now;
      // A recorded sequence owns the camera outright while it plays.
      camSeqTick.current?.(dt);
      if (wasdRef.current && !renderer.camera.sequenceLock) {
        renderer.camera.flyUpdate(dt, heldKeys.current);
      }
      if (!renderer.camera.sequenceLock) renderer.camera.rollUpdate?.(dt, heldKeys.current);
      renderer.render(dt);
      // Screenshot: the context has no preserveDrawingBuffer, so the pixels
      // must be read in the same task as the draw — toBlob copies the bitmap
      // synchronously even though the encode is async.
      if (screenshotPendingRef.current) {
        screenshotPendingRef.current = false;
        saveScreenshot(canvas);
      }
      // The camera owns fly speed and changes it from the wheel, from zone vs
      // entity range presets and from localStorage, so mirror it here rather
      // than trying to catch every writer. Only on a change of the rounded
      // value, so this is a handful of updates, not one per frame.
      const speed = Math.round(renderer.camera.flySpeed);
      if (speed !== shownFlySpeed) { shownFlySpeed = speed; setFlySpeed(speed); }
      // FPS: average over ~0.5s windows so the toolbar doesn't thrash.
      fpsFrames++;
      const fpsElapsed = now - fpsWindowStart;
      if (fpsElapsed >= 500) {
        const next = Math.round((fpsFrames * 1000) / fpsElapsed);
        if (next !== shownFps) { shownFps = next; setFps(next); }
        fpsFrames = 0;
        fpsWindowStart = now;
      }
      animTick.current?.(renderer.animFrame, renderer.currentAnimation?.lengthInFrames ?? 0);
      applyWeaponVis(renderer.animFrame);
      if (actorAnimTick.current) {
        const ea = actorEditIdRef.current != null ? renderer.getActor(actorEditIdRef.current) : null;
        actorAnimTick.current(ea?.animFrame ?? 0, ea?.currentAnimation?.lengthInFrames ?? 0);
      }
    };
    raf = requestAnimationFrame(frame);

    const onWheel = (e) => {
      e.preventDefault();
      if (renderer.camera.sequenceLock) return;
      if (wasdRef.current) {
        // Speed still shows live in the camera-settings readout; no status-bar spam.
        renderer.camera.adjustFlySpeed(e.deltaY < 0 ? 1 : -1);
      } else if (renderer.model?.kind === 'zone' && !renderer.model.isProp) {
        // Anchored at the cursor: zooming dives toward what you point at. A
        // zone is a place you navigate, and the thing you want a closer look at
        // is wherever you are pointing.
        renderer.zoomAt(e.clientX, e.clientY, -Math.sign(e.deltaY) * 120);
      } else {
        // Everything else is one subject already centred in frame, so pull
        // straight in on it — anchoring there drags the model off centre and
        // costs a re-frame to undo.
        renderer.camera.zoom(-Math.sign(e.deltaY) * 120);
      }
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const isTyping = (t) => {
      const tag = t?.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable;
    };
    const onKeyDown = (e) => {
      if (isTyping(e.target)) return;
      const k = e.key.toLowerCase();
      // Ctrl+Z / Cmd+Z — undo last placement move (zone gizmo).
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && k === 'z') {
        e.preventDefault();
        undoPlacementMoveRef.current?.();
        return;
      }
      if (k === 'f') {
        e.preventDefault();
        focusOrResetCameraRef.current?.({ refit: e.shiftKey });
        return;
      }
      // Alt+Q / Alt+E: roll the view (any camera mode).
      if (e.altKey && (k === 'q' || k === 'e')) {
        heldKeys.current.add(k === 'q' ? 'rollL' : 'rollR');
        e.preventDefault();
        return;
      }
      if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k === 'q' || k === 'e') {
        if (wasdRef.current) {
          heldKeys.current.add(k);
          e.preventDefault();
        }
      } else if (e.key === 'Shift') {
        heldKeys.current.add('shift');
      }
    };
    const onKeyUp = (e) => {
      const k = e.key.toLowerCase();
      heldKeys.current.delete(k);
      if (k === 'q') heldKeys.current.delete('rollL');
      if (k === 'e') heldKeys.current.delete('rollR');
      if (e.key === 'Alt') { heldKeys.current.delete('rollL'); heldKeys.current.delete('rollR'); }
      if (e.key === 'Shift') heldKeys.current.delete('shift');
    };
    const onBlur = () => heldKeys.current.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      // Free the GL objects. StrictMode mounts this effect twice and HMR
      // remounts it on every edit, so without this each cycle leaked a full
      // set of buffers, VAOs, textures and FBOs.
      renderer.dispose();
      // Only clear the ref if it still points at *this* renderer: under
      // StrictMode the replacement is constructed before this cleanup runs.
      if (rendererRef.current === renderer) rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (rendererRef.current) rendererRef.current.showTextures = showTex;
  }, [showTex]);

  useEffect(() => {
    if (rendererRef.current) rendererRef.current.showWireframe = showWireframe;
  }, [showWireframe]);

  useEffect(() => {
    if (rendererRef.current) rendererRef.current.showAxes = showAxes;
  }, [showAxes]);

  useEffect(() => {
    if (rendererRef.current) rendererRef.current.showGrid = showGrid;
  }, [showGrid]);

  useEffect(() => {
    if (rendererRef.current) rendererRef.current.showSkeleton = showSkeleton;
  }, [showSkeleton]);
  useEffect(() => {
    if (rendererRef.current) rendererRef.current.highlightJoint = selectedJoint;
  }, [selectedJoint]);
  useEffect(() => {
    if (!skeletonOpen) setSelectedJoint(-1);
  }, [skeletonOpen]);

  useEffect(() => {
    if (rendererRef.current) rendererRef.current.showAlpha = showAlpha;
  }, [showAlpha]);
  useEffect(() => {
    if (rendererRef.current) rendererRef.current.zoneBlendLequal = blendLequal;
  }, [blendLequal]);

  useEffect(() => {
    if (rendererRef.current) rendererRef.current.unlit = showUnlit;
  }, [showUnlit]);

  useEffect(() => {
    if (rendererRef.current) rendererRef.current.showShadows = showShadows;
  }, [showShadows]);

  useEffect(() => {
    if (rendererRef.current) rendererRef.current.setCustomSunDir(customSunDir);
    try {
      if (customSunDir) localStorage.setItem('customSunDir', JSON.stringify(customSunDir));
      else localStorage.removeItem('customSunDir');
    } catch { /* quota */ }
  }, [customSunDir]);

  useEffect(() => {
    if (rendererRef.current) rendererRef.current.shadowRange = shadowDistance;
    try { localStorage.setItem('shadowDistance', String(shadowDistance)); } catch { /* quota */ }
  }, [shadowDistance]);

  useEffect(() => {
    if (rendererRef.current) rendererRef.current.renderHeight = renderHeight;
    try { localStorage.setItem('renderHeight', String(renderHeight)); } catch { /* quota */ }
  }, [renderHeight]);

  useEffect(() => {
    fpsCapRef.current = fpsCap;
    try { localStorage.setItem('fpsCap', String(fpsCap)); } catch { /* quota */ }
  }, [fpsCap]);

  // Poll the drawing-buffer size only while the panel that shows it is open —
  // the window can be resized under it, and 'Window Size' has no fixed answer.
  useEffect(() => {
    if (!graphicsOpen) return undefined;
    const read = () => {
      const c = rendererRef.current?.canvas;
      if (!c) return;
      setBufferSize((prev) => (prev && prev[0] === c.width && prev[1] === c.height
        ? prev
        : [c.width, c.height]));
    };
    read();
    const id = setInterval(read, 250);
    return () => clearInterval(id);
  }, [graphicsOpen]);

  useEffect(() => {
    if (rendererRef.current) rendererRef.current.lightBrightness = zoneBrightness;
  }, [zoneBrightness]);

  useEffect(() => {
    try { localStorage.setItem('explorer', explorerOpen ? '1' : '0'); } catch { /* quota */ }
  }, [explorerOpen]);

  useEffect(() => {
    if (settings && rendererRef.current) rendererRef.current.setClearColor(settings.bgColor);
  }, [settings]);

  useEffect(() => {
    if (settings) backend.setUiScale(clampUiScale(settings.uiScale));
  }, [settings?.uiScale]);

  // Ctrl +/- / Ctrl 0 zoom the UI like a browser, writing through to the same
  // setting the Options slider edits so the two never disagree.
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      let next;
      const cur = clampUiScale(settingsRef.current?.uiScale);
      if (e.key === '=' || e.key === '+' || e.code === 'NumpadAdd') next = cur + 0.1;
      else if (e.key === '-' || e.code === 'NumpadSubtract') next = cur - 0.1;
      else if (e.key === '0' || e.code === 'Numpad0') next = 1;
      else return;
      e.preventDefault();
      next = clampUiScale(next);
      if (next === cur) return;
      try { localStorage.setItem('uiScale', String(next)); } catch { /* quota */ }
      setSettings((prev) => {
        const out = { ...(prev || {}), uiScale: next };
        settingsRef.current = out;
        return out;
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // --- model loading -------------------------------------------------------

  /**
   * Loads one or more DATs (later ones rig onto the first's skeleton) as one model.
   * opts:
   *   focusPaths  — DATs whose clips/schedules populate the viewbar lists (the
   *                 selected action set); everything still merges for playback.
   *   weaponSlots — { main: [paths], sub: [paths] } for hand re-parenting.
   *   battleTable — race's battle-idle DATs indexed by weaponAnimationType; the
   *                 equipped weapon's own battle stance is loaded as the base pose.
   *   keepCamera  — don't re-fit the camera (gear swap on the same actor).
   *   actionChanged — the user picked a different action: lead with its own
   *                 routine and run it from frame 0 (see `freshAction`).
   *   revisit     — the same look and action put back on stage (returning to
   *                 the view): the motion that was showing leads.
   */
  const loadModel = useCallback(async (paths, displayName, opts = {}) => {
    const {
      focusPaths = null, weaponSlots = null, battleTable = null, skirtByType = null,
      parts = null, displayPath = null, animOnlyPaths = null, preferAnim = null,
      rangedInUse = false, rangedHandRef = null, npcEntry = null,
      rodPaths = null,
      // The user picked a different action (not a gear swap, a race switch
      // that carried it over, or the first load). Camera framing is unaffected
      // — this only governs which motion is chosen and how it starts.
      actionChanged = false,
      // The actor going back on stage with the look and action it left with
      // (returning to the view). The camera still re-fits; the motion it left
      // running is what leads (see `resume`).
      revisit = false,
    } = opts;
    // Keep framing when the caller asks (gear swap) or the user has already
    // orbit/pan/zoomed on an entity — browsing successive DATs shouldn't yank
    // the camera. Assets view switches force a fresh F-style fit.
    const prev = modelRef.current;
    const prevEntity = !!(prev && prev.kind !== 'zone' && !rendererRef.current?.effectMode);
    const forceViewReset = forceCamResetOnViewRef.current;
    if (forceViewReset) forceCamResetOnViewRef.current = false;
    const keepCamera = !forceViewReset && !!(opts.keepCamera
      || (rendererRef.current?.camera?.userFramed && prevEntity));
    // Gear swaps (keepCamera) are snappy — skip the full-screen overlay there.
    const showOverlay = !opts.keepCamera;
    const gen = ++loadGenRef.current;
    const stillCurrent = () => gen === loadGenRef.current;
    const releaseOverlay = () => {
      if (showOverlay && overlayGenRef.current === gen) endLoad();
    };
    // What was playing decides whether a continued swap resumes; read it before
    // the stage is silenced below.
    const wasPlayingAtStart = !!rendererRef.current?.playing;
    try {
      // A load in flight must not leave the old actor swinging and the old
      // routine firing sounds under the "Reading DAT" overlay: silence the
      // stage and park the actor on frame 0 until the new model takes over.
      {
        const r = rendererRef.current;
        r?.particleSystem?.stopEffect?.();
        weatherAudioRef.current?.stopOneShots?.();
        if (r?.currentAnimation) { r.playing = false; r.seekTo?.(0); }
      }
      if (showOverlay) {
        beginLoad(displayName, 'Reading DAT…');
        overlayGenRef.current = gen;
      } else {
        setStatusText(`Loading ${displayName}…`);
      }
      const settings0 = settingsRef.current;
      // Schedule / motion packs: never HD (stubs empty the Anim list + WS play).
      const animOnly = new Set(
        (animOnlyPaths ?? focusPaths ?? []).map((p) => pathKey(p, settings0)),
      );
      const parsed = [];
      const skipped = [];
      const parse1 = async (path, forceSkipHd = false) => {
        const settings = settingsRef.current;
        const rel = relFromAbs(path, settings);
        const skipHd = forceSkipHd || animOnly.has(pathKey(path, settings));
        const cands = rel !== path
          ? gameCandidates(rel, settings, { skipHd })
          : (skipHd ? gameCandidates(path, settings, { skipHd: true }) : [path]);
        // `opts.exact`: files the DAT Browser clicked, read as they are before any
        // HD or pivot copy of the same ROM key.
        const exact = opts.exact?.includes(path);
        const list = exact ? [path, ...cands.filter((c) => c !== path)] : (cands.length ? cands : [path]);
        const key = list.join('|');
        const cached = datCacheGet(key);
        if (cached) return cached;
        const { path: resolved, data: buffer } = await backend.readPrefer(list);
        const entry = { path: resolved, model: parseEntity(buffer, resolved) };
        datCachePut(key, entry);
        return entry;
      };
      for (let i = 0; i < paths.length; i++) {
        if (!stillCurrent()) { releaseOverlay(); return; }
        const path = paths[i];
        try {
          if (showOverlay && paths.length > 1) stepLoad(`Reading DAT ${i + 1}/${paths.length}…`);
          parsed.push(await parse1(path));
        } catch (err) {
          // Character/NPC merges list DATs that may not exist in every client
          // build — drop those instead of failing the whole actor.
          if (paths.length === 1) throw err;
          skipped.push(path);
          console.warn(`skipping ${path}:`, err);
        }
      }
      if (!stillCurrent()) { releaseOverlay(); return; }
      if (parsed.length === 0) throw new Error('no readable DATs');
      if (showOverlay) stepLoad('Building model…');

      // Battle stance + the three waist packs (see mergeWaistPacks). Weapon
      // skills are resolved by file id, so this needs the FTABLE map — read
      // once per session and cached; a failed read just skips that lookup.
      let tables = null;
      if (focusPaths?.length) {
        try { tables = await loadMergedTables(settingsRef.current, dataTablesRef); }
        catch (err) { console.warn('file tables unavailable, weapon-skill waist skipped:', err); }
      }
      await mergeWaistPacks({
        parsed, parse1, settings: settingsRef.current, weaponSlots, battleTable, skirtByType,
        raceId: opts.raceId ?? null, parts, focusPaths, tables,
      });
      if (!stillCurrent()) { releaseOverlay(); return; }
      const model = parsed.length === 1 ? parsed[0].model : mergeModels(parsed.map((e) => e.model), displayName);
      // Race skeleton or not decides how the renderer frames the model (hips vs
      // box centre, see Renderer#restBounds); the composer passes the race.
      model.raceId = opts.raceId ?? null;
      // Fishing rod: a rigged prop (own skeleton + bend clips), grafted onto
      // the actor rather than merged like gear. The client spawns it as a
      // separate actor at the character's position and rotation (xim
      // FishingStartEvent / syncDummyDependents) — NOT on a hand — and the
      // rod's own clips carry it from there into the grip. So the root goes
      // under the actor origin; hanging it off the hand applied the hand's
      // transform twice and left the rod floating out in front. See graftRig.
      if (rodPaths?.length && model.skeleton) {
        for (const rp of rodPaths) {
          try {
            const { path: rpath, model: rig } = await parse1(rp, true);
            if (!stillCurrent()) { releaseOverlay(); return; }
            graftRig(model, rig, -1, rpath);
          } catch (err) {
            skipped.push(rp);
            console.warn(`skipping rod ${rp}:`, err);
          }
        }
      }
      // Mark the equipped weapons' geometry so the camera frames and orbits
      // the body alone. A great katana held overhead stretches the model box
      // to ~2× the character and pushes its centre up and forward: F then
      // parked her at the bottom of the view with the pivot hanging in front
      // of her chest.
      // The ranged weapon's range type (info byte 14) names the lc/ls routine
      // a StartRanged / FinishRanged tag runs (js/weaponVis.js).
      {
        const rangeSet = new Set((weaponSlots?.range ?? []).map((q) => pathKey(q, settingsRef.current)));
        rangedInfoRef.current = parsed.find((e) => rangeSet.has(pathKey(e.path, settingsRef.current)))?.model?.info?.rangeType ?? null;
      }
      if (weaponSlots) {
        const wkeys = new Set(
          ['main', 'sub', 'range'].flatMap((k) => (weaponSlots[k] ?? []).map((q) => pathKey(q, settingsRef.current))),
        );
        for (const g of model.meshGroups) {
          if (g.sourcePath && wkeys.has(pathKey(g.sourcePath, settingsRef.current))) g.isWeapon = true;
        }
      }

      if (!model.isRenderable) {
        releaseOverlay();
        const why = `no renderable skeleton+mesh (skeleton: ${model.skeleton ? 'yes' : 'no'}, mesh groups: ${model.meshGroups.length})`;
        setStatusText(`${displayName} — ${why}`);
        return { ok: false, reason: why };
      }

      if (showOverlay) stepLoad('Uploading to GPU…');
      // Drawn-weapon attach (xim jointParentOverrides): re-parent the weapon
      // grip joint (info.standardJointIndex -> joint reference) onto the hand
      // attach reference — 127 right hand (main), 126 left hand (sub).
      const refs = model.skeleton?.references ?? [];
      if (weaponSlots && refs.length > 127) {
        const overrides = new Map();
        for (const [slot, handRefIdx] of [['main', 127], ['sub', 126]]) {
          const slotSet = new Set((weaponSlots[slot] ?? []).map((p) => pathKey(p, settingsRef.current)));
          const weapon = parsed.find((e) => slotSet.has(pathKey(e.path, settingsRef.current)))?.model;
          const stdIdx = weapon?.info?.standardJointIndex;
          if (stdIdx == null) continue;
          const grip = refs[stdIdx];
          const hand = refs[handRefIdx];
          if (grip && hand && grip.index !== hand.index) overrides.set(grip.index, hand.index);
        }

        /**
         * Ranged weapons take the same treatment, by a different route. They
         * report `standardJointIndex` 255 (null), so the loop above skips them
         * — there is no grip joint reference to re-parent. Their mesh is
         * skinned straight to a back-mount bone instead (Bone0089 plus tips
         * 91-93 on Hume Male), which is where the bow sits when stowed.
         *
         * Drawing it means re-parenting that mount onto the bow hand, which is
         * what the reference viewer shows for an Archery weapon skill. The
         * mount is read off the weapon's own vertex weights — lowest index in
         * the cluster is its root — so it needs no per-race table.
         *
         * Joint 0 is never a mount: it is the skeleton root, every other
         * joint's ancestor. The empty Ranged slot lands on it — the "None"
         * placeholder is three degenerate vertices, weighted to joint 0 on
         * Hume Female (ROM/36/58) and Mithra (ROM/55/83) — and Fishing counts
         * the ranged slot as in use, so picking that action with no rod
         * equipped asked for the root to hang off its own hand: a cycle that
         * spun SkeletonPose.evaluate forever and froze the app. There is
         * nothing to draw for an empty slot anyway.
         */
        if (rangedInUse && weaponSlots.range?.length) {
          const slotSet = new Set(weaponSlots.range.map((p) => pathKey(p, settingsRef.current)));
          const bow = parsed.find((e) => slotSet.has(pathKey(e.path, settingsRef.current)))?.model;
          let mount = null;
          for (const g of bow?.meshGroups ?? []) {
            for (const v of g.vertices ?? []) {
              for (const j of [v.joint0, v.joint1]) {
                if (typeof j === 'number' && j >= 0 && (mount === null || j < mount)) mount = j;
              }
            }
          }
          // Marksmanship weapons attach to the main hand; archery/throwing to sub.
          const handRefIdx = computeRangedHandRef(bow?.info?.rangeType);
          const hand = refs[handRefIdx];
          if (mount > 0 && hand && hand.index !== mount) overrides.set(mount, hand.index);
        }
        if (overrides.size) model.jointOverrides = overrides;
      }

      // Loading a model takes over the viewport — stop any music and close the player.
      player.stop();

      if (!stillCurrent()) { releaseOverlay(); return; }
      const renderer = rendererRef.current;
      // Gear swap: remember progress so the same clip continues mid-cycle.
      const resumeFrame = (keepCamera && !actionChanged) ? renderer.animFrame : null;
      const wasPlaying = wasPlayingAtStart;
      const prevPlay = appliedPlayRef.current;
      modelRef.current = model;
      // setModel frames the camera itself unless told to keep it, so the
      // decision has to be made here — not just at the re-fit below, which
      // would leave the first framing already done.
      const holdCamera = keepCamera
        || (hasFramedRef.current && !settingsRef.current?.reframeOnSelect);
      renderer.setModel(model, holdCamera);
      setBrowserKind('entity');
      const primaryPath = displayPath ?? paths[paths.length - 1];
      setSelectedDat(primaryPath.toLowerCase());
      setModelPath(relativeName(primaryPath));
      shownPathRef.current = primaryPath;
      sourcePathRef.current = paths[paths.length - 1];
      if (parts?.length) {
        pcPartsRef.current = parts;
        // setModel just dropped the isolation filter. The composer re-applied
        // it when this load was *requested*, against a model that did not exist
        // yet — put it back against the parts that actually loaded.
        if (pcIsoKeysRef.current.size) renderer.setMeshSourceFilter(pcIsolationPaths(pcIsoKeysRef.current, parts));
      }
      // Every DAT this model's meshes came from, so VFX Only can hide the lot.
      pcMeshPathsRef.current = [...new Set(model.meshGroups.map((g) => g.sourcePath).filter(Boolean))];
      // Viewbar lists. Group over the WHOLE model so each clip's body-region
      // parts merge across DATs — locomotion is split (lower body wlk0 lives in
      // the race/movement DAT, upper body wlk1 in the weapon's battle DAT), and
      // grouping only the focus DATs would drop the lower half. Then, with a
      // focus set (the selected action's schedule DATs), keep just the groups
      // those DATs contribute — motion packs still merge for playback but never
      // flood the list (Motion.csv rows are whole-class aggregated ranges).
      let grouped = graftIdleWaist(
        groupAnimations(model.animations)
          .filter((g) => g.clip.jointTracks.size > 0 && g.clip.numFrames > 0),
      );
      // Full set kept for underlays / graft source even when the viewbar is focused.
      const allGrouped = grouped;
      let schedSrc = model.schedules ?? [];
      // Whether the selected action's own DATs carry an idle. Weapon skills
      // and the Basic packs do; a tool action (Logging) ships only its clip
      // and schedule, and must not be parked on the race idle instead.
      let focusOwnsIdle = !focusPaths?.length;
      // Does the action's own pack ship a battle stance? (A Battle: * entry.)
      let focusOwnsStance = false;
      if (focusPaths?.length) {
        const fset = new Set(focusPaths.map((p) => pathKey(p, settingsRef.current)));
        const fBases = new Set();     // clip display-names (body-slot digit stripped)
        const fDeclared = new Set();  // ...of the clips the focus DATs ship themselves
        const fScheds = new Set();
        for (const { path, model: m } of parsed) {
          if (!fset.has(pathKey(path, settingsRef.current))) continue;
          for (const a of m.animations) fDeclared.add(animDisplayName(a.id));
          for (const s of m.schedules ?? []) fScheds.add(s.id);
        }
        for (const id of fDeclared) fBases.add(id);
        // Unconditional: if the action's own DATs are missing from this client
        // build, the lists stay empty rather than falling back to every clip.
        schedSrc = schedSrc.filter((s) => fScheds.has(s.id));
        for (const s of schedSrc) for (const c of s.clipIds) fBases.add(animDisplayName(c));
        // Declared, not merely reachable. A tool's routine ends by handing back
        // to `idl`, and its refs resolve onto `btl` too once the equipped
        // weapon's battle pack is in the merge — neither makes the pack an idle
        // or a stance. Reading the wider set is what parked Fishing on the race
        // idle, and Bell Ringing in a battle stance, instead of on the routine
        // each of them is. (`grouped` still uses the wider set: a clip the
        // schedules play belongs on the list even when another DAT carries it.)
        focusOwnsIdle = fDeclared.has('idl');
        focusOwnsStance = fDeclared.has('btl');
        grouped = grouped.filter((g) => fBases.has(g.id));
      }
      // Stance clips always stay on the Anim list. `btl` lives in the weapon's
      // battle DAT (loaded via battleTable), not in Basic/race focus — without
      // this it vanishes whenever Category isn't Battle:*.
      for (const id of ['idl', 'std', 'btl']) {
        const g = allGrouped.find((x) => x.id === id);
        if (g && !grouped.some((x) => x.id === id)) grouped.push(g);
      }
      const stanceOrder = { idl: 0, std: 1, btl: 2 };
      grouped = [...grouped].sort((a, b) => {
        const sa = stanceOrder[a.id];
        const sb = stanceOrder[b.id];
        if (sa != null || sb != null) return (sa ?? 50) - (sb ?? 50) || a.id.localeCompare(b.id);
        return a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' });
      });
      animsRef.current = grouped;
      setAnims(grouped);
      // Only schedules that resolve to something playable reach the picker —
      // 44 of 68 on a Hume Male weapon skill. Retail ships a whole family
      // empty: every race declares `sh*` (shbk, shit, shwh, …) with no refs of
      // its own, because the `ca*` twin carries them (see schoolRef below), and
      // another dozen (chit, damg, gurd, pary, sway, …) are stubs too.
      // Selecting one can only play nothing, so listing them is noise.
      //
      // `clipIds` is the test rather than the resolved clip's length: the two
      // agree on every schedule here, and this one costs nothing. Note the
      // resolved clip is NOT a reliable stand-in for "has frames" via its
      // `segments` — a single-stage schedule (stnd, corp, res1, sit1) has no
      // segments at all yet plays fine.
      //
      // The unfiltered set stays on the model, which is what the cast path and
      // handleScheduleChange read.
      setSchedules(schedSrc.filter((s) => s.clipIds.length > 0));
      // What to play, best first: the user's remembered pick if this actor still
      // has it, then idle, then battle stance (btl) when a weapon battle pack is
      // loaded, then 'main' / first schedule (weapon skills).
      // "This load is the action starting" — a first load / view switch, or the
      // user picking a different action. A gear swap is not: it must leave the
      // running motion alone. Gates both which motion leads and, below, whether
      // playback restarts from the top.
      const freshAction = !keepCamera || actionChanged;
      const want = animSelRef.current ?? {};
      // Coming back to the view is not a pick either: the action is the one the
      // user left with, so the motion they left running leads. It only *leads*
      // — a remembered pick this action hasn't got (it was made under another
      // one) still falls through to the rules below.
      const resume = revisit && !actionChanged;
      const pickSched = (id) => schedSrc.find((s) => s.id === id && s.clipIds.length);
      const pickAnim = (id) => grouped.find((g) => g.id === id);
      const hasBattlePack = !!allGrouped.find((g) => g.id === 'btl');
      const chosen =
        // In the Effects view the actor is a stage for the routine, which drives
        // it (cast cues, or a park on idle) — so it rests on idle rather than
        // mid-weapon-skill. Leaving Characters already does this; a reload
        // straight into Effects has no transition to hang it off, and would
        // otherwise restore the remembered action's routine.
        (leftViewRef.current === 'effects' && pickAnim('idl') && { anim: pickAnim('idl') })
        // Back from another view with the same look and action: what was on
        // screen when it left. Without this, opening the DAT Browser and
        // clicking Characters again re-led with the action's own routine —
        // the wave emote came back as em00, the first routine in the pack.
        || (resume && want.schedule && pickSched(want.schedule)
          && { schedule: pickSched(want.schedule) })
        || (resume && want.anim && pickAnim(want.anim) && { anim: pickAnim(want.anim) })
        // A newly picked action leads with its own routine: `main` IS the
        // action, so choosing Eagle Eye Shot and landing on idle reads as
        // nothing having happened. Skipped on a gear swap (keepCamera), where
        // the action has not changed and the current pick should survive.
        || (freshAction && pickSched('main') && { schedule: pickSched('main') })
        // A battle-stance pack has no `main`, but it does have the stance the
        // entry is named for. Its schedules are the attack routines (atb0,
        // atf0, ati0, …) and the first of them alphabetically is an arbitrary
        // place to land — "Battle: Sword" should show the sword stance.
        || (freshAction && focusOwnsStance && pickAnim('btl') && { anim: pickAnim('btl') })
        // No `main`, no stance and no idle of its own: the action IS its
        // routine, so lead with the first one — Fishing → fsh0, Logging,
        // Mining, Harvesting and Bell Ringing → em00, Chocobo → cdam.
        || (freshAction && !focusOwnsIdle && schedSrc.find((s) => s.clipIds.length)
          && { schedule: schedSrc.find((s) => s.clipIds.length) })
        // An NPC skill pack is picked for its one clip: landing on idle reads
        // as the choice not having taken. Its `main` routine is pure VFX with
        // no clip refs, so the schedule rule above never catches it.
        // Grouped by display name — the trailing body-region digit is stripped
        // — so wz00 is looked up as wz0.
        || (preferAnim && pickAnim(animDisplayName(preferAnim))
          && { anim: pickAnim(animDisplayName(preferAnim)) })
        || (want.schedule && pickSched(want.schedule) && { schedule: pickSched(want.schedule) })
        || (want.anim && pickAnim(want.anim) && { anim: pickAnim(want.anim) })
        || (pickAnim('idl') && { anim: pickAnim('idl') })
        || (hasBattlePack && pickAnim('btl') && { anim: pickAnim('btl') })
        || (focusPaths?.length && (pickSched('main') ?? schedSrc.find((s) => s.clipIds.length))
          && { schedule: pickSched('main') ?? schedSrc.find((s) => s.clipIds.length) })
        || null;

      // Settings → "Auto-play idle animation on load" speaks for loads. Picking
      // an action is a deliberate "show me this", so it runs regardless — from
      // frame 0, which is also where the arming hook fires its routine. A swap
      // on the actor already on stage (keepCamera: a motion pack, gear, a race
      // switch) that lands on a different clip is a motion change, not a load:
      // if the character was running it keeps running, from frame 0.
      const startPlaying = actionChanged
        || (keepCamera && wasPlaying)
        || (settingsRef.current?.autoPlay ?? false);
      let continued = false;
      if (chosen?.anim) {
        const same = keepCamera && !actionChanged
          && prevPlay.kind === 'anim' && prevPlay.id === chosen.anim.id;
        continued = same;
        // Battle btl lacks waist tracks — withBaseIdle underlays idl2 so skirts
        // don't freeze in bind pose.
        renderer.setAnimation(
          asMontage(model, withBaseIdle(model, chosen.anim.clip), baseAnimRef.current),
          same ? { frame: resumeFrame } : undefined,
        );
        renderer.playing = same ? wasPlaying : startPlaying;
        appliedPlayRef.current = { kind: 'anim', id: chosen.anim.id };
        setCurrentAnim(chosen.anim.id);
        setCurrentSchedule('');
        setPlayingState(renderer.playing);
      } else if (chosen?.schedule) {
        const same = keepCamera && !actionChanged
          && prevPlay.kind === 'schedule' && prevPlay.id === chosen.schedule.id;
        continued = same;
        renderer.setAnimation(
          asMontage(model, scheduleClip(model, chosen.schedule), baseAnimRef.current),
          same ? { frame: resumeFrame } : undefined,
        );
        renderer.playing = same ? wasPlaying : startPlaying;
        appliedPlayRef.current = { kind: 'schedule', id: chosen.schedule.id };
        setCurrentSchedule(chosen.schedule.id);
        setCurrentAnim('');
        setPlayingState(renderer.playing);
      } else {
        renderer.setAnimation(null);
        renderer.playing = false;
        appliedPlayRef.current = { kind: null, id: '' };
        setCurrentAnim('');
        setCurrentSchedule('');
        setPlayingState(false);
      }
      // Signals "an actor is on stage now". The action-effect arming waits on
      // this: on a cold open it would otherwise fire while the character was
      // still loading, find no actor, and bail. Bumped after the playback
      // choice so the hook can tell a gear swap that kept the clip going.
      actorContinuedRef.current = continued;
      setActorLoadTick((t) => t + 1);
      // Re-fit after the idle pose is applied so the floor snaps to feet (not bind-pose /
      // dangling weapon tips that made some actors hover). Gear swaps on the
      // same actor keep the user's camera.
      if (holdCamera) renderer.snapFloorToFeet();
      else {
        renderer.fitCamera();
        hasFramedRef.current = true;
      }
      if (forceViewReset) renderer.resetCamera();

      const statsOf = (models) => ({
        joints: models.find((m) => m.skeleton)?.skeleton.joints.length ?? null,
        verts: models.reduce((s, m) => s + m.meshGroups.reduce((a, g) => a + g.vertices.length, 0), 0),
        tris: models.reduce((s, m) => s + m.meshGroups.reduce(
          (a, g) => a + g.pieces.reduce((t, p) => t + (p.topology === 'strip' ? p.corners.length - 2 : p.corners.length / 3), 0), 0), 0),
        animCount: models.reduce((s, m) => s + m.animations.length, 0),
        scheduleCount: models.reduce((s, m) => s + (m.schedules?.length ?? 0), 0),
        textures: models.flatMap((m) => [...m.textures.values()]).map((t) => ({
          name: t.name, width: t.width, height: t.height, format: t.format, data: t.data,
        })),
      });

      // Per-part breakdown (character composer): stats of each slot's own DATs.
      // Match on relative path — resolved HD paths rarely equal the composer abs path.
      const relKey = (p) => relativeName(p).toLowerCase().replace(/\//g, '\\');
      const infoParts = (parts ?? []).map((p) => {
        const set = new Set((p.paths ?? []).map(relKey));
        const models = set.size
          ? parsed.filter((e) => set.has(relKey(e.path))).map((e) => e.model)
          : [];
        return {
          key: p.key,
          label: p.label,
          itemLabel: p.itemLabel,
          relPaths: (p.paths ?? []).map(relativeName),
          ...(models.length ? statsOf(models) : {
            joints: null, verts: 0, tris: 0, animCount: 0, scheduleCount: 0, textures: [],
          }),
        };
      });

      setModelInfo({
        name: displayName,
        ...statsOf([model]),
        joints: model.skeleton.joints.length,
        parts: infoParts,
      });

      // Multi-DAT set for Data Struct dropdown (race + each gear/anim part).
      {
        const seen = new Set();
        const sources = [];
        const pushSrc = (id, label, path) => {
          if (!path) return;
          const k = relKey(path);
          if (seen.has(k)) return;
          seen.add(k);
          sources.push({ id, label, path: String(path).replace(/\//g, '\\') });
        };
        if (parts?.length) {
          for (const p of parts) {
            for (const path of p.paths ?? []) {
              pushSrc(`${p.key}:${relKey(path)}`, p.itemLabel ? `${p.label} — ${p.itemLabel}` : p.label, path);
            }
          }
        }
        for (const path of paths) pushSrc(relKey(path), relativeName(path), path);
        setDataSources(sources);
        // Set (or cleared) on every load, not just character loads — otherwise a
        // composition would linger and offer Full Pose for the next single DAT.
        poseRef.current = buildPoseComposition({
          parts, weaponSlots, rodPaths, animOnlyPaths, rangedInUse, name: displayName,
        });
      }

      setTexWindows([]);   // close texture windows from the previous model
      setObjectGroups(null);
      setHasDoors(false);
      setDoorsOpen(false);
      setEffectGroups(null);
      setSoundGroups(null);
      setPlcSelected('');
      setHasCollision(false);
      setHasNavmesh(false);
      setHasSkybox(false);
      setShowCollision(false);
      setShowNavmesh(false);
      setShowSkyboxState(false);   // entities have no sky; keep the saved preference
      if (rendererRef.current) {
        rendererRef.current.showCollision = false;
        rendererRef.current.showNavmesh = false;
        rendererRef.current.showSkybox = false;
        rendererRef.current.setNavmesh(null);
        rendererRef.current.setSkyDome(null);
      }
      zoneEnvsRef.current = null;
      setWeatherList([]);
      releaseOverlay();
      setStatusText(skipped.length ? `${skipped.length} missing DAT${skipped.length > 1 ? 's' : ''} skipped` : '');
      try {
        // `npc` is the list entry an NPC came from, so a reload goes back
        // through loadNpcEntry and gets its Specials — a bare loadModel of
        // the same paths never populates the pack list.
        localStorage.setItem(LAST_DAT_KEY, JSON.stringify({
          paths, name: displayName,
          opts: { focusPaths, animOnlyPaths, weaponSlots, battleTable, parts, rodPaths },
          ...(npcEntry ? { npc: npcEntry } : {}),
        }));
      } catch { /* quota / private mode */ }
      // Remember NPC/PC for Effects → back without a full reload.
      if (model.kind !== 'zone' && model.kind !== 'creation') {
        const view = leftViewRef.current === 'pc' || leftViewRef.current === 'npc'
          ? leftViewRef.current
          : (lastEntityRef.current?.view ?? 'npc');
      lastEntityRef.current = {
        view: leftViewRef.current === 'effects'
          ? (effectActorTabRef.current === 'pc' ? 'pc' : 'npc')
          : view,
        selectedPath: primaryPath.toLowerCase(),
        modelPath: relativeName(primaryPath),
        shownPath: primaryPath,
        sourcePath: paths[paths.length - 1],
        name: displayName,
      };
      }
      return { ok: true };
    } catch (err) {
      console.error(err);
      releaseOverlay();
      if (stillCurrent()) setStatusText(`${displayName} — failed to load: ${err.message ?? err}`);
      return { ok: false, reason: err.message ?? String(err) };
    }
  }, [beginLoad, stepLoad, endLoad]);

  const relativeName = (path) => relFromAbs(path, settingsRef.current);

  const loadNpcEntry = useCallback(
    (entry) => {
      const abs = (p) => `${settingsRef.current.gamePath}\\${p}`;
      const absMaybe = (p) => (p ? abs(p) : null);
      // One borrowed pack at a time (see NpcList): a set reuses clip ids, so
      // loading them all together would shadow the duplicates. The pack rides
      // in as an anim-only source — it carries clips and VFX, no geometry.
      const packs = entry.animPacks ?? [];
      const pack = packs.find((q) => q.path === entry.pack) ?? null;
      npcEntryRef.current = entry;
      setNpcPacks(packs);
      setNpcPack(pack?.path ?? '');
      // What gets remembered across a reload: the list entry itself, not the
      // one-shot load flags.
      const { keepCamera: _kc, actionChanged: _ac, revisit: _rv, ...persistable } = entry;
      // A loaded pack rides last in `paths`, which is where the primary path
      // is read from — without a displayPath the status bar and the NPC tree
      // would point at the borrowed ROM/262 DAT instead of the NPC.
      const ownPath = entry.paths[entry.paths.length - 1];
      return loadModel([...entry.paths, ...(pack ? [pack.path] : [])].map(abs), entry.name, {
        focusPaths: entry.focusPaths?.map(abs) ?? null,
        animOnlyPaths: pack ? [abs(pack.path)] : (entry.animOnlyPaths?.map(abs) ?? null),
        preferAnim: pack?.clips?.[0] ?? null,
        weaponSlots: entry.weaponSlots
          ? Object.fromEntries(Object.entries(entry.weaponSlots).map(([k, v]) => [k, (v ?? []).map(abs)]))
          : null,
        battleTable: entry.battleTable ?? null,
        skirtByType: Array.isArray(entry.skirtByType)
          ? entry.skirtByType.map(absMaybe)
          : null,
        raceId: entry.raceId ?? null,
        parts: entry.parts?.map((p) => ({ ...p, paths: p.paths.map(abs) })) ?? null,
        keepCamera: !!entry.keepCamera,
        displayPath: abs(entry.displayPath ?? ownPath),
        rangedInUse: !!entry.rangedInUse,
        rangedHandRef: entry.rangedHandRef ?? null,
        rodPaths: entry.rodPaths?.map(abs) ?? null,
        actionChanged: !!entry.actionChanged,
        revisit: !!entry.revisit,
        npcEntry: persistable,
      });
    },
    [loadModel]);

  /** Re-load the current NPC with a different borrowed animation pack. */
  const selectNpcPack = useCallback((path) => {
    const entry = npcEntryRef.current;
    if (!entry) return;
    loadNpcEntry({ ...entry, pack: path || null, keepCamera: true });
  }, [loadNpcEntry]);

  // Cached FFXiMain.dll decrypt tables (zone 0x2E / 0x1C).
  const keyTablesRef = useRef(null);
  const getKeyTables = useCallback(async () => {
    if (keyTablesRef.current) return keyTablesRef.current;
    const settings = settingsRef.current;
    if (!settings?.gamePath) throw new Error('Game path not set');
    // DLL keys are install-specific — always the vanilla game path, not HD.
    const buf = await backend.readFile(`${settings.gamePath}\\FFXiMain.dll`);
    keyTablesRef.current = extractKeyTables(buf);
    return keyTablesRef.current;
  }, []);

  /**
   * Build the zone's particle system (xim ParticleSystem + GlobalDirectory).
   *
   * ROM/0/0.DAT is the shared `syst/effe` tree every zone links into for common
   * meshes, sprites and curves — impact splashes, sparks, lens flares. It's
   * loaded once and cached, since zones swap far more often than it changes.
   */
  const buildParticleSystem = useCallback(async (treeBuf, parsed, environment, settings) => {
    const warnings = [];
    const effectParser = {
      [SEC.EFFECT]: (b, d, s, e) => parseParticleGenerator(b, d, s, e, (m) => warnings.push(m)),
    };
    const zoneParsers = makeParsers(effectParser, true);
    const globalParsers = makeParsers(effectParser, false);

    const treeOf = (buffer, parsers) => {
      const bytes = new Uint8Array(buffer);
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      return buildDatTree(bytes, dv, parseSections(dv), parsers, (m) => warnings.push(m));
    };

    // Zone particle path only needs root+textures. Do NOT stash this as the
    // full globalEffectsRef — loadEffect needs routines from ROM/0/0.DAT too,
    // and an early incomplete cache would permanently drop shared routine links.
    let zoneGlobalRoot = globalEffectsRef.current?.root ?? null;
    let zoneGlobalTextures = globalEffectsRef.current?.textures ?? null;
    if (!zoneGlobalRoot) {
      try {
        const { data: buf } = await backend.readPrefer(gameCandidates('ROM\\0\\0.DAT', settings));
        zoneGlobalRoot = treeOf(buf, globalParsers);
        zoneGlobalTextures = parseDatTextures(buf);
      } catch (e) {
        console.warn('shared effects DAT (ROM/0/0.DAT) unavailable', e);
        zoneGlobalRoot = null;
        zoneGlobalTextures = new Map();
      }
    }

    const system = new ParticleSystem({
      zoneRoot: treeOf(treeBuf, zoneParsers),
      globalRoot: zoneGlobalRoot,
      zoneMeshIdToName: parsed.meshIdToName,
      zoneMeshes: parsed.meshes,
      zoneMeshSections: parsed.meshSections,
      camera: null,                 // supplied by renderer.setParticleSystem
      environment,
      onWarn: (m) => console.debug('[particles]', m),
    });

    const zoneCount = system.registerZoneEffects();
    if (warnings.length) console.debug(`[particles] ${warnings.length} parse warnings`);
    console.debug(`[particles] registered ${zoneCount} zone effects`);
    // Keep ROM/0/0.DAT textures on the system. We must not stash an incomplete
    // globalEffectsRef (no routines), but zone generators still sample shared
    // atlases (torc → torch torch1) that the zone DAT does not carry.
    system.sharedTextures = zoneGlobalTextures ?? new Map();
    return system;
  }, []);

  // ── Assets > Effects ───────────────────────────────────────────────────────

  /** Load ROM/0/0.DAT once — the shared effects tree spell DATs link into. */
  const ensureGlobalEffects = useCallback(async (settings, warnings) => {
    // Must include `routines`. A partial cache (root/textures only) is treated
    // as incomplete and rebuilt so linked 0x03 targets still resolve.
    const cur = globalEffectsRef.current;
    if (cur?.root && cur?.routines) return cur;
    try {
      const { data: buf } = await backend.readPrefer(gameCandidates('ROM\\0\\0.DAT', settings));
      globalEffectsRef.current = {
        root: buildParticleTree(buf, particleParsers(false, warnings), warnings),
        textures: parseDatTextures(buf),
        // Shared routines (mdam, stnm, dada, …) that effect routines invoke by
        // name through their 0x03 commands.
        routines: new Map(parseEffectRoutines(buf).map((r) => [r.id, r])),
      };
    } catch (e) {
      console.warn('shared effects DAT (ROM/0/0.DAT) unavailable', e);
      globalEffectsRef.current = { root: null, textures: new Map(), routines: new Map() };
    }
    return globalEffectsRef.current;
  }, []);

  /**
   * Load and play a standalone spell/ability effect on the empty stage. The DAT
   * is a directory of 0x05 generators plus a 0x07 routine timeline; we build its
   * particle tree, arm the routine, and hand the system to the renderer, which
   * draws the particles at the world origin (no actor rig — see effect.js).
   */
  /**
   * `opts.armOnly` — with keepActorAnim: install the routine for the loop
   * point / Play but do not fire it or rewind the clip (gear swap that kept
   * the current clip running).
   * `opts.keepActorAnim` — the caller (the PC view) is already driving the
   * character and owns the status bar. The Effects view assumes the opposite:
   * it either builds a magic-cast sequence from the routine's 0x05 anim refs
   * and shifts the whole effect to fire on the cast's release frame, or parks
   * the actor on its idle. Both are wrong for a weapon skill, whose motion is
   * the schedule the Characters view is already playing — the cast path
   * retimed it (the full 123-frame routine collapsed to a 42-frame segment)
   * and the windup delayed the particles.
   */
  const loadEffect = useCallback(async (entry, opts = {}) => {
    const keepActorAnim = !!opts.keepActorAnim;
    const settings = settingsRef.current;
    if (!settings?.gamePath) { setStatusText('Set a game path in Settings first.'); return; }
    const rel = normRel(entry.path);
    // The file actually read, once read, so Data Struct and a reload describe what is on
    // the stage. A DAT Browser click passes the clicked file as `entry.abs`, which is read
    // before any HD or pivot copy of the same ROM key. A composed mixer DAT is already
    // absolute (POSIX on macOS/Linux) and lives outside the game folder, so it must not
    // be joined onto it either.
    let abs = entry.abs ? normRel(entry.abs) : (isPosixAbs(rel) ? rel : `${settings.gamePath}\\${rel}`);
    const token = ++effectTokenRef.current;
    // Silence the outgoing effect on the click, not when the new one finishes
    // loading — reading and parsing the DAT takes long enough that the old
    // sounds would otherwise carry on over the new selection. Also covers a
    // load that fails or gets superseded before it can attach.
    weatherAudioRef.current?.stopOneShots();
    rendererRef.current?.particleSystem?.clearEffect();
    setStatusText(`Loading ${entry.name}…`);

    try {
      const cands = gameCandidates(rel, settings);
      const { path: readPath, data: buf } = await backend.readPrefer(entry.abs ? [entry.abs, ...cands] : cands);
      abs = normRel(readPath);
      const parsed = parseEffectRoutines(buf);
      // Its own motion clips, for the caster cues (see buildCasterCues).
      let ownClips = [];
      try { ownClips = parseEntity(buf, rel).animations ?? []; } catch { /* no clips in it */ }
      const warnings = [];
      await ensureGlobalEffects(settings, warnings);
      if (token !== effectTokenRef.current) return;   // superseded by a newer click
      effectClipsRef.current = ownClips;

      // Expand each routine's 0x03 calls now, so picking one from the Schedule
      // combo is just a lookup. A `main` that spawns nothing itself usually
      // delegates to another routine (Cure: main → tgt0) — see flattenRoutine.
      // A blocking link to the caster's own routine (a spell's `3C shbk`) holds
      // the rest for as long as that routine runs on the stage character.
      const byId = new Map(parsed.map((r) => [r.id, r]));
      const globalById = globalEffectsRef.current?.routines ?? null;
      const actorTicks = actorScheduleTicks(modelRef.current, globalById);
      const routines = parsed.map((r) => ({ ...r, flat: flattenRoutine(r, byId, globalById, { actorTicks }) }));

      const tree = buildParticleTree(buf, particleParsers(false, warnings), warnings);
      // The effect's own images; the shared ROM/0/0.DAT set is merged in for
      // rendering (links reach into it) but kept out of the Details listing,
      // which should show what *this* effect ships.
      const ownTextures = parseDatTextures(buf);
      const textures = new Map(ownTextures);
      for (const [name, tex] of globalEffectsRef.current?.textures ?? []) {
        if (!textures.has(name)) textures.set(name, tex);
      }

      const system = new ParticleSystem({
        zoneRoot: tree,
        globalRoot: globalEffectsRef.current?.root ?? null,
        camera: null,
        environment: null,
        onWarn: (m) => console.debug('[effect]', m),
      });
      // `main` is the entry point and must win, even when it isn't first in DAT
      // order — Banishga V declares sub1, main, sub2, so picking "first routine
      // with content" played sub1: half the generators and none of the sounds.
      // Only fall back to another routine when main genuinely plays nothing.
      const playable = (r) => r && r.flat.commands.length > 0;
      const named = routines.find((r) => r.id === 'main');
      // An NPC has no `main`: its routines are event-keyed (dead, atk0, gurd,
      // cast, …) and are fired by the server, not by the clip. So the caller
      // names the one to play and the fallbacks below never apply.
      const asked = opts.routineId
        ? routines.find((r) => r.id === opts.routineId)
        : null;
      // An overlay on the character plays `main` or nothing.
      //
      // A weapon skill keeps its VFX under `main` — every one of the 1,869 PC
      // actions that HAS a `main` plays generators through it, so the fallbacks
      // never fire for a real one. The 430 that don't are motion packs, and
      // theirs are event-keyed exactly like an NPC's: Dual Wield ships out0,
      // in 0, atk0, cnt0, atl0, atr0 … — the schedules the server picks between
      // when a swing lands. "First routine with content" grabbed one anyway, so
      // standing in a battle stance played a damage routine: an attack-left hit
      // burst over an idle character, whatever the Motion was set to.
      const overlay = keepActorAnim && !asked;
      const routine = asked
        ?? (playable(named) ? named : null)
        ?? (overlay ? null : routines.find(playable))
        ?? (overlay ? null : routines[0])
        ?? { id: 'main', flat: { commands: [], sounds: [], anims: [], actorCalls: [] } };

      // Particle- and routine-driven SFX. WeatherAudio's play() is a generic
      // sound-pointer backend; passing no environment keeps its ambient bed out
      // of it, leaving just the effect's own one-shots.
      const audio = getWeatherAudio();
      audio.attach(system, null);
      audio.setEnabled(effectSfxOnRef.current);
      audio.setVolume(effectVolumeRef.current);

      // Decode every scheduled sound BEFORE arming the routine — a cold first
      // play pays read + decode at fire time and lands audibly late no matter
      // how right the schedule is. All routines' sounds, so switching Schedule
      // stays warm too.
      const warmIds = new Set();
      for (const r of routines) {
        for (const s of r.flat.sounds) {
          const ptr = system.areaRoot?.getChildRecursive(s.soundId, SEC.SOUND_POINTER)
            ?? system.globalRoot?.getChildRecursive(s.soundId, SEC.SOUND_POINTER);
          if (ptr) warmIds.add(ptr.soundId);
        }
      }
      if (warmIds.size && effectSfxOnRef.current) {
        await Promise.all([...warmIds].map((id) => audio.warm(id)));
        if (token !== effectTokenRef.current) return;
      }
      let renderer = rendererRef.current;
      let actor = modelRef.current;
      const isOnActor = () => !!(actor && actor.kind !== 'zone' && actor.isRenderable && renderer?.model === actor);
      if (opts.hardLoop && !isOnActor()) {
        // A mix only ever plays on a character. Play mix may have just switched
        // the Action (a weapon-skill motion source), which reloads the model;
        // arming on the empty stage in that window took the branch below and
        // wiped the very character it was meant for. Wait for the load instead.
        const until = performance.now() + 15000;
        while (!isOnActor() && performance.now() < until) {
          await new Promise((resolve) => setTimeout(resolve, 100));
          if (token !== effectTokenRef.current) return;
          renderer = rendererRef.current;
          actor = modelRef.current;
        }
        if (!isOnActor()) { setStatusText('Play mix: no character on stage — open Actors and pick one'); return; }
      }
      const onActor = isOnActor();
      // A PC-view arm is only ever an overlay on a loaded character. If the
      // model isn't up (arming raced the load), stop — the not-on-actor branch
      // below clears the stage and drops modelRef, which would wipe the very
      // character this was meant to decorate.
      if (keepActorAnim && !onActor) return;

      // An Ability Mixer list preview plays exactly what a pick onto its tab
      // takes (effect.js laneSlice): the DAT's own parts by kind (Motion the
      // clips, Effects the visual generators, Sound the sounds), and each link
      // out of the DAT whole, on the lane of what it plays. The character
      // stands idle unless that slice moves it.
      const only = opts.only ?? null;
      const play = only
        ? laneSlice(routine.flat, only, {
          isAudioGen: (id) => (system.areaRoot?.getChildRecursive(id, SEC.EFFECT)
            ?? system.globalRoot?.getChildRecursive(id, SEC.EFFECT))?.def?.particleConfiguration?.linkedDataType === LinkedDataType.Audio,
          linkLane: linkLaneIn(globalEffectsRef.current),
        })
        : routine.flat;

      // Caster animation (see buildCasterCues). The actor keeps pace with the
      // routine's Speed control while its cues drive the clip.
      // An Effects or Sound preview never touches the character: no cast motion,
      // no hand-back to idle. Only a Motion preview moves it.
      const drivesActor = onActor && showCharAnimRef.current && !keepActorAnim
        && (!only || (only === 'motion' && (play.anims.length > 0 || play.actorCalls.length > 0)));
      // The mixer plays a spell's DAT as the game runs it at the finish: no chant first (leadIn).
      const inMixer = leftViewRef.current === 'mixer';
      const { animCues, windup, windupFrom = 0 } = drivesActor ? buildCasterCues(actor, only ? { ...routine, flat: play } : routine, { globalById: globalEffectsRef.current?.routines ?? null, rangeType: rangedInfoRef.current, extraClips: effectClipsRef.current, engaged: inMixer && mixKindRef.current === 'ws', leadIn: !inMixer }) : { animCues: [], windup: 0 };
      if (onActor) renderer.actorFollowsEffect = drivesActor;
      if (onActor && !keepActorAnim && !drivesActor && !only) {
        renderer.setAnimation(actorIdleClip());
        renderer.playing = true;
      }
      // Shift the effect so it fires on the cast's release frame: everything at
      // or after the cast's own tick (all of it for retail, which casts at 0).
      const shift = (arr) => (windup ? arr.map((x) => (x.delay >= windupFrom ? { ...x, delay: x.delay + windup } : x)) : arr);
      // Where a mix's blocking links hold it, for the timeline's cursor and seeks: the
      // stage runs held, the timeline shows the frames compose wrote.
      mixerHoldsRef.current = opts.hardLoop ? (routine.flat.holds ?? []) : [];
      let armed = false;
      const armRoutine = () => system.playEffectRoutine(shift(play.commands), {
        // Only the re-fires overlap; the first arm still clears the stage.
        overlap: keepActorAnim && armed,
        // On a character the effect is re-fired from the animation's loop
        // point (see renderer.onAnimLoop), not looped on its own clock: the
        // routine and the schedule are different lengths on different clocks
        // (60/s ticks vs 30fps frames), so two free-running loops drift apart
        // within a few passes. The Effects view keeps its own toggle.
        // An Effects or Sound preview in the Ability Mixer plays once, whatever
        // the Loop toggle says.
        loop: keepActorAnim || only === 'vfx' || only === 'sound' ? false : effectLoopRef.current,
        // Mixer previews restart once nothing visible is left (+ a short rest)
        // rather than waiting for the last particle to die: the last cue is
        // the hand-back to idle, flat.length the last generator's emit end.
        // Locks and the raw command durations don't count — Berserk's hold
        // command runs to tick 316 while the character is idle from 336 on.
        // A motion-only preview has nothing alive to wait for, so it restarts
        // a short rest after its last clip, as a mix does.
        // A once-through Effects or Sound preview is not over before its last
        // command has fired and had a moment to show: an instant generator would
        // otherwise count as finished on the tick it fires, before any particle.
        // A mix's own end (`total`) is a frame of its DAT; its blocking links hold the
        // routine past it (holdClock), as they hold everything else.
        loopAt: opts.hardLoop
          ? mixLoopAt({ total: opts.loopAt > 0 ? holdClock(routine.flat.holds).toStage(opts.loopAt, true) : opts.loopAt, windup, span: routine.flat.length, animCues, sounds: routine.flat.sounds })
          : only === 'motion' ? mixLoopAt({ windup, span: 0, animCues, sounds: [] })
            : only ? Math.max(1, ...play.commands.map((c) => c.delay + Math.max(c.dur, 1)), ...play.sounds.map((s) => s.delay + 1)) + 30
              : null,
        sounds: shift(play.sounds),
        stops: shift(play.stops ?? []),
        anims: animCues,
        // Routine ticks are 60/s and clips are 30fps, but setAnimation starts at
        // frame 0 either way — the delay is what the effect clock already
        // applied, so nothing is converted here.
        onAnim: (a) => {
          const r = rendererRef.current;
          if (!r || !a.clip) return;
          if (opts.hardLoop) mixerLastCueRef.current = a;
          r.setAnimation(a.clip);
          cueWeaponVis(a);
          r.playing = !r.effectPaused;
        },
        onFinished: keepActorAnim ? null : effectFinishedRef.current,
      });
      // On an actor the effect only ever runs WITH the clip: it fires here
      // only if the clip is playing right now (a fresh action with auto-play,
      // or the FX mode toggled while it runs), and both restart from the top
      // so they stay in phase. Otherwise it is only armed, and the loop point
      // / Play / Reset fire it. So a boot or reload onto a stopped character
      // shows nothing, and a gear swap that carried the clip on mid-cycle
      // (armOnly) neither rewinds the clip nor replays the skill.
      const fireNow = !opts.armOnly && (!keepActorAnim || !!renderer.playing);
      if (fireNow) {
        if (keepActorAnim) renderer.animFrame = 0;
        armRoutine();
        armed = true;
      }
      pcFxReplayRef.current = keepActorAnim ? armRoutine : null;
      // Only the empty stage frames itself (frameEffect), which fly controls
      // would fight. An effect on an actor — a Special, a PC action, an
      // Effects-view spell over a loaded model — frames nothing, so the
      // user's WASD mode and camera must survive picking one.
      if (!onActor) setWasd(false);

      // opts.keepCamera: the actor was just swapped out under a framed shot
      // (ACTORS → None) — leave the orbit exactly where it is.
      const forceViewReset = !opts.keepCamera && forceCamResetOnViewRef.current;
      if (forceViewReset) forceCamResetOnViewRef.current = false;

      if (onActor) {
        // Keep the character mesh; composite particles like a zone weather pass.
        renderer.attachFxToActor = attachFxRef.current;
        renderer.attachEffectSystem(system, textures);
        if (forceViewReset) renderer.resetCamera();
      } else {
        // Empty stage: wipe any prior model and frame the origin once.
        // Assets view switch: full F framing (not keepView of the prior camera).
        const keepCamera = !!opts.keepCamera || (!forceViewReset && renderer.effectMode);
        renderer.setEffectScene(system, textures, keepCamera);
        if (forceViewReset) renderer.frameEffect();
        modelRef.current = null;
      }
      // Status bar + Data Struct always name the effect DAT (even on-actor) —
      // except when the PC view owns them, where the character is the subject
      // and the action DAT is a detail of it.
      if (!keepActorAnim) {
        setModelPath(rel);
        shownPathRef.current = abs;
      }
      // Paired with a character: follow the animation's speed, so the two stay
      // in step. Standalone: the Effects view's own Speed control.
      renderer.effectSpeed = keepActorAnim ? playbackSpeedRef.current : effectSpeedRef.current;
      renderer.effectPaused = false;

      effectRoutinesRef.current = routines;
      // effectEntry is "what the Effects list has selected" — a character
      // action is not that, and letting it through moved the highlight onto a
      // weapon-skill DAT the list does not even contain.
      if (!keepActorAnim) setEffectEntry(entry);
      setEffectRoutines(routines);
      setEffectSchedule(routine.id);
      setEffectTransport('playing');
      if (!keepActorAnim) {
        setSelectedDat(abs.toLowerCase());
        setDataSources([{ id: 'effect', label: rel, path: abs }]);
        if (dataStructOpenRef.current) {
          queueMicrotask(() => dataStructReloadRef.current?.(abs));
        }
      }
      // Details panel: the effect's sprite images (click to view, same as gear
      // textures) plus what the DAT actually contains.
      const dir = tree.getSubDirectories()[0] ?? tree;
      const sheets = dir.collectByTypeRecursive(SEC.SPRITE_SHEET);
      const pmeshes = dir.collectByTypeRecursive(SEC.PARTICLE_MESH);
      const countVerts = (list) => list.reduce(
        (n, r) => n + (r.meshes ?? []).reduce((m, x) => m + (x.count ?? 0), 0),
        0,
      );
      const verts = countVerts(sheets) + countVerts(pmeshes);
      const effectMeta = {
        path: rel,
        category: entry.cat ?? '—',
        generators: routine.flat.commands.length,
        sounds: routine.flat.sounds.length,
        spriteSheets: sheets.length,
        particleMeshes: pmeshes.length,
        onActor,
      };
      const effectTextures = [...ownTextures.values()].map((t) => ({
        name: texLabel(t.name), width: t.width, height: t.height, format: t.format, data: t.data,
      }));
      setTexWindows([]);   // close viewers from the previous effect
      if (onActor) {
        setModelInfo((prev) => ({
          ...(prev ?? { name: entry.name, joints: null, verts: 0, tris: 0, animCount: 0, parts: [] }),
          scheduleCount: routines.length,
          effect: effectMeta,
          // Keep actor textures; append effect sheets for the Details list.
          textures: [
            ...((prev?.textures ?? []).filter((t) => !effectTextures.some((e) => e.name === t.name))),
            ...effectTextures,
          ],
        }));
      } else {
        setModelInfo({
          name: entry.name,
          joints: null,
          verts,
          tris: Math.floor(verts / 3),
          animCount: 0,
          scheduleCount: routines.length,
          textures: effectTextures,
          parts: [],
          effect: effectMeta,
        });
      }
      const genLabel = only === 'motion' ? `${entry.name}  ·  motion`
        : only === 'sound' ? `${entry.name}  ·  ${play.sounds.length + play.commands.length} sounds`
        : play.commands.length
          ? `${entry.name}  ·  ${play.commands.length} generators`
          : `${entry.name}  ·  no particle routine`;
      setStatusText(onActor ? `${genLabel}  ·  on actor` : genLabel);
    } catch (e) {
      console.warn('[effect] load failed', abs, e);
      if (token === effectTokenRef.current) {
        setStatusText(`Effect load failed: ${e.message || e || 'unknown error'}`);
      }
    }
    // getWeatherAudio is declared below this callback, so it can't go in the
    // dependency array without tripping the temporal dead zone. It's a
    // useCallback with no deps — stable for the life of the component — so the
    // captured reference is always the right one.
  }, [ensureGlobalEffects, setWasd]);

  /** Effect SFX level. 0 mutes: the backend stops rather than playing silence. */
  const setMasterVolume = useCallback((v) => {
    const m = Math.min(1, Math.max(0, v));
    masterVolumeRef.current = m;
    setMasterVolumeState(m);
    try { localStorage.setItem('masterVolume', String(m)); } catch { /* quota */ }
    weatherAudioRef.current?.setMaster(m);   // effects and ambient share this bus
    player.setMaster(m);                     // the zone track and the music player
    const sfx = dataSfxRef.current;          // a sound previewed from a list or the mixer
    if (sfx?.gain) sfx.gain.gain.value = m * effectVolumeRef.current;
  }, [player]);

  const setEffectVolume = useCallback((v) => {
    const clamped = Math.min(1, Math.max(0, v));
    effectVolumeRef.current = clamped;
    effectSfxOnRef.current = clamped > 0;
    setEffectVolumeState(clamped);
    try { localStorage.setItem('effectVolume', String(clamped)); } catch { /* quota */ }
    const sfx = dataSfxRef.current;
    if (sfx?.gain) sfx.gain.gain.value = masterVolumeRef.current * clamped;
    const audio = weatherAudioRef.current;
    if (!audio) return;
    audio.setVolume(clamped);
    audio.setEnabled(clamped > 0);
  }, []);

  const setEffectSpeed = useCallback((v) => {
    const clamped = Math.min(2, Math.max(0.1, v));
    effectSpeedRef.current = clamped;
    setEffectSpeedState(clamped);
    if (rendererRef.current) rendererRef.current.effectSpeed = clamped;
  }, []);

  /** The actor's idle clip — every PC and NPC skeleton ships `idl0` or `std0`. */
  const actorIdleClip = useCallback(() => {
    const actor = modelRef.current;
    if (!actor?.animations?.length) return null;
    const ids = actor.animations.map((a) => a.id);
    // The mixer rests the character in the stance its mix plays from in game: a
    // weapon skill from the battle stance (a Battle action or an equipped weapon
    // brings the btl clip), a job ability or spell from idle. Elsewhere the plain
    // idle stays.
    const refs = leftViewRef.current === 'mixer' && mixKindRef.current === 'ws' ? ['btl?', 'idl?'] : ['idl?'];
    for (const ref of refs) {
      const parts = matchAnimRef(ref, ids)
        .map((id) => actor.animations.find((a) => a.id === id))
        .filter(Boolean);
      if (parts.length) return groupAnimations(parts)[0]?.clip ?? null;
    }
    return pickBaseIdle(actor);
  }, []);

  const setPcFxMode = useCallback((mode) => {
    const m = ['mesh', 'both', 'vfx'].includes(mode) ? mode : 'mesh';
    pcFxModeRef.current = m;
    setPcFxModeState(m);
    try { localStorage.setItem('pcFxMode', m); } catch { /* quota */ }
    // Dropping back to mesh-only silences whatever the action was playing;
    // the arming effect below re-fires it for the other two modes.
    if (m === 'mesh') {
      weatherAudioRef.current?.stopOneShots();
      rendererRef.current?.particleSystem?.clearEffect();
      pcFxReplayRef.current = null;
      if (rendererRef.current) {
        rendererRef.current.onAnimLoop = null;
        // Hand the particle clock back to the Effects view's own Speed.
        rendererRef.current.effectSpeed = effectSpeedRef.current;
      }
    }
  }, []);

  /**
   * Re-arm one of the loaded DAT's routines in the Effects view — the Schedule
   * combo, and the Show Character Animation toggle. Bakes the caster cues the
   * same way loadEffect does, so neither has to reload the DAT to pick up the
   * toggle. Not for a PC-view pairing (pcFxReplayRef): that has its own arm.
   */
  const rearmEffectSchedule = useCallback((id) => {
    const renderer = rendererRef.current;
    const system = renderer?.particleSystem;
    if (!system || pcFxReplayRef.current) return;
    const routine = effectRoutinesRef.current.find((r) => r.id === id);
    if (!routine) { system.clearEffect(); setEffectTransport('stopped'); return; }
    const actor = modelRef.current;
    const onActor = !!(actor && actor.kind !== 'zone' && actor.isRenderable && renderer.model === actor);
    const drivesActor = onActor && showCharAnimRef.current;
    const inMixer = leftViewRef.current === 'mixer';
    const { animCues, windup, windupFrom = 0 } = drivesActor ? buildCasterCues(actor, routine, { globalById: globalEffectsRef.current?.routines ?? null, rangeType: rangedInfoRef.current, extraClips: effectClipsRef.current, engaged: inMixer && mixKindRef.current === 'ws', leadIn: !inMixer }) : { animCues: [], windup: 0 };
    if (onActor) {
      renderer.actorFollowsEffect = drivesActor;
      if (!drivesActor) {
        renderer.setAnimation(actorIdleClip());
        renderer.playing = true;
      }
    }
    const shift = (arr) => (windup ? arr.map((x) => (x.delay >= windupFrom ? { ...x, delay: x.delay + windup } : x)) : arr);
    system.playEffectRoutine(shift(routine.flat.commands), {
      loop: effectLoopRef.current,
      sounds: shift(routine.flat.sounds),
      stops: shift(routine.flat.stops ?? []),
      anims: animCues,
      onAnim: (a) => {
        const r = rendererRef.current;
        if (!r || !a.clip) return;
        r.setAnimation(a.clip);
        cueWeaponVis(a);
        r.playing = true;
      },
      onFinished: effectFinishedRef.current,
    });
    renderer.effectPaused = false;
    if (drivesActor) renderer.playing = true;
    setEffectTransport('playing');
  }, [actorIdleClip]);

  const setShowCharAnim = useCallback((on) => {
    showCharAnimRef.current = !!on;
    setShowCharAnimState(!!on);
    try { localStorage.setItem('showCharAnim', on ? '1' : '0'); } catch { /* quota */ }
    // The cue list is baked when the routine is armed, so re-arm the current
    // schedule with the toggle's new value — otherwise Play kept running the
    // old cue-less routine until the effect was reloaded. Off: settle the actor
    // on its idle rather than the bind pose, so a half-played cast is never
    // left frozen, and hand its clock back to the Characters view's Speed.
    const r = rendererRef.current;
    if (!on && r) {
      r.actorFollowsEffect = false;
      r.setAnimation(actorIdleClip());
      r.playing = true;
    }
    if (effectScheduleRef.current) rearmEffectSchedule(effectScheduleRef.current);
  }, [actorIdleClip, rearmEffectSchedule]);

  const setAttachFx = useCallback((on) => {
    attachFxRef.current = !!on;
    setAttachFxState(!!on);
    try { localStorage.setItem('attachFxToChar', on ? '1' : '0'); } catch { /* quota */ }
    if (rendererRef.current) rendererRef.current.attachFxToActor = !!on;
  }, []);

  const setEffectOffset = useCallback((offset) => {
    effectOffsetRef.current = offset;
    setEffectOffsetState(offset);
    try { localStorage.setItem('effectOffset', JSON.stringify(offset)); } catch { /* quota */ }
    if (rendererRef.current) {
      rendererRef.current.effectOffset.x = offset[0];
      rendererRef.current.effectOffset.y = offset[1];
      rendererRef.current.effectOffset.z = offset[2];
    }
  }, []);

  /** Loop toggle: applies to the armed routine immediately, and sticks. */
  const setEffectLoop = useCallback((on) => {
    effectLoopRef.current = !!on;
    setEffectLoopState(!!on);
    try { localStorage.setItem('effectLoop', on ? '1' : '0'); } catch { /* quota */ }
    rendererRef.current?.particleSystem?.setEffectLoop(!!on);
    // setEffectLoop replays a one-shot that had played itself out (but never a
    // stopped one), so the transport must not be left reading "paused".
    const sys = rendererRef.current?.particleSystem;
    if (on && sys && !sys.isEffectFinished()) {
      if (rendererRef.current) rendererRef.current.effectPaused = false;
      setEffectTransport('playing');
    }
  }, []);

  // A one-shot that reaches its end leaves an empty stage, which is the same
  // place Stop leaves it — so the transport reads "stopped" and Play re-runs it.
  effectFinishedRef.current = () => setEffectTransport('stopped');

  /** Play: resume a pause, or re-run a stopped/finished routine from frame 0. */
  const playEffect = useCallback(() => {
    const renderer = rendererRef.current;
    // An empty parked stage has nothing to un-pause, so Play must re-arm it.
    if (renderer?.particleSystem?.isEffectFinished()) {
      renderer.particleSystem.restartEffect();
    }
    if (renderer) {
      renderer.effectPaused = false;
      if (showCharAnimRef.current) renderer.playing = true;
    }
    setEffectTransport('playing');
  }, []);

  /** Pause: freeze the stage exactly as it is — actor included. */
  const pauseEffect = useCallback(() => {
    const r = rendererRef.current;
    if (r) {
      r.effectPaused = true;
      // The cast motion is part of the effect, so it holds too. Only while this
      // feature is driving the actor: otherwise pausing an effect would freeze
      // a clip the user picked by hand from the Anim dropdown.
      if (showCharAnimRef.current) r.playing = false;
    }
    setEffectTransport('paused');
  }, []);

  /** Stop: clear the stage and rewind, leaving the routine ready for Play. */
  const stopEffect = useCallback(() => {
    const renderer = rendererRef.current;
    renderer?.particleSystem?.stopEffect();
    if (renderer) {
      renderer.effectPaused = false;
      // The routine was driving the actor: rest it on the idle instead of
      // leaving it looping whichever cue it was on — a held wind-up montage
      // replaying its snap forever.
      if (renderer.actorFollowsEffect && modelRef.current) {
        const idle = actorIdleClip();
        if (idle) { renderer.setAnimation(idle); renderer.playing = true; }
      }
    }
    setEffectTransport('stopped');
  }, [actorIdleClip]);

  const changeEffectSchedule = useCallback((id) => {
    setEffectSchedule(id);
    effectScheduleRef.current = id;
    rearmEffectSchedule(id);
  }, [rearmEffectSchedule]);

  /** Reset: restart the routine from frame 0 (speed reset is handled by onSpeed). */
  const restartEffect = useCallback(() => {
    const renderer = rendererRef.current;
    renderer?.particleSystem?.restartEffect();
    if (renderer) renderer.effectPaused = false;
    setEffectTransport('playing');
  }, []);

  /** Close Data Struct particle preview modal (does not touch the main view). */
  const closeFxPreview = useCallback(() => {
    fxPreviewTokenRef.current += 1;
    const prev = fxPreview;
    prev?.system?.clearEffect?.();
    setFxPreview(null);
  }, [fxPreview]);

  /**
   * Data Struct ParticleGenerator row → floating modal with its own WebGL canvas.
   * Builds a private ParticleSystem from the inspect buffer so the main zone /
   * effect view is left alone.
   */
  const openDataParticle = useCallback(async (res) => {
    const genId = String(res?.id ?? '').replace(/\0/g, '').trim();
    if (!genId) {
      setStatusText('ParticleGenerator has no id');
      return;
    }
    const token = ++fxPreviewTokenRef.current;
    const title = genId;
    // Drop any previous preview system before opening a new one.
    setFxPreview((prev) => {
      prev?.system?.clearEffect?.();
      return { genId, title, system: null, textures: null, error: '', loading: true };
    });
    raiseModal('fx');
    setStatusText(`Loading particle ${genId}…`);

    try {
      if (!dataBufRef.current) {
        throw new Error('No DAT buffer — reopen Data Struct on this file');
      }
      const settings = settingsRef.current;
      if (!settings?.gamePath) throw new Error('Game path not set');

      const warnings = [];
      await ensureGlobalEffects(settings, warnings);
      if (token !== fxPreviewTokenRef.current) return;

      const isZone = modelRef.current?.kind === 'zone';
      const live = rendererRef.current?.particleSystem;
      const tree = buildParticleTree(
        dataBufRef.current,
        particleParsers(isZone, warnings),
        warnings,
      );
      // Live zone system stores sections as Map<id, section[]>; constructor wants a flat list.
      let zoneMeshSections = [];
      if (live?.zoneMeshSections instanceof Map) {
        for (const list of live.zoneMeshSections.values()) zoneMeshSections.push(...list);
      } else if (Array.isArray(live?.zoneMeshSections)) {
        zoneMeshSections = live.zoneMeshSections;
      }
      const system = new ParticleSystem({
        zoneRoot: tree,
        globalRoot: globalEffectsRef.current?.root ?? null,
        // Mesh-linked zone gens need the live zone mesh tables when available.
        zoneMeshIdToName: live?.zoneMeshIdToName ?? new Map(),
        zoneMeshes: live?.zoneMeshes ?? new Map(),
        zoneMeshSections,
        camera: null,
        environment: null,
        onWarn: (m) => console.debug('[fx-preview]', m),
      });

      const ownTextures = parseDatTextures(dataBufRef.current);
      const textures = new Map(ownTextures);
      for (const [name, tex] of globalEffectsRef.current?.textures ?? []) {
        if (!textures.has(name)) textures.set(name, tex);
      }

      // Direct register at origin (not main-view routine path).
      const armed = armGeneratorPreview(system, genId);
      if (token !== fxPreviewTokenRef.current) {
        system.clearEffect();
        return;
      }
      const note = armed.live > 0
        ? `${armed.live} particles`
        : (armed.gen?.invalid ? 'generator invalid' : 'armed · waiting for emit');
      setFxPreview({
        genId, title, system, textures, error: '', loading: false, note,
      });
      setStatusText(`Particle ${genId} · ${note}`);
    } catch (e) {
      console.error('ParticleGenerator preview failed', e);
      if (token !== fxPreviewTokenRef.current) return;
      const msg = e?.message ?? String(e);
      setFxPreview({ genId, title, system: null, textures: null, error: msg, loading: false });
      setStatusText(`Particle ${genId}: ${msg}`);
    }
  }, [ensureGlobalEffects, raiseModal]);

  /** Data Struct ZoneMesh row → floating unlit mesh preview. */
  const openDataZoneMesh = useCallback((res) => {
    const tag = (res?.id && String(res.id).trim()) || res?.detail || 'ZoneMesh';
    const key = `zmesh:${res?.offset ?? tag}`;
    const title = tag;

    const pushWin = (partial) => {
      setZmeshWindows((prev) => {
        const i = prev.findIndex((w) => w.key === key);
        if (i >= 0) {
          const copy = prev.slice();
          copy[i] = { ...copy[i], ...partial, title };
          const [hit] = copy.splice(i, 1);
          copy.push(hit);
          raiseModal(`zmesh:${hit.id}`);
          return copy;
        }
        const id = ++zmeshIdRef.current;
        raiseModal(`zmesh:${id}`);
        return [...prev, {
          id, key, title, mesh: null, textures: null, loading: false, error: '', cascade: prev.length, ...partial,
        }];
      });
    };

    pushWin({ mesh: null, textures: null, loading: true, error: '' });
    setStatusText(`Reading ${title}…`);

    (async () => {
      try {
        if (!dataBufRef.current) {
          throw new Error('No DAT buffer — reopen Data Struct on this file');
        }
        const keys = await getKeyTables();
        if (!keys?.table1 || !keys?.table2) throw new Error('FFXiMain.dll keys missing (check game path)');
        const parsed = parseZoneMeshAt(dataBufRef.current, res?.offset ?? 0, keys);
        const prims = parsed?.prims ?? [];
        if (!prims.length) throw new Error('No render geometry in this ZoneMesh');
        const textures = parseDatTextures(dataBufRef.current);
        const mesh = { meshName: parsed.meshName || title, prims };
        pushWin({ mesh, textures, loading: false, error: '' });
        const tris = prims.reduce((n, p) => n + (p.positions?.length || 0) / 3, 0);
        setStatusText(`${mesh.meshName} · ${tris.toLocaleString()} tris`);
      } catch (e) {
        console.error('ZoneMesh open failed', e);
        const msg = e?.message ?? String(e);
        pushWin({ mesh: null, textures: null, loading: false, error: msg });
        setStatusText(`ZoneMesh: ${msg}`);
      }
    })();
  }, [getKeyTables, raiseModal]);

  /**
   * Zone BGM from the server's zone_settings (baked by `xi mv update --only zone-music`).
   * Each zone names a day and a night track; id 0 means genuine silence, which
   * is why Valkurm Dunes and Qufim Island have no daytime music.
   *
   * Resolving is cheap and happens on zone load / time change; *decoding* is not
   * (ATRAC3 shells out to vgmstream), so playback is left to an explicit press
   * of the play button rather than firing automatically on every zone load.
   */
  const resolveZoneTrack = useCallback(async (zoneId, isNight) => {
    if (zoneId == null) { setZoneTrack(null); return; }
    if (!zoneMusicRef.current) {
      try {
        zoneMusicRef.current = (await loadListOrNull('zone_music.json')) ?? {};
      } catch { zoneMusicRef.current = {}; }
    }
    const entry = zoneMusicRef.current[String(zoneId)];
    const track = isNight ? (entry?.night ?? entry?.day) : (entry?.day ?? entry?.night);
    setZoneTrack(track?.root ? { ...track, isNight } : null);
  }, []);

  /** Play (or stop) the resolved zone track. */
  const toggleZoneMusic = useCallback(async () => {
    const p = playerRef.current;
    const track = zoneTrackRef.current;
    if (!p) return;
    if (!track) { p.stop(); return; }

    const rel = `${track.root}\\win\\music\\data\\${track.file}`;
    const path = await backend.resolvePrefer(gameCandidates(rel, settingsRef.current));
    if (p.current?.path === path && p.playing) { p.pause(); return; }
    if (p.current?.path === path) { p.resume(); return; }

    try {
      await p.play({
        file: track.file,
        path,
        root: track.root,
        num: String(track.id),
        name: track.name ?? `music${String(track.id).padStart(3, '0')}`,
      });
    } catch (e) {
      console.warn('zone music failed', e);
      setStatusText(`Zone music failed: ${e.message ?? e}`);
    }
  }, []);

  /**
   * Ambient weather audio. The context is created lazily on first use because
   * browsers refuse to start one before a user gesture.
   */
  const getWeatherAudio = useCallback(() => {
    if (weatherAudioRef.current) return weatherAudioRef.current;
    let ctx = null;
    weatherAudioRef.current = new WeatherAudio({
      getContext: () => {
        if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
      },
      loadSound: async (relPath) => {
        const settings = settingsRef.current;
        if (!settings?.gamePath) return null;
        const abs = await backend.resolvePrefer(gameCandidates(relPath, settings));
        const buffer = await backend.readFile(abs);
        const header = parseAudioHeader(buffer);
        const audioCtx = weatherAudioRef.current.getContext();
        // The loop point is a property of the source file, so it survives
        // whichever decoder runs. Without it an ambient bed replays its intro
        // on every cycle and clicks.
        const loopStart = header?.loopStartSec ?? 0;
        // ATRAC3 needs the native decoder via vgmstream; ADPCM/PCM decode here.
        if (header?.sampleFormat === FMT_ATRAC3) {
          const wav = await backend.decodeVgmstream(abs);
          return { buffer: await audioCtx.decodeAudioData(wav), loopStart };
        }
        return { buffer: toAudioBuffer(audioCtx, buffer).audioBuffer, loopStart };
      },
    });
    weatherAudioRef.current.setMaster(masterVolumeRef.current);
    return weatherAudioRef.current;
  }, []);

  /** Persist the live camera for the zone currently on screen (if any). */
  const persistCurrentZoneCamera = useCallback(() => {
    const key = zoneCamKeyRef.current;
    const cam = rendererRef.current?.camera;
    if (!key || !cam || modelRef.current?.kind !== 'zone') return;
    writeZoneCamera(key, cam.snapshot());
  }, []);

  // Keep the last zone pose across app quit / tab close.
  useEffect(() => {
    const onHide = () => persistCurrentZoneCamera();
    window.addEventListener('pagehide', onHide);
    window.addEventListener('beforeunload', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('beforeunload', onHide);
    };
  }, [persistCurrentZoneCamera]);

  /**
   * Load a zone DAT into the viewport (Assets > Zones).
   * opts.keepCamera / opts.cameraSnap — skip the default fit (HD reload).
   * Otherwise restores the last saved camera for this zone, if any.
   */
  const loadZone = useCallback(async (zone, opts = {}) => {
    // `remember: false` keeps a one-off preview out of the session restore.
    const { keepCamera = false, cameraSnap = null, remember = true } = opts;
    const settings = settingsRef.current;
    if (!settings?.gamePath) {
      setStatusText('Game path not set — open Settings first.');
      return;
    }
    // Leaving another zone — remember where the camera was.
    persistCurrentZoneCamera();
    const rel = zoneDatRelPath(zone.path);
    const displayName = zone.name || rel;
    const key = zoneCamKey(zone);
    const gen = ++loadGenRef.current;
    const stillCurrent = () => gen === loadGenRef.current;
    const releaseOverlay = () => {
      if (overlayGenRef.current === gen) endLoad();
    };
    try {
      beginLoad(displayName, 'Reading DAT…');
      overlayGenRef.current = gen;
      player.stop();
      // `zone.abs`: a DAT Browser click, read as the clicked file before any HD or pivot copy.
      const zoneCands = gameCandidates(rel, settings);
      const [{ data: datBuf, path: resolvedAbs }, keyTables] = await Promise.all([
        backend.readPrefer(zone.abs ? [zone.abs, ...zoneCands] : zoneCands),
        getKeyTables(),
      ]);
      if (!stillCurrent()) { releaseOverlay(); return; }
      stepLoad('Decrypting zone…');
      // Yield so the overlay can paint before the heavy CPU work.
      await yieldToPaint();
      if (!stillCurrent()) { releaseOverlay(); return; }
      // parseZone decrypts the 0x2E/0x1C chunks in place, so the DAT tree needs
      // its own copy of the bytes taken before that happens.
      const treeBuf = datBuf.slice(0);
      const parsed = parseZone(datBuf, keyTables);
      // Keep raw placements for Data Struct ZoneDef clicks (before model filters).
      zonePlacementsRef.current = Array.isArray(parsed.placements)
        ? parsed.placements.map((p, i) => ({
          index: p.index ?? i,
          meshId: p.meshId || '',
          subAreaLink: p.subAreaLink ?? null,
          pos: p.pos || [0, 0, 0],
          rot: p.rot || [0, 0, 0],
          scale: p.scale || [1, 1, 1],
        }))
        : null;

      // Xim terrain lighting + procedural sky dome from the 0x2F environment.
      // EnvironmentManager owns the clock and the weather cross-fade; the panel
      // drives it rather than re-resolving the DAT on every change.
      let environment = null;
      let terrainLit = null;
      let skyDome = null;
      let envs = null;
      let weather0 = null;
      const time0 = 12 * 60;
      try {
        const byRoot = parseEnvironmentsByRoot(treeBuf);
        envs = byRoot.get('weat') ?? new Map();
        environment = new EnvironmentManager(byRoot, {
          fadeSeconds: clampWeatherFadeMs(settingsRef.current?.weatherFadeMs) / 1000,
        });
        environment.setTimeMinutes(time0);
        weather0 = environment.getWeather();
        terrainLit = environment.getTerrainLighting();
        skyDome = environment.getSkyDome();
      } catch (e) { console.warn('environment parse failed', e); }
      zoneEnvsRef.current = envs;

      // Live particle system: zone effects (water, spray, fountains) plus the
      // active weather's effects, driven by the ported xim runtime.
      stepLoad('Loading effects…');
      let particleSystem = null;
      try {
        particleSystem = await buildParticleSystem(treeBuf, parsed, environment, settings);
        if (environment) environment.particleSystem = particleSystem;
        // The weather set is activated after the renderer attaches its camera —
        // sun/moon generators read the camera as they're constructed.
      } catch (e) { console.warn('particle system init failed', e); }
      if (!stillCurrent()) { releaseOverlay(); return; }
      // Sub-areas: each 'm' volume's geometry lives in a DAT of its own (see
      // mergeSubAreas). Always read, so Graphics › Sub-areas flips without a
      // reload; one that won't resolve or read leaves its stand-ins drawn.
      let subAreaParts = [];
      if (parsed.subAreas?.length) {
        stepLoad('Loading sub-areas…');
        try {
          const { byFid } = await loadMergedTables(settings, dataTablesRef);
          const loaded = await Promise.all(parsed.subAreas.map(async ({ id }) => {
            const subRel = byFid.get(subAreaFileId(id));
            if (!subRel) return null;
            try {
              const { data } = await backend.readPrefer(gameCandidates(subRel, settings));
              return { id, rel: subRel, parsed: parseZone(data, keyTables) };
            } catch (e) {
              console.warn(`sub-area ${id} (${subRel}) failed`, e);
              return null;
            }
          }));
          subAreaParts = loaded.filter(Boolean).sort((a, b) => a.id - b.id);
        } catch (e) { console.warn('sub-areas unavailable', e); }
        if (!stillCurrent()) { releaseOverlay(); return; }
      }
      stepLoad('Baking placements…');
      await yieldToPaint();
      if (!stillCurrent()) { releaseOverlay(); return; }
      const model = zoneToModel(mergeSubAreas(parsed, subAreaParts), displayName, {
        subAreas: zoneSubAreasRef.current,
      });
      // Built at highest detail; drop to the placed variants when LOD is on.
      if (zoneLodRef.current) setZoneLodMode(model, true);
      if (!model.isRenderable) {
        releaseOverlay();
        setStatusText(`${displayName} — no renderable mesh`);
        return { ok: false, reason: 'no renderable mesh' };
      }

      stepLoad('Uploading to GPU…');
      if (!stillCurrent()) { releaseOverlay(); return; }
      // Shared-effect textures live in ROM/0/0.DAT, not the zone; fold them in
      // so particles linking to them have something to sample. Prefer the map
      // buildParticleSystem already parsed — globalEffectsRef is only filled
      // after the Effects view loads, so using it here left zone VFX untextured.
      const sharedTex = particleSystem?.sharedTextures ?? globalEffectsRef.current?.textures;
      for (const tex of sharedTex?.values() ?? []) {
        if (tex?.name && !model.textures.has(tex.name)) model.textures.set(tex.name, tex);
      }
      modelRef.current = model;
      const renderer = rendererRef.current;
      renderer.setFloorTexture(null);   // actor floor plane doesn't apply to zones
      setSelectedFloor('');
      // Always push lighting (fallback when the DAT has no 0x2F / indoor default).
      renderer.setTerrainLighting(terrainLit || terrainLightingFromEnv(null, time0));
      renderer.setSkyDome(skyDome);
      renderer.skyWeather = weather0;

      // Camera: HD reload keeps the live pose; re-open restores the last pose
      // for this zone; first visit fits + optional auto-WASD.
      // A stand-alone prop (Mog House furniture: meshes, no placement table) is
      // framed fresh in orbit every time, the way a model is.
      const isProp = !!model.isProp;
      const saved = keepCamera ? (cameraSnap || null) : (isProp ? null : readZoneCamera(key));
      if (isProp && wasdRef.current) setWasd(false);
      renderer.setModel(model, !!saved);
      // Zones default to fly/WASD (incl. pre-production MZB zones from the file
      // browser). A saved orbit pose still restores the eye, but we keep fly
      // unless the user turned Auto-WASD off in Settings.
      const wantFly = !isProp && settingsRef.current?.autoWasdZones !== false;
      if (saved) {
        const mode = wantFly ? 'fly' : (saved.mode === 'orbit' ? 'orbit' : 'fly');
        wasdRef.current = mode === 'fly';
        setWasdState(mode === 'fly');
        try { localStorage.setItem('wasd', mode === 'fly' ? '1' : '0'); } catch { /* quota */ }
        renderer.camera.restore({ ...saved, mode });
        if (mode === 'fly') renderer.camera.setMode('fly');
      } else if (wantFly) {
        // setModel already fitted in orbit; seat fly on that eye.
        setWasd(true);
        renderer.fitCamera();
      }

      // setModel clears any previous system, so attach after it. Attaching also
      // installs the camera adapter, which the weather generators need.
      renderer.setParticleSystem(particleSystem, environment);
      environment?.activateInitialWeather();
      // Catalog every listable 0x05 (zone + all weather folders) for Objects → VFX.
      particleSystem?.rebuildEffectCatalog?.();
      zoneEnvManagerRef.current = environment;
      if (particleSystem && environment) {
        const audio = getWeatherAudio();
        audio.attach(particleSystem, environment);
        // Zone ambient uses sfxVolume / sfxOn (Weather panel), not the effect-viewer volume.
        audio.setVolume(sfxVolumeRef.current);
        audio.setEnabled(!!sfxOnRef.current && sfxVolumeRef.current > 0);
        renderer.weatherAudio = audio;
        renderer.showSoundMarkers = localStorage.getItem('soundMarkers') === '1';
      }

      // Zone BGM. FFXI treats 18:00–06:00 as night for music purposes.
      zoneMusicIdRef.current = zone.id ?? null;
      const hour = Math.floor((environment?.getTimeMinutes() ?? time0) / 60);
      resolveZoneTrack(zone.id, hour < 6 || hour >= 18);
      setSelectedDat(resolvedAbs.toLowerCase());
      setModelPath(rel);
      shownPathRef.current = resolvedAbs;
      sourcePathRef.current = resolvedAbs;
      // Mesh + Event/Dialog/NPC companions for Data Struct multi-DAT.
      try {
        const tables = await loadMergedTables(settingsRef.current, dataTablesRef);
        let zonesList = [];
        zonesList = (await loadListOrNull('zones.json')) ?? [];
        const bundle = buildZoneDatBundle(rel, tables, zonesList);
        const gp = settingsRef.current.gamePath;
        const src = (bundle.dats?.length ? bundle.dats : [{ key: 'zone', label: 'DAT', rel, fileId: bundle.fileId }])
          .map((d) => ({
            id: d.key,
            label: d.fileId != null ? `${d.label} — ${d.rel} (#${d.fileId})` : `${d.label} — ${d.rel}`,
            path: `${gp}\\${normRel(d.rel)}`,
            fileId: d.fileId,
            rel: d.rel,
          }));
        for (const s of model.subAreas ?? []) {
          const fileId = subAreaFileId(s.id);
          src.push({
            id: `subarea-${s.id}`,
            label: `Sub-area ${s.id} — ${s.rel} (#${fileId})`,
            path: `${gp}\\${normRel(s.rel)}`,
            fileId,
            rel: s.rel,
          });
        }
        setDataSources(src);
      } catch {
        setDataSources([{ id: 'zone', label: rel, path: resolvedAbs }]);
      }
      // Keep Data Struct in sync when switching zones while the overlay is open.
      if (dataStructOpenRef.current) {
        // loadDatData is declared later; call through a stable ref.
        queueMicrotask(() => dataStructReloadRef.current?.(resolvedAbs));
      }
      zoneCamKeyRef.current = key;
      animsRef.current = [];
      setAnims([]);
      setSchedules([]);
      setCurrentAnim('');
      setCurrentSchedule('');
      setPlayingState(false);
      renderer.setAnimation(null);
      renderer.playing = false;

      const zs = model.zoneStats ?? {};
      // Skybox = gradient dome and/or cloud shells. Indoor star/sun discs alone
      // don't count — those zones get the "No Skybox" weather notice.
      const hasClouds = (model.zoneDraws ?? []).some(
        (d) => d.layer === 'sky' && !d.celestial && !d.positioned,
      );
      const hasSky = !!skyDome || hasClouds;
      setHasCollision(!!model.collision?.positions?.length);
      setHasSkybox(hasSky);
      setWeatherList(envs ? listWeathers(envs) : []);
      setWeather(weather0 || '');
      setTimeMinutes(time0);
      setShowCollision(false);
      setShowNavmesh(false);
      renderer.showCollision = false;
      renderer.showNavmesh = false;
      // Settings › Auto Enable Weather (default on): a zone comes up with its
      // sky and weather running even when the last one had them switched off.
      // Loading an entity parks `skybox` at '0' (entities have no sky), so
      // without this the preference reads as "user wants no weather" and every
      // zone after a model view opened bare. Off = honour the saved toggle.
      const autoWeather = settingsRef.current?.autoWeatherZones !== false;
      setSkybox(hasSky && (autoWeather || localStorage.getItem('skybox') !== '0'));
      // Unplaced: always drawable; default hidden via per-row userHidden eyes.
      renderer.showUnplaced = true;
      for (const p of model.zonePlacements ?? []) {
        if (p.kind === 'unplaced') p.userHidden = true;
      }
      // Meshes a zone generator draws spinning on the same spot (Rabao's
      // windmill wheel) come off the static layer, or they show twice.
      const yielded = particleSystem
        ? yieldPlacementsToEffects(model, particleSystem.listEffects()) : 0;
      if (yielded) {
        renderer._rebuildZoneSpinners();
        console.debug(`[zone] ${yielded} placement(s) left to particle generators`);
      }
      if (yielded || (model.zonePlacements ?? []).some((p) => p.kind === 'unplaced')) {
        rebuildZoneDraws(model);
        renderer.reloadZoneBatches(model);
      }
      // Navmesh: Settings → Navmesh Folder, else public/navmesh/<ZoneName>.nav.
      setHasNavmesh(false);
      loadZoneNavmesh(displayName, { folder: settingsRef.current?.navmeshPath }).then((nav) => {
        if (modelRef.current !== model) return; // zone changed
        if (nav) {
          renderer.setNavmesh(nav);
          setHasNavmesh(true);
        } else {
          renderer.setNavmesh(null);
          setHasNavmesh(false);
        }
      }).catch(() => { setHasNavmesh(false); });
      setObjectGroups(model.objectGroups ?? []);
      setHasDoors((model.zoneDoors?.length ?? 0) > 0);
      setDoorsOpen(false);
      setEffectGroups(particleSystem?.listEffectGroups?.() ?? []);
      setSoundGroups(particleSystem?.listSoundGroups?.() ?? []);
      setSfxListTick((n) => n + 1);
      setPlcSelected('');
      // Objects comes up only when it was the panel last in use (the
      // zoneActorKey effect settles Actors); a fresh launch keeps it down.
      setPlcOpen(rightPanelPrefRef.current === 'objects');
      // Fresh zone — drop edit history / originals from the previous area.
      plcUndoRef.current = [];
      plcOriginalRef.current = new Map();
      setModelInfo({
        name: displayName,
        joints: 1,
        verts: zs.vertexCount ?? 0,
        tris: zs.triCount ?? 0,
        animCount: 0,
        scheduleCount: 0,
        textures: [...model.textures.values()].map((t) => ({
          name: t.name, width: t.width, height: t.height, format: t.format, data: t.data,
        })),
        parts: [],
        zone: {
          id: zone.id,
          path: rel,
          meshCount: zs.meshCount,
          placementCount: zs.placementCount,
          placementTotal: zs.placementTotal,
          objectTypes: zs.objectTypes,
          skippedWild: zs.skippedWild ?? 0,
          skippedMissing: zs.skippedMissing ?? 0,
          envCount: zs.envCount ?? 0,
          subAreaCount: zs.subAreaCount ?? 0,
          subAreaPlacements: zs.subAreaPlacements ?? 0,
          collTris: zs.collTris ?? 0,
        },
      });
      setTexWindows([]);
      releaseOverlay();
      setStatusText('');   // zone stats live in Details
      if (remember) {
        try {
          localStorage.setItem(LAST_DAT_KEY, JSON.stringify({
            kind: 'zone',
            zone: { id: zone.id, name: zone.name, path: zone.path },
          }));
        } catch { /* quota */ }
      }
      return { ok: true };
    } catch (err) {
      console.error(err);
      releaseOverlay();
      if (stillCurrent()) setStatusText(`${displayName} — failed: ${err.message ?? err}`);
      return { ok: false, reason: err.message ?? String(err) };
    }
  }, [getKeyTables, beginLoad, stepLoad, endLoad, setWasd, buildParticleSystem, getWeatherAudio, resolveZoneTrack, persistCurrentZoneCamera]);

  // Character composer (Assets > Characters) — shared by the left panel and
  // the Animation panel Action combo.
  const pcPartsRef = useRef([]);
  const poseRef = useRef(null);             // Full Pose composition, or null if not a character
  const pcIsoKeysRef = useRef(new Set());   // slot keys isolated in the composer
  const applyPcIsolation = useCallback((keys, parts) => {
    if (parts) pcPartsRef.current = parts;
    pcIsoKeysRef.current = keys ?? new Set();
    const r = rendererRef.current;
    if (!r) return;
    r.setMeshSourceFilter(keys?.size ? pcIsolationPaths(keys, pcPartsRef.current) : null);
  }, []);
  // Effects ACTORS panel can drive the same PC composer as Assets > Characters.
  const [effectActorTab, setEffectActorTab] = useState('pc'); // 'none' | 'pc' | 'npc'
  const effectActorTabRef = useRef(effectActorTab);
  effectActorTabRef.current = effectActorTab;
  // Set by the ACTORS tabs: the next character load is a swap under the
  // user's shot, not a cold boot, so it holds the camera even from an empty stage.
  const effectActorSwapRef = useRef(false);
  // setModel clears particles — re-arm the Effects-list pick on the new actor
  // without touching the orbit (user lined the shot up already).
  const rearmEffectOnActor = useCallback(() => {
    const fx = effectEntryRef.current;
    if (!fx || leftViewRef.current !== 'effects') return;
    loadEffect(fx, { keepCamera: true });
  }, [loadEffect]);
  const loadEffectNpc = useCallback((entry) => {
    setEffectActorTab('npc');
    effectActorTabRef.current = 'npc';
    forceCamResetOnViewRef.current = false;   // a pending view-switch fit would override keepCamera
    Promise.resolve(loadNpcEntry({ ...entry, keepCamera: true })).then(rearmEffectOnActor);
  }, [loadNpcEntry, rearmEffectOnActor]);
  // Re-arm the composed mix on the actor after a race or gear change reloads the
  // character (assigned once mixerPlay exists). Like an action change, that reload is
  // async and would otherwise leave the old mix wiped until the user scrubs the timeline.
  const mixerRearmRef = useRef(null);
  const loadEffectPc = useCallback((entry) => {
    setEffectActorTab('pc');
    effectActorTabRef.current = 'pc';
    // Hold the camera when swapping the actor under an already-framed shot, but
    // not on a cold boot into Effects: there is nothing to preserve then, and
    // keeping the default camera left the actor off-centre until F was pressed.
    const keepCamera = leftViewRef.current === 'effects'
      && (!!modelRef.current || effectActorSwapRef.current);
    effectActorSwapRef.current = false;
    if (keepCamera) forceCamResetOnViewRef.current = false;
    Promise.resolve(loadNpcEntry({ ...entry, keepCamera })).then(rearmEffectOnActor).finally(() => {
      const resolve = mixerReloadWaitRef.current;
      mixerReloadWaitRef.current = null;
      resolve?.();
      // A user-driven reload (race or gear change), not one mixerPlayRecipe already awaits
      // (it holds the resolver): re-compose the mix on stage for the new character.
      if (!resolve) mixerRearmRef.current?.();
    });
  }, [loadNpcEntry, rearmEffectOnActor]);
  const pc = useCharacter({
    enabled: (leftView === 'pc' || leftView === 'effects' || leftView === 'mixer') && !!settings?.gamePath,
    onLoad: (entry) => {
      // In Effects the composer only drives the stage while its tab is up —
      // an NPC or an empty stage must not be replaced by a gear tweak.
      if (leftViewRef.current === 'effects' || leftViewRef.current === 'mixer') {
        if (effectActorTabRef.current === 'pc') loadEffectPc(entry);
      } else loadNpcEntry(entry);
    },
    onError: (msg) => setStatusText(msg),
    onIsolationChange: applyPcIsolation,
  });
  pcRef.current = pc;

  /**
   * Play the current PC action's own effect routine when the mode asks for it.
   *
   * A weapon skill's DAT holds its particle generators, keyframes, sound
   * pointers AND its motion schedule in one file (Eagle Eye Shot: 11 generators,
   * 2 sound pointers, and `main` doubling as the animation routine). It is
   * already loaded for the motion, so playing the VFX is just handing the same
   * path to `loadEffect`, which composites onto the actor whenever a renderable
   * model is up.
   *
   * Basic/Battle stance entries point at the shared race and battle DATs, which
   * carry no routines — those are skipped so switching stance doesn't try to
   * arm an effect that isn't there.
   */
  // Resolved to primitives on purpose: `pc.actionEntries` is rebuilt on every
  // render, so depending on the array itself would re-arm the effect (and
  // re-read the DAT) on every render instead of only when the action changes.
  const fxEntry = (pc.actionEntries ?? []).find((a) => a.id === pc.action);
  // Borrowed animation packs for the loaded NPC, and the one in play.
  const npcEntryRef = useRef(null);
  const [npcPacks, setNpcPacks] = useState([]);
  const [npcPack, setNpcPack] = useState('');

  // The routines an NPC's own DAT ships, and which of them the user picked.
  // Nothing plays until one is chosen: see the note in loadEffect on why there
  // is no sensible default.
  const [npcFxRoutines, setNpcFxRoutines] = useState([]);
  const [npcFxRoutine, setNpcFxRoutine] = useState('');

  // An entity keeps its effect routines inside its own model DAT, which is as
  // true of a DAT the browser opened as of one picked in Assets > NPCs — the
  // Home Point is the same object either way, and the browser used to offer
  // none of the controls for it. `browserKind === 'entity'` (classifyDat's name for
  // a skeleton/mesh DAT) keeps zones, images and audio out; the pure effect DATs
  // the browser opens already take the dedicated `effect` path in loadFromTree.
  const entityFxSource = leftView === 'npc'
    || (leftView === 'files' && browserKind === 'entity');

  useEffect(() => {
    setNpcFxRoutine('');
    if (!entityFxSource || !modelPath) { setNpcFxRoutines([]); return undefined; }
    let live = true;
    (async () => {
      const settings = settingsRef.current;
      if (!settings?.gamePath) return;
      try {
        const rel = normRel(modelPath);
        const { data: buf } = await backend.readPrefer(gameCandidates(rel, settings));
        if (!live) return;
        setNpcFxRoutines(parseEffectRoutines(buf).map((r) => r.id));
      } catch {
        if (live) setNpcFxRoutines([]);
      }
    })();
    return () => { live = false; };
  }, [entityFxSource, modelPath]);

  /**
   * Is the loaded pack the motion actually selected?
   *
   * A Special loads its pack AND selects the pack's clip, but the pack's other
   * clips stay in the model afterwards — so picking a plain animation must not
   * leave the pack's routine armed. It did: Play re-fired the Special's VFX and
   * sound over an unrelated clip.
   */
  const npcPackActive = (() => {
    if (leftView !== 'npc' || !npcPack || currentSchedule) return false;
    const p = npcPacks.find((x) => x.path === npcPack);
    return !!p && (p.clips ?? []).some((c) => animDisplayName(c) === currentAnim);
  })();

  // An NPC keeps its effect routines inside the model DAT itself - a trust like
  // Iroha carries dozens - so the actor's own path is the effect source. A PC
  // keeps its routines in a separate DAT per action.
  const fxPath = entityFxSource
    // A pack ships its skill's whole VFX bundle under a `main` routine, so it
    // is the effect source whenever one is loaded — the same shape as a PC
    // action DAT. Otherwise fall back to a routine picked out of the model.
    ? ((npcPackActive ? npcPack : null) || (npcFxRoutine && modelPath) || null)
    : ((!pc.action || String(pc.action).startsWith('syn:'))
      ? null
      : (fxEntry?.paths?.[0] ?? null));
  const fxName = entityFxSource ? 'NPC effect' : (fxEntry?.label ?? 'Action effect');

  useEffect(() => {
    if (!(FX_VIEWS.has(leftView) || entityFxSource) || pcFxMode === 'mesh' || !fxPath) return;
    const r = rendererRef.current;
    if (r) {
      // Re-fire on every loop point. The previous pass is not torn down (see
      // playEffectRoutine's `overlap`), so a routine whose particles outlive
      // its emit span — Eagle Eye Shot's hit lands after the draw ends — plays
      // out over the top of the next pass instead of being cut off.
      r.onAnimLoop = () => pcFxReplayRef.current?.();
    }
    // A gear swap that carried the clip on mid-cycle: re-arm only. The clip
    // was not restarted, so the routine must not be either.
    const armOnly = actorContinuedRef.current;
    actorContinuedRef.current = false;
    loadEffect({ path: fxPath, name: fxName },
      {
        keepActorAnim: true,
        armOnly,
        routineId: entityFxSource && !npcPackActive ? npcFxRoutine : null,
      });
    return () => {
      const rr = rendererRef.current;
      if (rr) rr.onAnimLoop = null;
      // Take the routine off the stage as well as disarming it. Leaving it
      // running meant a Special's VFX carried on over whatever was selected
      // next, and Play re-fired it.
      rr?.particleSystem?.stopEffect?.();
      pcFxReplayRef.current = null;
    };
    // fxName is only a label; leaving it out keeps a relabel from re-reading.
    // actorLoadTick is the ordering dependency — see setActorLoadTick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pcFxMode, fxPath, leftView, entityFxSource, npcFxRoutine, npcPackActive, loadEffect, actorLoadTick]);

  /**
   * Weapon visibility: which weapon DATs sit on the renderer's deny-list.
   *
   * The game shows and hides weapons by slot (wep0 main, wep1 sub, wep2
   * ranged) from the schedule it is playing — ShowHideWeapon (0x75) and
   * LockConstrainDrive (0x89) tags, mostly reached through the shared `hw*`
   * helpers in ROM/0/0.DAT; js/weaponVis.js cites the client code. At rest the
   * hands are shown and the ranged weapon stowed (the game keeps a bow scaled
   * to 0 until a routine draws it). This effect fixes the static part — view,
   * VFX-only mode, the slot paths, the config fallback — and applyWeaponVis
   * evaluates the motion's tags at the current frame.
   */
  useEffect(() => {
    const r = rendererRef.current;
    if (!r?.setHiddenSources) return;
    weaponVisKeyRef.current = '';
    const weaponView = leftView === 'pc' || leftView === 'effects' || leftView === 'mixer';
    if (!FX_VIEWS.has(leftView) && !weaponView) { weaponBaseRef.current = null; r.setHiddenSources(null); return; }

    // VFX Only hides the whole character rather than clearing the model: the
    // effect stays bound to the actor's joints, so it plays where it belongs
    // instead of collapsing to the origin. One combined set, because the
    // weapon rules and this share the renderer's single deny-list.
    if (pcFxModeRef.current === 'vfx') {
      weaponBaseRef.current = null;
      // An NPC is a single DAT, so its own path is the whole mesh set.
      r.setHiddenSources(leftView === 'npc'
        ? (modelPath ? [modelPath] : null)
        : pcMeshPathsRef.current);
      return;
    }
    // The rules below are PC composer concerns only. Paths the rendered model
    // does not contain are inert on the deny-list, so an NPC shown in the
    // Effects view is untouched by the composer's slots.
    if (leftView === 'npc') { weaponBaseRef.current = null; r.setHiddenSources(null); return; }
    const cfg = pc.rangedDisplay;
    const rangedInUse = !!cfg && ((cfg.showForActionGroups ?? []).includes(pc.actionGroup)
      || (cfg.showForActions ?? []).includes(pc.actionLabel));
    weaponBaseRef.current = {
      slots: { [SLOT.main]: pc.mainPaths ?? [], [SLOT.sub]: pc.subPaths ?? [], [SLOT.range]: pc.rangedPaths ?? [] },
      rangedInUse,
    };
    applyWeaponVis(r.animFrame ?? 0);
  }, [pc.rangedDisplay, pc.rangedPaths, (pc.mainPaths ?? []).join('|'), (pc.subPaths ?? []).join('|'), pc.actionGroup, pc.actionLabel, leftView, pcFxMode, modelPath, applyWeaponVis]);   // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * The Characters view's motion → its weapon tags. A schedule carries its own
   * and those of the routines it links (`casm` → `hwmg`); a raw clip takes the
   * tags of every schedule that plays it — `yu1` is only ever played by the
   * archery start routine, so it gets that routine's LockConstrainDrive.
   * `engaged` stands in for the client's GetGameStatus() == 1: Base Anim set
   * to Battle, or a clip that is not a resting one (pose.js draws the weapons
   * by the same rule). The Effects and Mixer views set this from their cues.
   */
  useEffect(() => {
    // Those views drive the actor from effect cues (cueWeaponVis) — unless
    // the Mixer's Animation Preview has the stage, which plays like this view.
    if (leftView === 'effects' || (leftView === 'mixer' && !mixerPreviewRef.current)) return undefined;
    let live = true;
    const compute = () => {
      const model = modelRef.current;
      const schedById = new Map((model?.schedules ?? []).map((sc) => [sc.id, sc]));
      const ctx = { schedById, globalById: globalEffectsRef.current?.routines ?? null, rangeType: rangedInfoRef.current };
      let vis = [];
      let end = 0;
      let clip = null;
      if (currentSchedule) {
        const sched = schedById.get(currentSchedule);
        if (sched) {
          vis = collectVis(sched, ctx);
          clip = resolveScheduleClip(model, sched);
          end = clip?.lengthInFrames ?? 0;
        }
      } else if (currentAnim) {
        clip = animsRef.current.find((g) => g.id === currentAnim)?.clip ?? null;
        const ids = new Set(clip ? (clip.parts ?? [clip.id]) : []);
        for (const sc of model?.schedules ?? []) {
          if ((sc.commands ?? []).some((c) => (c.clipIds ?? []).some((id) => ids.has(id)))) vis.push(...collectVis(sc, ctx));
        }
        vis.sort((a, b) => a.delay - b.delay);
        end = clip?.lengthInFrames ?? 0;
      }
      const engaged = engagedFor(clip);
      if (rendererRef.current) rendererRef.current.actorEngaged = engaged;
      const clipIds = clip ? [clip.id, ...(clip.parts ?? [])].map(String) : [];
      const emote = !!pcRef.current?.actionIsEmote && clipIds.length > 0
        && !isRestingClip(clip) && !clipIds.every((id) => /^btl/i.test(id));
      weaponVisRef.current = { vis, end, engaged, emote };
      weaponVisKeyRef.current = '';
      applyWeaponVis(rendererRef.current?.animFrame ?? 0);
    };
    compute();
    // The `hw*` helpers live in ROM/0/0.DAT, which the Characters view has not
    // necessarily loaded yet (the Effects view fetches it): load it once and
    // evaluate again with the links resolved. `root` is the completeness
    // check ensureGlobalEffects itself uses — a failed fetch leaves an empty
    // routines map behind, which must not count as loaded.
    if (!globalEffectsRef.current?.root && settingsRef.current?.gamePath) {
      ensureGlobalEffects(settingsRef.current, []).then(() => { if (live) compute(); });
    }
    return () => { live = false; };
  }, [currentAnim, currentSchedule, baseAnim, schedules, leftView, pc.actionGroup, pc.engagedDisplay, applyWeaponVis, ensureGlobalEffects, engagedFor]);   // eslint-disable-line react-hooks/exhaustive-deps

  // --- Character Creation (high-poly RT/SHAPE + SQLE models) ----------------

  const [crInfo, setCrInfo] = useState(null);
  // Auto-detected poses inside the long sequence, and which one is playing
  // (-1 = the whole clip). Picking one only re-windows the driver, no reload.
  const [crSegments, setCrSegments] = useState([]);
  const [crSegment, setCrSegment] = useState(-1);
  // The camera is framed once, on the first model this view shows. Every later
  // race/face/equipment/animation change keeps whatever view you set up — you
  // are comparing them, so yanking the camera each time is worse than useless.
  const crFramedRef = useRef(false);
  // Authored camera track: which of the two cameras, whether it is driving, and
  // the built track (kept in refs so the loader can read them without redoing).
  const [crHasCamera, setCrHasCamera] = useState(false);
  const [crCameraOn, setCrCameraOnState] = useState(false);
  const [crCameraIndex, setCrCameraIndexState] = useState(0);
  const crCameraOnRef = useRef(false);
  const crCameraRef = useRef(0);
  const crCameraTrackRef = useRef(null);
  // Orbit pose to hand back when cinematic camera is turned off (cinematic
  // forces camera.mode = 'fly' every frame — leaving that stuck breaks orbit).
  const crOrbitSnapRef = useRef(null);
  const setCrCameraOn = useCallback((on) => {
    crCameraOnRef.current = on;
    setCrCameraOnState(on);
    const r = rendererRef.current;
    if (!r) return;
    const cam = r.camera;
    if (on) {
      // Capture the user's orbit framing before the track takes over.
      crOrbitSnapRef.current = cam.snapshot();
      r.creationCamera = crCameraTrackRef.current;
      return;
    }
    r.creationCamera = null;
    cam.fovDegrees = fovRef.current;
    cam.renderDistance = renderDistanceRef.current;
    // Always return to orbit — creation is an orbit view; fly mode would make
    // drag update lookDir while eye stays frozen at the last cinematic shot.
    if (wasdRef.current) {
      setWasd(false); // setWasd(false) → setMode('orbit')
    } else {
      cam.setMode('orbit');
    }
    const snap = crOrbitSnapRef.current;
    if (snap) {
      cam.restore({ ...snap, mode: 'orbit' });
    } else if (r.creationDriver) {
      const seq = r.creationDriver.sequenceBounds();
      if (seq) cam.fit(seq.min, seq.max);
      else r.fitCamera();
    } else {
      r.fitCamera();
    }
    crOrbitSnapRef.current = null;
  }, [setWasd]);
  const setCrCameraIndex = useCallback((i) => {
    crCameraRef.current = i;
    setCrCameraIndexState(i);
  }, []);
  // Assembled model cache: switching only the animation swaps motion drivers
  // without re-reading and re-building the mesh/material DATs.
  const crModelCacheRef = useRef({ key: '', model: null });
  const crMotionCacheRef = useRef(new Map());   // rel path -> parsed motion

  const loadCreation = useCallback(async (desc) => {
    const settings = settingsRef.current;
    if (!settings?.gamePath) { setStatusText('Game path not set — open Settings first.'); return; }
    const gen = ++loadGenRef.current;
    const stillCurrent = () => gen === loadGenRef.current;
      let bodyMeshRel = desc.bodyMesh;
      let bodyMatRel = desc.bodyMat;
      const headVar = desc.headVariant ?? 0;
      let modelKey = [bodyMeshRel, bodyMatRel, desc.headMesh, desc.headMat, desc.headY, headVar].join('|');
      let rebuild = crModelCacheRef.current.key !== modelKey || !crModelCacheRef.current.model;
      const showOverlay = rebuild;
      const releaseOverlay = () => { if (showOverlay && overlayGenRef.current === gen) endLoad(); };
      try {
        if (showOverlay) {
          beginLoad(desc.name, 'Reading DAT…');
          overlayGenRef.current = gen;
        } else {
          setStatusText(`Loading ${desc.name}…`);
        }
        const readRel = async (rel) => (await backend.readPrefer(gameCandidates(rel, settings))).data;

        const buildWith = async (meshRel, matRel) => {
          const [bodyMesh, bodyMat, headMesh, headMat] = await Promise.all([
            readRel(meshRel),
            readRel(matRel).catch(() => null),
            readRel(desc.headMesh),
            readRel(desc.headMat).catch(() => null),
          ]);
          stepLoad('Building model…');
          await yieldToPaint();
          const built = buildCreationModel([
            { mesh: bodyMesh, mat: bodyMat, isBody: true },
            {
              mesh: headMesh, mat: headMat, isBody: false,
              offsetY: desc.headY, variantIndex: headVar,
            },
          ], desc.name);
          if (!built.isRenderable) throw new Error('no displayable creation geometry');
          return built;
        };

      let model = crModelCacheRef.current.model;
      if (rebuild) {
        model = await buildWith(bodyMeshRel, bodyMatRel);
        if (!stillCurrent()) { releaseOverlay(); return; }
        crModelCacheRef.current = { key: modelKey, model };
      }

      const readMotion = async (rel) => {
        const cache = crMotionCacheRef.current;
        if (!cache.has(rel)) cache.set(rel, parseSqleMotion(await readRel(rel)));
        return cache.get(rel);
      };

      // Matched body/head motion pair. Prefer the Equipment body the user
      // chose; only fall back to altBody when channels truly cannot pair
      // (should be rare after equip↔clip pairing in CreationList).
      let driver = null;
      let motions = null;
      let usedAlt = false;
      if (desc.motions) {
        if (showOverlay) stepLoad('Reading motion…');
        const [bodyMo, headMo] = await Promise.all([
          readMotion(desc.motions.body).catch(() => null),
          readMotion(desc.motions.head).catch(() => null),
        ]);
        if (!stillCurrent()) { releaseOverlay(); return; }
        motions = { body: bodyMo, head: headMo };
        driver = new CreationAnimator(model, [bodyMo, headMo]);
        if (!driver.compatible && desc.allowAltBody && desc.altBodyMesh) {
          const alt = await buildWith(desc.altBodyMesh, desc.altBodyMat);
          if (!stillCurrent()) { releaseOverlay(); return; }
          const altDriver = new CreationAnimator(alt, [bodyMo, headMo]);
          if (altDriver.compatible) {
            model = alt;
            bodyMeshRel = desc.altBodyMesh;
            bodyMatRel = desc.altBodyMat;
            modelKey = [bodyMeshRel, bodyMatRel, desc.headMesh, desc.headMat, desc.headY, headVar].join('|');
            crModelCacheRef.current = { key: modelKey, model };
            driver = altDriver;
            rebuild = true;
            usedAlt = true;
          }
        }
        if (!driver.compatible) driver = null;
      }

      if (!stillCurrent()) { releaseOverlay(); return; }
      player.stop();
      const renderer = rendererRef.current;
      modelRef.current = model;
      if (renderer.model !== model) renderer.setModel(model, crFramedRef.current);

      let camera = null;
      let cueCount = null;
      if (driver) {
        renderer.creationDriver = driver;
        driver.bind(renderer);
        renderer.setAnimation(driver.clip);
        // Frame the whole performance, not the bind pose it starts from — but
        // only the first time, so later changes leave the camera alone.
        const seq = driver.sequenceBounds();
        if (seq) {
          if (!crFramedRef.current) renderer.camera.fit(seq.min, seq.max);
          renderer.snapFloorToFeet({ min: seq.min, max: seq.max, footY: seq.max[1] });
        }
        crFramedRef.current = true;
        renderer.playing = settingsRef.current?.autoPlay ?? false;
        setPlayingState(renderer.playing);
        setCrSegments([]);
        setCrSegment(-1);

        // Authored camera track — only the long sequence has one.
        // Auto-enable: most of the retail presentation is camera motion.
        if (desc.anim === 'seq') {
          const race = CREATION_RACES.find((r) => r.id === desc.raceId);
          const cams = creationCameraPaths(race);
          const pick = cams[crCameraRef.current] ?? cams[0];
          if (pick) {
            const [fovMo, matMo] = await Promise.all([
              readMotion(pick.fov).catch(() => null),
              readMotion(pick.matrix).catch(() => null),
            ]);
            const built = buildCreationCamera(fovMo, matMo);
            if (built && Math.abs(built.frameCount - driver.frameCount) <= 1) camera = built;
          }
          const meta = CREATION_SEQUENCE_META[desc.raceId];
          if (meta?.cue) {
            try {
              const cues = parseCreationCues(await readRel(meta.cue));
              cueCount = cues?.events?.length ?? 0;
            } catch { /* optional */ }
          }
        }
        setCrHasCamera(!!camera);
        crCameraTrackRef.current = camera;
        // Do not auto-drive the cinematic camera — skeleton pose must be
        // judged in orbit view. User can still toggle it on.
        renderer.creationCamera = crCameraOnRef.current ? camera : null;
      } else {
        renderer.creationDriver = null;
        renderer.setAnimation(null);
        restoreCreationBind(renderer);
        renderer.playing = false;
        setPlayingState(false);
        setCrSegments([]);
        setCrSegment(-1);
        crFramedRef.current = true;
        setCrHasCamera(false);
        crCameraTrackRef.current = null;
        renderer.creationCamera = null;
      }
      appliedPlayRef.current = { kind: null, id: '' };
      setAnims([]);
      setSchedules([]);
      setCurrentAnim('');
      setCurrentSchedule('');
      setModelPath(desc.name);
      setSelectedDat(desc.bodyMesh.toLowerCase());
      shownPathRef.current = `${settings.gamePath}\\${normRel(desc.bodyMesh)}`;
      sourcePathRef.current = shownPathRef.current;

      {
        const absOf = (rel) => `${settings.gamePath}\\${normRel(rel)}`;
        const src = [];
        const seen = new Set();
        const push = (id, label, rel) => {
          if (!rel) return;
          const k = normRel(rel).toLowerCase();
          if (seen.has(k)) return;
          seen.add(k);
          src.push({ id, label, path: absOf(rel) });
        };
        push('bodyMesh', 'Body mesh', bodyMeshRel);
        push('bodyMat', 'Body material', bodyMatRel);
        push('headMesh', 'Head mesh', desc.headMesh);
        push('headMat', 'Head material', desc.headMat);
        if (desc.motions) {
          push('motionBody', 'Motion (body)', desc.motions.body);
          push('motionHead', 'Motion (head)', desc.motions.head);
        }
        const raceDef = CREATION_RACES.find((r) => r.id === desc.raceId);
        if (raceDef?.cameras) {
          raceDef.cameras.forEach((pair, i) => {
            push(`cam${i}fov`, `Camera ${i + 1} FOV`, pair[0]);
            push(`cam${i}mat`, `Camera ${i + 1} matrix`, pair[1]);
          });
        }
        const meta = CREATION_SEQUENCE_META[desc.raceId];
        if (meta?.cue) push('cue', 'Sequence cues', meta.cue);
        if (meta?.actions) push('actions', 'Action table', meta.actions);
        setDataSources(src);
      }

      const cr = model.creation;
      setCrInfo({
        bones: cr.bones.length,
        verts: cr.groups.reduce((n, g) => n + g.vertCount, 0),
        shapes: cr.groups.length,
        motion: desc.motions ? {
          kind: motions?.body?.kind ?? 'frame',
          frames: motions?.body?.frameCount ?? 0,
          duration: motions?.body?.duration ?? 0,
          fps: motions?.body?.fps ?? 30,
          body: desc.motions.body,
          head: desc.motions.head,
          compatible: !!driver,
          movingBones: driver?.movingBoneCount ?? 0,
          totalBones: cr.bones.length,
          repaired: driver?.repairedFrames ?? 0,
          cues: cueCount,
          leadIn: 0,
        } : null,
      });
      releaseOverlay();
      const mismatch = desc.motions && !driver
        ? ` — motion channels (${motions?.body?.channelCount ?? '?'}/${motions?.head?.channelCount ?? '?'})`
          + ` don't match the skeleton pair (${cr.channelSums.join('/')}); showing bind pose`
        : '';
      setStatusText(driver
        ? `${desc.name} — ${driver.frameCount.toLocaleString()} frames, ${driver.duration.toFixed(1)}s`
          + (desc.anim === 'seq' && camera ? ' · camera on' : '')
          + (cueCount != null ? ` · ${cueCount} cues` : '')
          + (usedAlt ? ' · body swapped to match clip skeleton' : '')
        : `${desc.name}${desc.motions ? mismatch : ' — A-pose'}`);
    } catch (err) {
      console.error(err);
      releaseOverlay();
      if (stillCurrent()) setStatusText(`${desc.name} — failed: ${err.message ?? err}`);
    }
  }, [beginLoad, stepLoad, endLoad, player]);

  const cr = useCreation({
    enabled: leftView === 'creation' && !!settings?.gamePath,
    onLoad: loadCreation,
    onError: (msg) => setStatusText(msg),
  });

  // --- zone preview launch -------------------------------------------------

  // Why the launch zone couldn't be opened (minimal mode has no status bar to
  // say it in).
  const [launchError, setLaunchError] = useState('');
  // --weather / --time / --clock, applied once the zone's environment is up.
  const pendingLaunchSceneRef = useRef(null);

  /**
   * Open the zone named on the launch line: a DAT path (game-relative,
   * `game/ROM/…`, or absolute) or a zone id. Called on startup, and again after
   * the game path is filled in — a preview launch on a fresh install should
   * still land on its zone rather than the demo model.
   */
  const openLaunchZone = useCallback(async () => {
    const opts = launchRef.current;
    if (!opts?.zone) return false;
    const raw = String(opts.zone).trim();
    let zones = [];
    zones = (await loadListOrNull('zones.json')) ?? [];

    let zone;
    if (/^\d+$/.test(raw)) {
      const hit = zones.find((z) => z.id === Number(raw));
      if (!hit) {
        setLaunchError(`No zone with id ${raw}.`);
        setStatusText(`Zone id ${raw} not found.`);
        return false;
      }
      zone = { id: hit.id, name: hit.name, path: hit.path };
    } else {
      const s = settingsRef.current;
      const rel = launchZoneRel(raw, [s?.pivotPath, s?.hdPath, s?.gamePath]);
      // Prefer the baked entry: it carries the zone name and the id the BGM
      // lookup needs. An unlisted DAT (a prototype zone) still opens by path.
      const hit = zones.find((z) => zoneDatRelPath(z.path).toLowerCase() === rel.toLowerCase());
      zone = hit
        ? { id: hit.id, name: hit.name, path: hit.path }
        : { id: null, name: rel, path: `game/${rel.replace(/\\/g, '/')}` };
    }

    setLaunchError('');
    pendingLaunchSceneRef.current = (opts.weather || opts.timeMinutes != null || opts.clock)
      ? { weather: opts.weather, timeMinutes: opts.timeMinutes, clock: opts.clock }
      : null;
    // A preview is a side trip — don't overwrite the session's last-opened DAT.
    const result = await loadZone(zone, { remember: !opts.minimal });
    if (result?.ok === false) {
      pendingLaunchSceneRef.current = null;
      setLaunchError(`Could not open ${zone.name} — ${result.reason}.`);
      return false;
    }
    // The window is the preview of one zone; name it so in the taskbar.
    if (opts.minimal) document.title = `${zone.name} — XI Model Viewer`;
    if (settingsRef.current?.autoWasdZones !== false) setWasd(true);
    return true;
  }, [loadZone, setWasd]);

  // Prefetch AppData notes so the status-bar Notes badge is accurate.
  useEffect(() => {
    loadNotes().then(() => setDatNotesTick((n) => n + 1)).catch(() => {});
  }, []);

  // --- startup -------------------------------------------------------------

  useEffect(() => {
    (async () => {
      try {
        const saved = localStorage.getItem('gamePath');
        const gamePath = (saved || (await backend.defaultGamePath())).trim();
        const initialSettings = loadSettings(gamePath);
        setSettings(initialSettings);
        // Mirror to the ref now: setSettings won't reach it until the next
        // render, but loadImage() below reads settingsRef.current this tick.
        settingsRef.current = initialSettings;

        // Nothing to read from yet: the first run walks them through it. A
        // preview window has no room for a wizard, so it still gets Settings.
        if (!gamePath) {
          if (minimal) {
            showSettingsError('Game path not set. Browse to your FINAL FANTASY XI install folder.', 'gamepath');
            setSettingsOpen(true);
            setStatusText('Set a game path in Settings to get started.');
            return;
          }
          // The wizard is this launch's greeting; About must not stack on it.
          try { localStorage.setItem('booted', '1'); } catch { /* quota */ }
          setSetupOpen(true);
          setBootSync(false);
          setStatusText('Welcome — point the viewer at your FINAL FANTASY XI folder.');
          return;
        }

        // Past the wizard: the background syncs and the About greeting are on.
        setBootSync(true);
        if (!minimal && localStorage.getItem('booted') !== '1') {
          try { localStorage.setItem('booted', '1'); } catch { /* quota */ }
          setHelpOpen(true);
        }

        try {
          await backend.listDir(gamePath);
        } catch {
          showSettingsError(`Game path not found:\n${gamePath}`, 'gamepath');
          setSettingsOpen(true);
          setStatusText('Game path not found — open Settings to fix it.');
          return;
        }

        // Launched as a zone preview — that zone is the whole session; the
        // last-opened DAT and the restored page have no say in it.
        if (launchRef.current?.zone) {
          await openLaunchZone();
          return;
        }

        // Flat views (Images/Music/SFX) own no 3D model, so reopening on one
        // must NOT resurrect the last character behind it. Restore what that
        // page was showing instead and skip the model load entirely.
        const restoredView = localStorage.getItem(LAST_VIEW_KEY);
        if (restoredView === 'images') {
          try {
            const img = JSON.parse(localStorage.getItem(LAST_IMAGE_KEY) || 'null');
            if (img?.path) await loadImage(img);
          } catch { /* stale/corrupt entry — just show the list */ }
          return;
        }
        // Lists that own no model on boot — don't resurrect the last DAT behind them.
        if (restoredView === 'music' || restoredView === 'sfx' || restoredView === 'database') return;
        // Effects: boot to a quiet stage. Nothing is armed or played until the
        // user picks something. This used to replay the last effect so a reload
        // landed on a live preview, but that fires particles and sound at
        // startup for a routine nobody asked for — including a character action
        // that happened to run through the same loader.
        if (restoredView === 'effects') {
          setWasd(false);
          rendererRef.current?.frameEffect?.();
          return;
        }

        // Prefer the last successfully loaded DAT; fall back to the default demo model.
        let paths = null;
        let name = null;
        let lastOpts = null;
        let lastNpc = null;
        let lastZone = null;
        try {
          const last = JSON.parse(localStorage.getItem(LAST_DAT_KEY) || 'null');
          if (last?.kind === 'zone' && last.zone?.path) {
            lastZone = last.zone;
          } else if (last?.paths?.length) {
            // Probe with HD fallback so a pack-only DAT still restores.
            const probeRel = relFromAbs(last.paths[0], initialSettings);
            await backend.readPrefer(
              probeRel !== last.paths[0] ? gameCandidates(probeRel, initialSettings) : [last.paths[0]],
            );
            paths = last.paths;
            name = last.name || relativeName(last.paths[last.paths.length - 1]);
            lastOpts = last.opts ?? null;
            lastNpc = last.npc?.paths?.length ? last.npc : null;
          }
        } catch { /* stale path or corrupt entry */ }

        if (lastZone) {
          // A zone opened from the DAT Browser is hosted in-place there via
          // browserKind; only send the user to Assets > Zones if that is where
          // they were. Reloading used to yank DAT Browser sessions to Zones.
          if (restoredView === 'files') setBrowserKind('zone');
          else setLeftView('zones');
          await loadZone(lastZone);
          // Restoring a zone on launch puts you back in a walkable world, so
          // give the fly controls back — loadZone only auto-enables them for a
          // zone it has no saved camera for, which never happens on a reload.
          if (!modelRef.current?.isProp && settingsRef.current?.autoWasdZones !== false) setWasd(true);
          return;
        }

        // Views that load their own content on arrival must not race the
        // restored/default DAT: it resolves later and replaces what they put
        // on screen (Character Creation came up showing ROM/5/3.DAT).
        if (!SELF_LOADING_VIEWS.has(leftViewRef.current)) {
          if (!paths) {
            paths = [`${gamePath}\\${DEFAULT_DAT_SUFFIX}`];
            name = DEFAULT_DAT_SUFFIX;
          }
          // An NPC goes back through its list entry so the Specials (borrowed
          // anim packs) come with it; a plain loadModel of the same paths
          // shows the model with an empty pack list.
          if (lastNpc) await loadNpcEntry(lastNpc);
          else await loadModel(paths, name, lastOpts ?? {});
          setRevealTarget(paths[paths.length - 1].toLowerCase());
        }
      } catch (err) {
        console.error(err);
        // Fell over before the wizard/settings decision: the background syncs
        // are not part of what failed, so let them run.
        setBootSync((v) => (v === null ? true : v));
        setStatusText(`Startup failed: ${err.message ?? err}`);
      }
    })();
  // loadImage is declared below this effect; the async body closes over it safely,
  // but listing it in deps would hit the temporal dead zone on first render.
  }, [loadModel, loadNpcEntry, loadZone, loadEffect, setWasd, openLaunchZone]);

  // Debug/verification hook (used by the headless capture flow)
  useEffect(() => {
    window.xi = {
      renderer: rendererRef.current,
      loadDat: (p) => loadModel([p], p),
      loadModel,
      loadZone,
      getModel: () => modelRef.current,
      clearDatCache: clearDatParseCache,
    };
  }, [loadModel, loadZone]);

  // --- texture windows -----------------------------------------------------

  const openTexture = useCallback((tex, opts = {}) => {
    const initialPos = opts.initialPos || null;
    setTexWindows((prev) => {
      const i = prev.findIndex((w) => w.tex.name === tex.name);
      if (i >= 0) {
        const next = prev.slice();
        const [w] = next.splice(i, 1);
        next.push(initialPos ? { ...w, initialPos } : w);
        raiseModal(`tex:${w.id}`);
        return next;
      }
      const id = ++texIdRef.current;
      raiseModal(`tex:${id}`);
      return [...prev, { id, tex, cascade: id - 1, initialPos }];
    });
  }, [raiseModal]);

  const closeTexture = useCallback((id) => {
    setTexWindows((prev) => prev.filter((w) => w.id !== id));
  }, []);

  const focusTexture = useCallback((id) => {
    raiseModal(`tex:${id}`);
    setTexWindows((prev) => {
      const i = prev.findIndex((w) => w.id === id);
      if (i < 0 || i === prev.length - 1) return prev;
      const next = prev.slice();
      const [w] = next.splice(i, 1);
      next.push(w);
      return next;
    });
  }, [raiseModal]);

  // Escape closes the topmost overlay (modals → skeleton/tex windows).
  // Data Struct is handled later (after its state is declared).
  // Cinematic mode (Camera Sequencer) hides the whole UI — Esc must restore it
  // first, including when HMR left body.cinematic stuck with no sequencer mounted.
  useEffect(() => {
    const exitCinematicIfStuck = () => {
      if (!document.body.classList.contains('cinematic')) return false;
      document.body.classList.remove('cinematic');
      return true;
    };
    // View › Hide UI: Esc is the only way back (a focus change must not undo it).
    const exitHiddenUi = () => {
      if (!document.body.classList.contains('ui-hidden')) return false;
      document.body.classList.remove('ui-hidden');
      return true;
    };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (setupOpen) { e.preventDefault(); return; }   // first-run setup: no way out but finishing
      if (exitCinematicIfStuck()) { e.preventDefault(); return; }
      if (exitHiddenUi()) { e.preventDefault(); return; }
      if (batchOpen) {
        if (!batchRunningRef.current) setBatchOpen(false);
        e.preventDefault();
        return;
      }
      if (exportSpec) { setExportSpec(null); e.preventDefault(); return; }
      if (settingsOpen) { setSettingsOpen(false); e.preventDefault(); return; }
      if (helpOpen) { setHelpOpen(false); e.preventDefault(); return; }
      if (datNotesOpen) { setDatNotesOpen(false); e.preventDefault(); return; }
      if (fxPreview) {
        closeFxPreview();
        e.preventDefault();
        return;
      }
      if (zmeshWindows.length > 0) {
        setZmeshWindows((prev) => prev.slice(0, -1));
        e.preventDefault();
        return;
      }
      if (dataTableWindows.length > 0) {
        setDataTableWindows((prev) => prev.slice(0, -1));
        e.preventDefault();
        return;
      }
      if (uiEgWindows.length > 0) {
        setUiEgWindows((prev) => prev.slice(0, -1));
        e.preventDefault();
        return;
      }
      if (uiMenuWindows.length > 0) {
        setUiMenuWindows((prev) => prev.slice(0, -1));
        e.preventDefault();
        return;
      }
      if (routeWindows.length > 0) {
        setRouteWindows((prev) => prev.slice(0, -1));
        e.preventDefault();
        return;
      }
      if (zdefWindows.length > 0) {
        setZdefWindows((prev) => prev.slice(0, -1));
        e.preventDefault();
        return;
      }
      if (skelWindows.length > 0) {
        setSkelWindows((prev) => prev.slice(0, -1));
        e.preventDefault();
        return;
      }
      if (texWindows.length > 0) {
        setTexWindows((prev) => prev.slice(0, -1));
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey, true);
    // Stuck cinematic after crash/HMR: any focus back to the window clears it.
    const onVis = () => {
      if (document.visibilityState === 'visible') exitCinematicIfStuck();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [exportSpec, batchOpen, setupOpen, settingsOpen, helpOpen, datNotesOpen, texWindows.length, skelWindows.length, zdefWindows.length, zmeshWindows.length, routeWindows.length, uiMenuWindows.length, uiEgWindows.length, dataTableWindows.length, fxPreview, closeFxPreview, explorerOpen]);

  // --- handlers ------------------------------------------------------------

  /** Base Anim mode. Re-lays the current selection over the new resting clip. */
  const setBaseAnim = (mode) => {
    setBaseAnimState(mode);
    baseAnimRef.current = mode;
    try { localStorage.setItem('baseAnim', mode); } catch { /* quota */ }
    const r = rendererRef.current;
    const model = modelRef.current;
    if (!r || !model) return;
    const applied = appliedPlayRef.current;
    const frame = r.animFrame;
    if (applied?.kind === 'schedule') {
      const sched = model.schedules?.find((sc) => sc.id === applied.id);
      if (sched?.clipIds?.length) {
        r.setAnimation(asMontage(model, scheduleClip(model, sched), mode), { frame });
      }
      return;
    }
    // Nothing selected yet: with a base on, the resting clip is what plays.
    const entry = animsRef.current.find((g) => g.id === applied?.id)
      ?? (mode === 'none' ? null : animsRef.current.find((g) => g.id === (mode === 'btl' ? 'btl' : 'idl')));
    if (!entry) return;
    r.setAnimation(asMontage(model, withBaseIdle(model, entry.clip), mode), { frame });
    if (!applied?.id) {
      setCurrentAnim(entry.id);
      setCurrentSchedule('');
      appliedPlayRef.current = { kind: 'anim', id: entry.id };
    }
  };

  /**
   * Put a motion on the character, the way picking one from the list should:
   * frame 0, running, with the action's effect routine restarted underneath it.
   *
   * The routine is otherwise only re-fired at the clip's loop point, so a pick
   * made mid-cycle either showed the motion with no VFX until it wrapped, or
   * left the two running out of phase. Restarting both here is the only way
   * they line up on the frame the user asked for.
   *
   * `restart: false` is the restore path (coming back from the Effects view),
   * which is re-applying a selection rather than making one: the clip is put
   * back but the transport and the effect stage are left exactly as they are.
   */
  const startMotion = (clip, restart) => {
    const r = rendererRef.current;
    r.setAnimation(clip);          // no opts.frame — always from the top
    if (!restart) return;
    setPlaying(!!clip);
    r.effectPaused = false;
    if (clip && pcFxArmed()) {
      r.particleSystem?.stopEffect?.();
      pcFxReplayRef.current();
    }
  };

  const handleAnimChange = (id, { restart = true } = {}) => {
    setCurrentAnim(id);
    setCurrentSchedule('');
    rememberAnimSel({ anim: id, schedule: '' });
    appliedPlayRef.current = { kind: 'anim', id };
    const entry = animsRef.current.find((g) => g.id === id);
    const model = modelRef.current;
    startMotion(
      entry ? asMontage(model, withBaseIdle(model, entry.clip, { atRest: leftViewRef.current === 'mixer' && mixKindRef.current !== 'ws' }), baseAnimRef.current) : null,
      restart,
    );
  };

  const handleScheduleChange = (id, { restart = true } = {}) => {
    setCurrentSchedule(id);
    setCurrentAnim('');
    rememberAnimSel({ anim: '', schedule: id });
    appliedPlayRef.current = { kind: 'schedule', id };
    const model = modelRef.current;
    const sched = model?.schedules.find((s) => s.id === id);
    startMotion(
      sched?.clipIds?.length
        ? asMontage(model, scheduleClip(model, sched), baseAnimRef.current)
        : null,
      restart,
    );
  };

  const setPlaying = (p) => {
    rendererRef.current.playing = p;
    setPlayingState(p);
    if (p) setPcStopped(false);
  };

  /**
   * Character transport, mirroring the Effects one. `playing` alone cannot tell
   * Pause from Stop — both leave the renderer not playing — so a stopped flag
   * rides alongside it: Stop rewinds to frame 0 and sets it, anything that
   * starts or scrubs clears it.
   */
  const pcTransport = playing ? 'playing' : (pcStopped ? 'stopped' : 'paused');
  // Whether an action effect is currently paired with the character.
  const pcFxArmed = () => FX_VIEWS.has(leftView) && pcFxMode !== 'mesh' && !!pcFxReplayRef.current;

  /**
   * Play drives BOTH halves. Resuming a pause just unfreezes the particle
   * clock, but starting from a stop has to re-fire the routine: Stop clears the
   * stage, and the re-trigger otherwise only happens on the clip's loop point,
   * so Play after Stop played the animation against an empty stage until the
   * clip next wrapped.
   */
  const pcPlay = () => {
    const r = rendererRef.current;
    const wasStopped = pcStopped;
    // Parked on the last frame of a non-looping clip — where a played-out
    // sequence leaves it. Play means play it again, so rewind first; without
    // this the clip ends on the frame it starts, and the button does nothing.
    const len = r?.currentAnimation?.lengthInFrames ?? 0;
    const atEnd = !!r && len > 0 && r.animFrame >= len - 1e-3;
    if (atEnd) {
      r.seekTo(0);
      r.particleSystem?.stopEffect?.();
    }
    setPlaying(true);
    if (r) r.effectPaused = false;
    // Armed but never fired (boot / reload onto a stopped character, or a
    // gear swap while stopped): Play from the top starts the effect with the
    // clip. From mid-clip it waits for the loop point instead, so the two
    // never run out of phase.
    const unfired = !!r && !r.particleSystem?.hasEffectRoutine?.();
    const atStart = !!r && r.animFrame <= 1e-3;
    if ((wasStopped || atEnd || (unfired && atStart)) && pcFxArmed()) pcFxReplayRef.current();
  };
  const pcPause = () => {
    setPlaying(false);
    if (rendererRef.current) rendererRef.current.effectPaused = true;
  };
  const pcStop = () => {
    setPlaying(false);
    rendererRef.current?.seekTo(0);
    setPcStopped(true);
    // Leaves the routine armed so Play can run it again (see stopEffect).
    rendererRef.current?.particleSystem?.stopEffect?.();
  };
  /**
   * Reset = Stop's cut plus an immediate restart. Frame 0 and 100% speed as
   * before, but the effect is torn off the stage first rather than left running
   * over the top of a rewound character.
   */
  const pcReset = () => {
    const r = rendererRef.current;
    r?.particleSystem?.stopEffect?.();
    r?.seekTo(0);
    setPlaybackSpeed(1);
    setPcStopped(false);
    if (r) r.effectPaused = false;
    setPlaying(true);
    if (pcFxArmed()) pcFxReplayRef.current();
  };
  const pcSeek = (f) => {
    rendererRef.current?.seekTo(f);
    if (f !== 0) setPcStopped(false);
  };
  const setPcLoop = (on) => {
    setPcLoopState(on);
    if (rendererRef.current) rendererRef.current.animLoop = on;
    try { localStorage.setItem('pcAnimLoop', on ? '1' : '0'); } catch { /* quota */ }
    // Re-starting a clip that had run to its end: Play from a parked last frame
    // would otherwise sit there.
    if (on && !playing) setPcStopped(false);
  };

  /**
   * Space toggles play/pause for whichever transport is on screen.
   *
   * Kept apart from the Escape handler above, which is a modal-dismiss chain
   * with its own long dependency list. preventDefault does double duty: it
   * stops the page scrolling, and stops Space from also "clicking" a focused
   * Play button, which would toggle twice and land back where it started.
   */
  useEffect(() => {
    const onSpace = (e) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      // Typing, or a modal that owns the keyboard.
      const t = e.target;
      const tag = t?.tagName;
      if (t?.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (setupOpen || settingsOpen || helpOpen || datNotesOpen || exportSpec || batchOpen || fxPreview) return;

      if (leftView === 'effects') {
        if (!effectRoutinesRef.current?.length) return;
        e.preventDefault();
        if (effectTransport === 'playing') pauseEffect(); else playEffect();
        return;
      }
      if (leftView === 'mixer') {
        // The mix's own transport: Space plays / pauses the composed mix (or
        // composes it when nothing is armed yet); a second press within 400 ms
        // stops it — rewound to frame 0, paused. Never the bare character clip.
        e.preventDefault();
        e.target?.blur?.();   // a focused Play button would "click" again on keyup
        const now = performance.now();
        const twice = now - mixerSpaceAtRef.current < 400;
        mixerSpaceAtRef.current = twice ? 0 : now;
        if (twice) { if (mixerLoaded) mixerSeek(0); return; }
        if (!mixerLoaded) { if (!mixerBusy && mixerRecipe.events.length) mixerPlay(); return; }
        if (effectTransport === 'playing') pauseEffect(); else playEffect();
        return;
      }
      if (!rendererRef.current?.currentAnimation) return;
      e.preventDefault();
      if (playing) pcPause(); else pcPlay();
    };
    window.addEventListener('keydown', onSpace);
    return () => window.removeEventListener('keydown', onSpace);
  });
  const mixerSpaceAtRef = useRef(0);

  const animControls = {
    anims, currentAnim, onAnimChange: handleAnimChange,
    schedules, currentSchedule, onScheduleChange: handleScheduleChange,
    playing,
    // Same transport as Effects: Play/Pause toggle plus Stop, Reset and Loop.
    transport: pcTransport,
    onPlay: pcPlay,
    onPause: pcPause,
    onStop: pcStop,
    onReset: pcReset,
    loop: pcLoop,
    onLoop: setPcLoop,
    frameSink: animTick, onSeek: pcSeek,
    speed: playbackSpeed, onSpeed: setPlaybackSpeed,
    // Mesh / VFX split, PC view only — an action DAT is the only thing here
    // that ships both, so the control is hidden elsewhere.
    fxMode: pcFxMode,
    // In the browser the Mesh/VFX split and the routine picker only make sense
    // once the DAT has actually got routines — most models have none.
    onFxMode: (FX_VIEWS.has(leftView) || (entityFxSource && npcFxRoutines.length > 0))
      ? setPcFxMode : null,
    // Resting clip the selection is laid over, montage-style.
    baseAnim,
    onBaseAnim: anims.length > 0 ? setBaseAnim : null,
    // NPC effect routines are event-keyed and server-fired, so the user picks
    // one rather than the view guessing from the current clip.
    fxRoutines: entityFxSource && !npcPackActive ? npcFxRoutines : null,
    fxRoutine: npcFxRoutine,
    onFxRoutine: setNpcFxRoutine,
    // Borrowed skill packs — a trust's weapon skills, each its own DAT.
    animPacks: leftView === 'npc' ? npcPacks : null,
    animPack: npcPack,
    onAnimPack: selectNpcPack,
    // Same volume the Effects view sets: an action's routine plays through the
    // effect audio path, so it needs the same control (and one shared value,
    // not a second one that quietly disagrees).
    // TargetActor FX attachment and offset — weaponskill effects on the enemy.
    attachFx,
    onAttachFx: setAttachFx,
    attachFxEnabled: true,
    effectOffset,
    onEffectOffset: setEffectOffset,
  };

  // Character Creation playback. Pose auto-splits removed — they were quiet
  // holds, not real poses. Sequence skips its own lead-in hold in the driver.
  const creationAnim = {
    anims: CREATION_CLIPS.map((c) => ({ id: c.id, label: c.label, clip: {} })),
    currentAnim: cr.anim,
    onAnimChange: (id) => {
      setCrSegment(-1);
      const driver = rendererRef.current?.creationDriver;
      if (driver && id === cr.anim) {
        // Reselect same clip → full authored window (incl. lead-in skip).
        rendererRef.current.setAnimation(driver.clip);
        rendererRef.current.playing = true;
        setPlayingState(true);
        return;
      }
      cr.setAnim(id ?? '');
    },
    playing, onTogglePlay: () => setPlaying(!playing),
    frameSink: animTick, onSeek: (f) => rendererRef.current?.seekTo(f),
    speed: playbackSpeed, onSpeed: setPlaybackSpeed,
  };

  // Effect playback panel: Schedule = the DAT's 0x07 routines, transport + speed.
  // No `onAnimChange` (no clip picker) and no `frameSink` (no scrubber), so the
  // shared AnimationPanel renders just those rows. `onSeek` is the Reset button.
  const effectAnim = {
    schedules: effectRoutines.map((r) => ({ id: r.id, clipIds: [] })),
    currentSchedule: effectSchedule,
    onScheduleChange: changeEffectSchedule,
    transport: effectTransport,
    onPlay: playEffect,
    onPause: pauseEffect,
    onStop: stopEffect,
    loop: effectLoop,
    onLoop: setEffectLoop,
    charAnim: showCharAnim,
    onCharAnim: setShowCharAnim,
    // Only meaningful when an effect is playing on a loaded PC/NPC.
    charAnimEnabled: !!modelInfo?.effect?.onActor,
    attachFx,
    onAttachFx: setAttachFx,
    attachFxEnabled: !!modelInfo?.effect?.onActor,
    effectOffset,
    onEffectOffset: setEffectOffset,
    speed: effectSpeed,
    onSpeed: setEffectSpeed,
    onSeek: restartEffect,
  };
  // The mixer has one transport of its own (Play mix / Stop / space / scrubber /
  // speed / loop). Its stance panel keeps only the stage options, so there is
  // no second Play that runs the last hover preview instead of the mix.
  const mixerAnim = {
    ...effectAnim,
    onPlay: undefined, onPause: undefined, onStop: undefined, onSeek: undefined,
    onLoop: undefined, onSpeed: undefined,
  };
  /**
   * The left list's click is a preview: the entry plays on the stage and the
   * recipe and its timeline stay as they are. The mix is taken off the stage
   * first — its cues would otherwise re-take the actor on the next tick; Play
   * mix re-arms it from the recipe as always.
   */
  const mixerPreviewTake = () => {
    const r = rendererRef.current;
    if (!r) return;
    r.particleSystem?.stopEffect?.();
    r.actorFollowsEffect = false;
    r.effectPaused = false;
    mixerPreviewRef.current = true;
    setEffectTransport('stopped');
  };

  /**
   * Show a DAT in the OS file manager (Windows Explorer), selected.
   * Accepts absolute paths or game-relative paths (ROM\…\n.DAT).
   * Resolves through HD/game candidates so the file that actually exists is opened.
   */
  const revealInExplorer = useCallback(async (pathOrRel) => {
    const settings = settingsRef.current;
    // Prefer the displayed model path (relative ROM\…) + game root — selectedDat
    // can be a stale lowercased abs from a previous load.
    const raw = pathOrRel
      || shownPathRef.current
      || modelPath
      || selectedDat
      || null;
    if (!raw) {
      setStatusText('Nothing to show in Explorer.');
      return;
    }
    let abs = String(raw).replace(/\//g, '\\').trim();
    // Strip a leading "game\" leftover from zone-style paths.
    abs = abs.replace(/^game\\/i, '');
    const isAbs = /^[a-zA-Z]:[\\/]/.test(abs) || abs.startsWith('\\\\');
    try {
      if (!isAbs) {
        if (!settings?.gamePath) {
          setStatusText('Game path not set — open Settings first.');
          return;
        }
        const rel = abs.replace(/^\\+/, '');
        const cands = gameCandidates(rel, settings);
        if (!cands.length) {
          setStatusText('Game path not set — open Settings first.');
          return;
        }
        abs = await backend.resolvePrefer(cands);
      } else if (settings?.gamePath || settings?.hdPath) {
        // Prefer an existing HD twin when the abs path is under game/HD root.
        const rel = relFromAbs(abs, settings);
        if (rel && rel.toLowerCase() !== abs.toLowerCase()) {
          try {
            abs = await backend.resolvePrefer(gameCandidates(rel, settings));
          } catch { /* keep original abs */ }
        }
      }
      await backend.revealPath(abs);
      // The path is what people usually want next; hand it to the clipboard too.
      try {
        await navigator.clipboard.writeText(abs);
        setStatusText(`Copied ${abs}`);
      } catch { /* clipboard blocked — Explorer still opened */ }
    } catch (err) {
      setStatusText(`Could not show in Explorer: ${err.message ?? err}`);
    }
  }, [selectedDat, modelPath]);

  // Play a raw DAT clip id (e.g. "at00") by switching to its display group ("at0").
  const playClipId = (rawId) => {
    const group = animsRef.current.find((g) => g.id === rawId)
      || animsRef.current.find((g) => g.id === animDisplayName(rawId));
    if (!group) return;
    handleAnimChange(group.id);
    rendererRef.current.playing = true;
    setPlayingState(true);
  };

  // --- scene / floor -------------------------------------------------------

  const resolveSpecRel = (spec) => {
    const parts = spec.split('/');
    const [rom, dir, file] = parts.length === 2 ? ['1', parts[0], parts[1]] : parts;
    const romDir = rom === '1' ? 'ROM' : `ROM${rom}`;
    return `${romDir}\\${dir}\\${file}.DAT`;
  };

  const loadFloor = useCallback(async (spec, fourcc) => {
    try {
      const { data: buffer } = await backend.readPrefer(gameCandidates(resolveSpecRel(spec), settingsRef.current));
      const tex = parseFloorTexture(buffer, fourcc);
      if (!tex) { setStatusText(`Floor '${fourcc}' not found in ${spec}`); return; }
      rendererRef.current.setFloorTexture(tex);
      setSelectedFloor(`${spec}:${fourcc}`);
    } catch (e) {
      setStatusText(`Failed to load floor: ${e.message ?? e}`);
    }
  }, []);

  const clearFloor = useCallback(() => {
    rendererRef.current.setFloorTexture(null);
    setSelectedFloor('');
  }, []);

  const changeFlatFloor = useCallback((on) => {
    setFlatFloorState(!!on);
    try { localStorage.setItem('flatFloor', on ? '1' : '0'); } catch { /* quota */ }
    rendererRef.current?.setFlatFloor({ on: !!on });
  }, []);

  const changeFlatFloorColor = useCallback((hex) => {
    setFlatFloorColorState(hex);
    try { localStorage.setItem('flatFloorColor', hex); } catch { /* quota */ }
    rendererRef.current?.setFlatFloor({ color: hex });
  }, []);

  const changeFloorTileScale = useCallback((v) => {
    const s = Math.min(4, Math.max(0.25, Number(v) || 1));
    setFloorTileScaleState(s);
    try { localStorage.setItem('floorTileScale', String(s)); } catch { /* quota */ }
    rendererRef.current?.setFloorTileScale(s);
  }, []);

  const changeFloorRadius = useCallback((v) => {
    const r = Math.min(200, Math.max(2, Number(v) || 42));
    setFloorRadiusState(r);
    try { localStorage.setItem('floorRadius', String(r)); } catch { /* quota */ }
    rendererRef.current?.setFloorRadius(r);
  }, []);

  const changeFloorFadeRadius = useCallback((v) => {
    const f = Math.min(200, Math.max(0, Number(v) || 0));
    setFloorFadeRadiusState(f);
    try { localStorage.setItem('floorFadeRadius', String(f)); } catch { /* quota */ }
    rendererRef.current?.setFloorFadeRadius(f);
  }, []);

  const setBg = useCallback((hex) => {
    rendererRef.current.setClearColor(hex);
    rendererRef.current.setFog({ color: hex });   // fade toward the background
    localStorage.setItem('bgColor', hex);
    setSettings((s) => (s ? { ...s, bgColor: hex } : s));
  }, []);

  // Viewport > Background Image — store bare filename or 'none'.
  const [bgImage, setBgImageState] = useState(() => (
    normalizeBgId(localStorage.getItem('bgImage') || 'none')
  ));
  const setBgImage = useCallback((id) => {
    const next = normalizeBgId(id);
    setBgImageState(next);
    try {
      if (next !== 'none') localStorage.setItem('bgImage', next);
      else localStorage.removeItem('bgImage');
    } catch { /* quota */ }
    const url = resolveBgUrl(next);
    rendererRef.current?.setBackgroundImage(url || null);
  }, []);

  // Fog on/off + a distance scale over whatever the scene authored. For zones
  // that's the 0x2F environment (re-pushed every frame while weather fades), so
  // these are kept as an override the renderer re-applies rather than a value
  // the environment can overwrite.
  // Off unless the user turned it on before — absent key = off.
  const [fogOn, setFogOnState] = useState(() => localStorage.getItem('fogOn') === '1');
  const [fogScale, setFogScaleState] = useState(() => {
    const v = parseFloat(localStorage.getItem('fogScale'));
    return Number.isFinite(v) && v > 0 ? v : 1;
  });

  const setFogOn = useCallback((on) => {
    setFogOnState(on);
    try { localStorage.setItem('fogOn', on ? '1' : '0'); } catch { /* quota */ }
    rendererRef.current?.setFogOverride({ enabled: on });
  }, []);

  const setFogScale = useCallback((scale) => {
    setFogScaleState(scale);
    try { localStorage.setItem('fogScale', String(scale)); } catch { /* quota */ }
    rendererRef.current?.setFogOverride({ scale });
  }, []);

  // ── Assets > Images ────────────────────────────────────────────────────────
  const [imageEntry, setImageEntry] = useState(null);   // { name, path }
  const [imageDoc, setImageDoc] = useState(null);       // parseImageDat result + resolved sets
  const [imageSet, setImageSet] = useState(null);
  const [imageSprite, setImageSprite] = useState(null);

  // ── DAT structure inspector (DAT Browser page + status-bar overlay) ───────
  const [dataDoc, setDataDoc] = useState(null);         // inspectDat result + path
  // Status-bar overlay: peek structure without leaving the live zone/model/etc.
  const [dataStructOpen, setDataStructOpenState] = useState(false);
  // The image viewer is a 2D overlay (ImageViewer.jsx), so while the view is
  // an image one the renderer parks its floor, grid and axes rather than
  // drawing a horizon behind a texture. Keyed on the view, not on a loaded
  // image: a pick drops the old image before the next decodes, and keying on
  // the image flashed the stage in that gap.
  const imageStage = !dataStructOpen
    && (leftView === 'images' || (leftView === 'files' && browserKind === 'image'));
  useEffect(() => {
    if (rendererRef.current) rendererRef.current.stageHidden = imageStage;
  }, [imageStage]);
  const setDataStructOpen = useCallback((v) => {
    const next = typeof v === 'function' ? v(dataStructOpenRef.current) : !!v;
    dataStructOpenRef.current = next;
    setDataStructOpenState(next);
  }, []);
  // loadZone (declared earlier) reloads structure via this when a zone changes.
  const dataStructReloadRef = useRef(null);
  // Multi-DAT context (PC gear parts, creation body/head/motion, multi-file loads).
  const [dataSources, setDataSources] = useState([]);   // [{ id, label, path }]
  const dataSourcesRef = useRef([]);                    // sync for loadFromTree / Open in 3D
  dataSourcesRef.current = dataSources;
  const dataStructStatusRef = useRef('');               // status text to restore on close
  const dataTokenRef = useRef(0);                       // drop stale reads
  const dataBufRef = useRef(null);                      // raw buffer, for texture decode on click
  const dataTexturesRef = useRef(null);                 // lazy parseDatTextures cache
  const dataTablesRef = useRef(null);                   // merged FTABLE maps (zone DAT cross-refs)
  /** Composer race id when opening gear from FTABLE (HumeM, …) — beats binary sniff. */
  const gearRaceHintRef = useRef(null);

  /**
   * @param {string} path
   * @param {{ notice?: string, overlay?: boolean }} [opts]
   *   overlay — don't rewrite modelPath / selection (status-bar toggle)
   */
  const loadDatData = useCallback(async (path, opts = {}) => {
    const token = ++dataTokenRef.current;
    const settings = settingsRef.current;
    const rel = relativeName(path);
    if (!opts.overlay) setStatusText(`Reading ${rel}…`);
    // Highlight immediately so the tree tracks the click even if parse is slow.
    if (!opts.overlay) setSelectedDat(String(path).toLowerCase().replace(/\//g, '\\'));
    // The file itself first: Data Struct describes the file that was clicked or is on the
    // stage, not whichever HD or pivot copy of its ROM key the toggles would pick.
    const readAbs = async (abs) => {
      try {
        return await backend.readFile(abs);
      } catch (e) {
        const r = relFromAbs(abs, settings);
        if (r === abs) throw e;
        const { data } = await backend.readPrefer(gameCandidates(r, settings));
        return data;
      }
    };
    try {
      // FTABLE/VTABLE pairs get the id → DAT listing, not a section walk.
      const table = matchTablePath(path);
      let doc;
      if (table) {
        const dir = path.slice(0, path.length - path.split(/[\\/]/).pop().length);
        const siblingPath = `${dir}${table.siblingName}`;
        const [own, sibling] = await Promise.all([readAbs(path), readAbs(siblingPath)]);
        if (token !== dataTokenRef.current) return;
        const [ftBuf, vtBuf] = table.kind === 'ftable' ? [own, sibling] : [sibling, own];
        doc = {
          kind: 'ftable',
          ...parseFileTable(ftBuf, vtBuf),
          romIdx: table.romIdx,
          siblingName: table.siblingName,
          fileSize: own.byteLength,
          siblingSize: sibling.byteLength,
        };
        dataBufRef.current = null;
      } else {
        const buf = await readAbs(path);
        if (token !== dataTokenRef.current) return;
        dataBufRef.current = buf;
        const bytes = buf instanceof Uint8Array
          ? buf
          : new Uint8Array(buf instanceof ArrayBuffer ? buf : buf.buffer);
        // Zone script companions (dialog/events/npc list) must win over the
        // section walker — dialog tables often look "section-like" and produce
        // truncated-walk warnings instead of the dialog view.
        // Prefer the zone-tab source id (events/dialog/npclist) over sniff so
        // empty companions still open the right view instead of a broken
        // section walk that steals the Zone tab.
        const pathNorm = String(path).replace(/\//g, '\\').toLowerCase();
        const srcHit = (dataSourcesRef.current || []).find(
          (s) => String(s.path || '').replace(/\//g, '\\').toLowerCase() === pathNorm,
        );
        const kindFromTab = (srcHit?.id === 'events' || srcHit?.id === 'dialog' || srcHit?.id === 'npclist')
          ? srcHit.id
          : null;
        let zkind = kindFromTab || sniffZoneDat(bytes);
        // Empty/stub companions fail sniff (0-byte NPC, etc.) — recover kind from
        // FTABLE so the Events/Dialog/NPCs tab still opens instead of a broken
        // section walk that looks like Zone.
        if (!zkind) {
          try {
            const tables = await loadMergedTables(settingsRef.current, dataTablesRef);
            const fid = tables.byPath.get(rel.replace(/\\/g, '/').toUpperCase());
            const hit = fid != null ? zoneForFileId(fid) : null;
            if (hit) zkind = hit.kind;
          } catch { /* tables unavailable */ }
        }
        if (zkind) {
          doc = await buildZoneDatDoc(zkind, bytes, rel, settingsRef.current, dataTablesRef);
          if (token !== dataTokenRef.current) return;
        } else {
          doc = inspectDat(buf, path);
        }
      }
      dataTexturesRef.current = null;

      // Zone mesh or companion script: attach file id + the four-DAT bundle.
      // Never clobber PC/NPC multi-part dataSources when inspecting a gear DAT
      // that merely has an FTABLE file id (that used to wipe Head/Body/… slots).
      let zoneMeta = {};
      try {
        const tables = await loadMergedTables(settings, dataTablesRef);
        let zonesList = [];
        zonesList = (await loadListOrNull('zones.json')) ?? [];
        const bundle = buildZoneDatBundle(rel, tables, zonesList);
        if (bundle.zoneId != null) {
          zoneMeta = {
            fileId: bundle.fileId ?? doc.fileId ?? null,
            zoneId: bundle.zoneId,
            zoneName: bundle.zoneName ?? doc.zoneName ?? null,
            zoneDats: bundle.dats,
          };
          // Real zone bundle only — replace the source dropdown with mesh/event/dialog/npc.
          const gp = settings.gamePath;
          if (bundle.dats?.length) {
            setDataSources(bundle.dats.map((d) => ({
              id: d.key,
              label: d.fileId != null ? `${d.label} — ${d.rel} (#${d.fileId})` : `${d.label} — ${d.rel}`,
              path: `${gp}\\${normRel(d.rel)}`,
              fileId: d.fileId,
              rel: d.rel,
            })));
          }
        } else if (doc.fileId == null && bundle.fileId != null) {
          zoneMeta = { fileId: bundle.fileId };
        } else if (doc.fileId == null) {
          const key = rel.replace(/\\/g, '/').toUpperCase();
          const fid = tables.byPath.get(key);
          if (fid != null) zoneMeta = { fileId: fid };
        }
      } catch { /* tables unavailable */ }

      const finalDoc = {
        ...doc,
        ...zoneMeta,
        fileId: zoneMeta.fileId ?? doc.fileId ?? null,
        zoneName: zoneMeta.zoneName ?? doc.zoneName ?? null,
        zoneId: zoneMeta.zoneId ?? doc.zoneId ?? null,
        path: rel,
        fullPath: String(path).replace(/\//g, '\\'),
        notice: opts.notice || null,
      };
      setDataDoc(finalDoc);
      if (!opts.overlay) {
        setSelectedDat(String(path).toLowerCase().replace(/\//g, '\\'));
        setModelPath(rel);
        shownPathRef.current = path;
      }
      const zoneSuffix = finalDoc.zoneName ? ` · ${finalDoc.zoneName}` : '';
      const baseStatus = finalDoc.kind === 'sections' && finalDoc.format === 'creation'
        ? `${finalDoc.formatLabel || 'Creation DAT'} · ${finalDoc.sectionCount.toLocaleString()} entries`
        : finalDoc.kind === 'sections'
        ? `${finalDoc.sectionCount.toLocaleString()} sections · ${finalDoc.dirCount.toLocaleString()} folder${finalDoc.dirCount === 1 ? '' : 's'}`
        : finalDoc.kind === 'ftable'
          ? `${finalDoc.registered.toLocaleString()} of ${finalDoc.capacity.toLocaleString()} file ids registered`
          : finalDoc.kind === 'npclist'
            ? `${finalDoc.npcs.length.toLocaleString()} NPCs${zoneSuffix}`
            : finalDoc.kind === 'events'
              ? `${finalDoc.actors.length.toLocaleString()} actors · ${finalDoc.stats.events.toLocaleString()} events${zoneSuffix}`
              : finalDoc.kind === 'dialog'
                ? `${finalDoc.entries.length.toLocaleString()} dialog lines${zoneSuffix}`
                : finalDoc.kind === 'xistring'
                  ? `${finalDoc.entries.length.toLocaleString()} XISTRING entries`
                  : finalDoc.kind === 'dmsg'
                    ? `${finalDoc.entries.length.toLocaleString()} d_msg entries`
                    : finalDoc.kind === 'items'
                      ? `${finalDoc.named.toLocaleString()} items · ${finalDoc.entries.length.toLocaleString()} slots`
                      : finalDoc.label;
      if (!opts.overlay) {
        setStatusText(opts.notice ? `${rel} — ${opts.notice}` : baseStatus);
      }
    } catch (e) {
      if (token !== dataTokenRef.current) return;
      if (!opts.overlay) {
        setDataDoc(null);
        setStatusText(`Failed to read ${rel}: ${e.message ?? e}`);
      } else {
        setStatusText(`Data struct failed: ${e.message ?? e}`);
      }
    }
  }, []);

  /** Status-bar toggle: structure overlay without unloading the live view. */
  const toggleDataStruct = useCallback(async () => {
    if (dataStructOpen) {
      setDataStructOpen(false);
      // Drop overlay-only docs; keep docs that own the page.
      if (!dataOwnsPage) {
        setDataDoc(null);
        dataBufRef.current = null;
        dataTexturesRef.current = null;
      }
      if (dataStructStatusRef.current !== undefined) {
        setStatusText(dataStructStatusRef.current);
        dataStructStatusRef.current = '';
      }
      return;
    }
    const path = shownPathRef.current
      || dataSources[0]?.path
      || (player.current?.path)
      || selectedDat;
    if (!path) {
      setStatusText('Nothing loaded to inspect.');
      return;
    }
    dataStructStatusRef.current = statusText;
    setStatusText('Loading data structure…');
    await loadDatData(path, { overlay: true });
    setDataStructOpen(true);
    // Restore prior status (zone name, etc.) — structure lives in the overlay.
    setStatusText(dataStructStatusRef.current || '');
  }, [dataStructOpen, dataOwnsPage, selectedDat, statusText, loadDatData, player, dataSources]);

  /** Re-parse floating inspect windows from the current dataBufRef (after reload). */
  const refreshOpenInspectWindows = useCallback(() => {
    const buf = dataBufRef.current;
    if (!buf) return;

    const offsetOf = (w, prefix) => {
      if (w.offset != null && Number.isFinite(w.offset)) return w.offset;
      if (typeof w.key === 'string' && w.key.startsWith(prefix)) {
        const n = Number(w.key.slice(prefix.length));
        return Number.isFinite(n) ? n : null;
      }
      return null;
    };

    setUiMenuWindows((prev) => {
      if (!prev.length) return prev;
      return prev.map((w) => {
        const off = offsetOf(w, 'uimenu:');
        if (off == null) return w;
        try {
          const menu = parseInspectUiMenu(buf, off);
          if (!menu?.frame) return w;
          return {
            ...w,
            offset: off,
            menu,
            title: menu.bareName || menu.name || w.title,
          };
        } catch {
          return w;
        }
      });
    });

    setUiEgWindows((prev) => {
      if (!prev.length) return prev;
      return prev.map((w) => {
        const off = offsetOf(w, 'uieg:');
        if (off == null) return w;
        try {
          const group = parseInspectUiElementGroup(buf, off);
          if (!group) return w;
          return {
            ...w,
            offset: off,
            group,
            title: group.setLabel || group.id || w.title,
          };
        } catch {
          return w;
        }
      });
    });

    setRouteWindows((prev) => {
      if (!prev.length) return prev;
      return prev.map((w) => {
        const off = offsetOf(w, 'route:');
        if (off == null) return w;
        try {
          const route = parseInspectRoute(buf, off);
          if (!route?.keys?.length) return w;
          return { ...w, offset: off, route };
        } catch {
          return w;
        }
      });
    });

    setSkelWindows((prev) => {
      if (!prev.length) return prev;
      return prev.map((w) => {
        // key: `${kind}:${offset}` or live fallback
        let off = w.offset;
        let kind = w.skelKind;
        if (off == null && typeof w.key === 'string') {
          const colon = w.key.indexOf(':');
          if (colon > 0) {
            kind = kind || w.key.slice(0, colon);
            const n = Number(w.key.slice(colon + 1));
            if (Number.isFinite(n)) off = n;
          }
        }
        if (off == null || !kind || kind === 'live') return w;
        try {
          const joints = parseInspectSkeleton(buf, kind, off);
          if (!joints?.length) return w;
          return { ...w, offset: off, skelKind: kind, joints };
        } catch {
          return w;
        }
      });
    });
  }, []);

  dataStructReloadRef.current = (absPath) => {
    if (!absPath || !dataStructOpenRef.current) return;
    loadDatData(absPath, { overlay: true }).then(() => refreshOpenInspectWindows());
  };

  /** Re-read current DAT from disk; keep Data Struct open; refresh inspect modals.
   *  @param {string} [forcePath] optional absolute path (e.g. pivot file just written) */
  const reloadCurrentDat = useCallback(async (forcePath) => {
    const path = (typeof forcePath === 'string' && forcePath)
      || dataDoc?.fullPath
      || shownPathRef.current
      || dataSources[0]?.path
      || (player.current?.path)
      || selectedDat;
    if (!path) {
      setStatusText('Nothing loaded to reload.');
      return;
    }
    const prevStatus = statusText;
    setStatusText(`Reloading ${relativeName(path)}…`);
    try {
      // overlay: true keeps selection/modelPath and does not close Data Struct
      await loadDatData(path, { overlay: true });
      refreshOpenInspectWindows();
      setStatusText(`Reloaded ${relativeName(path)}`);
      // brief status flash then restore zone/etc. hint if Data Struct is overlay
      if (dataStructOpen && prevStatus) {
        window.setTimeout(() => {
          setStatusText((cur) => (cur.startsWith('Reloaded ') ? prevStatus : cur));
        }, 1200);
      }
    } catch (e) {
      setStatusText(`Reload failed: ${e.message ?? e}`);
    }
  }, [
    dataDoc, dataSources, selectedDat, statusText, dataStructOpen,
    loadDatData, refreshOpenInspectWindows, player,
  ]);

  // Escape does not close Data Struct — only popup windows/modals (see earlier
  // Escape handler). Close via the status-bar toggle or the panel chrome.

  /** Switch the Data Struct inspector to another DAT in the current multi-file set. */
  const selectDataSource = useCallback(async (path) => {
    if (!path) return;
    await loadDatData(path, {
      overlay: dataStructOpen || !dataOwnsPage,
    });
  }, [loadDatData, dataStructOpen, dataOwnsPage]);

  /**
   * A row in the file-table view names a DAT — jump the inspector to it.
   * @param {string} datRel
   * @param {{ tableRace?: string, races?: string[] }} [meta] gear-table race key(s)
   */
  const openDatFromTable = useCallback((datRel, meta = {}) => {
    const gamePath = settingsRef.current?.gamePath;
    if (!gamePath) return;
    const abs = `${gamePath}\\${datRel.replace(/\//g, '\\')}`;
    // Prefer the race the user browsed (tree) over multi-race shared file ids.
    const tableRace = meta.tableRace || meta.races?.[0] || null;
    gearRaceHintRef.current = tableRace ? composerRaceFromGearTable(tableRace) : null;
    setRevealTarget(abs.toLowerCase());
    loadDatData(abs);
  }, [loadDatData]);

  /** Ensure dataTexturesRef is populated from the current inspect buffer. */
  const ensureDataTextures = useCallback(() => {
    if (!dataTexturesRef.current && dataBufRef.current) {
      try { dataTexturesRef.current = parseDatTextures(dataBufRef.current); }
      catch { dataTexturesRef.current = new Map(); }
    }
    return dataTexturesRef.current;
  }, []);

  /** Data Struct skeleton row → floating bone tree (bind pose). */
  const openDataSkeleton = useCallback((res) => {
    const title = (res?.id && String(res.id).trim()) || res?.name || 'Skeleton';
    const kind = res?.skeletonKind
      || (res?.type === 0x29 || res?.type === 41 ? 'entity' : null)
      || (res?.name === 'Skeleton' ? 'entity' : null);

    let joints = null;
    // 1) Parse from the inspected DAT buffer (preferred — matches the row).
    if (dataBufRef.current && kind && res?.offset != null) {
      try {
        joints = parseInspectSkeleton(dataBufRef.current, kind, res.offset);
      } catch (e) {
        console.warn('parseInspectSkeleton', e);
      }
    }
    // 2) Fallback: live model pose (composed PC may already have this skeleton).
    if (!joints?.length) {
      const live = rendererRef.current?.pose?.skeleton?.joints
        ?? modelRef.current?.skeleton?.joints;
      if (live?.length) joints = live.map((j) => ({
        parent: j.parent, rot: j.rot, trans: j.trans,
      }));
    }
    if (!joints?.length) {
      setStatusText(`Couldn't parse skeleton${dataBufRef.current ? '' : ' (no DAT buffer)'}`);
      return;
    }
    const offset = res?.offset ?? null;
    const key = `${kind || 'live'}:${offset ?? title}`;
    setSkelWindows((prev) => {
      const i = prev.findIndex((w) => w.key === key);
      if (i >= 0) {
        const copy = prev.slice();
        const [hit] = copy.splice(i, 1);
        const next = { ...hit, joints, title, offset, skelKind: kind || hit.skelKind };
        copy.push(next);
        raiseModal(`skel:${next.id}`);
        return copy;
      }
      const id = ++skelIdRef.current;
      raiseModal(`skel:${id}`);
      return [...prev, {
        id, key, joints, title, cascade: prev.length, offset, skelKind: kind,
      }];
    });
  }, [raiseModal]);

  const closeSkeletonWin = useCallback((id) => {
    setSkelWindows((prev) => prev.filter((w) => w.id !== id));
  }, []);

  const focusSkeletonWin = useCallback((id) => {
    raiseModal(`skel:${id}`);
    setSkelWindows((prev) => {
      const i = prev.findIndex((w) => w.id === id);
      if (i < 0 || i === prev.length - 1) return prev;
      const copy = prev.slice();
      const [hit] = copy.splice(i, 1);
      copy.push(hit);
      return copy;
    });
  }, [raiseModal]);

  /** Collect ZoneDef rows from live model / last loadZone cache (sync). */
  const collectZonePlacements = useCallback(() => {
    if (zonePlacementsRef.current?.length) return zonePlacementsRef.current;
    const live = modelRef.current;
    const raw = live?.zonePlacements;
    if (!Array.isArray(raw) || !raw.length) return null;
    return raw
      .filter((p) => !p.kind)
      .map((p, i) => ({
        index: Number.isFinite(p.index) && p.index >= 0 ? p.index : i,
        meshId: p.meshId || p.mesh || p.name || '',
        subAreaLink: p.subAreaLink ?? null,
        pos: p.rawPos || p.pos || [0, 0, 0],
        rot: p.rot || [0, 0, 0],
        scale: p.scale || [1, 1, 1],
      }));
  }, []);

  /** Data Struct 0x06 Route → camera path preview (+ optional scene overlay). */
  const openDataRoute = useCallback((res) => {
    const title = (res?.id && String(res.id).trim()) || 'Route';
    if (!dataBufRef.current || res?.offset == null) {
      setStatusText("Couldn't parse route (no DAT buffer)");
      return;
    }
    let route = null;
    try {
      route = parseInspectRoute(dataBufRef.current, res.offset);
    } catch (e) {
      console.warn('parseInspectRoute', e);
    }
    if (!route?.keys?.length) {
      setStatusText(`Couldn't parse route ${title}`);
      return;
    }
    const key = `route:${res.offset}`;
    const offset = res.offset;
    setRouteWindows((prev) => {
      const i = prev.findIndex((w) => w.key === key);
      if (i >= 0) {
        const copy = prev.slice();
        const [hit] = copy.splice(i, 1);
        const next = { ...hit, route, title, offset };
        copy.push(next);
        raiseModal(`route:${next.id}`);
        return copy;
      }
      const id = ++routeIdRef.current;
      raiseModal(`route:${id}`);
      return [...prev, { id, key, title, route, offset }];
    });
  }, [raiseModal]);

  const openDataUiMenu = useCallback((res) => {
    const tag = (res?.id && String(res.id).trim()) || 'UiMenu';
    if (!dataBufRef.current || res?.offset == null) {
      setStatusText("Couldn't parse UiMenu (no DAT buffer)");
      return;
    }
    let menu = null;
    try {
      menu = parseInspectUiMenu(dataBufRef.current, res.offset);
    } catch (e) {
      console.warn('parseInspectUiMenu', e);
    }
    if (!menu?.frame) {
      setStatusText(`Couldn't parse UiMenu ${tag}`);
      return;
    }
    const title = menu.bareName || menu.name || tag;
    const key = `uimenu:${res.offset}`;
    const offset = res.offset;
    setUiMenuWindows((prev) => {
      const i = prev.findIndex((w) => w.key === key);
      if (i >= 0) {
        const copy = prev.slice();
        const [hit] = copy.splice(i, 1);
        // Re-parse on re-open so values match disk after external edits.
        const next = { ...hit, menu, title, offset };
        copy.push(next);
        raiseModal(`uimenu:${next.id}`);
        return copy;
      }
      const id = ++uiMenuIdRef.current;
      raiseModal(`uimenu:${id}`);
      return [...prev, { id, key, title, menu, offset }];
    });
  }, [raiseModal]);

  const openDataUiElementGroup = useCallback((res) => {
    const tag = (res?.id && String(res.id).trim()) || 'UiElementGroup';
    if (!dataBufRef.current || res?.offset == null) {
      setStatusText("Couldn't parse UiElementGroup (no DAT buffer)");
      return;
    }
    let group = null;
    try {
      group = parseInspectUiElementGroup(dataBufRef.current, res.offset);
    } catch (e) {
      console.warn('parseInspectUiElementGroup', e);
    }
    if (!group) {
      setStatusText(`Couldn't parse UiElementGroup ${tag}`);
      return;
    }
    const title = group.setLabel || group.id || tag;
    const key = `uieg:${res.offset}`;
    const offset = res.offset;
    setUiEgWindows((prev) => {
      const i = prev.findIndex((w) => w.key === key);
      if (i >= 0) {
        const copy = prev.slice();
        const [hit] = copy.splice(i, 1);
        const next = { ...hit, group, title, offset };
        copy.push(next);
        raiseModal(`uieg:${next.id}`);
        return copy;
      }
      const id = ++uiEgIdRef.current;
      raiseModal(`uieg:${id}`);
      return [...prev, { id, key, title, group, offset }];
    });
  }, [raiseModal]);

  const openDataTable = useCallback((res) => {
    const tag = (res?.id && String(res.id).trim()) || res?.name || 'Table';
    if (!dataBufRef.current || res?.offset == null) {
      setStatusText("Couldn't parse table (no DAT buffer)");
      return;
    }
    let table = null;
    try {
      // 0x07 / 0x21 / 0x1F share the table modal.
      if (res?.isEffectRoutine || res?.type === 0x07 || res?.name === 'EffectRoutine') {
        table = parseInspectEffectRoutine(dataBufRef.current, res.offset);
      } else if (res?.isSpriteSheet || res?.type === 0x21 || res?.name === 'SpriteSheetMesh') {
        table = parseInspectSpriteSheet(dataBufRef.current, res.offset);
      } else if (res?.isParticleMesh || res?.type === 0x1F || res?.name === 'ParticleMesh') {
        table = parseInspectParticleMesh(dataBufRef.current, res.offset);
      } else if (res?.isParticleGenerator || res?.type === 0x05 || res?.name === 'ParticleGenerator') {
        table = parseInspectParticleGenerator(dataBufRef.current, res.offset);
      } else if (res?.isKeyFrame || res?.type === 0x19 || res?.name === 'ParticleKeyFrameData') {
        table = parseInspectKeyFrame(dataBufRef.current, res.offset);
      } else if (res?.isPointList || res?.type === 0x3E || res?.name === 'PointList') {
        table = parseInspectPointList(dataBufRef.current, res.offset);
      } else if (res?.isWeightedMesh || res?.type === 0x25 || res?.name === 'WeightedMesh') {
        table = parseInspectWeightedMesh(dataBufRef.current, res.offset);
      } else if (res?.isSkeletonMesh || res?.type === 0x2a || res?.name === 'SkeletonMesh') {
        table = parseInspectSkeletonMesh(dataBufRef.current, res.offset);
      } else if (res?.isInfo || res?.type === 0x45 || res?.name === 'Info') {
        table = parseInspectInfo(dataBufRef.current, res.offset);
      } else if (res?.isSkeletonAnimation || res?.type === 0x2b || res?.name === 'SkeletonAnimation') {
        table = parseInspectSkeletonAnimation(dataBufRef.current, res.offset);
      } else if (res?.isZoneInteractions || res?.type === 0x36 || res?.name === 'ZoneInteractions') {
        table = parseInspectZoneInteractions(dataBufRef.current, res.offset);
      } else if (res?.isEnvironment || res?.type === 0x2F || res?.name === 'Environment') {
        table = parseInspectEnvironment(dataBufRef.current, res.offset);
      } else if (res?.isZoneTags) {
        table = parseInspectZoneTags(dataBufRef.current, res.offset);
      }
      if (!table?.rows) table = parseInspectDataTable(dataBufRef.current, res.offset);
    } catch (e) {
      console.warn('parseInspectDataTable', e);
    }
    if (!table?.rows) {
      setStatusText(`Couldn't parse table ${tag}`);
      return;
    }
    const title = `${table.id || tag} · ${table.title || 'Table'}`;
    const key = `dtable:${res.offset}`;
    const offset = res.offset;

    // Only true atlas pairs (sprite / particle / weighted mesh) tile table + texture
    // side-by-side. Everything else (SkeletonMesh, Info, routines, …) opens centered.
    let tablePos = null;
    let texPos = null;
    const pairTex = table.kind === 'spriteSheet' || table.kind === 'particleMesh'
      || table.kind === 'weightedMesh';
    if (pairTex) {
      const vw = window.innerWidth || 1200;
      const vh = window.innerHeight || 800;
      const gap = 14;
      const tableW = Math.min(560, Math.round(vw * 0.42));
      const texW = 300;
      const total = tableW + gap + texW;
      const left0 = Math.max(16, Math.round((vw - total) / 2));
      const top = Math.max(48, Math.round((vh - 420) / 2));
      tablePos = { x: left0, y: top };
      texPos = { x: left0 + tableW + gap, y: top };
    }

    const pushWin = (tbl) => {
      setDataTableWindows((prev) => {
        const i = prev.findIndex((w) => w.key === key);
        if (i >= 0) {
          const copy = prev.slice();
          const [hit] = copy.splice(i, 1);
          const next = { ...hit, table: tbl, title, offset, initialPos: tablePos };
          copy.push(next);
          raiseModal(`dtable:${next.id}`);
          return copy;
        }
        const id = ++dataTableIdRef.current;
        raiseModal(`dtable:${id}`);
        return [...prev, { id, key, title, table: tbl, offset, initialPos: tablePos }];
      });
    };

    pushWin(table);

    // Sprite / particle mesh → open atlas texture(s) when this DAT has them.
    const texNames = table.kind === 'spriteSheet' || table.kind === 'particleMesh' || table.kind === 'weightedMesh'
      ? (table.textureNames?.length ? table.textureNames : (table.textureName ? [table.textureName] : []))
      : [];
    if (texNames.length) {
      try {
        const map = ensureDataTextures();
        if (map?.size) {
          let slot = 0;
          for (const raw of texNames) {
            const want = String(raw).replace(/\s+/g, '').toLowerCase();
            if (!want) continue;
            let tex = map.get(raw) || null;
            if (!tex) {
              for (const [k, v] of map) {
                const kk = String(k).replace(/\s+/g, '').toLowerCase();
                if (kk === want || kk.includes(want) || want.includes(kk)) { tex = v; break; }
              }
            }
            if (!tex) continue;
            const pos = texPos
              ? { x: texPos.x + slot * 28, y: texPos.y + slot * 28 }
              : null;
            openTexture(tex, { initialPos: pos });
            slot += 1;
            if (slot >= 4) break; // don't flood the desktop
          }
        }
      } catch { /* texture optional */ }
    }

    // SpellList / AbilityList: pull names from d_msg name DATs when game path is set.
    const nameDat = table.nameDat;
    if (nameDat && settingsRef.current?.gamePath) {
      const rel = nameDat.replace(/\//g, '\\');
      backend.readPrefer(gameCandidates(rel, settingsRef.current))
        .then(({ data }) => {
          const dmsg = inspectDmsg(data);
          if (!dmsg) return;
          const enriched = attachDataTableNames(
            { ...table, rows: table.rows.map((r) => ({ ...r })) },
            dmsg,
          );
          enriched.nameDatPath = rel;
          setDataTableWindows((prev) => prev.map((w) => (
            w.key === key ? { ...w, table: enriched } : w
          )));
        })
        .catch((e) => {
          console.warn('name DAT load failed', nameDat, e);
        });
    }
  }, [raiseModal, ensureDataTextures, openTexture]);

  const closeRouteWin = useCallback((id) => {
    setRouteWindows((prev) => prev.filter((w) => w.id !== id));
  }, []);

  const closeUiMenuWin = useCallback((id) => {
    setUiMenuWindows((prev) => prev.filter((w) => w.id !== id));
  }, []);

  const closeUiEgWin = useCallback((id) => {
    setUiEgWindows((prev) => prev.filter((w) => w.id !== id));
  }, []);

  const focusRouteWin = useCallback((id) => {
    raiseModal(`route:${id}`);
    setRouteWindows((prev) => {
      const i = prev.findIndex((w) => w.id === id);
      if (i < 0 || i === prev.length - 1) return prev;
      const copy = prev.slice();
      const [hit] = copy.splice(i, 1);
      copy.push(hit);
      return copy;
    });
  }, [raiseModal]);

  const focusUiMenuWin = useCallback((id) => {
    raiseModal(`uimenu:${id}`);
    setUiMenuWindows((prev) => {
      const i = prev.findIndex((w) => w.id === id);
      if (i < 0 || i === prev.length - 1) return prev;
      const copy = prev.slice();
      const [hit] = copy.splice(i, 1);
      copy.push(hit);
      return copy;
    });
  }, [raiseModal]);

  const focusUiEgWin = useCallback((id) => {
    raiseModal(`uieg:${id}`);
    setUiEgWindows((prev) => {
      const i = prev.findIndex((w) => w.id === id);
      if (i < 0 || i === prev.length - 1) return prev;
      const copy = prev.slice();
      const [hit] = copy.splice(i, 1);
      copy.push(hit);
      return copy;
    });
  }, [raiseModal]);

  /** Data Struct ZoneDef row → floating placements table. */
  const openDataZoneDef = useCallback((res) => {
    const title = (res?.id && String(res.id).trim()) || 'ZoneDef';
    const key = `zdef:${res?.offset ?? title}`;
    const cached = collectZonePlacements();

    // Always open UI on the same tick as the click (texture-modal pattern).
    const pushWin = (partial) => {
      setZdefWindows((prev) => {
        const i = prev.findIndex((w) => w.key === key);
        if (i >= 0) {
          const copy = prev.slice();
          copy[i] = { ...copy[i], ...partial, title };
          const [hit] = copy.splice(i, 1);
          copy.push(hit);
          raiseModal(`zdef:${hit.id}`);
          return copy;
        }
        const id = ++zdefIdRef.current;
        raiseModal(`zdef:${id}`);
        return [...prev, {
          id,
          key,
          title,
          placements: [],
          loading: false,
          error: '',
          cascade: prev.length,
          ...partial,
        }];
      });
    };

    if (cached?.length) {
      pushWin({ placements: cached, loading: false, error: '' });
      setStatusText(`${title} · ${cached.length.toLocaleString()} placements`);
      return;
    }

    pushWin({ placements: [], loading: true, error: '' });
    setStatusText(`Reading ${title} placements…`);

    (async () => {
      try {
        if (!dataBufRef.current) {
          throw new Error('No DAT buffer — reopen Data Struct on the zone mesh DAT');
        }
        const keys = await getKeyTables();
        if (!keys?.table1) throw new Error('FFXiMain.dll keys missing (check game path)');
        const parsed = parseZoneDefAt(dataBufRef.current, res?.offset ?? 0, keys);
        const placements = parsed?.placements ?? [];
        if (!placements.length) throw new Error('No placements in this ZoneDef section');
        zonePlacementsRef.current = placements.map((p, i) => ({
          index: p.index ?? i,
          meshId: p.meshId || '',
          subAreaLink: p.subAreaLink ?? null,
          pos: p.pos || [0, 0, 0],
          rot: p.rot || [0, 0, 0],
          scale: p.scale || [1, 1, 1],
        }));
        pushWin({ placements: zonePlacementsRef.current, loading: false, error: '' });
        setStatusText(`${title} · ${placements.length.toLocaleString()} placements`);
      } catch (e) {
        console.error('ZoneDef open failed', e);
        const msg = e?.message ?? String(e);
        pushWin({ placements: [], loading: false, error: msg });
        setStatusText(`ZoneDef: ${msg}`);
      }
    })();
  }, [getKeyTables, collectZonePlacements, raiseModal]);

  const closeZdefWin = useCallback((id) => {
    setZdefWindows((prev) => prev.filter((w) => w.id !== id));
  }, []);

  const focusZdefWin = useCallback((id) => {
    raiseModal(`zdef:${id}`);
    setZdefWindows((prev) => {
      const i = prev.findIndex((w) => w.id === id);
      if (i < 0 || i === prev.length - 1) return prev;
      const copy = prev.slice();
      const [hit] = copy.splice(i, 1);
      copy.push(hit);
      return copy;
    });
  }, [raiseModal]);

  // One-shot SFX from Data Struct SoundEffectPointer rows.
  const [playingSoundKey, setPlayingSoundKey] = useState(null);
  const dataSfxRef = useRef(null); // { ctx, source, gain }

  const stopDataSound = useCallback(() => {
    const cur = dataSfxRef.current;
    dataSfxRef.current = null;
    setPlayingSoundKey(null);
    if (!cur) return;
    try { cur.source?.stop(); } catch { /* already stopped */ }
    try { cur.ctx?.close(); } catch { /* ok */ }
  }, []);

  const playDataSound = useCallback(async (res) => {
    const soundId = res?.soundId;
    if (soundId == null) {
      setStatusText(`No sound id on this pointer`);
      return;
    }
    const settings = settingsRef.current;
    if (!settings?.gamePath) {
      setStatusText('Game path not set — open Settings first.');
      return;
    }
    const key = `${res.offset ?? ''}:${soundId}`;
    // Click again on the playing row → stop.
    if (dataSfxRef.current?.key === key || playingSoundKey === key) {
      stopDataSound();
      setStatusText(`se ${soundId} stopped`);
      return;
    }
    // Stop any other one-shot first.
    stopDataSound();

    const rel = soundPath(soundId);
    setPlayingSoundKey(key);
    setStatusText(`Playing se ${soundId}…`);
    try {
      const abs = await backend.resolvePrefer(gameCandidates(rel, settings));
      const buffer = await backend.readFile(abs);
      const header = parseAudioHeader(buffer);
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') await ctx.resume();
      let audioBuffer;
      if (header?.sampleFormat === FMT_ATRAC3) {
        const wav = await backend.decodeVgmstream(abs);
        audioBuffer = await ctx.decodeAudioData(wav);
      } else {
        audioBuffer = toAudioBuffer(ctx, buffer).audioBuffer;
      }
      // Aborted / switched while decoding.
      if (playingSoundKey !== null && dataSfxRef.current?.key && dataSfxRef.current.key !== key) {
        try { ctx.close(); } catch { /* ok */ }
        return;
      }
      // Under the app's Master and Sound Effects levels, like every other
      // sound; it played at full gain on its own context before, whatever the
      // sliders said. The setters below keep it in step while it plays.
      const gain = ctx.createGain();
      gain.gain.value = masterVolumeRef.current * effectVolumeRef.current;
      gain.connect(ctx.destination);
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(gain);
      dataSfxRef.current = { ctx, source, gain, key };
      source.onended = () => {
        if (dataSfxRef.current?.source === source) dataSfxRef.current = null;
        setPlayingSoundKey((k) => (k === key ? null : k));
        try { ctx.close(); } catch { /* ok */ }
      };
      source.start();
      setStatusText(`se ${soundId} · ${audioBuffer.duration.toFixed(2)}s`);
    } catch (e) {
      setPlayingSoundKey(null);
      dataSfxRef.current = null;
      setStatusText(`Couldn't play se ${soundId}: ${e.message ?? e}`);
    }
  }, [playingSoundKey, stopDataSound]);

  /** Decode this DAT's 0x20 textures on first click and open the viewer. */
  const openDataTexture = useCallback((name) => {
    // null/undefined name → open the first texture (Contents census row).
    const map = ensureDataTextures();
    if (!map?.size) {
      setStatusText(`Couldn't decode textures in this DAT`);
      return;
    }
    if (!name) {
      const first = map.values().next().value;
      if (first) openTexture(first);
      if (map.size > 1) {
        setStatusText(`Opened ${first?.name || 'texture'} (1 of ${map.size} — click Structure rows for others)`);
      }
      return;
    }
    let tex = map.get(name);
    if (!tex) {
      // Fuzzy: section id, embedded name, or 8+8 half ("tower_25").
      const n = String(name).replace(/\s+/g, '').toLowerCase();
      for (const [k, v] of map) {
        const kk = String(k).replace(/\s+/g, '').toLowerCase();
        if (kk === n || kk.includes(n) || n.includes(kk)) { tex = v; break; }
      }
    }
    if (tex) openTexture(tex);
    else setStatusText(`Couldn't decode texture ${name}`);
  }, [openTexture, ensureDataTextures]);

  /** Drop the scene and everything that described it. */
  const unloadModel = useCallback(() => {
    persistCurrentZoneCamera();
    rendererRef.current?.setModel(null);
    modelRef.current = null;
    zoneCamKeyRef.current = '';
    // Zone ambience is driven by the particle system, which setModel just threw
    // away. Detaching alone leaves already-playing voices running, so stop them
    // all — the bed, the crossfading pair, and any one-shots in flight.
    weatherAudioRef.current?.stopAll();
    weatherAudioRef.current?.attach(null, null);
    appliedPlayRef.current = { kind: null, id: '' };
    setModelInfo(null);
    setModelPath('');
    setSelectedDat('');
    setDataSources([]);
    shownPathRef.current = '';
    sourcePathRef.current = '';
    setAnims([]);
    setCurrentAnim('');
    setSchedules([]);
    setCurrentSchedule('');
    setPlayingState(false);
    setObjectGroups(null);
    setHasDoors(false);
    setDoorsOpen(false);
    setEffectGroups(null);
    setSoundGroups(null);
    setPlcOpen(false);
    setPlcSelected('');
    setWeatherList([]);
    setHasCollision(false);
    setHasNavmesh(false);
    setHasSkybox(false);
    setStatusText('');
  }, [persistCurrentZoneCamera]);

  // Effects ACTORS tabs. Character puts the composer's current look on stage
  // at once; NPC shows the list to pick from; None clears the stage and plays
  // the effect on its own. Camera never moves between these — the shot is the user's.
  const pcReload = pc.reload;
  const pickEffectActorTab = useCallback((tab) => {
    setEffectActorTab(tab);
    effectActorTabRef.current = tab;
    const actor = modelRef.current;
    const isEntity = !!(actor && actor.kind !== 'zone' && actor.isRenderable);
    forceCamResetOnViewRef.current = false;
    if (tab === 'pc') {
      if (isEntity && lastEntityRef.current?.view === 'pc') return;   // already up
      effectActorSwapRef.current = true;
      pcReload();
    } else if (tab === 'none') {
      if (isEntity) unloadModel();
      const fx = effectEntryRef.current;
      if (fx) loadEffect(fx, { keepCamera: true });
    }
  }, [pcReload, unloadModel, loadEffect]);

  // ── Ability Mixer ────────────────────────────────────────────────────────────
  // Three lanes (motion / effects / sound), each fed by one catalog entry; the
  // recipe is what `xi ability compose` reads. Hovering a picker row plays that
  // DAT on the stage through the ordinary effect pipeline; Play composes the
  // recipe to a temp DAT and plays that the same way.
  const [mixerRecipe, setMixerRecipe] = useState(() => emptyRecipe());
  // The active track: the one a pick lands on. Tracks are `motion`, `vfx`, `sound`
  // and any extra ones added (motion2…); an extra track that holds nothing yet
  // lives only in mixerExtraTracks.
  const [mixerLane, setMixerLane] = useState('motion');
  const [mixerExtraTracks, setMixerExtraTracks] = useState([]);
  // Rows a track holds open though no pill sits in them yet (the label's +):
  // track → row count. Like an empty extra track, it lives only here.
  const [mixerExtraRows, setMixerExtraRows] = useState({});
  const mixerHoldRows = useCallback((track, count) => setMixerExtraRows((m) => ({ ...m, [track]: Math.max(0, count) })), []);
  const [mixerCatalog, setMixerCatalog] = useState(null);
  const [mixerCatalogBusy, setMixerCatalogBusy] = useState(false);
  const [mixerLaneInfo, setMixerLaneInfo] = useState({});
  const mixerTracks = useMemo(() => recipeTracks(mixerRecipe, mixerExtraTracks), [mixerRecipe, mixerExtraTracks]);
  const [mixerBusy, setMixerBusy] = useState(false);
  const mixerBusyRef = useRef(mixerBusy);
  mixerBusyRef.current = mixerBusy;
  const [mixerNote, setMixerNote] = useState('');
  // The other views' rail: one glyph per panel the view shows, toggling the flag
  // that already gates that panel.
  const viewRail = useMemo(() => {
    const isZone = leftView === 'zones' || browserKind === 'zone';
    const isEffect = leftView === 'effects' || (leftView === 'files' && browserKind === 'effect');
    const isEntity = leftView === 'pc' || leftView === 'npc' || leftView === 'creation'
      || (ORBIT_VIEWS.has(leftView) && browserKind === 'entity');
    const skeletonOk = ORBIT_VIEWS.has(leftView) && !(leftView === 'files' && browserKind && browserKind !== 'entity');
    const detailsOk = (DETAIL_VIEWS.has(leftView) || (leftView === 'files' && (browserKind === 'zone' || browserKind === 'effect')))
      && !(leftView === 'files' && browserKind && !['entity', 'zone', 'effect'].includes(browserKind));
    const items = [];
    if (!player.current && (isEntity || (isEffect && effectEntry))) items.push({ id: 'anim', icon: 'animation', label: 'Animation', open: animOpen, set: setAnimOpen });
    if (isEffect && effectEntry) items.push({ id: 'actors', icon: 'groups', label: 'Actors', open: actorsOpen, set: setActorsOpenPersist });
    if (isZone) {
      items.push({ id: 'weather', icon: 'partly_cloudy_day', label: 'Weather', open: weatherOpen, set: setWeatherOpen });
      if (objectGroups) items.push({ id: 'objects', icon: 'view_in_ar', label: 'Objects', open: plcOpen, set: (v) => { setPlcOpen(v); rememberRightPanel(v ? 'objects' : 'none'); } });
      if (modelInfo?.zone) items.push({ id: 'scenes', icon: 'movie', label: 'Scenes', open: scenesPanelOpen, set: (v) => { if (!v) setActorPlacing(null); setScenesPanelOpen(v); rememberRightPanel(v ? 'scenes' : 'none'); } });
    }
    if (skeletonOk && !player.current) items.push({ id: 'skeleton', icon: 'accessibility_new', label: 'Skeleton', open: skeletonOpen, set: setSkeletonOpen });
    if (detailsOk && modelInfo && !player.current) items.push({ id: 'details', icon: 'info', label: 'Details', open: detailsOpen, set: setDetailsOpen });
    return items;
  }, [leftView, browserKind, player.current, effectEntry, animOpen, setAnimOpen, actorsOpen, setActorsOpenPersist,
    weatherOpen, setWeatherOpen, objectGroups, plcOpen, modelInfo, scenesPanelOpen, skeletonOpen, detailsOpen]);   // eslint-disable-line react-hooks/exhaustive-deps

  // The mixer view's right rail: one glyph per panel, the Animation panel first.
  // Which are open is remembered; a panel's own close glyph reports back here.
  const [mixerPanels, setMixerPanels] = useState(() => {
    const d = { actors: false, timeline: true, library: false, generator: false, slots: false };
    try { return { ...d, ...JSON.parse(localStorage.getItem('mixerPanels') || '{}') }; } catch { return d; }
  });
  const setMixerPanel = useCallback((id, v) => setMixerPanels((m) => {
    const next = { ...m, [id]: typeof v === 'boolean' ? v : !m[id] };
    try { localStorage.setItem('mixerPanels', JSON.stringify(next)); } catch { /* quota */ }
    return next;
  }), []);
  const mixerPanelsRef = useRef(mixerPanels);
  mixerPanelsRef.current = mixerPanels;
  // The Ability Mixer timeline is the one rail window that is not a Floating host
  // (it rides the modal stack). Raise it when its rail glyph opens it, so it too
  // comes to the front from the side menu, like the panels do (Floating.jsx).
  useEffect(() => { if (mixerPanels.timeline) raiseModal('mixer'); }, [mixerPanels.timeline, raiseModal]);
  const [mixerError, setMixerError] = useState(null); // { title, text } — xi's message, shown in the timeline dock
  const [mixerRecipes, setMixerRecipes] = useState([]);
  const [mixerStageName, setMixerStageName] = useState(null);   // recipe composed on the stage
  const [mixerLoaded, setMixerLoaded] = useState(false);   // a composed mix is on the stage
  const [mixerDirty, setMixerDirty] = useState(false);     // the recipe changed since that mix was composed
  /** Panel edits: a timing change while a mix is on stage does not reach the
   *  stage until it is composed again, so flag it and offer Play mix. */
  const SOUND_OPS_LIVE = new Set([0x0a, 0x0b, 0x4a, 0x53, 0x60]);
  const MIXER_LINK_OPS = new Set([0x03, 0x09, 0x3b, 0x3c, 0x57]);
  /**
   * What the shared routines a recipe links (mdam, eis1, proc… from ROM/0/0.DAT)
   * contribute at absolute ticks: their own generators, sounds, clips and stops.
   * The game runs them the same way, so the timeline shows their sounds as ghost
   * blocks and a live re-time keeps them. `lateOf(ev)`: how far a link plays behind
   * its frame for the blocking links before it (holdPlan); the ghosts keep frames.
   */
  const mixerLinked = useCallback((events, lateOf = null) => {
    const g = globalEffectsRef.current;
    const out = { commands: [], sounds: [], anims: [], stops: [], actorCalls: [] };
    if (!g?.routines) return out;
    for (const ev of events) {
      if (ev.enabled === false || !MIXER_LINK_OPS.has(ev.op) || !ev.ref) continue;
      // 0x3C looks on the caster alone: a shared routine of its name is not what it runs.
      if (ev.op === 0x3c) continue;
      const r = g.routines.get(ev.ref);
      if (!r) continue;
      const flat = flattenRoutine(r, g.routines, g.routines);
      const at = ev.start + (lateOf?.(ev) ?? 0);
      for (const k of ['commands', 'sounds', 'anims', 'stops', 'actorCalls']) {
        for (const x of flat[k] ?? []) out[k].push({ ...x, delay: x.delay + at, via: ev.ref, linkStart: ev.start });
      }
    }
    return out;
  }, []);
  /**
   * Apply a recipe edit to the mix playing on the stage without recomposing:
   * the armed routine's generator, sound and clip lists are rebuilt from the
   * events (times, durations, mutes, removals, copies) and swapped in place.
   * Only a ref the composed DAT does not hold — a freshly taken part — needs
   * the composer. Returns false when that is the case.
   */
  const mixerLiveSync = useCallback((recipe) => {
    const map = mixerComposeRef.current;
    const r = rendererRef.current;
    const sys = r?.particleSystem;
    const actor = modelRef.current;
    if (!map || !sys?._effect || !actor) return false;
    // The holds a Play mix plays (loadEffect's flattenRoutine), from the recipe: each
    // blocking link holds what compose writes after it for as long as the routine it
    // runs — a track's routine as composed, a shared one, or the stage character's own
    // (a spell's `3C sh··`, 61 ticks).
    const shared = globalEffectsRef.current?.routines ?? null;
    const actorTicks = actorScheduleTicks(actor, shared);
    const composed = new Map(effectRoutinesRef.current.map((x) => [x.id, x]));
    const find = (id, op) => (op === 0x3c ? (actorTicks?.(id) ?? null) : (composed.get(id) ?? shared?.get(id) ?? null));
    const holdOf = (ev) => {
      if (!isBlockingOp(ev.op) || !ev.ref) return 0;
      if (ev.op === 0x3c) return actorTicks?.(ev.ref) ?? 0;
      const own = hasTrack(ev) ? composed.get(map.byId.get(ev._id)) : null;
      return routineTicks(own ?? shared?.get(ev.ref) ?? null, find);
    };
    const { holds, offsets } = holdPlan(recipe.events, holdOf);
    const late = (ev) => ev.start + (offsets.get(ev._id) ?? 0);
    const commands = []; const sounds = []; const anims = []; const stops = []; const actorCalls = [];
    for (const ev of recipe.events) {
      if (ev.enabled === false) continue;
      const ref = ev.ref ? (map.byId.get(ev._id) ?? map.byFromRef.get(`${ev.from}:${ev.ref}`) ?? null) : null;
      if (ev.op === 0x02) {
        if (!ref) return false;
        commands.push({ genId: ref, delay: late(ev), dur: ev.dur || 0 });
      } else if (SOUND_OPS_LIVE.has(ev.op)) {
        if (!ref) return false;
        sounds.push({ soundId: ref, delay: late(ev) });
      } else if (ev.op === 0x05) {
        const [transIn, transOut] = clipBlend(ev);
        anims.push({ ref: ev.ref, delay: late(ev), dur: ev.dur || 0, transIn, transOut, loops: ev.loops ?? 1 });
      } else if (ev.op === 0x1e) {
        if (!ref) return false;
        stops.push({ genId: ref, delay: late(ev) });
      } else if (MIXER_LINK_OPS.has(ev.op) && ev.ref && (ev.op === 0x3c || !shared?.has(ev.ref))) {
        // A link into its track's own routine (0x03 and 0x3B look in the mix's DAT
        // first): compose carried the routine, under the name it reports, so what it
        // plays is the composed DAT's. One linked, or pointed at another routine, since
        // that compose is not in it yet.
        if (hasTrack(ev) && (ev.op === 0x03 || ev.op === 0x3b)) {
          if (!map.byId.has(ev._id) || map.refs?.get(ev._id) !== ev.ref) return false;
          const sub = effectRoutinesRef.current.find((x) => x.id === ref);
          if (sub) {
            for (const [key, into] of [['commands', commands], ['sounds', sounds], ['anims', anims], ['stops', stops], ['actorCalls', actorCalls]]) {
              for (const x of sub.flat?.[key] ?? []) into.push({ ...x, delay: x.delay + late(ev) });
            }
            continue;
          }
        }
        // A link to a schedule on the actor (`shbk`, the black-magic release); its op
        // says whether the game looks there at all (buildCasterCues).
        actorCalls.push({ scheduleId: ev.ref, delay: late(ev), op: ev.op });
      }
      // Locks and hits have no live counterpart; shared links, hand-added or picked, are expanded below.
    }
    const linked = mixerLinked(recipe.events, (ev) => offsets.get(ev._id) ?? 0);
    commands.push(...linked.commands); sounds.push(...linked.sounds); anims.push(...linked.anims); stops.push(...linked.stops); actorCalls.push(...linked.actorCalls);
    commands.sort((a, b) => a.delay - b.delay);
    sounds.sort((a, b) => a.delay - b.delay);
    anims.sort((a, b) => a.delay - b.delay);
    actorCalls.sort((a, b) => a.delay - b.delay);
    // The mixer plays no chant before a cast (no leadIn), so there is no windup to shift by.
    const { animCues, windup } = buildCasterCues(actor, { flat: { anims, actorCalls } },
      { globalById: shared, rangeType: rangedInfoRef.current, extraClips: effectClipsRef.current, engaged: leftViewRef.current === 'mixer' && mixKindRef.current === 'ws' });
    const emitSpan = Math.max(1, ...commands.map((c) => c.delay + Math.max(c.dur, 1)));
    // The routine's own end (`total`) is a frame too: its holds run past it.
    const total = recipe.total > 0 ? holdClock(holds).toStage(recipe.total, true) : recipe.total;
    const loopAt = mixLoopAt({ total, windup, span: emitSpan, animCues, sounds });
    const ok = sys.retimeEffect({ commands, sounds, anims: animCues, stops, loopAt });
    if (ok) mixerHoldsRef.current = holds;
    return ok;
  }, [mixerLinked]);

  /**
   * What the linked shared routines add, for the timeline's ghost blocks: their
   * sounds (sound lane) and, per link, the window its generators emit over
   * (effects lane) — Blade: Ku's `ei11` spawns ten generators at tick 15 that
   * are not on the effects lane, so its effects "start early" whatever the
   * lane is nudged to.
   */
  const mixerGhosts = useMemo(() => {
    const g = globalEffectsRef.current;
    const linked = mixerLinked(mixerRecipe.events);
    const sounds = linked.sounds.map((s) => {
      const ptr = g?.root?.getChildRecursive?.(s.soundId, SEC.SOUND_POINTER);
      return { start: s.delay, ref: s.soundId, via: s.via, sound: ptr?.soundId ?? null };
    });
    const gensByLink = new Map();
    for (const c of linked.commands) {
      // Shared routines mostly play their sound through an audio generator
      // (eis1's impact is one): a generator whose linked data is a 0x3D pointer.
      const cfg = g?.root?.getChildRecursive?.(c.genId, SEC.EFFECT)?.def?.particleConfiguration;
      if (cfg?.linkedDataType === SEC.SOUND_POINTER) {
        const id = cfg.linkedDataId?.id;
        const ptr = id && g.root.getChildRecursive(id, SEC.SOUND_POINTER);
        sounds.push({ start: c.delay, ref: c.genId, via: c.via, sound: ptr?.soundId ?? null });
        continue;
      }
      const key = `${c.via}@${c.linkStart}`;
      const grp = gensByLink.get(key) ?? { via: c.via, start: c.delay, end: c.delay, count: 0 };
      grp.start = Math.min(grp.start, c.delay);
      grp.end = Math.max(grp.end, c.delay + Math.max(c.dur || 0, 1));
      grp.count++;
      gensByLink.set(key, grp);
    }
    return { sounds, gens: [...gensByLink.values()] };
  // mixerLoaded: the shared DAT is read on the first effect load, so recompute after Play mix.
  }, [mixerRecipe.events, mixerLinked, mixerLoaded]);   // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * What a link on the keep lane can name, for its routine field, the lane's
   * warnings and the holds its blocking links put on the mix (mixer.js
   * resolveKeepRef, linkHold): the shared routines of ROM/0/0.DAT, the stage
   * character's own routines (its race's `sh··` cast releases and the rest), and
   * each track's source routines (inspect's `routines` but the root; null while a
   * source is not read) — each with how long it runs as the game waits for it
   * (effect.js routineTicks: `wash` 60, a race's `shbk` 61). Read when asked, from
   * whatever is loaded then; the same object comes back while none of that changes.
   */
  const mixerTargetsRef = useRef(null);
  const mixerLinkTargets = useCallback(() => {
    const g = globalEffectsRef.current;
    const model = modelRef.current;
    const c = mixerTargetsRef.current;
    if (c && c.g === g && c.model === model && c.info === mixerLaneInfo) return c.out;
    const shared = g?.routines?.size ? g.routines : null;
    const actor = model && model.kind !== 'zone' ? model.schedules ?? [] : [];
    const actorTicks = actor.length ? actorScheduleTicks(model, shared) : null;
    // A track source's routine as its inspect gives it: its own clock (the header's
    // total), and the blocking links its timeline lists in it.
    const sourceRoutines = new Map();
    const sourceRoutine = (track, id) => {
      const info = mixerLaneInfo[track]?.info;
      const own = info?.routines?.[id];
      if (!own) return null;
      const key = `${track}:${id}`;
      if (!sourceRoutines.has(key)) {
        sourceRoutines.set(key, {
          total: Number(own.total) || 0,
          calls: (info.timeline ?? []).filter((e) => e.routine === id && isBlockingOp(e.op) && e.ref).map((e) => ({ routineId: e.ref, op: e.op })),
        });
      }
      return sourceRoutines.get(key);
    };
    const ticks = new Map();
    const measure = (key, routine, local) => {
      if (!ticks.has(key)) {
        ticks.set(key, routineTicks(routine, (id, op) => (op === 0x3c ? (actorTicks?.(id) ?? null) : (local?.(id) ?? shared?.get(id) ?? null))));
      }
      return ticks.get(key);
    };
    const out = {
      shared: shared ? new Set(shared.keys()) : null,
      sharedTicks: (ref) => (shared?.has(ref) ? measure(`shared:${ref}`, shared.get(ref), null) : 0),
      actorTicks,
      trackTicks: (track, ref) => {
        const routine = sourceRoutine(track, ref);
        return routine ? measure(`${track}:${ref}`, routine, (id) => sourceRoutine(track, id)) : null;
      },
      actor: actor.length ? new Set(actor.map((s) => s.id)) : null,
      tracks: new Map(Object.entries(mixerLaneInfo).map(([lane, held]) => {
        const r = held?.info?.routines;
        return [lane, r && typeof r === 'object' ? new Set(Object.keys(r).filter((id) => id !== (held.info.root ?? 'main'))) : null];
      })),
    };
    mixerTargetsRef.current = { g, model, info: mixerLaneInfo, out };
    return out;
  }, [mixerLaneInfo]);

  /**
   * A track's source DAT, read once per file, for the generator editor and for
   * putting its edits on the stage: `{ bytes, sections, ids, path }`, never written.
   * A `ws:` track has a file per race, so the viewer's race picks it. Null when
   * neither the catalog nor the spec itself says which file it is.
   */
  const mixerSourceCache = useRef(new Map());   // DAT path → Promise
  const mixerLaneSource = useCallback((lane) => {
    const spec = mixerRecipeRef.current.sources?.[lane]?.spec;
    if (!spec) return Promise.resolve(null);
    const held = mixerLaneInfo[lane]?.entry;
    const entry = held?.spec === spec ? held : (mixerCatalog?.entries ?? []).find((e) => e.spec === spec);
    const path = entry ? entryPathForRace(entry, pc.race)
      : (/^ROM\d*[\\/]\d+[\\/]\d+(\.DAT)?$/i.test(spec) ? spec.replace(/(\.DAT)?$/i, '.DAT') : null);
    if (!path) return Promise.resolve(null);
    const cache = mixerSourceCache.current;
    if (!cache.has(path)) {
      if (cache.size >= 24) cache.delete(cache.keys().next().value);
      cache.set(path, backend.readPrefer(gameCandidates(normRel(path), settingsRef.current))
        .then(({ data }) => ({ ...sourceOf(data), path }))
        .catch((e) => { cache.delete(path); throw e; }));
    }
    return cache.get(path);
  }, [mixerLaneInfo, mixerCatalog, pc.race]);
  /** ROM/0/0.DAT as mixerLaneSource reads a source, for the generator editor to show a
   *  texture a generator draws from there (a mix never carries it). */
  const mixerSharedSource = useCallback(() => {
    const path = 'ROM\\0\\0.DAT';
    const cache = mixerSourceCache.current;
    if (!cache.has(path)) {
      cache.set(path, backend.readPrefer(gameCandidates(path, settingsRef.current))
        .then(({ data }) => ({ ...sourceOf(data), path }))
        .catch((e) => { cache.delete(path); throw e; }));
    }
    return cache.get(path);
  }, []);

  // The generator preview on the stage ({ lane, genId, dur, tree }), while that is what it holds.
  const mixerSoloRef = useRef(null);
  const mixerSeekRef = useRef(null);   // mixerSeekTicks, which is declared further down
  const mixerSoloPlay = useCallback((solo) => {
    const r = rendererRef.current;
    const system = r?.particleSystem;
    if (!system) return;
    weatherAudioRef.current?.stopOneShots();
    r.actorFollowsEffect = false;
    system.playEffectRoutine([{ genId: solo.genId, delay: 0, dur: solo.dur }], { loop: false, sounds: [], anims: [], loopAt: solo.dur + 30 });
    r.effectPaused = false;
    setEffectTransport('playing');
  }, []);
  /**
   * The recipe's texture replacements on what the stage holds (`on`, the composed mix
   * or a generator preview, and its tree): each effect texture of the stage DAT that a
   * replacement names gets the PNG's pixels, alpha halved as compose stores it, and one
   * taken back gets its own again — the stage DAT's, or the track's source texture for
   * a replacement compose baked in. What each shows beyond its own pixels stays with
   * the tree (ctx.mixerTexShown): every effect load builds its GL textures afresh, and
   * a fresh tree with them. Only textures the stage DAT holds are written, never one of
   * the shared ROM/0/0.DAT (mixerLive.js textureSwaps). False when the stage cannot
   * show the recipe's textures and it has to be composed.
   */
  const mixerTexGen = useRef(0);
  const mixerSyncTextures = useCallback(async (on, tree, system, isSolo) => {
    const gen = ++mixerTexGen.current;   // a later pass takes over from this one
    const recipe = mixerRecipeRef.current;
    const shown = (tree.ctx.mixerTexShown ??= new Map());
    const list = recipeTextures(recipe);
    const baked = isSolo ? [] : on.bakedTex ?? [];
    if (!shown.size && !baked.length && !list.some((t) => !isSolo || t.lane === on.lane)) return true;
    // A composed mix also reads the tracks that may draw a texture of the same name, to
    // see they still agree; one that cannot be read is left out of that check.
    const lanes = isSolo ? [on.lane] : [...new Set([...list.map((t) => t.lane), ...baked.map((t) => t.lane), ...lanesThatCarry(recipe)])];
    // A track picked onto another source since compose: the stage holds the old source's textures.
    if (!isSolo && lanes.some((lane) => { const spec = recipe.sources?.[lane]?.spec; return spec && spec !== on.specs?.[lane]; })) return false;
    const sources = new Map();
    await Promise.all(lanes.map((lane) => mixerLaneSource(lane).then((src) => { if (src) sources.set(lane, src); }, () => {})));
    if (gen !== mixerTexGen.current) return true;   // a newer pass has the stage
    if (rendererRef.current?.particleSystem !== system) return false;
    let plan;
    try {
      plan = textureSwaps(tree.ctx.bytes, {
        recipe: mixerRecipeRef.current, sources, shown, lane: isSolo ? on.lane : null,
        names: isSolo ? null : on.texNames, baked: isSolo ? null : baked,
      });
    } catch (e) {
      plan = { ok: false, why: String(e?.message ?? e) };
    }
    if (!plan.ok) { console.debug('[mixer] texture not shown live:', plan.why); return false; }
    for (const s of plan.swaps) {
      let px;
      try {
        px = s.png ? await pngPixels(s.png) : decodeTextureSection(s.bytes, s.start);
      } catch (e) {
        console.debug('[mixer] texture not shown live:', String(e?.message ?? e));
        return false;
      }
      if (gen !== mixerTexGen.current) return true;
      if (rendererRef.current?.particleSystem !== system) return false;
      if (!px || !rendererRef.current.replaceTexture(s.name, px)) continue;
      if (s.show == null) shown.delete(s.name); else shown.set(s.name, s.show);
    }
    return true;
  }, [mixerLaneSource]);

  /**
   * The recipe's generator and curve edits on what the stage holds, without
   * composing: the composed mix (each edited section rebuilt the way compose writes
   * it and parsed afresh, its generator started over) or a generator preview (the
   * track's source DAT, shown with that track's edits and played again). Texture
   * replacements go first (mixerSyncTextures). The shared ROM/0/0.DAT tree is never
   * touched. False when the stage cannot show the recipe as it stands: nothing of
   * the mix is on it, or an edit needs a compose (mixerLive.js syncEdits).
   */
  const mixerSyncStage = useCallback(async ({ replay = true } = {}) => {
    const system = rendererRef.current?.particleSystem;
    const tree = system?.zoneRoot;
    const comp = mixerComposeRef.current;
    const solo = mixerSoloRef.current;
    const on = tree?.ctx && comp?.tree === tree ? comp : (tree?.ctx && solo?.tree === tree ? solo : null);
    if (!on) return false;
    // Textures before the preview's way out below: a preview can show a replacement and no edit.
    const texOk = await mixerSyncTextures(on, tree, system, on === solo);
    if (rendererRef.current?.particleSystem !== system) return false;
    // What the tree holds edited stays with the tree: a fresh load starts from what compose baked in.
    const touched = (tree.ctx.mixerTouched ??= new Set(on === comp ? comp.baked : []));
    const lanes = lanesToSync(mixerRecipeRef.current, touched);
    // A preview of a track the mix does not edit, on a tree nothing was written to: it is the source already.
    if (on === solo && !touched.size && !lanes.includes(solo.lane)) return texOk;
    const sources = new Map();
    // A composed mix also needs every track that may bring a copy of an edited section:
    // compose shares identical bytes across tracks, whatever their source, and syncEdits
    // checks a shared copy still agrees. lanesToSync alone stays what the preview test above reads.
    const want = on === solo ? [solo.lane] : [...new Set([...lanes, ...lanesThatCarry(mixerRecipeRef.current)])];
    try {
      await Promise.all(want.map(async (lane) => {
        const src = await mixerLaneSource(lane);
        if (src) sources.set(lane, src);
      }));
    } catch {
      return false;
    }
    if (rendererRef.current?.particleSystem !== system) return false;   // the stage changed hands while the sources were read
    let res;
    try {
      res = syncEdits(tree, {
        recipe: mixerRecipeRef.current, sources, touched,
        renames: on === comp ? comp.renames : null, lane: on === solo ? solo.lane : null,
      });
    } catch (e) {
      res = { ok: false, why: String(e?.message ?? e) };
    }
    if (!res.ok) { console.debug('[mixer] edit not shown live:', res.why); return false; }
    const shown = res.gens.length > 0 || res.curves.length > 0;
    if (on === solo) {
      if (replay && shown) mixerSoloPlay(solo);
    } else if (shown && rendererRef.current.effectPaused && system._effect && !system._effect.done) {
      // Paused (or scrubbed to a frame): nothing ticks, so run the mix to this frame again with the edit in it.
      mixerSeekRef.current?.(system._effect.playhead);
    } else {
      for (const name of res.gens) system.restartGenerator(name);
    }
    return texOk;
  }, [mixerLaneSource, mixerSoloPlay, mixerSyncTextures]);
  // A dragged slider edits many times a second; the stage follows once it rests.
  const mixerSyncTimer = useRef(0);
  const mixerSyncSoon = useCallback(() => {
    clearTimeout(mixerSyncTimer.current);
    // No mix on the stage to patch (never played, or a list preview took it): Play composes the edits in.
    if (!mixerComposeRef.current) setMixerDirty(true);
    if (!mixerComposeRef.current && !mixerSoloRef.current) return;
    mixerSyncTimer.current = setTimeout(() => {
      mixerSyncStage().catch((e) => { console.debug('[mixer] edit not shown live:', String(e?.message ?? e)); return false; }).then((ok) => { if (!ok && mixerComposeRef.current) setMixerDirty(true); });
    }, 120);
  }, [mixerSyncStage]);

  /** Panel edits reach the stage live when the mix on it can be re-timed; otherwise
   *  the mix is flagged stale and Play mix recomposes. `arg`: the next recipe, or a
   *  function from the mix as it is now to the next. */
  const mixerEdit = useCallback((arg) => {
    const cur = mixerRecipeRef.current;
    // An updater applies to the mix as it is now: a PNG picker answers after the edits made while it was open.
    const next = typeof arg === 'function' ? arg(cur) : arg;
    // Events, or the loop point (`total`) the timeline's marker sets.
    const changed = next.events !== cur?.events || next.total !== cur?.total;
    // The generator editor's: bytes of the sections the mix carries, and the textures they draw, not its timing.
    const edited = next.generators !== cur?.generators || next.curves !== cur?.curves || next.textures !== cur?.textures;
    setMixerRecipe(next);
    if (!changed && !edited) return;
    mixerRecipeRef.current = next;
    if (changed && !mixerLiveSync(next)) setMixerDirty(true);
    if (edited) mixerSyncSoon();
  }, [mixerLiveSync, mixerSyncSoon]);
  /** The timeline filing pills that carry no row yet (an older mix, a fresh pick, a
   *  paste) into the rows it drew them in. Layout only, not an edit: the stage is
   *  left alone and the mix is not marked stale. A pill that has a row keeps it. */
  const mixerAssignRows = useCallback((list) => {
    const rows = new Map(list.map((m) => [m.id, m.row]));
    setMixerRecipe((r) => ({
      ...r,
      events: r.events.map((e) => {
        if (!rows.has(e._id) || rowOfEvent(e) != null) return e;
        const { rowHint, ...rest } = e;   // a copy's wish for its original's row: spent once it is placed
        return { ...rest, row: rows.get(e._id) };
      }),
    }));
  }, []);
  const mixerInfoCache = useRef(new Map());
  const mixerLastCueRef = useRef(null);
  // Resolved when a Play-mix-triggered character reload (Action switch for a
  // weapon-skill motion) has finished, so the mix is armed after it, not wiped
  // by it. See mixerPlayRecipe.
  const mixerReloadWaitRef = useRef(null);
  // What the mix on stage was composed from: recipe event id → the ref it got in
  // the composed DAT (compose renames colliding sections), plus a 'lane:ref' map
  // for copies made since. Lets edits re-time the armed routine live; an event
  // whose ref the composed DAT does not hold needs a real recompose.
  const mixerComposeRef = useRef(null);
  // The last compose ({ key, datPath, report }): Play or a scrub after a Stop or
  // a preview reloads that DAT while the recipe and race are unchanged.
  const mixerComposedRef = useRef(null);
  // Where the mix on the stage waits on its blocking links ([{ at, ticks }], mixer.js
  // holdClock): the stage's clock runs past each hold, the timeline's frames do not.
  const mixerHoldsRef = useRef([]);
  const mixerRecipeRef = useRef(mixerRecipe);
  mixerRecipeRef.current = mixerRecipe;
  // The mix Type, for callbacks declared before `mixKind` is computed (a job ability
  // or spell bakes a race-bound motion into its single DAT, so compose must know it).
  const mixKindRef = useRef('ws');

  const xiCtx = useCallback(() => {
    const st = settingsRef.current;
    const xiPath = (st?.xiPath || '').trim();
    if (!xiPath) {
      setStatusText('Set the xi-tools folder in Settings first.');
      return null;
    }
    return { xiPath, env: xiEnvFromSpec(st) };
  }, []);

  /** Every saved recipe with its three source names and its category, for the Mixes panel. */
  const refreshMixerRecipes = useCallback(async () => {
    const ctx = xiCtx();
    if (!ctx) return;
    const dir = mixerDir(ctx.xiPath);
    const [files, categories] = await Promise.all([backend.listFiles(dir), readCategories(ctx.xiPath)]);
    // <Name>.mix.json, and the <Name>.recipe.json of before (the .mix.json wins for a name that has both).
    const rows = await Promise.all(mixFilesIn(files).map(async ({ name, file }) => {
      let sources = {};
      try { sources = JSON.parse(await backend.readTextFile(`${dir}\\${file}`) || '{}').sources ?? {}; } catch { /* unreadable: listed by name only */ }
      return { name, sources, category: categories[name] ?? '' };
    }));
    rows.sort((a, b) => a.name.localeCompare(b.name));
    setMixerRecipes(rows);
  }, [xiCtx]);

  useEffect(() => {
    if (leftView !== 'mixer') return;
    const ctx = xiCtx();
    if (!ctx) return;
    let cancelled = false;
    loadCatalog().then((cat) => { if (!cancelled && cat) setMixerCatalog(cat); });
    refreshMixerRecipes();
    // The stage needs an actor for motion previews; bring the composer up.
    if (effectActorTabRef.current === 'none') pickEffectActorTab('pc');
    // A mix is its routine's clips on the character; without this the actor
    // is parked in idle under the effect (the Effects view's default).
    if (!showCharAnimRef.current) setShowCharAnim(true);
    return () => { cancelled = true; };
  }, [leftView, settings?.xiPath, xiCtx, refreshMixerRecipes, pickEffectActorTab, setShowCharAnim]);   // eslint-disable-line react-hooks/exhaustive-deps

  const buildMixerCatalog = useCallback(async () => {
    const ctx = xiCtx();
    if (!ctx) return;
    setMixerCatalogBusy(true);
    const lines = [];
    try {
      // The list is baked by `xi mv update --only abilities` like every other
      // list the viewer ships; here it is written straight into the viewer's
      // own lists folder (the one boot-time downloads land in), so the panel
      // reads it back the same way it reads the bundled copy.
      const args = await buildCatalogArgs();
      const code = await backend.xiRunStream(args, ctx.xiPath, ctx.env, (l) => {
        lines.push(l);
        setCliOutput({ title: `xi ${args.join(' ')}`, text: lines.join('\n') });
      });
      if (code && code !== 0) throw new Error(`xi exited with ${code}`);
      const cat = await loadCatalog({ fresh: true });
      if (!cat) throw new Error('abilities.json was not written — see the console');
      setMixerCatalog(cat);
      setStatusText(`Catalog: ${cat?.entries?.length ?? 0} abilities, spells and weapon skills`);
    } catch (e) {
      setStatusText(`Catalog failed: ${e?.message ?? e}`);
    } finally {
      setMixerCatalogBusy(false);
    }
  }, [xiCtx]);

  /** `xi ability inspect --json` for a catalog entry, cached per spec. */
  const mixerInfoFor = useCallback(async (entry) => {
    const cache = mixerInfoCache.current;
    const routine = entry.routine || 'main';
    const key = `${entry.spec}#${routine}`;
    if (cache.has(key)) return cache.get(key);
    const ctx = xiCtx();
    if (!ctx) throw new Error('xi-tools not configured');
    const xiRace = RACE_TO_XI[pc.race] ?? 'HumeMale';
    const spec = /^ws:\d+$/.test(entry.spec) ? `${entry.spec}:${xiRace}` : entry.spec;
    const info = await inspectSpec(spec, ctx.xiPath, ctx.env, routine);
    cache.set(key, info);
    return info;
  }, [xiCtx, pc.race]);

  /**
   * A weapon skill's clips live in its own DAT and the routine's clip refs (`b00?`)
   * resolve against the loaded character, so the character must have that skill as
   * its Action for the motion to show. Job abilities and spells play from the pool
   * the character already carries. Returns true when the action was (or is) set.
   */
  const mixerSyncAction = useCallback((entry) => {
    // A catalog weapon skill carries a DAT per race; an animation-catalog action
    // carries this race's DAT as `path`. Either names the Action to set.
    if (!entry?.paths && !entry?.path) return { found: false, changed: false };
    const want = normRel(entryPathForRace(entry, pc.race)).toLowerCase();
    const holds = (a) => (a.paths ?? []).concat(a.motionPaths ?? []).some((q) => normRel(q).toLowerCase() === want);
    // The DAT that names the Action first; else any Action that carries it —
    // the Emote pack's clips are spread over nine DATs, `paths[0]` is one.
    const hit = (pc.actions ?? []).find((a) => normRel(a.paths?.[0] ?? '').toLowerCase() === want)
      ?? (pc.actions ?? []).find(holds);
    if (!hit) return { found: false, changed: false };
    if (pc.action !== hit.id) {
      pc.setActionGroup(hit.group ?? 'Other');
      pc.setAction(hit.id);
      return { found: true, changed: true };
    }
    return { found: true, changed: false };
  }, [pc]);

  const mixerLoadEntryOnStage = useCallback((entry, name, opts = {}) => {
    const path = entryPathForRace(entry, pc.race);
    mixerComposeRef.current = null;   // a preview replaces the mix on stage: edits must not re-time it
    mixerSoloRef.current = null;
    return loadEffect({ name: name ?? entry.name, path, cat: 'Mixer' }, { keepCamera: true, ...opts });
  }, [loadEffect, pc.race]);

  /** Compose a recipe for the actor's race and play the result on the stage. */
  const mixerPlayRecipe = useCallback(async (recipe) => {
    const ctx = xiCtx();
    if (!ctx) return;
    if (!recipe.events.some(isComposed)) { setStatusText('Nothing to play yet.'); return; }
    mixerPreviewRef.current = false;
    setMixerBusy(true);
    setMixerError(null);
    try {
      const xiRace = RACE_TO_XI[pc.race] ?? 'HumeMale';
      const motionKey = Object.keys(recipe.sources ?? {}).find((k) => kindOf(k) === 'motion');
      const motionSpec = motionKey ? recipe.sources[motionKey]?.spec : null;
      const motionEntry = motionSpec ? (mixerCatalog?.entries ?? []).find((e) => e.spec === motionSpec) : null;
      // A weapon-skill motion needs the character's Action set to it (its clips
      // live in that DAT). That switch reloads the model asynchronously; arming
      // the mix before the reload lands let the reload wipe it a second in. So
      // set the Action, then WAIT for the reload to finish before arming. Compose
      // runs concurrently so the wait costs nothing extra.
      const sync = motionEntry ? mixerSyncAction(motionEntry) : { changed: false };
      const reloadDone = sync.changed
        ? new Promise((resolve) => {
          mixerReloadWaitRef.current = resolve;
          setTimeout(() => { if (mixerReloadWaitRef.current === resolve) { mixerReloadWaitRef.current = null; resolve(); } }, 15000);
        })
        : Promise.resolve();
      // The kind is part of the key: a job ability or spell bakes a race-bound motion
      // into one DAT, a weapon skill composes it per race — different output. The
      // recipe goes in as compose reads it, without the timeline's rows, so moving
      // a pill to another row reuses the composed DAT.
      const kind = mixKindRef.current;
      const composeKey = `${xiRace}|${kind}|${serializeRecipe(recipe)}`;
      const reuse = mixerComposedRef.current?.key === composeKey ? mixerComposedRef.current : null;
      const composeP = reuse ? Promise.resolve(reuse) : composeForPreview(recipe, xiRace, ctx.xiPath, ctx.env, null, kind);
      await reloadDone;
      const { datPath, report } = await composeP;
      mixerComposedRef.current = { key: composeKey, datPath, report };
      await loadEffect({ name: recipe.name, path: datPath, cat: 'Mixer' }, { keepCamera: true, hardLoop: true, loopAt: recipe.total });
      // Compose lists the events it wrote in the same (start, order) sort it
      // applied to the recipe's enabled events, with the refs as renamed — the ones
      // serializeRecipe wrote (isComposed): a trackless command without bytes, or a
      // trackless link that names no routine, is not among them.
      {
        const written = recipe.events.filter(isComposed)
          .map((e, i) => ({ e, i })).sort((a, b) => (a.e.start - b.e.start) || (a.i - b.i)).map((x) => x.e);
        const byId = new Map(); const byFromRef = new Map(); const refs = new Map();
        (report.timeline ?? []).forEach((t, i) => {
          const ev = written[i];
          if (!ev) return;
          byId.set(ev._id, t.ref);
          refs.set(ev._id, ev.ref);
          if (ev.ref) byFromRef.set(`${ev.from}:${ev.ref}`, t.ref);
        });
        // For the generator editor's live edits: the names compose changed, the edits
        // and texture replacements it baked in, the name each replaced or renamed
        // texture got, the source each track was composed from, and the tree the DAT
        // loaded as (mixerSyncStage). `refs`: each event's own ref as composed, so a
        // link pointed at another routine since is known to need a compose.
        mixerComposeRef.current = {
          byId, byFromRef, refs, renames: report.renames ?? {}, baked: seedTouched(recipe),
          bakedTex: recipeTextures(recipe), texNames: Array.isArray(report.textures) ? report.textures : [],
          specs: Object.fromEntries(Object.entries(recipe.sources ?? {}).map(([l, s]) => [l, s?.spec])),
          tree: rendererRef.current?.particleSystem?.zoneRoot ?? null,
        };
        mixerSoloRef.current = null;
      }
      setMixerLoaded(true);
      setMixerDirty(false);
      setMixerStageName(recipe.name);
      const renames = Object.keys(report.renames ?? {}).length;
      // Texture replacements compose baked in; the report marks one nothing the mix fires draws.
      // A row names its texture by source id and source name (`renamed_from`, else `name`):
      // textures may share an id. An entry without a name replaces the first section of its
      // id, so it is matched by that section's name — else any unused row of the id (another
      // texture of it that the mix carries and never draws) counted it as unused.
      const texList = recipeTextures(recipe);
      const clean = (s) => String(s ?? '').replace(/[\0 ]+$/, '');
      const texRows = Array.isArray(report.textures) ? report.textures : [];
      const firstName = new Map();   // entry → its section's 16-character name
      await Promise.all(texList.filter((t) => t.name == null).map(async (t) => {
        const src = await mixerLaneSource(t.lane).catch(() => null);
        const sec = src ? textureSection(src, t.ref) : null;
        if (sec) firstName.set(t, String.fromCharCode(...src.bytes.subarray(sec.start + 0x11, sec.start + 0x21)));
      }));
      const texUnused = texList.filter((t) => {
        const name = t.name ?? firstName.get(t) ?? null;
        return texRows.some((r) => r?.unused && r.lane === t.lane && clean(r.ref) === t.ref
          && (name == null || typeof r.name !== 'string' || clean(r.renamed_from ?? r.name) === clean(name)));
      }).length;
      const texUsed = texList.length - texUnused;
      const texNote = texList.length ? ` · ${texUsed} texture${texUsed === 1 ? '' : 's'} replaced${texUnused ? ` (${texUnused} drawn by nothing the mix fires)` : ''}` : '';
      // This race built without part of the motion (no copy of it, or no such clip).
      const warned = report.warnings ?? [];
      setMixerNote(`${report.sections.length} sections · ${report.total} f${renames ? ` · ${renames} renamed` : ''}${texNote}${warned.length ? ` · ⚠ ${warned[0]}${warned.length > 1 ? ` (+${warned.length - 1})` : ''}` : ''}`);
      if (warned.length) setStatusText(`⚠ ${warned.join(' · ')}`);
      return true;
    } catch (e) {
      setMixerNote('');
      // An xi-tools older than locks, hits and links added here refuses an event with no track.
      const msg = String(e?.message ?? e);
      const older = /'from' \(lane\) is required/.test(msg) && recipe.events.some((ev) => ev.enabled !== false && !hasTrack(ev));
      setMixerError({ title: 'Compose failed', text: older ? `${msg}\nThis xi-tools is older than locks, hits and links added in the mixer (commands of no track): update xi-tools, or mute them to play the rest.` : msg });
      setStatusText(`compose failed: ${e?.message ?? e}`);
      setCliOutput({ title: 'xi ability compose · failed', text: msg });
      return false;
    } finally {
      setMixerBusy(false);
    }
  }, [xiCtx, pc.race, loadEffect, mixerCatalog, mixerSyncAction, mixerLaneSource]);

  const mixerPlay = useCallback(() => mixerPlayRecipe(mixerRecipeRef.current), [mixerPlayRecipe]);
  // Re-play the mix on stage when the character reloads for a race or gear change, so the
  // preview follows the actor without the user scrubbing to wake it. Only when a mix is
  // composed on stage (mixerComposeRef; not a list preview or an empty stage) and idle.
  mixerRearmRef.current = () => {
    if (leftViewRef.current !== 'mixer' || mixerBusyRef.current || !mixerComposeRef.current) return;
    mixerPlay();
  };

  /** Take a catalog entry for the current lane: its lane events replace the lane's,
   *  and the stage plays the mix so far. */
  const mixerPickInto = useCallback(async (entry, lane, startAt = 0) => {
    setMixerBusy(true);
    setMixerError(null);
    // A base motion carries its own publish kind (a spell cast vs a job-ability motion);
    // picking one sets the mix Type so it publishes and reads as that.
    if (entry.pool && entry.kind) setMixerPublishCfg({ kind: entry.kind });
    let next = null;
    // A fresh mix is named after the first thing picked into it.
    const nameFor = (r) => (r.events.length ? r.name : entry.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || r.name);
    // A cast release added as a command of its own (`3C sh··`, no track).
    const isRelease = (e) => !hasTrack(e) && e.op === 0x3c && /^sh/.test(e.ref ?? '');
    // A spell cast's retail release (the list's first choice for it): not the stages
    // but one command of no track, `3C sh··` — the link every retail spell's DAT opens
    // with. It plays the release on the caster and holds the rest of the mix until it
    // ends. It takes the track's place as a pick would, and the track keeps the cast as
    // its source (a mix needs one); a release link the mix already had makes way.
    const releasePick = (r) => {
      const school = castRelease(entry.stages);
      const [link] = makeKeepEvents('link-release', startAt, { school });
      if (!link?.ref) throw new Error(`${entry.name} has no cast release to link`);
      // First on its frame, as retail has it: compose writes a tie in the recipe's
      // order, and the link holds what follows it.
      const out = {
        ...r, name: nameFor(r),
        sources: { ...r.sources, [lane]: { spec: entry.spec, routine: null, name: entry.name } },
        events: [link, ...r.events.filter((e) => e.from !== lane && !isRelease(e))],
      };
      return r.sources?.[lane]?.spec === entry.spec ? out : dropLaneEdits(out, lane);
    };
    try {
      if (entry.castLink) {
        next = releasePick(mixerRecipeRef.current);
        mixerRecipeRef.current = next;
        setMixerRecipe(next);
        setMixerLaneInfo((m) => ({ ...m, [lane]: { entry, info: { timeline: [] } } }));
        setMixerNote(`${entry.name} · retail release: 3C ${castRelease(entry.stages)} on Locks · hits · links${startAt ? ` @${startAt}` : ''} (the chant before it is the server's)`);
      } else {
        // A bare clip from a clip pack has no routine to inspect: it is one
        // PlayClip for the clip's own length, which compose builds from the
        // template (the lane's `routine` is null). The window is in scheduler
        // ticks (60/s) while the clip counts 30fps frames, so it is doubled —
        // retail writes jb1 (120 frames) as a 244-tick PlayClip in `motw`.
        // A base motion that lists its stages (a cast: the chant, the release, the
        // follow-through) lays them, one clip each, back to back in the windows
        // retail plays them in — on a spell all but the chant, which is the server's
        // (mixer.js pickStages); a list from before the stages has the first clip only.
        const staged = entry.stages?.length ? stageTimeline(pickStages(entry)) : [];
        const info = staged.length
          ? { timeline: staged }
          : entry.clip
            ? { timeline: [{ op: 0x05, ref: entry.clip.ref, start: 0, dur: entry.clip.frames * 2, name: 'PlayClip', summary: `${entry.clip.frames} f` }] }
            : await mixerInfoFor(entry);
        // A pick brings its own kind and nothing else: a motion pick is the clips
        // and traces, not the source's own generators (put the same source on an
        // Effects track for those) and not its locks and hits. A link out of the
        // DAT goes with the lane of what it plays: Combo's eis1 burst comes with
        // an Effects pick, exactly as its preview on Effects shows it.
        const linkLane = linkLaneIn(await ensureGlobalEffects(settingsRef.current, []));
        const fresh = eventsFromInspect(info, lane, { keep: false, linkLane })
          .map((e) => (startAt ? { ...e, start: e.start + startAt } : e))
          // A cast lays its stages back to back on one row; the pick cleared the lane, so row 0 is free.
          // Left rowless they are first-fitted by their 48px minimum width, which puts a short stage
          // (Item Use's 28-tick Start) over the next one and files that one a row down.
          .map((e) => (staged.length ? { ...e, row: 0 } : e));
        const r = mixerRecipeRef.current;
        // A track whose source is a base motion with nothing of its own laid holds a retail
        // release picked before (releasePick): another base motion picked onto it takes its
        // place, link and all. Any other command of no track stays, as on every pick.
        const held = r.sources?.[lane];
        const releaseHere = !!held && held.routine === null && held.spec === entry.spec && !!entry.pool
          && !r.events.some((e) => e.from === lane);
        const keptEvents = r.events.filter((e) => e.from !== lane && !(releaseHere && isRelease(e)));
        // routine: a tag, or null for a bare clip pack (no routine at all) — not 'main'.
        const routine = entry.routine === undefined ? 'main' : entry.routine;
        const sources = { ...r.sources, [lane]: { spec: entry.spec, routine, name: entry.name } };
        next = { ...r, name: nameFor(r), sources, events: [...keptEvents, ...fresh] };
        // Generator edits name sections of the track's source: another source, no edits.
        if (r.sources?.[lane]?.spec !== entry.spec) next = dropLaneEdits(next, lane);
        mixerRecipeRef.current = next;
        setMixerRecipe(next);
        setMixerLaneInfo((m) => ({ ...m, [lane]: { entry, info } }));
        const chant = entry.stages?.length ? chantStages(entry) : [];
        setMixerNote(`${entry.name}${staged.length ? ` (${staged.map((s) => s.name).join(' › ')})` : ''} → ${trackLabel(lane)}${startAt ? ` @${startAt}` : ''}${chant.length ? ` · ${chant.map((s) => s.label).join(' and ')} left out: the chant is the server's` : ''}`);
      }
    } catch (e) {
      setMixerError({ title: `Pick failed · ${entry.name}`, text: String(e?.message ?? e) });
      setStatusText(`pick failed: ${e?.message ?? e}`);
    } finally {
      setMixerBusy(false);
    }
    if (next) await mixerPlayRecipe(next);
  }, [mixerInfoFor, mixerPlayRecipe, ensureGlobalEffects]);
  /** The list's + button: the entry onto the active track, from frame 0. */
  const mixerPick = useCallback((entry) => mixerPickInto(entry, mixerLane, 0), [mixerPickInto, mixerLane]);
  /** A drop from the list onto a timeline lane: that track, at the frame it landed on.
   *  The mix's first motion starts at 0 wherever it was dropped: no other motion
   *  track has anything yet (replacing the only motion counts as first). */
  const mixerDrop = useCallback((entry, lane, start) => {
    setMixerLane(lane);
    const firstMotion = kindOf(lane) === 'motion'
      && !mixerRecipeRef.current.events.some((e) => kindOf(e.from) === 'motion' && e.from !== lane);
    return mixerPickInto(entry, lane, firstMotion ? 0 : Math.max(0, Math.round(start || 0)));
  }, [mixerPickInto]);

  /**
   * A base motion's stages on the character, one after the other as a pick lays
   * them (a spell's without its chant); for a spell's retail release, the link it
   * lays, which plays the character's own `sh··`. They go through the caster cues a
   * mix plays its clips with (buildCasterCues), armed as a routine of those cues and
   * nothing else, so the character rests on its idle after the last stage and the
   * preview loops like any other motion preview. False when the character holds
   * none of the clips.
   */
  const mixerPreviewStages = (entry) => {
    const r = rendererRef.current;
    const actor = modelRef.current;
    if (!r || !actor?.animations?.length || actor.kind === 'zone' || !actor.isRenderable || r.model !== actor) return false;
    const release = entry.castLink ? castRelease(entry.stages) : null;
    const anims = release ? [] : stageTimeline(pickStages(entry))
      .map((t) => ({ ref: t.ref, delay: t.start, dur: t.dur, transIn: t.blend[0], transOut: t.blend[1], loops: t.loops }));
    const actorCalls = release ? [{ scheduleId: release, delay: 0, op: 0x3c }] : [];
    const { animCues } = buildCasterCues(actor, { flat: { anims, actorCalls } },
      { globalById: globalEffectsRef.current?.routines ?? null, rangeType: rangedInfoRef.current, engaged: leftViewRef.current === 'mixer' && mixKindRef.current === 'ws' });
    if (!animCues.length) return false;
    effectTokenRef.current++;   // a list preview still being read must not land on top of this one
    weatherAudioRef.current?.stopOneShots();
    let system = r.particleSystem;
    if (!system) {
      // Nothing has played on this stage yet. The cues run on a routine's clock, and
      // that clock is a particle system's: an empty one (no DAT, no generators) keeps it.
      system = new ParticleSystem({ zoneRoot: null, globalRoot: globalEffectsRef.current?.root ?? null, camera: null, environment: null });
      r.attachFxToActor = attachFxRef.current;
      r.attachEffectSystem(system, new Map());
    }
    // The cues own the actor and its weapons, as a mix's do (not the Characters view's rules).
    mixerPreviewRef.current = false;
    r.actorFollowsEffect = true;
    system.playEffectRoutine([], {
      loop: effectLoopRef.current,
      loopAt: mixLoopAt({ windup: 0, span: 0, animCues, sounds: [] }),
      anims: animCues,
      onAnim: (a) => {
        const rr = rendererRef.current;
        if (!rr || !a.clip) return;
        rr.setAnimation(a.clip);
        cueWeaponVis(a);
        rr.playing = !rr.effectPaused;
      },
      onFinished: effectFinishedRef.current,
    });
    r.effectPaused = false;
    r.playing = true;
    setEffectTransport('playing');
    return true;
  };

  /**
   * Left list click: the entry plays on the stage, nothing else. A pack motion
   * (a clip or a schedule of an Action) needs that Action on the character, so
   * it is set and its reload awaited, as Play mix does for a weapon skill; a
   * catalog action plays its own DAT's routine with its caster cues.
   */
  const mixerPreviewEntry = async (entry) => {
    // A preview is not the mix: the mix leaves the stage and the timeline with
    // it, so the playhead, the length and Play stop following what the stage
    // plays. Play mix composes and arms the recipe again.
    mixerComposeRef.current = null;
    mixerSoloRef.current = null;
    setMixerLoaded(false);
    setMixerDirty(false);
    setMixerStageName(null);
    // A base motion (a job-ability / spell cast) plays from the actor's always-loaded
    // pool — its race-base DAT has no `main` to load as an effect — so preview it by
    // playing the clip on the character, the way a character Action does. One that
    // lists its stages plays what a pick lays, in order.
    if (entry.pool && entry.stages?.length && mixerPreviewStages(entry)) {
      setStatusText(`preview ${entry.name} · ${entry.castLink ? `retail release 3C ${castRelease(entry.stages)}` : pickStages(entry).map((s) => s.label).join(' › ')}`);
      return;
    }
    if (entry.pool && entry.clip) {
      mixerPreviewTake();
      handleAnimChange(entry.clip.id ?? entry.clip.ref.replace(/\?$/, ''));
      setStatusText(`preview ${entry.name}`);
      return;
    }
    if (entry.kind === 'action') {
      const sync = mixerSyncAction(entry);
      if (sync.changed) {
        await new Promise((resolve) => {
          mixerReloadWaitRef.current = resolve;
          setTimeout(() => { if (mixerReloadWaitRef.current === resolve) { mixerReloadWaitRef.current = null; resolve(); } }, 15000);
        });
      }
      mixerPreviewTake();
      if (entry.clip) handleAnimChange(entry.clip.id ?? entry.clip.ref.replace(/\?$/, ''));
      else handleScheduleChange(entry.routine || 'main');
      setStatusText(`preview ${entry.name}`);
      return;
    }
    // Only what the list's tab takes: Motion the clips, Effects the visual
    // generators, Sound the sounds. Character actions only list on Motion and
    // already play just their clip.
    await mixerLoadEntryOnStage(entry, entry.name, { only: kindOf(mixerLane) });
  };

  /**
   * Shuffle: a random motion of `kind` — the kind decides what the mix publishes
   * as (job-ability number vs weapon-skill slot with per-race clips) — plus
   * random effects and a random sound from anything that has them, then play.
   */
  const mixerShuffle = useCallback(async (kind) => {
    const entries = mixerCatalog?.entries ?? [];
    if (!entries.length) { setStatusText('Build the catalog first.'); return; }
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const motionPool = entries.filter((e) => e.kind === kind);
    const vfxPool = entries.filter((e) => e.gens?.length);
    const soundPool = entries.filter((e) => e.sounds?.length || e.audio_gens?.length);
    if (!motionPool.length || !vfxPool.length || !soundPool.length) return;
    setMixerBusy(true);
    let next = null;
    try {
      // A motion source must actually move the character: retry until the
      // routine carries a clip command.
      const linkLane = linkLaneIn(await ensureGlobalEffects(settingsRef.current, []));
      let motion = null; let mInfo = null; let mEvents = [];
      for (let i = 0; i < 6 && !mEvents.some((e) => e.op === 0x05); i++) {
        motion = pick(motionPool);
        mInfo = await mixerInfoFor(motion);
        mEvents = eventsFromInspect(mInfo, 'motion', { keep: true, linkLane });
      }
      const vfx = pick(vfxPool);
      const sound = pick(soundPool);
      const [vInfo, sInfo] = await Promise.all([mixerInfoFor(vfx), mixerInfoFor(sound)]);
      const src = (e) => ({ spec: e.spec, routine: 'main', name: e.name });
      const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      next = {
        ...emptyRecipe(),
        name: `${slug(motion.name)}_x_${slug(vfx.name)}`.slice(0, 48),
        sources: { motion: src(motion), vfx: src(vfx), sound: src(sound) },
        events: [...mEvents, ...eventsFromInspect(vInfo, 'vfx', { keep: false, linkLane }), ...eventsFromInspect(sInfo, 'sound', { keep: false, linkLane })],
      };
      mixerRecipeRef.current = next;
      setMixerRecipe(next);
      setMixerExtraRows({});
      setMixerLaneInfo({ motion: { entry: motion, info: mInfo }, vfx: { entry: vfx, info: vInfo }, sound: { entry: sound, info: sInfo } });
      setMixerNote(`shuffle: ${motion.name} · ${vfx.name} · ${sound.name}`);
    } catch (e) {
      setStatusText(`shuffle failed: ${e?.message ?? e}`);
    } finally {
      setMixerBusy(false);
    }
    if (next) await mixerPlayRecipe(next);
  }, [mixerCatalog, mixerInfoFor, mixerPlayRecipe, ensureGlobalEffects]);

  const mixerClearLane = useCallback((lane) => {
    setMixerRecipe((r) => {
      const sources = { ...r.sources };
      delete sources[lane];
      return dropLaneEdits({ ...r, sources, events: r.events.filter((e) => e.from !== lane) }, lane);
    });
    setMixerLaneInfo((m) => { const n = { ...m }; delete n[lane]; return n; });
    setMixerExtraRows((m) => { const n = { ...m }; delete n[lane]; return n; });
  }, []);

  /** A new empty track of a kind (motion2, motion3…), made the active one. */
  const mixerAddTrack = useCallback((kind) => {
    const used = new Set(recipeTracks(mixerRecipeRef.current, mixerExtraTracks).map((t) => t.id));
    let n = 2;
    while (used.has(`${kind}${n}`)) n++;
    const id = `${kind}${n}`;
    setMixerExtraTracks((x) => [...x, id]);
    setMixerLane(id);
  }, [mixerExtraTracks]);
  /** Clear a base track, or drop an extra one — its source and events go either way. */
  const mixerRemoveTrack = useCallback((track) => {
    mixerClearLane(track);
    if (kindOf(track) !== track) {
      setMixerExtraTracks((x) => x.filter((t) => t !== track));
      setMixerLane((cur) => (cur === track ? kindOf(track) : cur));
    }
  }, [mixerClearLane]);

  /** Parts list checkbox: add (or drop) every root-level event with that ref from the lane's source. */
  const mixerTake = useCallback((lane, ref, on) => {
    const src = mixerLaneInfo[lane];
    if (!src?.info) return;
    const r = mixerRecipeRef.current;
    let next;
    if (!on) next = { ...r, events: r.events.filter((e) => !(e.from === lane && e.ref === ref)) };
    else if (r.events.some((e) => e.from === lane && e.ref === ref)) {
      next = { ...r, events: r.events.map((e) => (e.from === lane && e.ref === ref ? { ...e, enabled: true } : e)) };
    } else {
      // At the track's place, not the source's frames: its pick and lane drags moved it.
      const shift = trackShift(r.events, lane, src.info.timeline);
      const fresh = eventsFromInspect(src.info, lane, { refs: new Set([ref]) })
        .map((e) => (shift ? { ...e, start: Math.max(0, e.start + shift) } : e));
      next = { ...r, events: [...r.events, ...withIds(fresh)] };
    }
    mixerRecipeRef.current = next;
    setMixerRecipe(next);
    mixerPlayRecipe(next);
  }, [mixerLaneInfo, mixerPlayRecipe]);

  /**
   * Locks · hits · links › copy from a track's source: the locks, flinches, hits and
   * keep-lane links its routine carries (a pick leaves them behind) join the mix as
   * commands of its own — no track, each with its bytes (mixer.js keepCopies), so they
   * stay when the track is picked again. What the mix already has at the same frame is
   * left out. Returns the new events' ids.
   */
  const mixerCopyKeep = useCallback(async (track) => {
    const src = mixerRecipeRef.current.sources?.[track];
    if (!src?.spec) return [];
    const name = src.name ?? src.spec;
    setMixerError(null);
    try {
      // A cast from the base motions, or a bare clip, plays from the character's own
      // motions: there is no routine of its own to read.
      const held = mixerLaneInfo[track];
      const pool = !!held?.entry?.pool || (mixerCatalog?.base_motions ?? []).some((b) => b.spec === src.spec);
      if (pool || !src.routine) { setMixerNote(`${name} plays from the character's own motions: no routine of its own, so no locks or hits to copy`); return []; }
      // The inspect its pick keeps, else read now.
      const info = held?.info?.routines && held.entry?.spec === src.spec ? held.info
        : await mixerInfoFor({ spec: src.spec, routine: src.routine, name });
      const linkLane = linkLaneIn(await ensureGlobalEffects(settingsRef.current, []));
      const r = mixerRecipeRef.current;
      // The copies land where the track sits (its pick and lane drags moved it off the
      // source's frames), shifted before keepCopies compares them with the mix's own.
      const shift = trackShift(r.events, track, info.timeline);
      const inspected = eventsFromInspect(info, track, { keep: true, linkLane })
        .map((e) => (shift ? { ...e, start: Math.max(0, e.start + shift) } : e));
      const copies = keepCopies(inspected, r.events);
      if (!copies.length) { setMixerNote(`${name}: no locks or hits the mix does not already have`); return []; }
      // A waiting link goes first on its frame, as retail has it: compose writes a tie in
      // the recipe's order, and the link holds what follows it.
      const waits = copies.filter((e) => isBlockingOp(e.op));
      mixerEdit({ ...r, events: [...waits, ...r.events, ...copies.filter((e) => !isBlockingOp(e.op))] });
      setMixerNote(`copied ${copies.length} lock, hit and link command${copies.length === 1 ? '' : 's'} from ${name} (${trackLabel(track)})`);
      return copies.map((e) => e._id);
    } catch (e) {
      setMixerError({ title: `Copy failed · ${name}`, text: String(e?.message ?? e) });
      return [];
    }
  }, [mixerLaneInfo, mixerCatalog, mixerInfoFor, ensureGlobalEffects, mixerEdit]);

  /**
   * The block editor's Preview: one generator of a track's source on its own,
   * played once, like a click in the list. It is not the mix, so the timeline
   * does not follow it and the character is left alone.
   *
   * `loopAt` keeps it from counting as finished too early: with nothing alive
   * yet, one instant generator looks done on the very tick it fires, before its
   * first particle is born. Past that point it ends once its particles are gone.
   */
  const mixerSolo = useCallback(async (genId, lane = null, dur = 0) => {
    const track = lane ?? mixerLane;
    // The track's source: the entry picked onto it, or (a track made by dragging
    // a block onto a new one) the catalog entry its source names.
    const src = mixerRecipeRef.current.sources?.[track];
    const entry = mixerLaneInfo[track]?.entry
      ?? (src ? (mixerCatalog?.entries ?? []).find((e) => e.spec === src.spec) : null);
    if (!entry) { setStatusText(`preview ${genId}: no source on ${trackLabel(track)}`); return; }
    // A preview, exactly like a click in the list: the mix leaves the stage, the
    // timeline stops following it, and the character is left as it is.
    mixerComposeRef.current = null;
    setMixerLoaded(false);
    setMixerDirty(false);
    setMixerStageName(null);
    const path = entryPathForRace(entry, pc.race);
    if (effectEntryRef.current?.path !== path) await mixerLoadEntryOnStage(entry, entry.name, { only: 'vfx' });
    const tree = rendererRef.current?.particleSystem?.zoneRoot;
    if (!tree) return;
    // The source DAT as this track has it: the recipe's edits go on before it plays,
    // and an edit made while it is up plays it again (mixerSyncStage).
    const solo = { lane: track, genId, dur: dur || 0, tree };
    mixerSoloRef.current = solo;
    await mixerSyncStage({ replay: false });
    if (mixerSoloRef.current !== solo) return;
    mixerSoloPlay(solo);
    setStatusText(`preview ${genId}`);
  }, [mixerLaneInfo, mixerLane, mixerCatalog, pc.race, mixerLoadEntryOnStage, mixerSyncStage, mixerSoloPlay]);

  /** Peak envelope + length of a sound id, for the docked timeline's waveforms. */
  const mixerSoundPeaks = useCallback((soundId) => getWeatherAudio().peaks(soundId, 256), [getWeatherAudio]);

  const mixerPlaySound = useCallback((s) => {
    let id = s?.id;
    if (id == null && s?.sound) {
      const m = String(s.sound).match(/(\d+)/);
      if (m) id = Number(m[1]);
    }
    if (id == null) { setStatusText('No sound id on this part'); return; }
    playDataSound({ soundId: id, offset: s.ref });
  }, [playDataSound]);

  /**
   * Scrub the mix to a tick of the stage's clock (60/s). Particles cannot run
   * backwards, so the routine is rewound and stepped forward silently to the
   * target; the clip the last cue started is then put on its matching frame
   * (clips are 30 fps, ticks 60/s). Leaves the stage paused.
   */
  const mixerSeekTicks = useCallback((ticks) => {
    const r = rendererRef.current;
    const sys = r?.particleSystem;
    if (!r || !sys?.hasEffectRoutine()) {
      setStatusText(`seek: no mix armed (${r ? (sys ? 'system without routine' : 'no particle system') : 'no renderer'})`);
      return;
    }
    const audio = weatherAudioRef.current;
    audio?.setEnabled(false);
    r.effectPaused = true;
    r.playing = false;
    sys.restartEffect();
    mixerLastCueRef.current = null;
    // A scrub steps the routine forward by hand; with Loop on, stepping past
    // the loop point wrapped it to the start, so the thumb dragged to the end
    // landed at frame 0. Loop is for playback — off while stepping, and the
    // target stops one short of the loop point (the authored end of the mix).
    const e = sys._effect;
    const wasLoop = e?.loop;
    if (e) e.loop = false;
    const end = e?.loopAt != null ? Math.max(0, e.loopAt - 1) : Infinity;
    const target = Math.min(Math.max(0, Math.round(ticks)), end);
    for (let i = 0; i < target; i++) sys.update(1);
    if (e) e.loop = wasLoop;
    audio?.stopOneShots?.();
    audio?.setEnabled(effectSfxOnRef.current);
    const cue = mixerLastCueRef.current;
    if (cue?.clip) {
      r.setAnimation(cue.clip);
      r.seekTo(Math.max(0, (target - cue.delay) / 2));
    } else {
      const idle = actorIdleClip();
      if (idle) { r.setAnimation(idle); r.seekTo(0); }
    }
    r.playing = false;
    setEffectTransport('paused');
    const frame = holdClock(mixerComposeRef.current ? mixerHoldsRef.current : []).toFrame(target);
    setStatusText(`seek f${frame}${frame !== target ? ` (the stage's tick ${target}: the waiting links before it hold it)` : ''}${cue?.clip ? ` · clip ${cue.clip.id ?? ''} @${Math.round((target - cue.delay) / 2)}` : ' · idle'}`);
  }, [actorIdleClip]);
  mixerSeekRef.current = mixerSeekTicks;
  /**
   * Scrub the mix to a frame of the timeline. The stage plays everything after a
   * blocking link that much later (holdClock), so a frame is the tick past the holds
   * before it.
   */
  const mixerSeek = useCallback((frame) => mixerSeekTicks(
    holdClock(mixerComposeRef.current ? mixerHoldsRef.current : []).toStage(Math.max(0, Math.round(frame))),
  ), [mixerSeekTicks]);

  /**
   * The timeline cursor dragged or the ruler clicked. With the composed mix on
   * the stage it seeks there, paused. Otherwise (never played, or a preview took
   * the stage) the mix is armed first, composed or reloaded when unchanged, and
   * then seeks to wherever the cursor is by the time it is ready.
   */
  const mixerScrubRef = useRef({ target: 0, arming: false });
  const mixerScrub = useCallback(async (frame) => {
    const s = mixerScrubRef.current;
    s.target = frame;
    if (mixerComposeRef.current && rendererRef.current?.particleSystem?.hasEffectRoutine()) { mixerSeek(frame); return; }
    if (s.arming) return;
    s.arming = true;
    try {
      if (await mixerPlayRecipe(mixerRecipeRef.current)) mixerSeek(s.target);
    } finally {
      s.arming = false;
    }
  }, [mixerPlayRecipe, mixerSeek]);

  /** Where the mix is, for the scrubber: the timeline frame the routine is on (a hold
   *  keeps it on its link's frame until the routine it waits for ends) and the loop
   *  length, in frames. */
  const mixerPlayhead = useCallback(() => {
    const e = rendererRef.current?.particleSystem?._effect;
    if (!e) return { frame: 0, length: 0 };
    const clock = holdClock(mixerComposeRef.current ? mixerHoldsRef.current : []);
    const length = e.loopAt ?? e.expectedEnd ?? e.length;
    return { frame: clock.toFrame(e.playhead), length: length > 0 ? clock.toFrame(length) : length };
  }, []);

  /** Start over: empty recipe, no lane sources, effect cleared, character back to idle. */
  const mixerReset = useCallback(() => {
    const fresh = emptyRecipe();
    mixerRecipeRef.current = fresh;
    setMixerRecipe(fresh);
    setMixerLaneInfo({});
    setMixerExtraTracks([]);
    setMixerExtraRows({});
    setMixerLane('motion');
    setMixerNote('');
    setMixerLoaded(false);
    setMixerStageName(null);
    mixerComposeRef.current = null;
    mixerSoloRef.current = null;
    stopEffect();
    const r = rendererRef.current;
    if (r && modelRef.current) {
      r.actorFollowsEffect = false;
      const idle = actorIdleClip();
      if (idle) { r.setAnimation(idle); r.playing = true; }
    }
    setStatusText('Mixer reset');
  }, [stopEffect, actorIdleClip]);

  // A saved mix is <Name>.mix.json in the mixer folder; one saved before that is still
  // <Name>.recipe.json until the next Save (mixer.js mixFilesIn).
  const recipePath = useCallback((name) => `${mixerDir(xiCtx()?.xiPath ?? '')}\\${name}${MIX_SUFFIX}`, [xiCtx]);
  const legacyRecipePath = useCallback((name) => `${mixerDir(xiCtx()?.xiPath ?? '')}\\${name}${LEGACY_MIX_SUFFIX}`, [xiCtx]);
  /** The file a saved mix reads from — its .mix.json, else its .recipe.json — as `{ path, legacy }`. */
  const mixFileOf = useCallback(async (name) => {
    const dir = mixerDir(xiCtx()?.xiPath ?? '');
    const key = String(name).toLowerCase();
    const m = mixFilesIn(await backend.listFiles(dir)).find((x) => x.name.toLowerCase() === key);
    return m
      ? { path: `${dir}\\${m.file}`, legacy: m.file.toLowerCase().endsWith(LEGACY_MIX_SUFFIX) }
      : { path: `${dir}\\${name}${MIX_SUFFIX}`, legacy: false };
  }, [xiCtx]);

  /** Save under `name` (the file follows the recipe name); a new name leaves the old file alone. */
  const mixerSaveAs = useCallback(async (name) => {
    const ctx = xiCtx();
    if (!ctx) return;
    const safe = safeRecipeName(name) || mixerRecipeRef.current.name;
    const recipe = { ...mixerRecipeRef.current, name: safe };
    mixerRecipeRef.current = recipe;
    setMixerRecipe(recipe);
    const path = recipePath(safe);
    // The saved file also carries the timeline's layout (each pill's row).
    await backend.writeTextFile(path, serializeRecipe(recipe, { layout: true }));
    // Written as <Name>.mix.json: the same mix's <Name>.recipe.json from before goes now that
    // its replacement is on disk (a rename, in effect). Left behind it would only be shadowed.
    try { await backend.deleteFile(legacyRecipePath(safe)); } catch { /* locked: the .mix.json still wins */ }
    await updateCategories(ctx.xiPath, (m) => { m[safe] = recipe.category ?? ''; });
    setStatusText(`Saved ${path}`);
    refreshMixerRecipes();
  }, [xiCtx, recipePath, legacyRecipePath, refreshMixerRecipes]);

  const mixerDelete = useCallback(async (name) => {
    await backend.deleteFile(recipePath(name));
    await backend.deleteFile(legacyRecipePath(name));
    // Its publish settings go too: a later mix under this name must not inherit its slot or force.
    try { localStorage.removeItem(publishCfgKey(name)); } catch { /* private mode */ }
    const ctx = xiCtx();
    if (ctx) await updateCategories(ctx.xiPath, (m) => { delete m[name]; });
    setStatusText(`Deleted recipe ${name}`);
    refreshMixerRecipes();
  }, [xiCtx, recipePath, legacyRecipePath, refreshMixerRecipes]);

  /** Rename a saved mix — its file and its entry in the category index; returns the name it ends up with. */
  const mixerRename = useCallback(async (from, to) => {
    const safe = safeRecipeName(to);
    if (!safe || safe === from) return from;
    const ctx = xiCtx();
    if (!ctx) return from;
    // The disk ignores case: a case-only rename is the same file; any other name on disk is another mix.
    const caseOnly = safe.toLowerCase() === from.toLowerCase();
    if (!caseOnly) {
      const taken = mixFilesIn(await backend.listFiles(mixerDir(ctx.xiPath))).map((m) => m.name.toLowerCase());
      if (taken.includes(safe.toLowerCase())) { setStatusText(`Not renamed: ${safe} is already a mix`); return from; }
    }
    // It reads from its .mix.json, or the .recipe.json of before; the renamed mix is a .mix.json.
    const src = await mixFileOf(from);
    const text = await backend.readTextFile(src.path);
    if (text == null) { setStatusText(`Could not read recipe ${from}`); return from; }
    let r;
    try { r = JSON.parse(text); } catch { setStatusText(`Recipe ${from} is not valid JSON`); return from; }
    const out = JSON.stringify({ ...r, name: safe }, null, 2);
    const dest = recipePath(safe);
    if (caseOnly && !src.legacy) {
      // Same file: writing would keep the old spelling and the delete after it would remove the mix.
      // Delete first so the new spelling is created, and put the old file back if the write fails.
      await backend.deleteFile(src.path);
      try { await backend.writeTextFile(dest, out); }
      catch (e) { await backend.writeTextFile(src.path, text); setStatusText(`Rename failed: ${e?.message ?? e}`); return from; }
    } else {
      await backend.writeTextFile(dest, out);
      await backend.deleteFile(src.path);
    }
    // A .recipe.json the old name's .mix.json shadowed goes with it, or it would come back under the old name.
    try { await backend.deleteFile(legacyRecipePath(from)); } catch { /* locked: left as it is */ }
    await updateCategories(ctx.xiPath, (m) => { if (m[from] != null) m[safe] = m[from]; delete m[from]; });
    storePublishKind(safe, loadPublishCfg(from).kind);
    if (mixerRecipeRef.current.name === from) {
      const next = { ...mixerRecipeRef.current, name: safe };
      mixerRecipeRef.current = next;
      setMixerRecipe(next);
    }
    setMixerStageName((n) => (n === from ? safe : n));
    setStatusText(`Renamed ${from} → ${safe}`);
    refreshMixerRecipes();
    return safe;
  }, [xiCtx, recipePath, legacyRecipePath, mixFileOf, refreshMixerRecipes]);

  const mixerDuplicate = useCallback(async (name) => {
    const ctx = xiCtx();
    if (!ctx) return;
    const text = await backend.readTextFile((await mixFileOf(name)).path);
    if (text == null) { setStatusText(`Could not read recipe ${name}`); return; }
    let r;
    try { r = JSON.parse(text); } catch { setStatusText(`Recipe ${name} is not valid JSON`); return; }
    // The names on disk right now, compared without case as the disk does: a copy never lands on another mix.
    const taken = new Set(mixFilesIn(await backend.listFiles(mixerDir(ctx.xiPath))).map((m) => m.name.toLowerCase()));
    let copy = `${name}_copy`;
    for (let i = 2; taken.has(copy.toLowerCase()); i++) copy = `${name}_copy${i}`;
    await backend.writeTextFile(recipePath(copy), JSON.stringify({ ...r, name: copy }, null, 2));
    await updateCategories(ctx.xiPath, (m) => { if (m[name] != null) m[copy] = m[name]; });
    storePublishKind(copy, loadPublishCfg(name).kind);
    setStatusText(`Duplicated ${name} → ${copy}`);
    refreshMixerRecipes();
  }, [xiCtx, recipePath, mixFileOf, refreshMixerRecipes]);

  /**
   * Export: the mix's saved file to wherever the save dialog says, with the Type
   * set in Manage written into `target.kind` when it is not auto. The file on disk
   * is already a bare recipe `xi ability compose` takes; edits on the timeline
   * that are not saved yet are not in it.
   */
  const mixerExport = useCallback(async (name) => {
    let bytes;
    try { bytes = await backend.readFile((await mixFileOf(name)).path); } catch { setStatusText(`Could not read recipe ${name}`); return; }
    // Manage › Type lives beside the file (localStorage, per name); set by hand it
    // travels as `target.kind`, so an import seeds the same Type (mixerImport).
    // Auto leaves the file alone: its target.kind, if any, is what auto publishes with.
    const kind = loadPublishCfg(name).kind;
    if (['ja', 'spell', 'ws'].includes(kind)) {
      try {
        const r = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes)));
        const t = r.target && typeof r.target === 'object' && !Array.isArray(r.target) ? r.target : {};
        bytes = new TextEncoder().encode(JSON.stringify({ ...r, target: { ...t, kind } }, null, 2));
      } catch { /* not JSON: export the file as it is */ }
    }
    const fileName = `${name}${MIX_SUFFIX}`;
    if (!window.__TAURI__) {
      // Browser dev mode has no save dialog: the file goes to the browser's downloads.
      backend.downloadFile(fileName, bytes);
      setStatusText(`Exported ${name} → ${fileName} (browser downloads)`);
      return;
    }
    let lastDir = null;
    try { lastDir = localStorage.getItem(MIXER_FILE_DIR_KEY); } catch { /* private mode */ }
    const dest = await backend.saveFileDialog(lastDir, { title: `Export mix · ${name}`, exts: ['json'], fileName }).catch(() => null);
    if (!dest) return;
    try {
      await backend.writeFile(dest, bytes);
    } catch (e) {
      setStatusText(`Export failed · ${dest}: ${e?.message ?? e}`);
      return;
    }
    try { localStorage.setItem(MIXER_FILE_DIR_KEY, dest.replace(/[\\/][^\\/]*$/, '')); } catch { /* quota */ }
    setStatusText(`Exported ${name} → ${dest}`);
  }, [mixFileOf]);

  const mixerOpen = useCallback(async (name) => {
    const ctx = xiCtx();
    if (!ctx) return;
    // <Name>.mix.json, else the <Name>.recipe.json it was saved as before.
    const text = await backend.readTextFile((await mixFileOf(name)).path);
    if (!text) { setStatusText(`Could not read recipe ${name}`); return; }
    try {
      // A texture given as a PNG beside the recipe (xi-tools' CLI form) comes in as its
      // data: URI, as xi reads it: compose runs on a copy in _work, and Save writes the URI.
      const dir = mixerDir(ctx.xiPath);
      const { recipe: r, missing } = await inlineRecipeTextures(JSON.parse(text), (rel) => backend.readFile(`${dir}\\${rel.replace(/\//g, '\\')}`));
      // The file does not carry `kind`: locks and hits are the keep lane whatever
      // track they came from, and so is a link its track would not take (effect.js
      // sharedLinkLane) or one into its track's own routine (0x03 / 0x3B to a name
      // the shared DAT does not have: a pick never keeps those, the keep lane makes
      // them); everything else draws in its own track.
      const globals = await ensureGlobalEffects(settingsRef.current, []);
      const linkLane = linkLaneIn(globals);
      // A command of no track may carry its routine and duration only in its bytes: read
      // them out first (the lane choice reads the ref, and Save writes the fields over the bytes).
      const events = withIds((r.events ?? []).map(keepEventFromBytes).map((e) => {
        const own = kindOf(e.from) || 'keep';
        const ownRoutine = (e.op === 0x03 || e.op === 0x3b) && !globals?.routines?.has(e.ref);
        const kind = MIXER_LINK_OPS.has(e.op) && e.ref
          ? (!ownRoutine && linkLane(e.ref) === own ? own : 'keep')
          : (laneForEvent(e) === 'keep' ? 'keep' : own);
        return { ...e, enabled: true, kind: e.kind ?? kind };
      }));
      // The category is the index's, not the file's (the schema has no field for it).
      const category = (await readCategories(ctx.xiPath))[name] ?? '';
      // Every other key of the file rides along untouched (description, dir, total,
      // target, generators, curves, textures but for a PNG path read in above…): Save
      // writes back what Open read.
      const loaded = { ...r, name: r.name ?? name, category, sources: r.sources ?? {}, events };
      mixerRecipeRef.current = loaded;
      setMixerExtraTracks([]);
      setMixerExtraRows({});
      setMixerRecipe(loaded);
      setMixerLaneInfo({});
      // Nothing composed for this recipe yet: clear the stage mix and mark it
      // needing a Play mix, so Resume/space can't replay the PREVIOUS recipe
      // (whose sounds aren't on this timeline).
      stopEffect();
      setMixerLoaded(false);
      setMixerDirty(false);
      setMixerStageName(null);
      mixerComposeRef.current = null;
      mixerSoloRef.current = null;
      setMixerNote(`opened ${name} · Play mix to hear it${missing.length ? ` · ${missing.length} texture replacement${missing.length === 1 ? '' : 's'} left out: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not a PNG in the mixer folder` : ''}`);
      // Resolve each lane's catalog entry so the Parts list works again.
      const cat = mixerCatalog?.entries ?? [];
      for (const [lane, src] of Object.entries(r.sources ?? {})) {
        const entry = cat.find((e) => e.spec === src.spec);
        if (!entry) continue;
        mixerInfoFor(entry).then((info) => {
          setMixerLaneInfo((m) => ({ ...m, [lane]: { entry, info } }));
          // Recipes saved before events carried their sound id: fill it in from
          // the inspector so the timeline's audition and waveforms play the
          // right file. Not a user edit, so the loaded mix is not marked stale.
          const ids = soundIdsFromInfo(info);
          if (ids.size) {
            setMixerRecipe((r) => ({
              ...r,
              events: r.events.map((e) => (e.from === lane && e.sound == null && ids.has(e.ref) ? { ...e, sound: ids.get(e.ref) } : e)),
            }));
          }
        }).catch(() => {});
      }
    } catch (e) {
      setStatusText(`Recipe ${name} is not valid JSON: ${e?.message ?? e}`);
    }
  }, [xiCtx, mixFileOf, mixerCatalog, mixerInfoFor, stopEffect, ensureGlobalEffects]);

  /** File a saved mix under `category` (blank: none); the open mix follows when it is that one. */
  const mixerSetCategory = useCallback(async (name, category) => {
    const ctx = xiCtx();
    if (!ctx) return;
    const map = await updateCategories(ctx.xiPath, (m) => { m[name] = category; });
    if (mixerRecipeRef.current.name === name) {
      const next = { ...mixerRecipeRef.current, category: map[name] ?? '' };
      mixerRecipeRef.current = next;
      setMixerRecipe(next);
    }
    setStatusText(map[name] ? `${name} filed under ${map[name]}` : `${name} is uncategorised`);
    refreshMixerRecipes();
  }, [xiCtx, refreshMixerRecipes]);

  /**
   * Publishing is the `xi dats` ability action: the recipe is prepared into
   * projects/<name>.json and built like any gear or mount placement. Two steps
   * so the plan (slot, file ids, server SQL) is on screen before anything is
   * written: `plan` runs the dry-run build and parks its text on the panel,
   * `go` runs the real build once the user confirms there.
   */
  /**
   * How the mix publishes — the Timeline's Manage panel. Kept per mix name:
   * the recipe schema has no room for it, and the dats project records what
   * a build actually did rather than what to ask for next time.
   *   kind       auto | ja | spell | ws — what xi dats publishes it as
   *   animation  '' = auto (the next free slot), or the number to take
   *   from       '' = the first free number of all, or where auto starts looking
   *   subdir     the ROM10 folder the DATs are written into
   *   force      take the slot even when its file ids point at another DAT
   *   pivot      build into the pivot folder (FFXI_PIVOT_DIR) instead of the game folder
   *   db         Database Update: point (or clone) the local server's row (--apply-db)
   *   menu       Client Menu Record: the client's menu entry at the row's id (--menu-record)
   *   lua        Lua Stub: the new row's server script (--lua-stub)
   *   cloneFrom  the donor, a name or an id (--clone-from); menuName (--menu-name); serverId (--server-id)
   *   dbRow      the id of a row this mix did not make, confirmed once (--db-row); null once bound
   */
  const [mixerPublishCfg, setMixerPublishCfgState] = useState(() => loadPublishCfg(mixerRecipe.name));
  // parsePublishPlan of the last Check, or of a Publish whose server steps have something to say
  // (`fromPublish`: its Confirm publishes again rather than re-running Check).
  const [mixerPublishPlan, setMixerPublishPlan] = useState(null);
  // The weapon-skill slots window: null (not listed) | { loading } | { error } | the
  // `xi ability slots` report; mixerSlotsPivot is the folder it lists (its own game/pivot
  // toggle, seeded from the mix's Use Pivot Folder). The window opens from Manage › Slots,
  // the mixer's right rail, or Assets › Database.
  const [mixerSlots, setMixerSlots] = useState(null);
  const [mixerSlotsPivot, setMixerSlotsPivot] = useState(false);
  const mixerSlotsPivotRef = useRef(mixerSlotsPivot);
  mixerSlotsPivotRef.current = mixerSlotsPivot;
  // Manage's server hint: null (not asked) | { loading } | { error } | `xi server check --json
  // --no-db --no-binary` (no connection). Asked once a server switch is on; a Settings save that
  // changes xi-tools' .env clears it so the next look asks again.
  const [mixerServerInfo, setMixerServerInfo] = useState(null);
  const mixerServerSeq = useRef(0);
  const clearMixerServerInfo = useCallback(() => { mixerServerSeq.current += 1; setMixerServerInfo(null); }, []);
  // Moves to open Manage (where Confirm is) after a Publish that needs a confirmation.
  const [mixerManageTick, setMixerManageTick] = useState(0);
  useEffect(() => { setMixerPublishCfgState(loadPublishCfg(mixerRecipe.name)); setMixerPublishPlan(null); }, [mixerRecipe.name]);
  const setMixerPublishCfg = useCallback((patch) => {
    setMixerPublishCfgState((c) => {
      const next = { ...c, ...patch };
      try { localStorage.setItem(publishCfgKey(mixerRecipeRef.current.name), JSON.stringify(next)); } catch { /* quota */ }
      return next;
    });
    setMixerPublishPlan(null);   // a check is for one set of choices
  }, []);
  // Manage's server hint: the database and server folder xi-tools' .env points at, read
  // (no connection, no PDB probe) once a server switch is on in the mixer.
  const mixerServerWanted = leftView === 'mixer' && !!(mixerPublishCfg.db || mixerPublishCfg.menu || mixerPublishCfg.lua);
  useEffect(() => {
    if (!mixerServerWanted || mixerServerInfo != null) return;
    const st = settingsRef.current;
    const xiPath = (st?.xiPath || '').trim();
    if (!xiPath) { setMixerServerInfo({ error: 'Set the xi-tools folder in Settings first.' }); return; }
    const seq = ++mixerServerSeq.current;
    setMixerServerInfo({ loading: true });
    serverCheck(xiPath, xiEnvFromSpec(st), { db: false, binary: false })
      .then((res) => { if (seq === mixerServerSeq.current) setMixerServerInfo(res); })
      .catch((e) => { if (seq === mixerServerSeq.current) setMixerServerInfo({ error: localServerErrorText(e) }); });
  }, [mixerServerWanted, mixerServerInfo]);

  /**
   * Import: a mix handed over as a .json file becomes a saved mix here. The file
   * is checked and cut down to a bare recipe (recipeFromImport), written under a
   * free name — never over a mix already saved — and opened. A file that is not
   * a mix changes nothing. Its category does not travel (that is the index's,
   * beside the recipes); its publish kind does: target.kind sets Manage › Type,
   * which a cast mix without its Start clip would otherwise infer as a weapon skill.
   */
  const mixerImport = useCallback(async () => {
    const ctx = xiCtx();
    if (!ctx) return;
    let file;   // { name, text }
    if (window.__TAURI__) {
      let lastDir = null;
      try { lastDir = localStorage.getItem(MIXER_FILE_DIR_KEY); } catch { /* private mode */ }
      // pick_file opens in the parent of `initial`, so name a file inside the folder.
      const path = await backend.pickFile(lastDir ? `${lastDir}\\x` : null, { title: 'Import a mix', exts: ['json'] }).catch(() => null);
      if (!path) return;
      const text = await backend.readTextFile(path);
      if (text == null) { setStatusText(`Could not read ${path}`); return; }
      try { localStorage.setItem(MIXER_FILE_DIR_KEY, path.replace(/[\\/][^\\/]*$/, '')); } catch { /* quota */ }
      file = { name: path.split(/[\\/]/).pop(), text };
    } else {
      // Browser dev mode has no native dialog: the browser's own chooser hands over the text.
      file = await backend.browseTextFile('.json,application/json');
      if (!file) return;
    }
    // The names on disk right now, not the panel's last listing: nothing saved is written over.
    const taken = mixFilesIn(await backend.listFiles(mixerDir(ctx.xiPath))).map((m) => m.name);
    // A mix file of either name (Name.mix.json, or Name.recipe.json from before) or any .json.
    const res = recipeFromImport(file.text, { stem: file.name.replace(/(\.mix|\.recipe)?\.json$/i, ''), taken });
    if (res.error) { setStatusText(`Not imported: ${file.name} ${res.error}`); return; }
    const dest = recipePath(res.name);
    try {
      await backend.writeTextFile(dest, res.text);
    } catch (e) {
      setStatusText(`Import failed · ${dest}: ${e?.message ?? e}`);
      return;
    }
    storePublishKind(res.name, res.kind);
    // An unsaved mix can already go by that name (nothing on disk clashed), and
    // Manage only re-reads its settings when the name changes.
    if (mixerRecipeRef.current.name === res.name) setMixerPublishCfgState(loadPublishCfg(res.name));
    await refreshMixerRecipes();
    await mixerOpen(res.name);
    const clashNote = res.clash ? ` (${res.clash} is already a mix)` : '';
    const kindNote = res.kind ? ` · Type ${{ ws: 'Weapon skill', ja: 'Job ability', spell: 'Spell' }[res.kind]}` : '';
    const texNote = res.droppedTextures ? ` · ${res.droppedTextures} texture replacement${res.droppedTextures === 1 ? '' : 's'} left out: only one that holds a usable PNG inside the file comes along` : '';
    setStatusText(`Imported ${file.name} as ${res.name}${clashNote}${kindNote} → ${dest}${texNote}`);
  }, [xiCtx, recipePath, refreshMixerRecipes, mixerOpen]);

  // A base-motion source (a race-base DAT shared by several cast / ability motions) can't
  // be told apart as ja vs spell by the build — both just reference always-loaded clips —
  // so the mixer carries the kind the base-motion row declares, matched by the motion
  // events' clip refs: any of the row's stages names it, so a cast with its Start pill
  // deleted still reads as that cast. Null when the motion is not a base motion (a
  // ws:/ja:/spell: spec the build reads on its own).
  const baseMotionKind = useMemo(() => {
    const src = mixerRecipe.sources || {};
    const motionKey = Object.keys(src).find((id) => kindOf(id) === 'motion');
    const m = motionKey ? src[motionKey]?.spec : '';
    const bms = mixerCatalog?.base_motions ?? [];
    if (!m || !bms.some((b) => b.spec === m)) return null;
    const refs = new Set(mixerRecipe.events.filter((e) => e.from === motionKey && e.op === 0x05).map((e) => e.ref));
    return bms.find((b) => b.spec === m && baseMotionRefs(b).some((ref) => refs.has(ref)))?.kind ?? null;
  }, [mixerRecipe.sources, mixerRecipe.events, mixerCatalog]);
  // The race-base DAT(s) the base motions reference: an always-loaded motion, valid on a
  // job ability or spell, so the timeline must not flag it as "baked per race".
  const mixerBaseMotionSpecs = useMemo(
    () => new Set((mixerCatalog?.base_motions ?? []).map((b) => b.spec)), [mixerCatalog]);
  // The mix Type shown in the toolbar and used to filter the motion list: the
  // publish kind when the user has set one, else inferred from the motion source so
  // a fresh mix reads as what it would publish as. When the source decides nothing
  // (a weapon skill's motion on a mix made as a job ability, a cast with every stage
  // pill gone) the kind the file itself declares does: `target.kind`, which publish
  // falls back to as well.
  const mixKind = useMemo(() => {
    const k = mixerPublishCfg?.kind;
    if (k && k !== 'auto') return k;
    const src = mixerRecipe.sources || {};
    const m = src.motion?.spec ?? Object.entries(src).find(([id]) => kindOf(id) === 'motion')?.[1]?.spec ?? '';
    if (/^spell:/.test(m)) return 'spell';
    if (/^ja:/.test(m)) return 'ja';
    const declared = mixerRecipe.target?.kind;
    return baseMotionKind ?? (['ja', 'spell', 'ws'].includes(declared) ? declared : 'ws');
  }, [mixerPublishCfg, mixerRecipe.sources, mixerRecipe.target, baseMotionKind]);
  mixKindRef.current = mixKind;
  // Clip refs the mix plays from an emote pack (characters.json, any race's copy): the
  // weapon rules put the hand weapons away for those while the mix is a weapon skill.
  mixerEmoteRefsRef.current = useMemo(() => {
    const emoteDats = pc.emotePaths;
    if (!emoteDats?.size) return [];
    const lanes = new Set(Object.entries(mixerRecipe.sources || {})
      .filter(([id, src]) => kindOf(id) === 'motion' && emoteDats.has(datKey(src?.spec)))
      .map(([id]) => id));
    return [...new Set(mixerRecipe.events.filter((e) => e.op === 0x05 && lanes.has(e.from) && e.ref).map((e) => e.ref))];
  }, [mixerRecipe.sources, mixerRecipe.events, pc.emotePaths]);
  // A change of Type re-rests a parked stage on the new stance (battle ↔ idle); a cue
  // in flight keeps playing and picks the stance up on its next arm.
  useEffect(() => {
    const r = rendererRef.current;
    if (leftViewRef.current !== 'mixer' || !r || mixerPreviewRef.current) return;
    const cur = r.currentAnimation;
    const ids = cur ? [cur.id, ...(cur.parts ?? [])].map(String) : [];
    if (cur && !isRestingClip(cur) && !ids.every((id) => /^btl/i.test(id))) return;
    const idle = actorIdleClip();
    if (!idle || idle === cur) return;
    r.setAnimation(idle);
    cueWeaponVis({ clip: idle, vis: [] });
  }, [mixKind, actorIdleClip, cueWeaponVis]);
  const publishOpts = (cfg) => ({
    kind: cfg.kind && cfg.kind !== 'auto' ? cfg.kind : baseMotionKind,
    animation: cfg.animation === '' || cfg.animation == null ? null : Number(cfg.animation),
    animationFrom: cfg.from === '' || cfg.from == null ? null : Number(cfg.from),
    subdir: Number.isFinite(Number(cfg.subdir)) && String(cfg.subdir) !== '' ? Number(cfg.subdir) : null,
    force: !!cfg.force,
    pivot: !!cfg.pivot,
    // The server switches and their fields (mixer.js serverBuildArgs decides which reach the build).
    db: !!cfg.db,
    menu: !!cfg.menu,
    lua: !!cfg.lua,
    cloneFrom: String(cfg.cloneFrom ?? '').trim() || null,
    menuName: String(cfg.menuName ?? '').replace(/[\x00-\x1f\x7f\p{Zl}\p{Zp}]/gu, '').trim() || null,
    serverId: /^\d+$/.test(String(cfg.serverId ?? '').trim()) ? Number(String(cfg.serverId).trim()) : null,
    dbRow: Number.isInteger(cfg.dbRow) ? cfg.dbRow : null,
  });
  // Check and Publish take an optional patch over the saved choices (a Confirm runs with its
  // dbRow straight away); a click event handed over by a button is not one.
  const publishPatch = (patch) => (patch && typeof patch === 'object' && !('nativeEvent' in patch) && !('target' in patch) ? patch : null);
  /** Manage › Check: a dry run with the current choices, shown as a table in the panel. */
  const mixerCheckPublish = useCallback(async (patch = null) => {
    const ctx = xiCtx();
    if (!ctx) return;
    const cfg = { ...mixerPublishCfg, ...(publishPatch(patch) || {}) };
    const recipe = mixerRecipeRef.current;
    setMixerBusy(true);
    try {
      const res = await publishRecipe(recipe, { dryRun: true, ...publishOpts(cfg) }, ctx.xiPath, ctx.env);
      const plan = parsePublishPlan(res.text);
      setMixerPublishPlan({ ...plan, ok: res.ok, text: res.text });
      const base = `${recipe.name}: ${plan.kind ?? '?'} animation ${plan.animation ?? '?'} · ${plan.files.length} DAT(s)`;
      setStatusText(OLD_XI_SERVER_OPTION_RX.test(res.text) ? OLD_XI_SERVER_TEXT
        : res.ok ? [base, ...publishStatusParts(plan)].join(' · ') : 'Check failed — see the Manage panel.');
    } finally {
      setMixerBusy(false);
    }
  }, [xiCtx, mixerPublishCfg]);
  /** List the weapon-skill slots in one folder (`xi ability slots`) into the window. */
  const refreshSlots = useCallback(async (pivot) => {
    setMixerSlotsPivot(!!pivot);
    const ctx = xiCtx();
    if (!ctx) { setMixerSlots({ error: 'Set the xi-tools folder in Settings › XI Tools first.' }); return; }
    setMixerSlots({ loading: true });
    try {
      setMixerSlots(await listWsSlots({ pivot: !!pivot }, ctx.xiPath, ctx.env));
    } catch (e) {
      setMixerSlots({ error: String(e?.message ?? e) });
    }
  }, [xiCtx]);
  /** Open the slots window (Manage, the rail or Assets › Database) and list if it is empty. */
  const openMixerSlots = useCallback(() => {
    setMixerPanel('slots', true);
    if (!mixerSlots || mixerSlots.error) refreshSlots(!!mixerPublishCfg.pivot);
  }, [setMixerPanel, mixerSlots, refreshSlots, mixerPublishCfg.pivot]);
  // The rail (and Assets › Database) can turn the window on without listing; fill it once.
  useEffect(() => {
    if (mixerPanels.slots && mixerSlots == null) refreshSlots(!!mixerPublishCfg.pivot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mixerPanels.slots]);
  /** Manage › Folder: the mix's publish folder (projects\abilities\<slug>) in Explorer. */
  const mixerOpenPublishFolder = useCallback(async () => {
    const ctx = xiCtx();
    if (!ctx) return;
    const name = mixerRecipeRef.current?.name ?? '';
    try {
      const { published, state, dir, pick, flatSql } = await revealPublishFolder(ctx.xiPath, name);
      if (published) setStatusText(`Opened ${dir}`);
      else if (!dir) setStatusText(`${name} has not been published yet — ${abilitiesDir(ctx.xiPath)} appears with the first Check or Publish.`);
      else if (flatSql) setStatusText(`${name} has no publish folder yet — opened ${dir} on ${flatSql}, from an earlier publish; Publish again to make the folder.`);
      else if (state === 'checked') setStatusText(`${name} is checked but not published yet — opened ${dir} on ${pick}, the mix the last Check ran; Publish fills the folder.`);
      else if (state === 'unfinished') setStatusText(`${name} is not published yet — its folder holds only what the last Publish wrote before it stopped (${pick}); Publish again.`);
      else {
        const home = abilitiesDir(ctx.xiPath);
        setStatusText(`${name} has not been published yet — opened ${dir}; Publish makes its folder ${dir === home ? 'there' : `in ${home}`}.`);
      }
    } catch (e) {
      setStatusText(`Could not open the publish folder: ${e?.message ?? e}`);
    }
  }, [xiCtx]);
  /** Publish: the real build, straight away, its output streaming into the console as it runs. */
  const mixerPublish = useCallback(async (patch = null) => {
    const ctx = xiCtx();
    if (!ctx) return;
    const cfg = { ...mixerPublishCfg, ...(publishPatch(patch) || {}) };
    const recipe = mixerRecipeRef.current;
    const title = `xi dats build ${recipe.name}${cfg.pivot ? ' --pivot' : ''}${cfg.db ? ' --apply-db' : ''}${cfg.menu ? ' --menu-record' : ''}${cfg.lua ? ' --lua-stub' : ''}`;
    const lines = [];
    setCliOutput({ title, text: 'starting…' });
    setMixerBusy(true);
    try {
      const res = await publishRecipe(recipe, { dryRun: false, ...publishOpts(cfg) }, ctx.xiPath, ctx.env,
        (line) => { lines.push(line); setCliOutput({ title, text: lines.join('\n') }); });
      setCliOutput({ title: `${title} · ${res.ok ? 'done' : 'failed'}`, text: res.text });
      const plan = parsePublishPlan(res.text);
      // A confirmed row is bound once a real build updated it (or found it as it should be):
      // result.db holds it from now on. Anything else — needs-confirm again, a skip, the
      // server unreachable — keeps the confirmation for the next Publish. First, because
      // this clears the plan, which is set again just below.
      if (cfg.dbRow != null && plan.db && !plan.db.would && (plan.db.op === 'update' || plan.db.op === 'unchanged')) {
        setMixerPublishCfg({ dbRow: null });
      }
      // The server steps stay on Manage's plan (with Confirm, when a row needs it).
      setMixerPublishPlan(plan.db || plan.menu || plan.lua ? { ...plan, ok: res.ok, text: res.text, fromPublish: true } : null);
      // Confirm is there both for a row that would change and for an unchanged row this mix
      // didn't make whose menu record waits on it (dbConfirmOf).
      if (dbConfirmOf(plan)) setMixerManageTick((t) => t + 1);
      const base = `Published ${recipe.name} — restart the client to see it`;
      setStatusText(OLD_XI_SERVER_OPTION_RX.test(res.text) ? OLD_XI_SERVER_TEXT
        : res.ok ? [base, ...publishStatusParts(plan)].join(' · ') : 'Publish failed — see the console.');
      // A publish changed which slots are taken; re-list if the window is open, else clear.
      if (mixerPanelsRef.current?.slots) refreshSlots(mixerSlotsPivotRef.current); else setMixerSlots(null);
      refreshMixerRecipes();
    } finally {
      setMixerBusy(false);
    }
  }, [xiCtx, refreshMixerRecipes, mixerPublishCfg, setMixerPublishCfg]);
  /**
   * Manage › Confirm: the row the build found by name, which this mix did not make, is
   * this mix's to change. Kept as `dbRow` (--db-row) until a build binds it, and run at
   * once: Check again, or — after a Publish that stopped at it — Publish again.
   */
  const mixerConfirmDbRow = useCallback((id, fromPublish) => {
    if (!Number.isInteger(id)) return;
    setMixerPublishCfg({ dbRow: id });
    if (fromPublish) mixerPublish({ dbRow: id });
    else mixerCheckPublish({ dbRow: id });
  }, [setMixerPublishCfg, mixerPublish, mixerCheckPublish]);
  /** A link in Manage's server hint: Settings on its Local Server tab. */
  const openLocalServerSettings = useCallback(() => {
    showSettingsError('');
    setSettingsTab('server');
    setSettingsOpen(true);
  }, [showSettingsError]);

  // One view on screen at a time, each arriving clean. Without this a model
  // keeps rendering (and animating) behind the Images page, music plays on under
  // a 3D view, and the GPU carries a scene nobody can see.
  const prevViewRef = useRef(leftView);
  useEffect(() => {
    const prev = prevViewRef.current;
    if (prev === leftView) return;
    prevViewRef.current = leftView;

    // DAT Browser can host zone content in-place via browserKind.
    const prevZone = ZONE_VIEWS.has(prev)
      || (prev === 'files' && browserKind === 'zone');
    const nextZone = ZONE_VIEWS.has(leftView)
      || (leftView === 'files' && browserKind === 'zone');
    const prevAudio = AUDIO_VIEWS.has(prev)
      || (prev === 'files' && (browserKind === 'music' || browserKind === 'sfx'));
    const nextAudio = AUDIO_VIEWS.has(leftView)
      || (leftView === 'files' && (browserKind === 'music' || browserKind === 'sfx'));

    // Zones keeps a loaded zone; Effects keeps a PC/NPC; returning NPC/PC from
    // Effects keeps that same actor (no reload) and restores path UI.
    const actor = modelRef.current;
    const isEntity = !!(actor && actor.kind !== 'zone' && actor.isRenderable);
    const fxLike = (v) => v === 'effects' || v === 'mixer';
    const keepActorForEffects = fxLike(leftView) && isEntity
      && effectActorTabRef.current !== 'none';
    const keepActorFromEffects = isEntity
      && (fxLike(prev) || fxLike(leftView))
      && (leftView === 'npc' || leftView === 'pc' || fxLike(leftView));
    if (!(prevZone && nextZone) && !keepActorForEffects && !keepActorFromEffects) {
      unloadModel();
    }
    if (!(prevAudio && nextAudio)) player.stop();
    // Leaving the zone views silences the zone outright: the BGM and every
    // ambient/weather voice, including one-shots already in flight. Detaching
    // the particle system alone leaves those playing, which is why zone sound
    // followed you into other pages.
    if (!nextZone) {
      player.stop();
      weatherAudioRef.current?.stopAll();
      setZoneTrack(null);
      zoneMusicIdRef.current = null;
    }
    if (leftView !== 'images' && leftView !== 'files') {
      setImageEntry(null); setImageDoc(null); setImageSet(null); setImageSprite(null);
    }
    if (leftView !== 'files') {
      setDataDoc(null); dataBufRef.current = null; dataTexturesRef.current = null;
    }
    if (leftView !== 'files') setBrowserKind(null);
    setDataStructOpen(false);
    // Re-entering Character Creation frames the model once more; while you are
    // in it, the camera is yours.
    if (leftView !== 'creation') crFramedRef.current = false;
    if (leftView !== 'pc') rendererRef.current?.setMeshSourceFilter(null);
    // Characters → Effects hands the actor over: the effect will drive it (cast
    // cues, or a park on idle). Leaving it mid-weapon-skill means the effect
    // starts on top of a half-swung pose, so settle it on idle on the way out.
    if (prev === 'pc' && leftView === 'effects') {
      const r = rendererRef.current;
      if (r) {
        r.setAnimation(actorIdleClip());
        r.playing = true;
        setPlayingState(true);
        setPcStopped(false);
      }
    }
    // Leaving Effects: disarm playback, but keep effectEntry so the list still
    // highlights the last DAT when you return (Character ↔ Effects).
    if ((prev === 'effects' || (prev === 'files' && browserKind === 'effect'))
      && leftView !== 'effects' && leftView !== 'files') {
      effectRoutinesRef.current = [];
      effectClipsRef.current = [];
      setEffectRoutines([]);
      setEffectSchedule('');
      setEffectTransport('stopped');
      rendererRef.current?.particleSystem?.clearEffect?.();
      weatherAudioRef.current?.stopOneShots?.();
      if (rendererRef.current) {
        rendererRef.current.particleSystem = null;
        rendererRef.current.effectMode = false;
        rendererRef.current.actorFollowsEffect = false;
      }
    }
    // Effects → NPC/PC with actor still on stage: put the status bar / selection
    // back on the character DAT (effect load had overwritten them).
    if (keepActorFromEffects) {
      const last = lastEntityRef.current;
      if (last) {
        setModelPath(last.modelPath);
        setSelectedDat(last.selectedPath);
        shownPathRef.current = last.shownPath;
        sourcePathRef.current = last.sourcePath;
        setModelInfo((prev) => {
          if (!prev) return prev;
          const next = { ...prev };
          delete next.effect;
          return next;
        });
        setStatusText(last.name || '');
      }
      // The effect owned the actor's animation while it played — it either
      // fired its own cast cues or parked the character on idle. Coming back,
      // the renderer is still on that clip while the Characters panel shows the
      // schedule/clip it thinks is selected, so the two disagree and the
      // character looks stuck mid-cast. Re-apply the panel's own selection.
      const sel = animSelRef.current ?? {};
      if (sel.schedule) handleScheduleChange(sel.schedule, { restart: false });
      else if (sel.anim) handleAnimChange(sel.anim, { restart: false });
      lastEntityRef.current = {
        ...(lastEntityRef.current || {}),
        view: leftView,
      };
    }
    // Entering Effects with an actor: clear any leftover particles; list selection stays.
    if (keepActorForEffects && prev !== 'effects') {
      rendererRef.current?.particleSystem?.clearEffect?.();
      weatherAudioRef.current?.stopOneShots?.();
      effectRoutinesRef.current = [];
      effectClipsRef.current = [];
      setEffectRoutines([]);
      setEffectSchedule('');
      setEffectTransport('stopped');
    }

    // Any Assets > X switch: one F-style camera reset (and force the next load to fit).
    forceCamResetOnViewRef.current = true;
    const r = rendererRef.current;
    if (r) {
      if (!nextZone) {
        setWasd(false);
        r.camera?.setMode?.('orbit');
      }
      if (leftView === 'effects') {
        if (keepActorForEffects && modelRef.current) r.resetCamera();
        else {
          r.effectMode = true;
          r.frameEffect();
        }
      } else if (modelRef.current) {
        focusOrResetCameraRef.current?.({ refit: true });
      } else if (!nextZone && leftView !== 'creation') {
        r.camera?.setRangeFor?.('entity');
      }
    }
  }, [leftView, unloadModel, player, setZoneTrack, browserKind, setWasd]);

  const loadImage = useCallback(async (entry) => {
    const settings = settingsRef.current;
    if (!settings?.gamePath) { setStatusText('Game path not set — open Settings first.'); return; }
    setImageEntry(entry);
    // Remember it so reopening on the Images page restores this image rather
    // than falling through to the default model. Store just {name, path}.
    try { localStorage.setItem(LAST_IMAGE_KEY, JSON.stringify({ name: entry.name, path: entry.path })); } catch { /* quota */ }
    setImageSet(null);
    setImageSprite(null);
    setImageDoc(null);
    // Images are 2D and cover the viewport, so anything still in the scene just
    // shows through. Drop it the way switching to Music does.
    rendererRef.current?.setModel(null);
    modelRef.current = null;
    setModelPath(entry.path);
    setAnims([]);
    setCurrentAnim('');
    try {
      // `entry.abs`: a DAT Browser click, read as the clicked file before any HD or pivot copy.
      const cands = gameCandidates(entry.path, settings);
      const { path: resolved, data: buf } = await backend.readPrefer(entry.abs ? [entry.abs, ...cands] : cands);
      const doc = parseImageDat(buf);
      if (doc.kind === 'sets') {
        // Resolve each set's atlas once here so the panel and the viewer agree.
        // Synthetic texture rows already carry .texture from parseImageDat.
        doc.sets = doc.sets.map((s) => (
          s.texture ? s : { ...s, texture: textureForSet(s, doc.textures) }
        ));
      }
      setImageDoc(doc);
      // Prefer a row that actually has pixels in this file (title packs: textures
      // first; menu packs: first set whose atlas resolved).
      const first = doc.kind === 'sets'
        ? (doc.sets.find((s) => s.kind === 'texture' && s.texture)
          ?? doc.sets.find((s) => s.texture)
          ?? doc.sets[0])
        : null;
      setImageSet(first ?? null);
      const nSet = doc.kind === 'sets' ? doc.sets.filter((s) => s.kind !== 'texture').length : 0;
      const nTex = doc.kind === 'sets' ? doc.sets.filter((s) => s.kind === 'texture').length : 0;
      const nSpr = doc.sprites?.length ?? 0;
      const srcTag = (() => {
        const p = String(resolved || '').toLowerCase();
        if (settings.pivotPath && p.startsWith(String(settings.pivotPath).toLowerCase())) return 'pivot';
        if (settings.hdPath && p.startsWith(String(settings.hdPath).toLowerCase())) return 'hd';
        return 'game';
      })();
      const base = doc.kind === 'png' ? 'PNG'
        : doc.titlePack
          ? `title pack · ${nTex} textures · ${nSpr} sprites`
          : `${nSet} image sets${nTex ? ` · ${nTex} textures` : ''}${nSpr ? ` · ${nSpr} sprites` : ''}`;
      setStatusText(`${base} · ${srcTag}`);
    } catch (e) {
      setImageDoc({ kind: 'empty' });
      setStatusText(`Failed to read ${entry.path}: ${e.message ?? e}`);
    }
  }, []);

  /** FTABLE path list for DAT Browser search (once per session / install).
   *
   * The view this runs for is the one the app opens on by default, so the first
   * call can land before `settings` exists. Guard on a *non-empty* index and
   * clear the ref on failure, so the retry the effect below already performs
   * when `gamePath` arrives can actually rebuild — an empty array is truthy,
   * and caching one here used to wedge search on "Building file index…" for the
   * rest of the session. */
  const ensureFilePathIndex = useCallback(async () => {
    if (fileIndexRef.current?.length) return fileIndexRef.current;
    try {
      const { byPath } = await loadMergedTables(settingsRef.current, dataTablesRef);
      const paths = [...byPath.keys()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
      fileIndexRef.current = paths;
      setFilePathIndex(paths);
      // Type badges ride along: the lists are small and the FTABLE map is
      // already in hand. Failing here must not cost us the path index.
      loadDatTypeLists()
        .then((lists) => setDatTypeOf(() => makeDatTypeLookup(lists, byPath)))
        .catch(() => {});
      return paths;
    } catch (e) {
      console.warn('file path index failed', e);
      fileIndexRef.current = null;
      setFilePathIndex([]);
      return [];
    }
  }, []);

  useEffect(() => {
    if (leftView === 'files') ensureFilePathIndex();
  }, [leftView, ensureFilePathIndex, settings?.gamePath]);

  /** FTABLE file id for a game-relative DAT path (Database detail card). */
  const dbFileIdOf = useCallback(async (rel) => {
    const { byPath } = await loadMergedTables(settingsRef.current, dataTablesRef);
    return byPath.get(normRel(rel).toUpperCase()) ?? null;
  }, []);

  /**
   * Settings › DAT Database › Update: `xi mv database` through the connected xi-tools,
   * streamed to the console panel. Rebakes every table in both languages
   * into <xi-tools>/mv/db, then drops the viewer's cached tables.
   */
  const runDatabaseUpdate = useCallback(async () => {
    if (dbUpdateRunningRef.current) { setStatusText('Database update already running.'); return; }
    const st = settingsRef.current || {};
    const xiPath = (st.xiPath || '').trim();
    if (!xiPath || !(await backend.xiAvailable(xiPath).catch(() => false))) {
      setStatusText('xi-tools is not connected — set it up in Settings › XI Tools first.');
      return;
    }
    if (!st.gamePath) { setStatusText('Set the Game path in Settings first (FFXI_DIR).'); return; }
    // Bake into the app's own folder so it does not matter which xi-tools
    // checkout is connected (the managed one lives under AppData).
    let outDir = null;
    try { outDir = await dbDataDir(); } catch { /* fall back to xi-tools' mv/db */ }
    const args = outDir ? ['mv', 'database', '--out', outDir] : ['mv', 'database'];
    const env = xiEnvFromSpec(st);
    const title = 'xi mv database';
    const lines = [`# FFXI_DIR=${st.gamePath}`, `$ xi ${args.join(' ')}`, '# running…'];
    const log = () => {
      if (settingsRef.current?.showXiConsole === false) return;
      setCliOutput({ title, text: lines.join('\n') });
    };
    dbUpdateRunningRef.current = true;
    setDbUpdating(true);
    log();
    setStatusText('Updating database…');
    try {
      const code = await backend.xiRunStream(args, xiPath, env, (line) => {
        if (/^# exit /.test(line)) return;
        lines.push(line);
        log();
      });
      if (code && code !== 0) throw new Error(`xi exited with code ${code}`);
      lines.push('# done');
      if (settingsRef.current?.showXiConsole !== false) setCliOutput({ title: `${title} · ok`, text: lines.join('\n') });
      invalidateDbCache();
      setDbReloadTick((n) => n + 1);
      setStatusText(`Database updated → ${outDir || `${xiPath}\\mv\\db`}`);
    } catch (e) {
      const msg = e?.message || String(e);
      lines.push(msg);
      if (settingsRef.current?.showXiConsole !== false) setCliOutput({ title: `${title} · failed`, text: lines.join('\n') });
      setStatusText(`Database update failed: ${msg}`);
    } finally {
      dbUpdateRunningRef.current = false;
      setDbUpdating(false);
      setDbManagerTick((n) => n + 1);
    }
  }, []);

  /**
   * Settings › DAT Database › Import: copy a `mv/db` folder (e.g. from a checkout where
   * `xi mv database` was run) into the app's db folder and reload.
   */
  const importDatabase = useCallback(async () => {
    const st = settingsRef.current || {};
    const xi = (st.xiPath || '').trim();
    const initial = xi ? `${xi.replace(/[\\/]+$/, '')}\\mv\\db` : '';
    const picked = await backend.pickFolder(initial).catch(() => null);
    if (!picked) {
      if (!window.__TAURI__) setStatusText('Import Database needs the desktop app (folder picker).');
      return;
    }
    setStatusText(`Importing database from ${picked}…`);
    try {
      const { copied, dir } = await importDbFolder(picked);
      invalidateDbCache();
      setDbReloadTick((n) => n + 1);
      setDbManagerTick((n) => n + 1);
      setStatusText(`Imported ${copied} table file${copied === 1 ? '' : 's'} → ${dir}`);
    } catch (e) {
      setStatusText(`Import failed: ${e?.message ?? e}`);
    }
  }, []);

  // ── Zone actors ────────────────────────────────────────────────────────────

  const updateActor = useCallback((id, patch) => {
    setZoneActors((prev) => prev.map((a) => (a.id === id ? { ...a, ...(typeof patch === 'function' ? patch(a) : patch) } : a)));
  }, []);

  /**
   * Parse an NPC / character entry (the same shape NpcList and useCharacter
   * emit) into a renderable model without touching the main scene. Mirrors
   * the relevant parts of loadModel: HD-skipping for anim packs, weapon
   * battle idle, rod graft, and the weapon grip re-parenting.
   */
  const buildActorModel = useCallback(async (entry, packPath = null) => {
    const settings = settingsRef.current;
    const isAbs = (p) => /^[a-zA-Z]:\\/.test(p) || String(p).startsWith('\\\\');
    const abs = (p) => (isAbs(p) ? p : `${settings.gamePath}\\${p}`);
    const animOnly = new Set((entry.animOnlyPaths ?? entry.focusPaths ?? []).map((p) => pathKey(p, settings)));
    if (packPath) animOnly.add(pathKey(packPath, settings));
    const parse1 = async (path, forceSkipHd = false) => {
      const rel = relFromAbs(path, settings);
      const skipHd = forceSkipHd || animOnly.has(pathKey(path, settings));
      const cands = rel !== path
        ? gameCandidates(rel, settings, { skipHd })
        : (skipHd ? gameCandidates(path, settings, { skipHd: true }) : [path]);
      const { path: resolved, data } = await backend.readPrefer(cands.length ? cands : [path]);
      return { path: resolved, model: parseEntity(data, resolved) };
    };
    const paths = [...(entry.paths ?? []), ...(packPath ? [packPath] : [])].map(abs);
    const parsed = [];
    for (const p of paths) {
      try { parsed.push(await parse1(p)); } catch (err) {
        if (paths.length === 1) throw err;
        console.warn(`actor: skipping ${p}:`, err);
      }
    }
    if (!parsed.length) throw new Error('no readable DATs');
    const weaponSlots = entry.weaponSlots ?? null;
    let tables = null;
    if (entry.focusPaths?.length) {
      try { tables = await loadMergedTables(settings, dataTablesRef); }
      catch (err) { console.warn('file tables unavailable, weapon-skill waist skipped:', err); }
    }
    await mergeWaistPacks({
      parsed, parse1, settings, weaponSlots,
      battleTable: entry.battleTable ?? null, skirtByType: entry.skirtByType ?? null,
      raceId: entry.raceId ?? null, parts: entry.parts ?? null, focusPaths: entry.focusPaths ?? null, tables,
    });
    const model = parsed.length === 1 ? parsed[0].model : mergeModels(parsed.map((e) => e.model), entry.name);
    if (entry.rodPaths?.length && model.skeleton) {
      for (const rp of entry.rodPaths) {
        try { const { path: rpath, model: rig } = await parse1(rp, true); graftRig(model, rig, -1, rpath); } catch (err) { console.warn('actor rod', rp, err); }
      }
    }
    if (weaponSlots) {
      const wkeys = new Set(['main', 'sub', 'range'].flatMap((k) => (weaponSlots[k] ?? []).map((q) => pathKey(q, settings))));
      for (const g of model.meshGroups) {
        if (g.sourcePath && wkeys.has(pathKey(g.sourcePath, settings))) g.isWeapon = true;
      }
    }
    if (!model.isRenderable) throw new Error('no renderable skeleton + mesh');
    const refs = model.skeleton?.references ?? [];
    if (weaponSlots && refs.length > 127) {
      const overrides = new Map();
      for (const [slot, handRefIdx] of [['main', 127], ['sub', 126]]) {
        const slotSet = new Set((weaponSlots[slot] ?? []).map((p) => pathKey(p, settings)));
        const weapon = parsed.find((e) => slotSet.has(pathKey(e.path, settings)))?.model;
        const stdIdx = weapon?.info?.standardJointIndex;
        if (stdIdx == null) continue;
        const grip = refs[stdIdx];
        const hand = refs[handRefIdx];
        if (grip && hand && grip.index !== hand.index) overrides.set(grip.index, hand.index);
      }
      if (entry.rangedInUse && weaponSlots.range?.length) {
        const slotSet = new Set(weaponSlots.range.map((p) => pathKey(p, settings)));
        const bow = parsed.find((e) => slotSet.has(pathKey(e.path, settings)))?.model;
        let mount = null;
        for (const g of bow?.meshGroups ?? []) {
          for (const v of g.vertices ?? []) {
            for (const j of [v.joint0, v.joint1]) {
              if (typeof j === 'number' && j >= 0 && (mount === null || j < mount)) mount = j;
            }
          }
        }
        // Marksmanship weapons attach to the main hand; archery/throwing to sub.
        const handRefIdx = computeRangedHandRef(bow?.info?.rangeType);
        const hand = refs[handRefIdx];
        // mount 0 is the skeleton root, not a back mount — see the composer.
        if (mount > 0 && hand && hand.index !== mount) overrides.set(mount, hand.index);
      }
      if (overrides.size) model.jointOverrides = overrides;
    }
    const anims = graftIdleWaist(
      groupAnimations(model.animations).filter((g) => g.clip.jointTracks.size > 0 && g.clip.numFrames > 0),
    );
    const schedules = (model.schedules ?? []).filter((sc) => sc.clipIds?.length > 0);
    // Schedule ids the picked action's OWN DATs declare — a weapon skill ships
    // exactly one, `main` (ROM/100/47 for Tachi: Enpi → main, 10 clip refs).
    // Everything merges into `schedules`, so without this a `main` coming from
    // the race base would read as the action's routine; the Characters viewer
    // filters its whole list the same way (loadModel, focusPaths).
    const focusKeys = new Set((entry.focusPaths ?? []).map((p) => pathKey(p, settings)));
    const focusModels = focusKeys.size
      ? parsed.filter((e) => focusKeys.has(pathKey(e.path, settings))).map((e) => e.model)
      : null;
    const actionSchedIds = focusModels
      ? new Set(focusModels.flatMap((m) => (m.schedules ?? []).map((sc) => sc.id)))
      : null;
    // Whether the action's own DATs carry an idle. A weapon skill does; the
    // Basic pack (ROM/27/82) is the whole race base — 67 schedules, no `main` —
    // and leading with the first of those (`@tl0`) instead of idle is nonsense.
    // Same test loadModel makes before it leads with a lone schedule.
    const actionOwnsIdle = !!focusModels
      && focusModels.some((m) => (m.animations ?? []).some((a) => animDisplayName(a.id) === 'idl'));
    return { model, anims, schedules, actionSchedIds, actionOwnsIdle };
  }, []);

  /** Clip for an actor's motion selection, wrapped like the main viewport does. */
  const actorClipFor = (actor, motion) => {
    const model = actor?.model;
    if (!model || !motion?.id) return null;
    if (motion.kind === 'anim') {
      const g = (actor.anims ?? []).find((x) => x.id === motion.id);
      return g ? withBaseIdle(model, g.clip) : null;
    }
    if (motion.kind === 'sched') {
      const sc = (model.schedules ?? []).find((x) => x.id === motion.id);
      return sc?.clipIds?.length ? scheduleClip(model, sc) : null;
    }
    return null;
  };

  const applyActorMotion = useCallback((actor, motion) => {
    const r = rendererRef.current;
    if (!r) return;
    const clip = actorClipFor(actor, motion);
    r.setActorAnimation(actor.id, clip, { loop: actor.loop !== false, frame: actor.frame ?? 0 });
    r.setActorPlaying(actor.id, clip ? actor.playing !== false : false);
  }, []);

  /**
   * Play Effect: the VFX the NPC's model ties to the actor's CURRENT motion —
   * a Special's pack ships its skill's whole bundle under `main`; a plain clip
   * or schedule is matched to the model-DAT routine whose 0x05 anim refs (or
   * actor schedule calls) name it. Nothing names it → nothing plays. The
   * routine is fired from frame 0 and re-fired at every loop point of the
   * clip (renderer actor.fx.replay), the same phase lock the Characters view
   * uses, since the routine clock (60/s) and the clip (30fps) drift apart if
   * both free-run. `a` is the caller's fresh actor record — zoneActorsRef only
   * catches up on the next render. Sounds stay off: a placed prop is scenery.
   */
  const armActorFx = useCallback(async (id, a) => {
    const r = rendererRef.current;
    if (!r || !a) return;
    const gen = actorLoadGenRef.current.get(id) ?? 0;
    const settings = settingsRef.current;
    const model = a.model;
    const motion = a.motion;
    const own = a.kind === 'npc' ? a.entry?.paths?.[a.entry.paths.length - 1] : null;
    if (!a.fx || !model || !motion?.id || !own || !settings?.gamePath) {
      r.setActorEffect(id, null);
      if (a.fxRoutine) updateActor(id, { fxRoutine: '' });
      return;
    }
    // Same test as npcPackActive: the pack is the source only while one of ITS
    // clips is the selected motion, not just because it was loaded once.
    const pack = a.pack && motion.kind === 'anim'
      ? (a.packs ?? []).find((p) => p.path === a.pack && (p.clips ?? []).some((c) => animDisplayName(c) === motion.id))
      : null;
    const src = pack ? pack.path : own;
    try {
      const rel = normRel(src);
      const { data: buf } = await backend.readPrefer(gameCandidates(rel, settings));
      const warnings = [];
      await ensureGlobalEffects(settings, warnings);
      const stale = () => actorLoadGenRef.current.get(id) !== gen || !r.getActor(id);
      if (stale()) return;
      const parsed = parseEffectRoutines(buf);
      const byId = new Map(parsed.map((x) => [x.id, x]));
      const globalById = globalEffectsRef.current?.routines ?? null;
      const routines = parsed
        .map((x) => ({ ...x, flat: flattenRoutine(x, byId, globalById) }))
        .filter((x) => x.flat.commands.length > 0);
      let routine = null;
      if (pack) {
        routine = routines.find((x) => x.id === 'main') ?? routines[0] ?? null;
      } else {
        // Raw clip ids behind the motion: a clip's body-region parts (idl0,
        // idl1) for an anim; the resolved clip set for a schedule.
        const allIds = model.animations.map((x) => x.id);
        const want = new Set(motion.kind === 'sched'
          ? ((model.schedules ?? []).find((sc) => sc.id === motion.id)?.clipIds ?? [])
          : allIds.filter((x) => animDisplayName(x) === motion.id));
        const names = (x) => (x.flat.anims ?? []).some((c) => matchAnimRef(c.ref, allIds).some((cid) => want.has(cid)))
          || (motion.kind === 'sched' && (x.flat.actorCalls ?? []).some((c) => c.scheduleId === motion.id));
        routine = routines.find(names) ?? null;
      }
      if (!routine) {
        r.setActorEffect(id, null);
        updateActor(id, { fxRoutine: '' });
        return;
      }
      const tree = buildParticleTree(buf, particleParsers(false, warnings), warnings);
      const textures = new Map(parseDatTextures(buf));
      for (const [name, tex] of globalEffectsRef.current?.textures ?? []) {
        if (!textures.has(name)) textures.set(name, tex);
      }
      const system = new ParticleSystem({
        zoneRoot: tree,
        globalRoot: globalEffectsRef.current?.root ?? null,
        camera: null,
        environment: null,
        onWarn: (m) => console.debug('[actor fx]', m),
      });
      const cmds = routine.flat.commands;
      // First pass clears the stage; loop-point re-fires overlap so a routine
      // whose particles outlive its emit span (a landing hit) is not cut off.
      let fired = false;
      const replay = () => {
        system.playEffectRoutine(cmds, { loop: false, sounds: [], overlap: fired });
        fired = true;
      };
      if (stale()) return;
      r.seekActor(id, 0);   // clip and routine start together
      replay();
      r.setActorEffect(id, system, textures, replay);
      updateActor(id, { fxRoutine: routine.id });
    } catch (err) {
      console.warn('actor effect failed', err);
      setStatusText(`Actor effect failed: ${err?.message ?? err}`);
    }
  }, [ensureGlobalEffects, updateActor]);

  /** Load (or reload with a borrowed pack) the model behind an actor. */
  const loadActorEntry = useCallback(async (id, kind, entry, packPath = null, opts = {}) => {
    const gen = (actorLoadGenRef.current.get(id) ?? 0) + 1;
    actorLoadGenRef.current.set(id, gen);
    const packs = entry.animPacks ?? [];
    updateActor(id, {
      kind, entry, packs, pack: packPath, status: 'loading',
      label: entry.name || '', selectedPath: entry.key ?? (entry.paths?.[entry.paths.length - 1] ?? '').toLowerCase(),
    });
    try {
      const { model, anims, schedules, actionSchedIds, actionOwnsIdle } = await buildActorModel(entry, packPath);
      if (actorLoadGenRef.current.get(id) !== gen) return;
      const r = rendererRef.current;
      if (!r || !r.getActor(id)) return;
      r.setActorModel(id, model);
      // Default motion, best first: the pack's own clip when a Special was
      // picked; then the action's own routine — `main` IS the action, so
      // picking Tachi: Enpi and landing on idle reads as nothing having
      // happened; then idle. Same order the Characters viewer plays.
      const packClip = packPath ? packs.find((p) => p.path === packPath)?.clips?.[0] : null;
      const preferId = packClip ? animDisplayName(packClip) : null;
      const packAnim = preferId ? anims.find((g) => g.id === preferId) : null;
      const actionSched = actionSchedIds
        ? (schedules.find((sc) => sc.id === 'main' && actionSchedIds.has(sc.id))
          // No `main`, and no idle of its own: the action IS its one schedule
          // (Logging → em00), so lead with that. An action that ships an idle
          // rests on it instead.
          ?? (actionOwnsIdle ? null : schedules.find((sc) => actionSchedIds.has(sc.id))))
        : null;
      const idle = anims.find((g) => g.id === 'idl') || anims.find((g) => g.id === 'std') || anims[0] || null;
      const fallback = packAnim ? { kind: 'anim', id: packAnim.id }
        : actionSched ? { kind: 'sched', id: actionSched.id }
          : idle ? { kind: 'anim', id: idle.id } : null;
      const want = opts.motion;
      const wantOk = !!want && (
        (want.kind === 'anim' && anims.some((g) => g.id === want.id))
        || (want.kind === 'sched' && schedules.some((sc) => sc.id === want.id)));
      const motion = wantOk ? { kind: want.kind, id: want.id } : fallback;
      // Build the ready actor from the last rendered one rather than inside
      // the state updater: React only runs an updater eagerly when nothing
      // else is pending on this component, and with several actors landing
      // (a set load) it usually isn't — the value assigned in there was null
      // by the time it was read, and the saved frame / paused state fell
      // through to "play from 0".
      const base = zoneActorsRef.current.find((a) => a.id === id) ?? { id, loop: true, playing: true };
      const patch = {
        model, anims, schedules, motion, status: 'ready', label: entry.name || base.label,
        playing: opts.playing ?? base.playing, loop: opts.loop ?? base.loop,
        frame: opts.frame ?? 0,
      };
      updateActor(id, patch);
      const next = { ...base, ...patch };
      applyActorMotion(next, motion);
      if (next.fx) await armActorFx(id, next);
      if (next.frame) rendererRef.current?.seekActor(id, next.frame);
      if (!next.playing) rendererRef.current?.setActorPlaying(id, false);
    } catch (err) {
      if (actorLoadGenRef.current.get(id) !== gen) return;
      console.warn('actor load failed', err);
      updateActor(id, { status: 'error' });
      setStatusText(`Actor load failed: ${err?.message ?? err}`);
    }
  }, [buildActorModel, updateActor, applyActorMotion, armActorFx]);

  const editingActor = zoneActors.find((a) => a.id === actorEditId) || null;

  // The Character form for the actor being edited — one composer instance,
  // enabled while a character actor's editor is open; its own storage key so
  // it never fights the Characters page over pcState.
  const actorPc = useCharacter({
    enabled: !!editingActor && editingActor.kind === 'pc' && !!settings?.gamePath,
    storageKey: 'actorPcState',
    onLoad: (entry) => {
      const id = actorEditIdRef.current;
      if (id == null) return;
      loadActorEntry(id, 'pc', entry);
      const pcNow = actorPcRef.current;
      if (pcNow) updateActor(id, { pcState: pcNow.snapshot?.() ?? { race: pcNow.race, gear: pcNow.sel } });
    },
    onError: (msg) => setStatusText(msg),
  });
  const actorPcRef = useRef(actorPc);
  actorPcRef.current = actorPc;

  useEffect(() => {
    const a = zoneActorsRef.current.find((x) => x.id === actorEditId);
    if (!a || a.kind !== 'pc' || !a.pcState?.race) return;
    if (actorPc.races) actorPc.applyGearSet(a.pcState);
  }, [actorEditId, actorPc.races]);

  /** Put a new actor (or the one being moved) at a ground point. */
  const placeActorAt = useCallback((point) => {
    const r = rendererRef.current;
    const placing = actorPlacingRef.current;
    if (!r || !placing) return;
    if (placing.forId != null) {
      r.setActorTransform(placing.forId, point, null);
      updateActor(placing.forId, { pos: [...point] });
      setActorPlacing(null);
      setStatusText(placing.lock ? 'Lock actor moved.' : 'Actor moved.');
      return;
    }
    const id = actorSeqRef.current++;
    // Camera Sequencer › Place Lock Actor: an ordinary placed actor flagged as
    // the point Lock to Actor aims at. It can be given a model, moved with
    // the gizmo, saved in a set and removed like any other.
    const lock = !!placing.lock;
    const actor = {
      id, name: lock ? 'Lock Actor' : `Actor ${id}`, kind: null, entry: null, pos: [...point], rot: null,
      visible: true, status: 'placeholder', label: '', anims: [], schedules: [], packs: [],
      pack: null, motion: null, playing: true, loop: true, model: null, selectedPath: '', scale: 1,
      fx: false, fxRoutine: '', lockTarget: lock,
    };
    r.addActor(id, point);
    if (lock) {
      r.setActorColor?.(id, LOCK_ACTOR_COLOR);
      r.setActorLockTarget?.(id, true);
    }
    setZoneActors((prev) => [...prev, actor]);
    setActorPlacing(null);
    if (lock) {
      setStatusText('Lock actor placed — Lock to Actor aims at it. Move or remove it from the sequencer or the Scenes panel.');
      return;
    }
    setActorEditId(id);
    setStatusText(`${actor.name} placed — pick an NPC or build a character.`);
  }, [updateActor]);

  const removeActor = useCallback((id) => {
    if (actorSelectedIdRef.current === id) {
      actorSelectedIdRef.current = null;
      setActorSelectedId(null);
    }
    rendererRef.current?.removeActor(id);
    actorLoadGenRef.current.delete(id);
    setZoneActors((prev) => prev.filter((a) => a.id !== id));
    setActorEditId((cur) => (cur === id ? null : cur));
    setActorPlacing((cur) => (cur?.forId === id ? null : cur));
  }, []);

  /** Renderer-side light: resolved colour, intensity, radius. */
  const rendererLight = (light) => ({
    type: light.type, color: lightRgb(light), intensity: light.intensity, radius: light.radius, cone: light.cone,
  });
  const lightLabel = (light) => (light.type === 'ambient' ? 'Ambient light' : light.type === 'spot' ? 'Spot light' : 'Point light');

  const updateActorLight = useCallback((id, patch) => {
    const a = zoneActorsRef.current.find((x) => x.id === id);
    if (!a) return;
    const light = { ...DEFAULT_LIGHT, ...(a.light || {}), ...patch };
    rendererRef.current?.setActorLight(id, rendererLight(light));
    updateActor(id, { light, label: lightLabel(light) });
  }, [updateActor]);

  const setActorKind = useCallback((id, kind) => {
    const r = rendererRef.current;
    const a = zoneActorsRef.current.find((x) => x.id === id);
    if (kind === 'light') {
      const light = { ...DEFAULT_LIGHT, ...(a?.light || {}) };
      actorLoadGenRef.current.set(id, (actorLoadGenRef.current.get(id) ?? 0) + 1);
      r?.setActorModel(id, null);
      r?.setActorLight(id, rendererLight(light));
      updateActor(id, {
        kind, light, model: null, anims: [], schedules: [], packs: [], pack: null, motion: null,
        entry: null, status: 'ready', label: lightLabel(light),
      });
      return;
    }
    if (a?.kind === 'light') {
      r?.setActorLight(id, null);
      updateActor(id, { kind, status: 'placeholder', label: '' });
    } else {
      updateActor(id, { kind });
    }
    if (kind === 'pc') {
      // The composer assembles from its current selections; restore this
      // actor's own look first when it has one, then force a (re)load.
      const a = zoneActorsRef.current.find((x) => x.id === id);
      const pcNow = actorPcRef.current;
      if (a?.pcState?.race && pcNow?.races) pcNow.applyGearSet(a.pcState);
      else pcNow?.reload?.();
    }
  }, [updateActor]);

  const setActorMotion = useCallback((id, motionId) => {
    const a = zoneActorsRef.current.find((x) => x.id === id);
    if (!a) return;
    if (!motionId) {
      updateActor(id, { motion: null });
      applyActorMotion({ ...a, motion: null }, null);
      return;
    }
    const [kind, ...rest] = String(motionId).split(':');
    const key = rest.join(':');
    if (kind === 'pack') {
      if (a.entry) loadActorEntry(id, a.kind, a.entry, key);
      return;
    }
    const motion = { kind, id: key };
    updateActor(id, { motion, playing: true });
    applyActorMotion({ ...a, playing: true }, motion);
    // The effect follows the motion: re-resolve it for the new clip.
    if (a.fx) armActorFx(id, { ...a, motion, playing: true });
  }, [updateActor, applyActorMotion, loadActorEntry, armActorFx]);

  /** Actor editor › Options › Play Effect: fire (or drop) the motion's VFX. */
  const setActorFx = useCallback((id, on) => {
    const a = zoneActorsRef.current.find((x) => x.id === id);
    if (!a) return;
    updateActor(id, { fx: !!on, ...(on ? {} : { fxRoutine: '' }) });
    if (!on) rendererRef.current?.setActorEffect(id, null);
    else armActorFx(id, { ...a, fx: true });
  }, [updateActor, armActorFx]);

  /** Select an actor (or null): keeps the renderer's gizmo on it. */
  const selectActor = useCallback((id) => {
    actorSelectedIdRef.current = id;
    setActorSelectedId(id);
    const r = rendererRef.current;
    if (!r) return;
    if (id == null) r.setActorGizmo(null);
    else r.setActorGizmo(id, actorGizmoModeRef.current);
    actorGizmoHoverRef.current = null;
  }, []);

  // ── Camera Sequencer › actor tracks ────────────────────────────────────────
  //
  // The actor editor's Add to Camera Sequence hands an actor to the sequencer as a
  // request: the panel is mounted only while open, so the request opens it
  // and the sequencer picks the actor up (once) on mount / on change.
  const [seqActorAdd, setSeqActorAdd] = useState(null);   // { id, nonce } | null
  const addActorToSequence = useCallback((id) => {
    const a = zoneActorsRef.current.find((x) => x.id === id);
    if (!a) return;
    setSequencerOpen(true);
    setSeqActorAdd({ id, nonce: Date.now() });
    setStatusText(`${a.name} added to the Camera Sequencer — park the playhead and record its keyframes.`);
  }, []);

  /**
   * How the sequencer reads and drives placed actors. It goes through here
   * rather than into the renderer directly so the actor list, the editor
   * readout and saved sets stay in step with what a sequence moves, and so
   * a motion key takes the same path as the editor's Motion picker (pack
   * reloads, effect re-arm and all).
   */
  const actorSeqApi = useMemo(() => {
    const live = (id) => zoneActorsRef.current.find((x) => x.id === id) ?? null;
    const api = {
      /**
       * Live actor for a sequenced { id, name }. Ids restart every launch and
       * a reloaded set hands them out afresh, so an id that now belongs to a
       * differently named actor loses to the actor carrying the name; an id
       * whose name merely changed (renamed in the editor) still wins when no
       * actor has the old name.
       */
      resolve: (id, name) => {
        const byId = live(id);
        if (byId && (!name || byId.name === name)) return byId;
        const byName = name ? zoneActorsRef.current.find((a) => a.name === name) ?? null : null;
        return byName ?? byId ?? null;
      },
      select: (id) => selectActor(id),
      /** Placement straight from the renderer: the gizmo writes there first. */
      transform: (id) => {
        const ra = rendererRef.current?.getActor(id);
        if (!ra) return null;
        return { pos: [ra.pos[0], ra.pos[1], ra.pos[2]], rot: Array.from(ra.rot ?? [1, 0, 0, 0, 1, 0, 0, 0, 1]) };
      },
      /** Move / turn an actor; `sync` also writes the state record (the caller throttles it during playback). */
      setTransform: (id, pos, rot, sync = true) => {
        const r = rendererRef.current;
        if (!r?.getActor(id)) return;
        r.setActorTransform(id, pos, rot, null);
        if (!sync) return;
        const patch = {};
        if (pos) patch.pos = [pos[0], pos[1], pos[2]];
        if (rot) patch.rot = Array.from(rot);
        if (pos || rot) updateActor(id, patch);
      },
      /** What the actor's editor plays right now — an animation key's payload. */
      motion: (id) => {
        const a = live(id);
        if (!a || a.kind === 'light') return null;
        const motion = a.motion ? { kind: a.motion.kind, id: a.motion.id } : null;
        const pack = (a.pack && motion?.kind === 'anim' && (a.packs ?? []).some((p) => p.path === a.pack)) ? a.pack : null;
        const g = motion?.kind === 'anim' ? (a.anims ?? []).find((x) => x.id === motion.id) : null;
        const label = !motion ? 'bind pose' : (g?.label ?? motion.id);
        return { motion, pack, label };
      },
      /** Switch an actor to a key's motion, `clipFrame` game-frames into the clip. */
      applyMotion: (id, key, clipFrame = 0) => {
        const a = live(id);
        if (!a || a.kind === 'light') return;
        const motion = key?.motion ? { kind: key.motion.kind, id: key.motion.id } : null;
        const pack = key?.pack ?? null;
        const frame = Math.max(0, +clipFrame || 0);
        // A Special's clip lives in a borrowed pack: reload the entry with it,
        // motion and offset riding along; nothing to do until the model is back.
        if (pack !== (a.pack ?? null) && a.entry && a.kind) {
          loadActorEntry(id, a.kind, a.entry, pack, { motion, playing: true, loop: a.loop !== false, frame });
          return;
        }
        if (!a.model) { updateActor(id, { motion }); return; }
        updateActor(id, { motion, playing: !!motion });
        applyActorMotion({ ...a, playing: true, frame }, motion);
        if (a.fx) armActorFx(id, { ...a, motion, playing: true });
      },
      /** Scrub the running clip to a game-frame without restarting it. */
      seekMotion: (id, clipFrame) => {
        const r = rendererRef.current;
        const ra = r?.getActor(id);
        const len = ra?.currentAnimation?.lengthInFrames ?? 0;
        if (!ra || !(len > 0)) return;
        const f = Math.max(0, +clipFrame || 0);
        r.seekActor(id, ra.loop === false ? Math.min(f, len) : f % len);
      },
      /** Where the actor stands and what it plays, to put back after a take. */
      snapshot: (id) => {
        const a = live(id);
        const ra = rendererRef.current?.getActor(id);
        if (!a || !ra) return null;
        return {
          pos: [ra.pos[0], ra.pos[1], ra.pos[2]],
          rot: Array.from(ra.rot ?? [1, 0, 0, 0, 1, 0, 0, 0, 1]),
          motion: a.motion ? { kind: a.motion.kind, id: a.motion.id } : null,
          pack: a.pack ?? null,
          playing: a.playing !== false,
          frame: ra.animFrame ?? 0,
        };
      },
      restore: (id, snap) => {
        const r = rendererRef.current;
        const a = live(id);
        if (!snap || !a || !r?.getActor(id)) return;
        api.setTransform(id, snap.pos, snap.rot, true);
        if (a.kind === 'light') return;
        const same = (a.pack ?? null) === (snap.pack ?? null)
          && (a.motion?.kind ?? null) === (snap.motion?.kind ?? null)
          && (a.motion?.id ?? null) === (snap.motion?.id ?? null);
        if (!same) api.applyMotion(id, { motion: snap.motion, pack: snap.pack }, snap.frame);
        else r.seekActor(id, snap.frame);
        r.setActorPlaying(id, snap.playing);
        updateActor(id, { playing: snap.playing });
      },
    };
    return api;
  }, [selectActor, updateActor, applyActorMotion, loadActorEntry, armActorFx]);

  const toggleActorPick = useCallback(() => {
    const next = !actorPickRef.current;
    actorPickRef.current = next;
    setActorPick(next);
    if (!next) {
      selectActor(null);
      actorHoverIdRef.current = null;
      rendererRef.current?.setActorHover?.(null);
    }
  }, [selectActor]);

  // Panel closed → nothing selected, no gizmo. The Camera Sequencer's lock
  // target is selected from the viewport, not this panel, so its gizmo stays.
  useEffect(() => {
    if (scenesPanelOpen) return;
    const sel = actorSelectedIdRef.current;
    if (sel != null && rendererRef.current?.getActor?.(sel)?.lockTarget) return;
    selectActor(null);
  }, [scenesPanelOpen, selectActor]);

  // 1 / 2 / 3: move / rotate / scale gizmo on the selected actor.
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target;
      const typing = !!(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable));
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !typing) {
        const k = e.key.toLowerCase();
        if (k === 'c' && copySelectedActorRef.current?.()) { e.preventDefault(); return; }
        if (k === 'v' && pasteActorRef.current?.()) { e.preventDefault(); return; }
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Esc: close the actor editor and drop the selection. A field inside
      // the editor just loses focus first.
      if (e.key === 'Escape') {
        if (typing) { t.blur?.(); return; }
        let handled = false;
        if (actorEditIdRef.current != null) { setActorEditId(null); handled = true; }
        if (actorSelectedIdRef.current != null) { selectActor(null); handled = true; }
        if (handled) setStatusText('');
        return;
      }
      if (actorSelectedIdRef.current == null) return;
      if (typing) return;
      const mode = e.key === '1' ? 'move' : e.key === '2' ? 'rotate' : e.key === '3' ? 'scale' : null;
      if (!mode) return;
      e.preventDefault();
      actorGizmoModeRef.current = mode;
      setActorGizmoMode(mode);
      rendererRef.current?.setActorGizmo(actorSelectedIdRef.current, mode);
      setStatusText(`Actor gizmo: ${mode}  (1 move · 2 rotate · 3 scale)`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectActor]);

  /**
   * Scenes › Save (and the actor editor's title-bar save): snapshot the
   * stage into the scene `setId` under `name`; no id → a new scene.
   */
  const saveCurrentScene = useCallback((name, setId) => {
    try {
      const zone = modelInfo?.zone
        ? { name: modelInfo.zone.name || modelInfo.name || '', path: modelInfo.zone.path || '' }
        : null;
      const pcNow = actorPcRef.current;
      const actors = zoneActorsRef.current.map((a) => {
        const ra = rendererRef.current?.getActor(a.id);
        const snap = (a.kind === 'pc' && a.id === actorEditIdRef.current && pcNow?.snapshot)
          ? pcNow.snapshot() : a.pcState;
        // Keep the state record's composer snapshot in step with what was
        // written, so the unsaved-changes check compares like with like.
        if (snap && snap !== a.pcState) updateActor(a.id, { pcState: snap });
        return { ...a, frame: ra?.animFrame ?? a.frame ?? 0, pcState: snap ?? a.pcState };
      });
      const set = saveScene({ id: setId, name, zone, actors });
      setScenes(loadScenes());
      setCurrentScene({ id: set.id, name: set.name });
      setSceneView('actors');
      setStatusText(`${setId ? 'Saved' : 'Created'} scene “${set.name}” (${set.actors.length} actor${set.actors.length === 1 ? '' : 's'})`);
    } catch (e) {
      setStatusText(`Could not save scene: ${e?.message ?? e}`);
    }
  }, [modelInfo?.zone, modelInfo?.name, updateActor]);

  /**
   * Bring a saved actor definition (scenes.js shape) onto the stage: the
   * renderer record, the state record, and the model load if it has one.
   * Returns the new state record, or null for a malformed entry.
   */
  const spawnActorFromSaved = useCallback((sa) => {
    const r = rendererRef.current;
    if (!r || !Array.isArray(sa?.pos) || sa.pos.length !== 3) return null;
    const id = actorSeqRef.current++;
    r.addActor(id, sa.pos, Array.isArray(sa.rot) && sa.rot.length === 9 ? sa.rot : null);
    r.setActorTransform(id, null, null, sa.scale ?? 1);
    r.setActorVisible(id, sa.visible !== false);
    if (sa.lockTarget) {
      r.setActorColor?.(id, LOCK_ACTOR_COLOR);
      r.setActorLockTarget?.(id, true);
    }
    if (sa.kind === 'light' && sa.light) r.setActorLight(id, rendererLight({ ...DEFAULT_LIGHT, ...sa.light }));
    const a = {
      id, name: sa.name || `Actor ${id}`, kind: sa.kind ?? null, entry: sa.entry ?? null,
      pos: [...sa.pos], rot: Array.isArray(sa.rot) ? [...sa.rot] : null, scale: sa.scale ?? 1,
      visible: sa.visible !== false, status: sa.entry || sa.kind === 'light' ? (sa.kind === 'light' ? 'ready' : 'loading') : 'placeholder',
      label: sa.kind === 'light' && sa.light ? lightLabel(sa.light) : (sa.entry?.name || ''),
      light: sa.kind === 'light' && sa.light ? { ...DEFAULT_LIGHT, ...sa.light } : null,
      anims: [], schedules: [], packs: sa.entry?.animPacks ?? [],
      pack: sa.pack ?? null, motion: sa.motion ?? null, playing: sa.playing !== false,
      frame: sa.frame ?? 0,
      loop: sa.loop !== false, model: null, selectedPath: sa.entry?.key ?? '', pcState: sa.pcState ?? null,
      fx: !!sa.fx, fxRoutine: '', lockTarget: !!sa.lockTarget,
    };
    setZoneActors((prev) => [...prev, a]);
    if (a.entry && a.kind !== 'light') {
      loadActorEntry(a.id, a.kind, a.entry, a.pack, {
        motion: a.motion, playing: a.playing, loop: a.loop, frame: a.frame,
      });
    }
    return a;
  }, [loadActorEntry]);

  /** Clear the stage: every placed actor, the selection, the editor. */
  const clearStageActors = useCallback(() => {
    rendererRef.current?.clearActors({ keepZoneNpcs: true });
    actorLoadGenRef.current.clear();
    actorSelectedIdRef.current = null;
    setActorSelectedId(null);
    setActorEditId(null);
    setActorPlacing(null);
    setZoneActors([]);
    // The ref only catches up on the next render; a save in the same tick
    // (New Scene) must not snapshot the actors that were just cleared.
    zoneActorsRef.current = [];
  }, []);

  /** Scenes › click a scene: replace the stage with its actors. */
  const loadSceneActors = useCallback((set) => {
    const r = rendererRef.current;
    if (!r || !set) return;
    clearStageActors();
    let n = 0;
    for (const sa of set.actors) if (spawnActorFromSaved(sa)) n++;
    setCurrentScene({ id: set.id, name: set.name });
    setSceneView('actors');
    setStatusText(`Opened scene “${set.name}” (${n} actor${n === 1 ? '' : 's'})`);
  }, [spawnActorFromSaved, clearStageActors]);

  /**
   * Scenes › a row: the scene on stage just goes back to its actors (the
   * stage is left alone, unsaved edits included); any other scene replaces
   * the stage. Unsaved changes to the previous scene are dropped — the row's
   * dot and the Save button flag them before that happens.
   */
  const openScene = useCallback((set) => {
    if (!set) return;
    if (currentScene?.id === set.id) { setSceneView('actors'); return; }
    loadSceneActors(set);
  }, [currentScene?.id, loadSceneActors]);

  /**
   * Scenes › New Scene: an empty scene, saved straight away so it is in the
   * list, then its (empty) actor view. Actors that belong to no scene — a
   * lock actor placed from the sequencer, a paste — are adopted rather than
   * thrown away; with a scene open the stage starts clean.
   */
  const newScene = useCallback(() => {
    if (currentScene) clearStageActors();
    saveCurrentScene(nextSceneName(zoneScenes), null);
  }, [currentScene, clearStageActors, saveCurrentScene, zoneScenes]);

  /** Scenes › delete a row. Deleting the scene on stage clears the stage too. */
  const removeScene = useCallback((set) => {
    if (!set) return;
    setScenes(deleteScene(set.id));
    if (currentScene?.id === set.id) {
      clearStageActors();
      setCurrentScene(null);
      setSceneView('list');
    }
    setStatusText(`Deleted scene “${set.name}”`);
  }, [currentScene?.id, clearStageActors]);

  /** Scenes › close the open scene: take its actors off the stage, keep the scene. */
  const closeScene = useCallback(() => {
    const cur = currentScene;
    if (!cur) return;
    clearStageActors();
    setCurrentScene(null);
    setSceneView('list');
    setStatusText(`Closed scene “${cur.name}”`);
  }, [currentScene, clearStageActors]);

  /** Scenes › the name in the actor view's title: rename in place. */
  const renameCurrentScene = useCallback((name) => {
    if (!currentScene) return;
    setScenes(renameScene(currentScene.id, name));
    setCurrentScene({ id: currentScene.id, name });
  }, [currentScene]);

  // Unsaved changes: the stage against the scene it came from. The
  // animation frame is left out — it moves on its own while a clip plays.
  const sceneDirty = useMemo(() => {
    if (!currentScene) return false;
    const saved = scenes.find((s) => s.id === currentScene.id);
    if (!saved) return zoneActors.length > 0;
    return actorsFingerprint(zoneActors) !== actorsFingerprint(saved.actors);
  }, [zoneActors, scenes, currentScene]);

  /** Ctrl+C: remember the selected actor; Ctrl+V: place a copy just beside it. */
  const copySelectedActor = useCallback(() => {
    const a = zoneActorsRef.current.find((x) => x.id === actorSelectedIdRef.current);
    if (!a) return false;
    actorClipboardRef.current = serializeActor(a);
    setStatusText(`Copied ${a.name}`);
    return true;
  }, []);
  const pasteActor = useCallback(() => {
    const clip = actorClipboardRef.current;
    if (!clip || modelRef.current?.kind !== 'zone') return false;
    const sa = {
      ...clip,
      name: /copy$/i.test(clip.name) ? clip.name : `${clip.name} copy`,
      pos: [clip.pos[0] + 1.2, clip.pos[1], clip.pos[2] + 1.2],
      // There is one lock actor; a copy of it is just another actor.
      lockTarget: false,
    };
    const a = spawnActorFromSaved(sa);
    if (!a) return false;
    // Paste again and the next copy steps on from this one.
    actorClipboardRef.current = { ...clip, pos: sa.pos, name: sa.name };
    selectActor(a.id);
    // An open editor follows the copy, so only the new row reads as picked.
    setActorEditId((cur) => (cur != null ? a.id : cur));
    setStatusText(`Pasted ${a.name}`);
    return true;
  }, [spawnActorFromSaved, selectActor]);
  copySelectedActorRef.current = copySelectedActor;
  pasteActorRef.current = pasteActor;

  // Leaving the zone (or swapping zones) drops the actors with it — the
  // renderer already freed their geometry in setModel.
  const zoneActorKey = modelInfo?.zone?.path ?? null;
  useEffect(() => {
    setZoneActors([]);
    setActorEditId(null);
    setActorPlacing(null);
    actorSelectedIdRef.current = null;
    setActorSelectedId(null);
    actorLoadGenRef.current.clear();
    setCurrentScene(null);
    setSceneView('list');
    // A (re)loaded zone puts up whichever panel the user had last time in
    // this session — nothing on a fresh launch.
    if (zoneActorKey && rightPanelPrefRef.current === 'scenes') {
      setPlcOpen(false);
      setScenesPanelOpen(true);
    } else {
      setScenesPanelOpen(false);
      if (zoneActorKey && rightPanelPrefRef.current === 'none') setPlcOpen(false);
    }
  }, [zoneActorKey]);

  // ── Zone NPCs (View › Toggle NPCs) ─────────────────────────────────────────
  //
  // The server's placements for the loaded zone, drawn as renderer actors
  // (id `npc:<npcid>`, actor.zoneNpc) outside the Scenes system: not saved,
  // not selectable, not in the Scenes list. Standard looks resolve through
  // the baked model-id → DAT map, equipped looks through characters.json.
  // Parsed models are shared between NPCs with the same look (ten Moogles
  // parse once); each actor still gets its own GPU copy via setActorModel.
  const zoneNpcTarget = modelInfo?.zone ?? null;   // new object per zone load
  const zoneNpcGenRef = useRef(0);
  const zoneNpcIdsRef = useRef([]);
  const zoneNpcModelCacheRef = useRef(new Map());   // entry.key → Promise<{model, anims}>
  useEffect(() => {
    const gen = ++zoneNpcGenRef.current;
    const r = rendererRef.current;
    for (const id of zoneNpcIdsRef.current) r?.removeActor(id);
    zoneNpcIdsRef.current = [];
    if (!showNpcs) zoneNpcModelCacheRef.current.clear();
    if (!showNpcs || !r || !zoneNpcTarget || zoneNpcTarget.id == null || modelRef.current?.kind !== 'zone') return undefined;
    const stale = () => zoneNpcGenRef.current !== gen;
    (async () => {
      const [data, characters] = await Promise.all([loadZoneNpcData(), loadCharacterData()]);
      if (stale()) return;
      if (!data) {
        setStatusText('NPCs: lists/zone_npcs.json is missing — run scripts/gen_zone_npcs.py.');
        return;
      }
      const rows = (data.zones?.[String(zoneNpcTarget.id)] ?? []).map(npcRow);
      const stat = { placed: 0, hidden: 0, skipped: 0, missing: 0 };
      const jobs = [];
      for (const npc of rows) {
        if (!npcVisible(npc)) { stat.hidden++; continue; }
        const look = decodeLook(npc.look);
        if (!look || (look.size !== 0 && look.size !== 1)) { stat.skipped++; continue; }
        const entry = npcEntryFromLook(look, npc.name, data.models, characters);
        const id = `npc:${npc.npcid}`;
        const actor = r.addActor(id, npcDisplayPos(npc), npcDisplayRot(npc.rot));
        actor.zoneNpc = true;
        actor.npc = npc;
        zoneNpcIdsRef.current.push(id);
        if (!entry) { stat.missing++; r.setActorColor(id, [1.0, 0.6, 0.25]); continue; }
        stat.placed++;
        jobs.push({ id, entry });
      }
      const status = (loading) => {
        const parts = [`${stat.placed} NPC${stat.placed === 1 ? '' : 's'}${loading ? ' loading…' : ''}`];
        if (stat.hidden) parts.push(`${stat.hidden} hidden (status)`);
        if (stat.skipped) parts.push(`${stat.skipped} doors / ships`);
        if (stat.missing) parts.push(`${stat.missing} without a model`);
        setStatusText(`NPCs — ${parts.join(' · ')}`);
      };
      status(true);
      const cache = zoneNpcModelCacheRef.current;
      const build = (entry) => {
        let p = cache.get(entry.key);
        if (!p) {
          p = buildActorModel(entry).catch((err) => { cache.delete(entry.key); throw err; });
          cache.set(entry.key, p);
        }
        return p;
      };
      let next = 0;
      const worker = async () => {
        while (next < jobs.length && !stale()) {
          const { id, entry } = jobs[next++];
          try {
            const { model, anims } = await build(entry);
            if (stale() || !r.getActor(id)) return;
            r.setActorModel(id, model);
            const idle = anims.find((g) => g.id === 'idl') || anims.find((g) => g.id === 'std') || anims[0] || null;
            if (idle) {
              // Random phase so a crowd of the same model does not breathe in step.
              const clip = withBaseIdle(model, idle.clip);
              r.setActorAnimation(id, clip, { loop: true, frame: Math.random() * (clip.lengthInFrames || 1) });
            }
          } catch (err) {
            if (stale()) return;
            console.warn(`zone NPC ${entry.name}:`, err);
            stat.placed--; stat.missing++;
            r.setActorColor(id, [1.0, 0.6, 0.25]);
          }
        }
      };
      await Promise.all(Array.from({ length: 4 }, worker));
      if (!stale()) status(false);
    })().catch((err) => { if (!stale()) console.warn('zone NPCs failed', err); });
    return () => { zoneNpcGenRef.current++; };
  }, [showNpcs, zoneNpcTarget, buildActorModel]);

  // The DAT Database tab needs the app's db folder and whether xi-tools can
  // run. Resolved whenever Settings is open rather than when that tab is: which
  // tab is showing is the modal's own state, so this would never hear about a
  // click on it — and both are one cheap call.
  useEffect(() => {
    if (!settingsOpen) return undefined;
    let alive = true;
    dbDataDir().then((d) => { if (alive) setDbManagerDir(d); }).catch(() => { if (alive) setDbManagerDir(''); });
    const xi = (settingsRef.current?.xiPath || '').trim();
    if (!xi) setDbXiConnected(false);
    else backend.xiAvailable(xi).then((ok) => { if (alive) setDbXiConnected(!!ok); }).catch(() => { if (alive) setDbXiConnected(false); });
    return () => { alive = false; };
  }, [settingsOpen, dbManagerTick, settings?.xiPath]);

  /** Database → DAT Browser: open the table's DAT the way File › Open DAT does. */
  const openDbPathInBrowser = useCallback(async (rel) => {
    const abs = await backend.resolvePrefer(gameCandidates(rel, settingsRef.current));
    if (!abs) return;
    pendingBrowserFileRef.current = abs;
    setLeftView('files');
    setExplorerOpen(true);
  }, [setLeftView]);

  /**
   * Assets > DAT Browser click: sniff the DAT and open the matching viewer
   * (zone / model / image / music / sfx / effect / data inspector).
   * opts.fromOverlay — Open-in-3D from Data Struct overlay; on failure re-open
   * the overlay instead of hijacking the page into browserKind=data.
   */
  const loadFromTree = useCallback(async (path, opts = {}) => {
    const settings = settingsRef.current;
    if (!settings?.gamePath) { setStatusText('Game path not set — open Settings first.'); return; }
    const rel = relativeName(path);
    const lower = String(path).toLowerCase().replace(/\//g, '\\');
    // Highlight the clicked row immediately (before async load finishes).
    setSelectedDat(lower);
    setRevealTarget(lower);
    setDataStructOpen(false);
    setStatusText(`Reading ${rel}…`);
    try {
      // The clicked file itself: the game, HD and pivot copies of one ROM key are
      // different files, and a DAT only the pivot folder holds must open with the
      // PIVOT toggle off. A pin whose file has gone falls back to the candidates.
      const readAbs = async (abs) => {
        try {
          return await backend.readFile(abs);
        } catch (e) {
          const cands = gameCandidates(abs, settings);
          if (!cands.length) throw e;
          const { data } = await backend.readPrefer(cands);
          return data;
        }
      };
      const buf = await readAbs(path);
      const cls = classifyDat(buf, path);

      const clearImages = () => { setImageEntry(null); setImageDoc(null); setImageSet(null); setImageSprite(null); };
      const clearData = () => {
        setDataDoc(null);
        dataBufRef.current = null;
        dataTexturesRef.current = null;
      };
      const clearEffect = () => {
        effectRoutinesRef.current = [];
        setEffectEntry(null);
        setEffectRoutines([]);
        setEffectSchedule('');
        weatherAudioRef.current?.stopOneShots();
        rendererRef.current?.particleSystem?.clearEffect?.();
      };

      /** Zone/entity parse failed — drop the old scene and show structure + why. */
      const openAsData = async (notice) => {
        if (opts.fromOverlay) {
          await loadDatData(path, { notice, overlay: true });
          setDataStructOpen(true);
          return;
        }
        clearImages();
        clearEffect();
        player.stop();
        unloadModel();
        setBrowserKind('data');
        setDataSources([{ id: lower, label: rel, path: String(path).replace(/\//g, '\\') }]);
        await loadDatData(path, { notice });
      };

      /**
       * Gear DAT with mesh but no skeleton — pair with the race base skeleton.
       * Race resolution order: explicit hint (FTABLE browse) → file_id gear
       * tables → binary section-id sniff (last resort; can false-positive).
       */
      const tryGearWithSkeleton = async (raceHint = null) => {
        // raceHint only from FTABLE browse / Open-in-3D — never a stale leftover.
        let race = raceHint || null;
        if (!race) {
          try {
            const tables = await loadMergedTables(settings, dataTablesRef);
            const key = rel.replace(/\\/g, '/').toUpperCase();
            const fid = tables.byPath.get(key);
            race = composerRaceFromFileId(fid);
          } catch { /* tables unavailable */ }
        }
        if (!race) race = sniffGearRace(buf);
        if (!race) return null;
        const baseRel = RACE_SKELETON_RELS[race];
        if (!baseRel) return null;
        const baseAbs = `${settings.gamePath}\\${normRel(baseRel)}`;
        const raceLabel = RACE_SKELETON_LABELS[race] || race;
        const gearAbs = String(path).replace(/\//g, '\\');
        setStatusText(`Gear for ${raceLabel} — loading skeleton…`);
        try {
          // Full loadModel path: GPU upload, anim lists, details parts.
          const result = await loadModel(
            [baseAbs, gearAbs],
            `${rel} · ${raceLabel}`,
            {
              displayPath: gearAbs,
              exact: [gearAbs],
              parts: [
                {
                  key: 'race', label: 'Race skeleton', itemLabel: raceLabel,
                  paths: [baseAbs],
                },
                {
                  key: 'gear', label: 'Gear', itemLabel: rel,
                  paths: [gearAbs],
                },
              ],
            },
          );
          if (!result || result.ok === false) return null;
          // Race base is usually skeleton-only; if it has skin, hide it so the
          // isolated gear piece is what you inspect.
          rendererRef.current?.setMeshSourceFilter([gearAbs]);
          setStatusText(`${rel} · ${raceLabel} skeleton (gear only)`);
          return { ok: true };
        } catch (err) {
          console.warn('gear+skeleton load failed:', err);
          return null;
        }
      };

      if (cls.kind === 'zone') {
        clearImages();
        clearData();
        clearEffect();
        player.stop();
        // Stay on the current Assets page — switching Data→Files runs the view
        // cleanup effect and would unload the zone we are about to load.
        setBrowserKind('zone');
        setDataDoc(null);
        const slash = rel.replace(/\\/g, '/');
        const zonePath = `game/${slash}`;
        // Prefer the baked zone name when this DAT is a known zone.
        const zoneAbs = String(path).replace(/\//g, '\\');
        let zone = { id: null, name: rel, path: zonePath, abs: zoneAbs };
        try {
          const zones = await loadList('zones.json');
          const hit = zones.find((z) => zoneDatRelPath(z.path).toLowerCase() === rel.toLowerCase());
          if (hit) zone = { id: hit.id, name: hit.name, path: hit.path, abs: zoneAbs };
        } catch { /* nameless is fine */ }
        const result = await loadZone(zone);
        if (result && result.ok === false) {
          await openAsData(
            `Looks like a zone DAT, but nothing drawable was found (${result.reason}). `
            + 'Showing the file structure instead.',
          );
          setSelectedDat(lower);
          return;
        }
        // Keep tree highlight on the clicked path (not an HD resolve path).
        setSelectedDat(lower);
        setBrowserKind('zone');
        setDataDoc(null);
        if (!modelRef.current?.isProp && settingsRef.current?.autoWasdZones !== false) setWasd(true);
        return;
      }

      if (cls.kind === 'entity') {
        clearImages();
        clearData();
        clearEffect();
        player.stop();
        // Models orbit. Dropping fly here rather than leaving it to the
        // ORBIT_VIEWS effect matters: that effect fires on the browserKind
        // commit, which can land after fitCamera() and re-derive the pivot
        // from the fly pose instead of the framing we just computed.
        if (wasdRef.current) setWasd(false);
        setBrowserKind('entity');
        setDataDoc(null);
        const absPath = String(path).replace(/\//g, '\\');
        const prevSources = opts.keepSources ? dataSourcesRef.current.slice() : [];
        if (!opts.keepSources) {
          setDataSources([{ id: lower, label: rel, path: absPath }]);
        }
        const peek = parseEntity(buf, path);
        // Isolated gear: meshes, no skeleton — pair with the race base DAT.
        if (peek.meshGroups.length && !peek.skeleton) {
          const geared = await tryGearWithSkeleton(opts.raceHint ?? null);
          if (geared?.ok) { setSelectedDat(lower); return; }
        }
        // Skeleton-only race DAT while a multi-part set is known — load the set.
        if (peek.skeleton && !peek.meshGroups.length && prevSources.length > 1) {
          const result = await loadModel(prevSources.map((s) => s.path), modelInfo?.name || 'Model');
          if (result && result.ok !== false) {
            setDataSources(prevSources);
            setSelectedDat(lower);
            return;
          }
        }
        const result = await loadModel([path], rel, { exact: [path] });
        if (result && result.ok === false) {
          // Retry gear pairing even if the first sniff/path failed early.
          if (peek.meshGroups.length && !peek.skeleton) {
            const geared = await tryGearWithSkeleton(opts.raceHint ?? null);
            if (geared?.ok) { setSelectedDat(lower); return; }
          }
          if (prevSources.length > 1) setDataSources(prevSources);
          await openAsData(
            `Looks like a model DAT, but nothing drawable was found (${result.reason}). `
            + 'Showing the file structure instead.',
          );
          setSelectedDat(lower);
          return;
        }
        setSelectedDat(lower);
        return;
      }

      if (cls.kind === 'image') {
        clearData();
        clearEffect();
        player.stop();
        unloadModel();
        setBrowserKind('image');
        await loadImage({ name: rel.split(/[\\/]/).pop() || rel, path: rel, abs: String(path).replace(/\//g, '\\') });
        setSelectedDat(lower);
        return;
      }

      if (cls.kind === 'music' || cls.kind === 'sfx') {
        clearImages();
        clearData();
        clearEffect();
        unloadModel();
        setBrowserKind(cls.kind);
        const file = rel.split(/[\\/]/).pop() || rel;
        const root = rel.match(/^(sound\d*)\\/i)?.[1] || 'sound';
        setSelectedDat(lower);
        setModelPath(rel);
        shownPathRef.current = path;
        try {
          await player.play({ path, file, root, name: rel, num: '' });
          setStatusText(cls.label);
        } catch (e) {
          await openAsData(`Could not play as ${cls.label}: ${e.message ?? e}`);
          setSelectedDat(lower);
        }
        return;
      }

      if (cls.kind === 'effect') {
        clearImages();
        clearData();
        player.stop();
        unloadModel();
        setBrowserKind('effect');
        await loadEffect({ name: rel, path: rel, abs: String(path).replace(/\//g, '\\') });
        setSelectedDat(lower);
        return;
      }

      // data / unknown → structure inspector.
      clearImages();
      clearEffect();
      player.stop();
      unloadModel();
      setBrowserKind('data');
      await loadDatData(path, cls.kind === 'unknown'
        ? { notice: 'Not a renderable zone, model, image, audio, or effect DAT. Showing structure.' }
        : undefined);
      setSelectedDat(lower);
    } catch (err) {
      console.error(err);
      try {
        player.stop();
        unloadModel();
        setBrowserKind('data');
        await loadDatData(path, { notice: `Failed to open: ${err.message ?? err}` });
        setSelectedDat(lower);
      } catch {
        setBrowserKind(null);
        setStatusText(`${rel} — failed: ${err.message ?? err}`);
      }
    }
  }, [loadModel, loadZone, loadImage, loadEffect, loadDatData, unloadModel, player, setWasd]);

  // File → Open DAT arrived from another Assets page: open after the switch.
  useEffect(() => {
    if (leftView !== 'files') return;
    const pending = pendingBrowserFileRef.current;
    if (!pending) return;
    pendingBrowserFileRef.current = null;
    loadFromTree(pending);
  }, [leftView, loadFromTree]);

  const setFov = useCallback((deg) => {
    const v = Math.min(120, Math.max(20, Math.round(deg)));
    setFovState(v);
    try { localStorage.setItem('fovDegrees', String(v)); } catch { /* quota */ }
    // Read fresh every frame by projectionMatrix(), so no redraw call needed.
    const camera = rendererRef.current?.camera;
    if (camera) camera.fovDegrees = v;
  }, []);

  const setRenderDistance = useCallback((v) => {
    const d = Math.min(10000, Math.max(250, Math.round(v)));
    setRenderDistanceState(d);
    try { localStorage.setItem('renderDistance', String(d)); } catch { /* quota */ }
    // Read every frame by projectionMatrix(), so no redraw call needed.
    const camera = rendererRef.current?.camera;
    if (camera) camera.renderDistance = d;
  }, []);

  /** Graphics › Enable LOD — re-emits zone batches in place, no zone reload. */
  const setZoneLod = useCallback((on) => {
    const next = !!on;
    setZoneLodState(next);
    try { localStorage.setItem('zoneLod', next ? '1' : '0'); } catch { /* quota */ }
    const model = modelRef.current;
    const renderer = rendererRef.current;
    if (!model || !renderer) return;
    if (setZoneLodMode(model, next)) renderer.reloadZoneBatches(model);
  }, []);

  /** Graphics › Sub-areas — swaps stand-ins and sub-area geometry in place, no zone reload. */
  const setZoneSubAreasMode = useCallback((on) => {
    const next = !!on;
    setZoneSubAreasState(next);
    try { localStorage.setItem('zoneSubAreas', next ? '1' : '0'); } catch { /* quota */ }
    if (setZoneSubAreas(modelRef.current, next)) rebuildAfterVisibility();
  }, [rebuildAfterVisibility]);

  const setEffectDistanceScale = useCallback((v) => {
    const s = Math.min(20, Math.max(1, Math.round(Number(v) || 1)));
    setEffectDistanceScaleState(s);
    try { localStorage.setItem('effectDistanceScale', String(s)); } catch { /* quota */ }
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.effectDistanceScale = s;
    if (renderer.particleSystem) renderer.particleSystem.effectDistanceScale = s;
    for (const actor of renderer.actors ?? []) {
      if (actor.fx?.system) actor.fx.system.effectDistanceScale = s;
    }
  }, []);

  // Ambient/weather SFX volume. Kept in a ref as well so a zone loading later
  // can apply it without waiting for a re-render.
  const [sfxVolume, setSfxVolumeState] = useState(() => {
    const v = parseFloat(localStorage.getItem('sfxVolume'));
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.6;
  });
  const sfxVolumeRef = useRef(sfxVolume);
  const setSfxVolume = useCallback((v) => {
    const clamped = Math.min(1, Math.max(0, v));
    sfxVolumeRef.current = clamped;
    setSfxVolumeState(clamped);
    try { localStorage.setItem('sfxVolume', String(clamped)); } catch { /* quota */ }
    // Ensure the backend exists so the first slider move before a zone finishes
    // loading still sticks when the bed starts. Resume on this user gesture.
    const audio = weatherAudioRef.current ?? getWeatherAudio();
    audio.getContext();
    audio.setVolume(clamped);
  }, [getWeatherAudio]);

  const [sfxOn, setSfxOnState] = useState(() => localStorage.getItem('weatherAudio') !== '0');
  const sfxOnRef = useRef(sfxOn);
  const toggleSfx = useCallback((on) => {
    const next = !!on;
    sfxOnRef.current = next;
    setSfxOnState(next);
    try { localStorage.setItem('weatherAudio', next ? '1' : '0'); } catch { /* quota */ }
    const audio = weatherAudioRef.current ?? getWeatherAudio();
    audio.getContext(); // user gesture — unlock / resume AudioContext
    audio.setVolume(sfxVolumeRef.current);
    audio.setEnabled(next);
  }, [getWeatherAudio]);

  const [showSoundMarkers, setShowSoundMarkers] = useState(
    () => localStorage.getItem('soundMarkers') === '1',
  );
  useEffect(() => {
    if (rendererRef.current) rendererRef.current.showSoundMarkers = showSoundMarkers;
  }, [showSoundMarkers]);
  const toggleSoundMarkers = useCallback((on) => {
    setShowSoundMarkers(on);
    try { localStorage.setItem('soundMarkers', on ? '1' : '0'); } catch { /* quota */ }
    if (rendererRef.current) rendererRef.current.showSoundMarkers = on;
  }, []);

  const saveSettings = async (fullDraft) => {
    // Settings › Local Server rides along only when one of its fields changed, and never
    // becomes part of the app's settings: it is written into xi-tools' .env below.
    const { localServer: localServerSave, ...draft } = fullDraft;
    const gamePath = draft.gamePath.trim();
    const hdPath = (draft.hdPath || '').trim();
    const pivotPath = (draft.pivotPath || '').trim();
    const navmeshPath = (draft.navmeshPath || '').trim();
    const xiPath = (draft.xiPath || '').trim();
    const blenderPath = (draft.blenderPath || '').trim();
    const prevPath = settingsRef.current?.gamePath ?? '';
    const prevHd = settingsRef.current?.hdPath ?? '';
    const prevPivot = settingsRef.current?.pivotPath ?? '';
    const prevNavmesh = settingsRef.current?.navmeshPath ?? '';

    if (!gamePath) {
      showSettingsError('Game path is required. Browse to your FINAL FANTASY XI install folder.', 'gamepath');
      return;
    }
    try {
      await backend.listDir(gamePath);
    } catch {
      showSettingsError(`Game path not found:\n${gamePath}`, 'gamepath');
      return;
    }
    if (hdPath) {
      try {
        await backend.listDir(hdPath);
      } catch {
        showSettingsError(`HD path not found:\n${hdPath}`, 'hdpath');
        return;
      }
    }
    if (pivotPath) {
      try {
        await backend.listDir(pivotPath);
      } catch {
        showSettingsError(`Pivot path not found:\n${pivotPath}`, 'pivotpath');
        return;
      }
    }
    if (navmeshPath) {
      try {
        await backend.listDir(navmeshPath);
      } catch {
        showSettingsError(`Navmesh folder not found:\n${navmeshPath}`, 'navmeshpath');
        return;
      }
    }
    // Settings › Local Server: checked like the paths above, then merged into xi-tools' own
    // .env (only the fields that changed; every other line kept) before anything else is
    // saved, so a refusal leaves the rest unsaved too.
    if (localServerSave) {
      const values = normalizeLocalServer(localServerSave.values);
      const problem = localServerProblem(values);
      if (problem) { showSettingsError(problem, 'server'); return; }
      if (!xiPath) {
        showSettingsError('Local Server: set up xi-tools first (the XI Tools tab) — these settings are saved in its .env.', 'server');
        return;
      }
      if (values.dir) {
        try {
          await backend.listDir(values.dir);
        } catch {
          showSettingsError(`Local Server: server folder not found:\n${values.dir}`, 'server');
          return;
        }
      }
      try {
        await writeLocalServer(xiPath, values, localServerSave.base);
      } catch (e) {
        showSettingsError(`Local Server: couldn't save xi-tools' .env — ${e?.message ?? e}`, 'server');
        return;
      }
    }

    // One try around the whole block, not seventeen bare calls: on a quota
    // error (or a private window) the first throw used to abort the rest, so
    // gamePath persisted and xiPath did not — settings torn in half. The
    // in-memory state below is applied either way, so the session still works.
    // Paths changed: every cached parse resolved through the old roots.
    clearDatParseCache();
    try {
      localStorage.setItem('gamePath', gamePath);
      localStorage.setItem('hdPath', hdPath);
      localStorage.setItem('pivotPath', pivotPath);
      localStorage.setItem('navmeshPath', navmeshPath);
      localStorage.setItem('bgColor', draft.bgColor);
      localStorage.setItem('autoPlay', draft.autoPlay ? '1' : '0');
      localStorage.setItem('autoWasdZones', draft.autoWasdZones === false ? '0' : '1');
      localStorage.setItem('autoWeatherZones', draft.autoWeatherZones === false ? '0' : '1');
      localStorage.setItem('autoFocusZoneObject', draft.autoFocusZoneObject === false ? '0' : '1');
      localStorage.setItem('closeDatNotesOnSave', draft.closeDatNotesOnSave ? '1' : '0');
      localStorage.setItem('listsLocalOnly', draft.listsLocalOnly ? '1' : '0');
      localStorage.setItem('dayLength', String(clampDayLength(draft.dayLength)));
      localStorage.setItem('weatherFadeMs', String(clampWeatherFadeMs(draft.weatherFadeMs)));
      localStorage.setItem('uiScale', String(clampUiScale(draft.uiScale)));
      localStorage.setItem('reframeOnSelect', draft.reframeOnSelect ? '1' : '0');
      localStorage.setItem('showXiConsole', draft.showXiConsole === false ? '0' : '1');
      localStorage.setItem('autoCloseXiConsole', draft.autoCloseXiConsole ? '1' : '0');
      localStorage.setItem('xiPath', xiPath);
      localStorage.setItem('blenderPath', blenderPath);
      localStorage.setItem(ANIM_BANDS_KEY, JSON.stringify(normalizeAnimBands(draft.animBands)));
      // Grid/axes live on the toolbar only — don't clobber them from Settings save.
      // Clearing a root forces its toggle off.
      if (!hdPath) localStorage.setItem('hdEnabled', '0');
      if (!pivotPath) localStorage.setItem('pivotEnabled', '0');
    } catch { /* quota */ }
    const hdEnabled = hdPath ? !!draft.hdEnabled : false;
    const pivotEnabled = pivotPath ? !!draft.pivotEnabled : false;
    const next = {
      ...draft,
      gamePath,
      hdPath,
      hdEnabled,
      pivotPath,
      pivotEnabled,
      navmeshPath,
      xiPath,
      blenderPath,
      animBands: normalizeAnimBands(draft.animBands),
      autoWasdZones: draft.autoWasdZones !== false,
      autoWeatherZones: draft.autoWeatherZones !== false,
      autoFocusZoneObject: draft.autoFocusZoneObject !== false,
      closeDatNotesOnSave: !!draft.closeDatNotesOnSave,
      dayLength: clampDayLength(draft.dayLength),
      weatherFadeMs: clampWeatherFadeMs(draft.weatherFadeMs),
      uiScale: clampUiScale(draft.uiScale),
      reframeOnSelect: !!draft.reframeOnSelect,
      showXiConsole: draft.showXiConsole !== false,
      autoCloseXiConsole: !!draft.autoCloseXiConsole,
    };
    setSettings(next);
    settingsRef.current = next;
    // The xi-tools folder or its .env may have changed: Manage's server hint asks again.
    clearMixerServerInfo();
    showSettingsError('');
    setSettingsOpen(false);

    // Path changed (or first successful set) — load the default model.
    if (gamePath.toLowerCase() !== prevPath.toLowerCase() || !modelRef.current) {
      keyTablesRef.current = null;   // FFXiMain.dll keys are install-specific
      globalEffectsRef.current = null;
      // Preview launch that had nowhere to read from until now: open the zone
      // it was started for, not the demo model.
      if (launchRef.current?.zone) {
        await openLaunchZone();
        return;
      }
      const dat = `${gamePath}\\${DEFAULT_DAT_SUFFIX}`;
      await loadModel([dat], DEFAULT_DAT_SUFFIX);
      setRevealTarget(dat.toLowerCase());
    } else if (
      hdPath.toLowerCase() !== prevHd.toLowerCase()
      || pivotPath.toLowerCase() !== prevPivot.toLowerCase()
    ) {
      // Override roots changed while a model is up — drop cached shared tables.
      globalEffectsRef.current = null;
      dataTablesRef.current = null;
    }

    // Navmesh folder changed while a zone is open — reload overlay only.
    if (
      navmeshPath.toLowerCase() !== prevNavmesh.toLowerCase()
      && modelRef.current?.zone
    ) {
      const model = modelRef.current;
      const zoneName = model.name || '';
      loadZoneNavmesh(zoneName, { folder: navmeshPath }).then((nav) => {
        if (modelRef.current !== model) return;
        const r = rendererRef.current;
        if (!r) return;
        if (nav) {
          r.setNavmesh(nav);
          setHasNavmesh(true);
        } else {
          r.setNavmesh(null);
          setHasNavmesh(false);
          setShowNavmesh(false);
          r.showNavmesh = false;
        }
      }).catch(() => { /* keep previous */ });
    }
  };

  /**
   * First-run wizard done. Save what it collected through the same path as
   * Settings (so the game path is validated and the default model loads), then
   * point at the Assets menu — the one control a new user has to find.
   *
   * The balloon waits for the save because that is when the app is usable;
   * showing it over the loading overlay would be pointing at a busy window.
   */
  const finishSetup = async ({ gamePath, hdPath, xiPath }) => {
    setSetupOpen(false);
    try {
      await saveSettings({
        ...(settingsRef.current || {}),
        gamePath,
        hdPath,
        hdEnabled: !!hdPath,
        xiPath: xiPath || settingsRef.current?.xiPath || '',
      });
    } finally {
      // A folder that vanished between the wizard's last check and the save
      // leaves the app with no path and nothing on screen to fix it.
      if (!settingsRef.current?.gamePath) setSettingsOpen(true);
      else if (localStorage.getItem('tutorialAssets') !== '1') setTutorialOpen(true);
    }
  };

  const dismissTutorial = () => {
    setTutorialOpen(false);
    try { localStorage.setItem('tutorialAssets', '1'); } catch { /* quota */ }
  };

  /**
   * The pose the viewport is actually showing, as the world transform of every joint —
   * what `xi gear pose --pose-file` bakes.
   *
   * A clip name and a frame number cannot describe what is on screen. A weapon-skill
   * schedule lays several clips on a timeline, blends each back out to an underlaid base
   * idle, merges the waist pack, and re-parents the weapon grips onto the hands; the
   * result is a composition, not a clip, and `currentAnim` is empty for the whole of it.
   * Handing over the joints the renderer has already evaluated skips all of that, so the
   * export matches whatever is playing — schedule, battle stance or plain clip.
   *
   * `frame` picks which frame to capture (default: the one on screen); `all` walks the
   * whole clip. The viewport is put back on its own frame either way.
   */
  const capturePose = useCallback((opts = {}) => {
    const r = rendererRef.current;
    const pose = r?.pose;
    if (!pose?.rot?.length) return null;
    const clip = r.currentAnimation ?? null;
    const n = pose.rot.length;
    const grab = () => {
      const flat = new Array(n * 7);
      for (let i = 0; i < n; i++) {
        const q = pose.rot[i] ?? [0, 0, 0, 1];
        const t = pose.trans[i] ?? [0, 0, 0];
        const o = i * 7;
        flat[o] = q[0]; flat[o + 1] = q[1]; flat[o + 2] = q[2]; flat[o + 3] = q[3];
        flat[o + 4] = t[0]; flat[o + 5] = t[1]; flat[o + 6] = t[2];
      }
      return flat;
    };
    const saved = r.animFrame ?? 0;
    const frames = [];
    try {
      if (opts.all && clip) {
        const len = Math.max(1, Math.round(clip.lengthInFrames ?? 1));
        for (let f = 0; f < len; f++) { pose.evaluate(clip, f); frames.push(grab()); }
      } else {
        if (clip) pose.evaluate(clip, opts.frame ?? saved);
        frames.push(grab());
      }
    } finally {
      // Put the viewport back on the frame the user left it on.
      pose.evaluate(clip, saved);
      r.poseDirty = true;
    }
    return {
      name: currentSchedule || currentAnim || 'pose',
      fps: clip?.fps ?? 30,
      space: 'world',
      frames,
    };
  }, [currentAnim, currentSchedule]);

  const buildExportSpec = () => {
    const t = player.current;
    if (t) {
      const isSfx = t.root && t.path?.toLowerCase().includes('\\se\\');
      const type = isSfx ? 'sfx' : 'music';
      const title = t.name ?? `music${t.num?.padStart(3, '0')}`;
      const details = player.info
        ? `${player.info.formatName} · ${(player.info.sampleRate / 1000).toFixed(1)} kHz`
          + ` · ${player.info.channels === 1 ? 'mono' : 'stereo'}`
          + (player.info.durationSec ? ` · ${Math.floor(player.info.durationSec / 60)}:${String(Math.floor(player.info.durationSec % 60)).padStart(2, '0')}` : '')
        : null;
      return {
        type,
        typeLabel: isSfx ? 'Sound Effect' : 'Music',
        icon: isSfx ? 'graphic_eq' : 'music_note',
        formatIcon: 'audio_file',
        title,
        details,
        outStem: title,
        sourcePath: t.path,
      };
    }
    if (modelRef.current) {
      const info = modelInfo;
      const src = sourcePathRef.current || '';
      const datStem = (src.split(/[\\/]/).pop() || 'model').replace(/\.dat$/i, '');
      const s = settingsRef.current;
      const isZone = modelRef.current.kind === 'zone' || !!info?.zone;
      if (isZone) {
        const z = info?.zone;
        return {
          type: 'zone',
          typeLabel: 'Zone',
          icon: 'map',
          name: info?.name || modelPath || datStem,
          title: info?.name || modelPath || 'zone',
          details: z
            ? `${z.placementCount ?? '—'} placements · ${info.verts ?? 0} verts · ${info.tris ?? 0} tris`
            : (info ? `${info.verts} verts · ${info.tris} tris` : null),
          datStem,
          sourcePath: src,
          xiPath: s?.xiPath || '',
          gamePath: s?.gamePath || '',
          pivotPath: s?.pivotPath || '',
          hdPath: s?.hdPath || '',
          blenderPath: s?.blenderPath || '',
        };
      }
      const meshKeys = new Set((modelRef.current.meshGroups ?? [])
        .filter((g) => g.sourcePath).map((g) => pathKey(g.sourcePath, s)));
      return {
        type: 'model',
        typeLabel: 'Mesh',
        icon: 'deployed_code',
        name: info?.name || modelPath || datStem,
        title: modelPath || 'model',
        details: info ? `${info.joints} joints · ${info.verts} verts · ${info.tris} tris` : null,
        datStem,
        sourcePath: src,
        // Characters and NPCs load several DATs at once (race skeleton, one per
        // gear slot, borrowed anim packs). Same list the Data Struct switches
        // on, so the dialog can export any one of them. `mesh`: holds geometry, so a
        // Mesh export can offer it.
        sources: (dataSourcesRef.current || []).map((d) => ({
          id: d.id, label: d.label, path: d.path, mesh: meshKeys.has(pathKey(d.path, s)),
        })),
        // Present only for a composed character — drives the Full Pose tab.
        pose: poseRef.current,
        race: RACE_TO_XI[modelRef.current.raceId] ?? null,
        // `frames` counts the DAT's stored keyframes, which is what `xi mesh export
        // --frame` indexes. Full Pose scrubs the played timeline instead and reads its
        // length off `playing` below, since it follows the viewport rather than a clip id.
        animations: animsRef.current.map((g) => ({ id: g.id, frames: g.clip.numFrames })),
        // What the viewport is playing right now, so Full Pose opens on the frame the
        // user is looking at rather than a fixed default. `label` is what to call it:
        // a schedule (a weapon skill) has no single clip name, which is exactly why the
        // pose itself is captured rather than a clip id — see capturePose.
        playing: {
          anim: currentAnim || null,
          schedule: currentSchedule || null,
          label: currentSchedule || currentAnim || null,
          frame: Math.max(0, Math.round(rendererRef.current?.animFrame ?? 0)),
          frames: Math.max(1, Math.round(rendererRef.current?.currentAnimation?.lengthInFrames ?? 1)),
        },
        capturePose,
        xiPath: s?.xiPath || '',
        gamePath: s?.gamePath || '',
        pivotPath: s?.pivotPath || '',
        hdPath: s?.hdPath || '',
        blenderPath: s?.blenderPath || '',
      };
    }
    return null;
  };

  /**
   * Export shells out to xi-tools — without it the export dialog is a form with
   * nothing behind it. Send the user to the tab that installs it, with the
   * reason on screen, rather than to a dialog that can only fail.
   */
  const ensureXiTools = async () => {
    const xiPath = (settingsRef.current?.xiPath || '').trim();
    const ok = !!xiPath && await backend.xiAvailable(xiPath).catch(() => false);
    if (ok) return true;
    showSettingsError('xi-tools is not set up. Exporting runs through it — '
      + 'click Install / Update below to fetch it.', 'xitools');
    setSettingsTab('xitools');
    setSettingsOpen(true);
    setStatusText('Export needs xi-tools — install it in Settings › XI Tools.');
    return false;
  };

  const handleMenuAction = (id, label) => {
    switch (id) {
      case 'reload-dat':
        reloadCurrentDat();
        break;
      case 'settings':
        showSettingsError('');
        setSettingsTab('general');
        setSettingsOpen(true);
        break;
      case 'check-updates': {
        setStatusText('Checking for updates…');
        checkForUpdateManual().then((result) => {
          if (result?.upToDate) {
            setUpdate({
              upToDate: true,
              current: result.current,
              latest: result.latest,
            });
            setStatusText(`All up to date (v${result.current || '?'}).`);
            return;
          }
          if (result?.upToDate === false && result.info) {
            setUpdate(result.info);
            setStatusText(`Update available: v${result.info.version}`);
            return;
          }
          setStatusText(result?.message || 'Could not check for updates.');
        });
        break;
      }
      case 'export': {
        // On the Database page, Export means the open table (JSON / CSV).
        if (leftView === 'database') {
          setDbExportTick((n) => n + 1);
          break;
        }
        const spec = buildExportSpec();
        if (!spec) {
          setStatusText('Nothing to export — load a model or play a track first.');
          break;
        }
        // Music and sound effects go through the bundled vgmstream, so they
        // export with no xi-tools at all; meshes and zones do not.
        if (spec.type === 'music' || spec.type === 'sfx') {
          setExportSpec(spec);
          break;
        }
        ensureXiTools().then((ok) => { if (ok) setExportSpec(spec); });
        break;
      }
      case 'batch-export':
        ensureXiTools().then((ok) => { if (ok) setBatchOpen(true); });
        break;
      case 'reset-camera':
        focusOrResetCamera({ refit: true });
        break;
      case 'toggle-wasd': {
        const next = !wasdRef.current;
        setWasd(next);
        // Leaving fly: setMode('orbit') drops the pivot ahead of the camera's nose
        // at the old orbit distance — wherever the flight ended, often behind the
        // actor. Re-centre exactly as F does (hips at the current distance on a
        // character, the fit otherwise), without the zone-selection framing
        // switching WASD straight back on.
        if (!next) focusOrResetCamera({ autoFly: false });
        break;
      }
      case 'toggle-ortho':
        setOrtho(!orthoRef.current);
        break;
      case 'toggle-textures':
        setShowTex((v) => !v);
        break;
      case 'toggle-hd':
      case 'toggle-pivot': {
        const s = settingsRef.current;
        const isPivot = id === 'toggle-pivot';
        if (isPivot ? !s?.pivotPath : !s?.hdPath) break;

        const loaded = modelRef.current;
        const camSnap = rendererRef.current?.camera?.snapshot?.() ?? null;
        if (loaded?.kind === 'zone') persistCurrentZoneCamera();

        // Image viewer keeps no modelRef — recover path from entry / last-image.
        const imagePath = imageEntry?.path
          || (() => {
            try { return JSON.parse(localStorage.getItem(LAST_IMAGE_KEY) || 'null')?.path || ''; }
            catch { return ''; }
          })();

        let rel = '';
        try {
          const last = JSON.parse(localStorage.getItem(LAST_DAT_KEY) || 'null');
          const abs = selectedDat || imagePath || last?.paths?.[last.paths.length - 1]
            || last?.zone?.path || '';
          rel = relFromAbs(abs, s) || '';
          if (!rel && abs) {
            const m = String(abs).replace(/\//g, '\\').match(/(?:^|\\)((?:ROM\d*|sound\d*|maps)\\.+)$/i);
            if (m) rel = m[1];
          }
          if (!rel && imagePath) {
            const m = String(imagePath).replace(/\//g, '\\').match(/(?:^|\\)?((?:ROM\d*|sound\d*|maps)\\.+)$/i);
            if (m) rel = m[1];
            else if (!/^[a-zA-Z]:\\/.test(imagePath)) rel = imagePath;
          }
        } catch { /* ignore */ }

        const next = isPivot
          ? { ...s, pivotEnabled: !s.pivotEnabled }
          : { ...s, hdEnabled: !s.hdEnabled };
        try {
          if (isPivot) localStorage.setItem('pivotEnabled', next.pivotEnabled ? '1' : '0');
          else localStorage.setItem('hdEnabled', next.hdEnabled ? '1' : '0');
        } catch { /* quota */ }
        setSettings(next);
        settingsRef.current = next;
        globalEffectsRef.current = null;
        dataTablesRef.current = null;

        const on = isPivot ? next.pivotEnabled : next.hdEnabled;
        const root = isPivot ? s.pivotPath : s.hdPath;
        if (on && rel && isPivot) {
          const pivotAbs = `${s.pivotPath}\\${normRel(rel)}`;
          const r = normRel(rel);
          backend.fileExists(pivotAbs).then((ok) => {
            setStatusText(ok
              ? `Pivot on — override found for ${r}`
              : `Pivot on — no override for ${r} (falls back)`);
          }).catch(() => setStatusText(`Pivot on — ${s.pivotPath}`));
        } else if (on) {
          setStatusText(isPivot ? `Pivot on — ${root}` : `HD on — ${root}`);
        } else {
          setStatusText(isPivot ? 'Pivot off — HD/game path only' : 'HD off — using game path');
        }

        // Reload whatever is on screen (zone / model / image / data).
        const reloadAsset = async () => {
          try {
            const last = JSON.parse(localStorage.getItem(LAST_DAT_KEY) || 'null');
            if (loaded?.kind === 'zone' && last?.kind === 'zone' && last.zone?.path) {
              await loadZone(last.zone, { keepCamera: true, cameraSnap: camSnap });
              return;
            }
            if (loaded && last?.paths?.length) {
              await loadModel(last.paths, last.name || relativeName(last.paths[last.paths.length - 1]), {
                ...(last.opts ?? {}),
                keepCamera: true,
              });
              return;
            }
            // Image DAT (no modelRef) — force re-read with new candidate order.
            if (imagePath || (browserKind === 'image' && imageEntry)) {
              const img = imageEntry || JSON.parse(localStorage.getItem(LAST_IMAGE_KEY) || 'null');
              if (img?.path) {
                setImageDoc(null); // drop stale pixels immediately
                await loadImage({ name: img.name || relativeName(img.path), path: img.path });
                return;
              }
            }
            // Data Struct inspector buffer
            if (dataBufRef.current && (dataDoc || browserKind === 'data')) {
              const p = dataDoc?.fullPath || selectedDat;
              if (p) await loadDatData(p);
            }
          } catch (e) {
            console.warn(`${isPivot ? 'Pivot' : 'HD'} reload failed`, e);
          }
        };
        reloadAsset();
        break;
      }
      case 'toggle-wireframe':
        setShowWireframe((v) => !v);
        break;
      case 'toggle-skeleton':
        setShowSkeleton((v) => !v);
        break;
      case 'toggle-alpha':
        setShowAlpha((v) => {
          const next = !v;
          if (rendererRef.current) rendererRef.current.showAlpha = next;
          return next;
        });
        break;
      case 'toggle-blend-lequal':
        setBlendLequal((v) => {
          const next = !v;
          try { localStorage.setItem('blendLequal', next ? '1' : '0'); } catch { /* quota */ }
          if (rendererRef.current) rendererRef.current.zoneBlendLequal = next;
          return next;
        });
        break;
      case 'toggle-unlit':
        setShowUnlit((v) => {
          const next = !v;
          if (rendererRef.current) rendererRef.current.unlit = next;
          return next;
        });
        break;
      case 'toggle-shadows':
        setShowShadows((v) => {
          const next = !v;
          try { localStorage.setItem('shadows', next ? '1' : '0'); } catch { /* quota */ }
          if (rendererRef.current) rendererRef.current.showShadows = next;
          return next;
        });
        break;
      case 'camera-sequencer':
        setSequencerOpen((v) => !v);
        break;
      case 'screenshot':
        screenshotPendingRef.current = true;
        setShotFlash((n) => n + 1);
        setStatusText('Saving screenshot…');
        break;
      case 'hide-ui':
        document.body.classList.add('ui-hidden');
        break;
      case 'toggle-explorer':
        setExplorerOpen((v) => !v);
        break;
      case 'toggle-collision':
        setShowCollision((v) => {
          const next = !v;
          if (rendererRef.current) rendererRef.current.showCollision = next;
          return next;
        });
        break;
      case 'toggle-sound-markers':
        toggleSoundMarkers(!showSoundMarkers);
        break;
      // Particle effects on/off — water, spray, clouds, sun/moon, lights. Handy
      // for telling at a glance whether an artefact comes from the effect
      // runtime or from the zone's own geometry.
      case 'toggle-effects':
        setShowEffects((v) => {
          const next = !v;
          if (rendererRef.current) rendererRef.current.showEffects = next;
          return next;
        });
        break;
      case 'toggle-navmesh':
        setShowNavmesh((v) => {
          const next = !v;
          if (rendererRef.current) rendererRef.current.showNavmesh = next;
          return next;
        });
        break;
      case 'toggle-skybox':
        setSkybox(!showSkybox);
        break;
      case 'toggle-axes':
        setShowAxes((v) => {
          const next = !v;
          try { localStorage.setItem('showAxes', next ? '1' : '0'); } catch { /* quota */ }
          return next;
        });
        break;
      case 'toggle-npcs':
        setShowNpcs((v) => {
          const next = !v;
          try { localStorage.setItem('showZoneNpcs', next ? '1' : '0'); } catch { /* quota */ }
          return next;
        });
        break;
      case 'toggle-grid':
        setShowGrid((v) => {
          const next = !v;
          try { localStorage.setItem('showGrid', next ? '1' : '0'); } catch { /* quota */ }
          return next;
        });
        break;
      // DAT Browser and Database are driven from the explorer panel, so make
      // sure it is showing when switching to either.
      case 'assets-files':
        setLeftView('files');
        setExplorerOpen(true);
        break;
      case 'assets-database':
        setLeftView('database');
        setExplorerOpen(true);
        break;
      case 'assets-npcs':
        setLeftView('npc');
        setAnimOpen(true);   // the panel is the view's transport; it comes up every time
        break;
      case 'assets-characters':
        setLeftView('pc');
        setAnimOpen(true);
        break;
      case 'assets-creation':
        setLeftView('creation');
        break;
      case 'assets-music':
        setLeftView('music');
        break;
      case 'assets-sfx':
        setLeftView('sfx');
        break;

      case 'assets-zones':
        setLeftView('zones');
        break;
      case 'assets-images':
        setLeftView('images');
        break;
      case 'assets-effects':
        setLeftView('effects');
        break;
      case 'assets-mixer':
        setLeftView('mixer');
        setExplorerOpen(true);
        setMixerPanel('timeline', true);   // the timeline is the view; it comes up every time
        break;
      case 'open-dat':
        // Sniff the type and open it the way a click in the tree would.
        backend.pickFile(settingsRef.current?.gamePath || null)
          .then((file) => {
            if (!file) return;
            if (leftView === 'files') {
              loadFromTree(file);
              return;
            }
            // Switch view first so cleanup finishes, then open the file.
            pendingBrowserFileRef.current = file;
            setLeftView('files');
            setExplorerOpen(true);
          })
          .catch((err) => setStatusText(`Open DAT failed: ${err.message ?? err}`));
        break;
      case 'help':
        setHelpOpen(true);
        break;
      default:
        setStatusText(`${label} — not implemented yet`);
    }
  };

  /** Frame camera on a zone placement (or all instances of a mesh type). */
  const focusBounds = useCallback((min, max, { autoFly = true } = {}) => {
    const r = rendererRef.current;
    const cam = r?.camera;
    if (!cam || !min || !max) return;
    if (autoFly && !wasdRef.current && settingsRef.current?.autoWasdZones !== false) setWasd(true);
    const canvas = r.canvas;
    const aspect = canvas?.clientWidth > 0 && canvas?.clientHeight > 0
      ? canvas.clientWidth / canvas.clientHeight
      : undefined;
    cam.fit(min, max, aspect ? { aspect } : undefined);
    // fit() already reseats fly mode when active
  }, [setWasd]);

  /**
   * F / Reset Camera: with a zone object selected, frame that selection;
   * otherwise frame the whole model/zone (fixed FOV fit — not the old radius×2.4).
   *
   * `refit` forces the full framing (Shift+F, View > Reset Camera, Assets view
   * switches). Plain F on a character only re-centres — see r.focusJoint().
   * `autoFly: false` keeps the framing in the current camera mode (leaving WASD
   * must not have the zone-selection path turn it back on).
   */
  const focusOrResetCamera = useCallback(({ refit = false, autoFly = true } = {}) => {
    const r = rendererRef.current;
    if (!r) return;
    // A selected actor wins: frame it, whatever else is picked.
    if (actorSelectedIdRef.current != null && modelRef.current?.kind === 'zone') {
      const ra = r.getActor?.(actorSelectedIdRef.current);
      if (ra) {
        const b = r.actorBoundsDisplay(ra);
        const pad = 0.6;
        focusBounds(
          [b.min[0] - pad, b.min[1] - pad, b.min[2] - pad],
          [b.max[0] + pad, b.max[1] + pad, b.max[2] + pad],
          { autoFly },
        );
        return;
      }
    }
    const model = modelRef.current;
    if (model?.kind === 'zone') {
      const key = plcSelectedRef.current || '';
      const placements = model.zonePlacements || [];
      if (key.startsWith('inst:')) {
        const name = key.slice(5);
        const p = placements.find((x) => x.name === name);
        if (p?.bounds) {
          focusBounds(p.bounds.min, p.bounds.max, { autoFly });
          return;
        }
      } else if (key.startsWith('mesh:')) {
        const mesh = key.slice(5);
        let min = [Infinity, Infinity, Infinity];
        let max = [-Infinity, -Infinity, -Infinity];
        let any = false;
        for (const p of placements) {
          if (p.mesh !== mesh || !p.bounds) continue;
          any = true;
          for (let i = 0; i < 3; i++) {
            if (p.bounds.min[i] < min[i]) min[i] = p.bounds.min[i];
            if (p.bounds.max[i] > max[i]) max[i] = p.bounds.max[i];
          }
        }
        if (any) {
          focusBounds(min, max, { autoFly });
          return;
        }
      }
    }
    // Character mode: re-centre on the hips at the distance we are already at.
    // The full fit frames the DAT origin, which is down at the model's feet.
    if (!refit && r.focusJoint?.()) return;
    r.resetCamera();
  }, [focusBounds]);
  const focusOrResetCameraRef = useRef(focusOrResetCamera);
  focusOrResetCameraRef.current = focusOrResetCamera;

  const focusEffectInstance = useCallback((entry) => {
    if (!entry?.pos) return;
    const [x, y, z] = entry.pos;
    const pad = 4;
    focusBounds([x - pad, y - pad, z - pad], [x + pad, y + pad, z + pad]);
    setStatusText(`${entry.name}${entry.id ? `  [${entry.id}]` : ''}`);
  }, [focusBounds]);

  const focusEffectGroup = useCallback((group) => {
    const list = group?.instances;
    if (!list?.length) return;
    let min = [Infinity, Infinity, Infinity];
    let max = [-Infinity, -Infinity, -Infinity];
    let any = false;
    for (const p of list) {
      const pos = p.pos;
      if (!pos) continue;
      any = true;
      for (let i = 0; i < 3; i++) {
        if (pos[i] < min[i]) min[i] = pos[i];
        if (pos[i] > max[i]) max[i] = pos[i];
      }
    }
    if (!any) return;
    const pad = 4;
    focusBounds(
      [min[0] - pad, min[1] - pad, min[2] - pad],
      [max[0] + pad, max[1] + pad, max[2] + pad],
    );
  }, [focusBounds]);

  const refreshSoundGroups = useCallback(() => {
    const sys = rendererRef.current?.particleSystem;
    setSoundGroups(sys?.listSoundGroups?.() ?? []);
    setSfxListTick((n) => n + 1);
  }, []);

  const focusSoundInstance = useCallback((entry) => {
    if (!entry?.pos) return;
    const [x, y, z] = entry.pos;
    const pad = Math.max(6, (entry.far || 0) * 0.05, 4);
    focusBounds([x - pad, y - pad, z - pad], [x + pad, y + pad, z + pad]);
    const se = entry.soundId != null ? `se${String(entry.soundId).padStart(6, '0')}` : '';
    setStatusText(`${entry.name}${se ? `  ${se}` : ''}${entry.active === false ? '  (out of range)' : ''}`);
    plcSelectedRef.current = entry.key || '';
    setPlcSelected(entry.key || '');
  }, [focusBounds]);

  const focusSoundGroup = useCallback((group) => {
    const list = group?.instances;
    if (!list?.length) return;
    let min = [Infinity, Infinity, Infinity];
    let max = [-Infinity, -Infinity, -Infinity];
    let any = false;
    for (const p of list) {
      const pos = p.pos;
      if (!pos) continue;
      any = true;
      for (let i = 0; i < 3; i++) {
        if (pos[i] < min[i]) min[i] = pos[i];
        if (pos[i] > max[i]) max[i] = pos[i];
      }
    }
    if (!any) return;
    const pad = 8;
    focusBounds(
      [min[0] - pad, min[1] - pad, min[2] - pad],
      [max[0] + pad, max[1] + pad, max[2] + pad],
    );
    const se = group.soundId != null ? `se${String(group.soundId).padStart(6, '0')}` : group.name;
    setStatusText(`${se} · ${list.length} source${list.length === 1 ? '' : 's'}`);
    plcSelectedRef.current = `sfxg:${group.soundId ?? group.name}`;
    setPlcSelected(`sfxg:${group.soundId ?? group.name}`);
  }, [focusBounds]);

  const playZoneSfx = useCallback((entry) => {
    const soundId = entry?.soundId;
    if (soundId == null) {
      setStatusText('No sound id on this source');
      return;
    }
    playDataSound({ soundId, offset: entry.key || soundId });
  }, [playDataSound]);

  // Live weather/time for the TOD clock and sequencer (avoid stale closures).
  const todStateRef = useRef({ weather: '', minutes: 12 * 60 });
  todStateRef.current = { weather, minutes: timeMinutes };
  const todUiAtRef = useRef(0);
  const todMusicHourRef = useRef(-1);

  /**
   * Drive EnvironmentManager for weather / time of day.
   *
   * Weather changes: full switchWeather + sky rebuild (cross-fade length is
   * Settings > Weather Transition, 3330 ms by default).
   * Time-only (sequencer TOD play, day clock, slider): lighting every call so
   * the sun eases smoothly; sky dome rebuilds ~every 30 game-seconds so the
   * gradient keeps up without hitching on a GPU buffer rebuild each frame.
   * React state is throttled during rapid ticks so the App tree doesn't re-
   * render at 60 Hz (the readout still updates ~20×/s).
   */
  const applyWeatherTime = useCallback((w, tm) => {
    const minutes = ((Number(tm) % 1440) + 1440) % 1440;
    const prev = todStateRef.current;
    const weatherChanged = w !== prev.weather;
    todStateRef.current = { weather: w, minutes };

    const now = performance.now();
    if (weatherChanged || now - todUiAtRef.current > 50) {
      todUiAtRef.current = now;
      setWeather(w);
      setTimeMinutes(minutes);
    }

    const env = zoneEnvManagerRef.current;
    const renderer = rendererRef.current;
    if (!renderer) return;
    try {
      if (env) {
        if (minutes !== env.getTimeMinutes()) env.setTimeMinutes(minutes);
        if (weatherChanged) {
          env.switchWeather(w);
          renderer.skyWeather = env.getWeather();
          renderer.setSkyDome(env.getSkyDome());
          renderer._skyBuiltAt = env.clock.currentTimeOfDayInSeconds();
          // Live gens changed; catalog is tree-wide so just refresh hide stamps + UI.
          renderer.particleSystem?.rebuildEffectCatalog?.();
          setEffectGroups(renderer.particleSystem?.listEffectGroups?.() ?? []);
          setVfxHiddenTick((n) => n + 1);
          setSoundGroups(renderer.particleSystem?.listSoundGroups?.() ?? []);
          setSfxListTick((n) => n + 1);
        } else {
          // Smooth sun / ambient every tick; sky colours catch up on a short lag.
          renderer.setTerrainLighting(env.getTerrainLighting());
          const tod = env.clock.currentTimeOfDayInSeconds();
          const built = renderer._skyBuiltAt;
          if (built == null || Math.abs(tod - built) > 30 || env.weatherTransition) {
            renderer.setSkyDome(env.getSkyDome());
            renderer._skyBuiltAt = tod;
          }
        }
        // Day/night BGM flips at 06:00 and 18:00 — only re-resolve on boundary.
        const hour = Math.floor(minutes / 60);
        const night = hour < 6 || hour >= 18;
        const musicHour = night ? 0 : 12;
        if (weatherChanged || musicHour !== todMusicHourRef.current) {
          todMusicHourRef.current = musicHour;
          resolveZoneTrack(zoneMusicIdRef.current, night);
        }
        if (weatherChanged) {
          renderer.setTerrainLighting(env.getTerrainLighting());
        }
        return;
      }
      const envs = zoneEnvsRef.current;
      if (!envs) return;
      const resolved = resolveEnvironment(envs, w, minutes);
      renderer.setTerrainLighting(terrainLightingFromEnv(resolved, minutes));
      if (weatherChanged) {
        renderer.setSkyDome(skyDomeFromEnv(resolved));
        renderer.skyWeather = w;
      }
    } catch (e) { console.warn('weather apply failed', e); }
  }, [resolveZoneTrack]);

  /**
   * Run the game clock: one full FFXI day per TOD_DAY_MS of real time.
   * rAF + light time path so the sun eases like the slider, not 10 Hz jumps.
   */
  useEffect(() => {
    if (!todPlaying) return undefined;
    // Seconds of real time for one full in-game day — Settings > Day Length.
    const daySecs = clampDayLength(settingsRef.current?.dayLength);
    const perSec = 1440 / daySecs;
    let last = performance.now();
    let raf = 0;
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const { weather: w, minutes } = todStateRef.current;
      applyWeatherTime(w, (minutes + perSec * dt) % 1440);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [todPlaying, applyWeatherTime, settings?.dayLength]);

  // Weather cross-fade length is read at switch time, so pushing it onto the
  // live manager is all a Settings change needs — no zone reload.
  useEffect(() => {
    zoneEnvManagerRef.current?.setWeatherFadeSeconds(clampWeatherFadeMs(settings?.weatherFadeMs) / 1000);
  }, [settings?.weatherFadeMs]);

  /**
   * Apply `--weather` / `--time` / `--clock` from the launch line. Deferred to
   * here because the weather has to exist in the zone before it can be
   * switched to, and that list only arrives when the zone has finished loading.
   */
  useEffect(() => {
    const pending = pendingLaunchSceneRef.current;
    if (!pending || !zoneEnvManagerRef.current) return;
    pendingLaunchSceneRef.current = null;
    let w = weather;
    if (pending.weather) {
      if (weatherList.includes(pending.weather)) w = pending.weather;
      else console.warn(`launch: this zone has no '${pending.weather}' weather — keeping ${weather || 'its default'}`);
    }
    applyWeatherTime(w, pending.timeMinutes ?? timeMinutes);
    if (pending.clock) setTodPlaying(true);
  }, [weatherList, weather, timeMinutes, applyWeatherTime]);

  // Leaving the Zones view takes its panel — and the stop button — off screen,
  // so don't leave the clock running where it can't be stopped.
  useEffect(() => {
    if (leftView !== 'zones' && browserKind !== 'zone') {
      setTodPlaying(false);
    }
  }, [leftView, browserKind]);

  /** Highlight Objects row only — no camera move (used by Live Selection). */
  const selectPlacementGroup = useCallback((group) => {
    if (!group?.instances?.length) return;
    const key = `mesh:${group.mesh}`;
    plcSelectedRef.current = key;
    setPlcSelected(key);
    setPlcOpen(true);
    setStatusText(`${group.mesh} · ${group.count} instance${group.count === 1 ? '' : 's'}`);
    syncZonePickHighlight();
  }, [syncZonePickHighlight]);

  const selectPlacementInstance = useCallback((p) => {
    if (!p) return;
    const key = `inst:${p.name}`;
    plcSelectedRef.current = key;
    setPlcSelected(key);
    setPlcOpen(true);
    const pos = (p.rawPos || p.pos || []).map((n) => Number(n).toFixed(1)).join(', ');
    setStatusText(`${p.name}  #${p.index}${pos ? `  (${pos})` : ''}`);
    syncZonePickHighlight();
  }, [syncZonePickHighlight]);

  /** Panel click: select, and frame the camera unless Auto Focus is off. */
  const focusPlacementGroup = useCallback((group) => {
    if (!group?.instances?.length) return;
    selectPlacementGroup(group);
    if (settingsRef.current?.autoFocusZoneObject === false) return;
    let min = [Infinity, Infinity, Infinity];
    let max = [-Infinity, -Infinity, -Infinity];
    for (const p of group.instances) {
      const b = p.bounds;
      if (!b) continue;
      for (let i = 0; i < 3; i++) {
        if (b.min[i] < min[i]) min[i] = b.min[i];
        if (b.max[i] > max[i]) max[i] = b.max[i];
      }
    }
    if (Number.isFinite(min[0])) focusBounds(min, max);
  }, [focusBounds, selectPlacementGroup]);

  const focusPlacementInstance = useCallback((p) => {
    if (!p) return;
    selectPlacementInstance(p);
    if (settingsRef.current?.autoFocusZoneObject === false) return;
    if (p.bounds) focusBounds(p.bounds.min, p.bounds.max);
  }, [focusBounds, selectPlacementInstance]);

  // Right-look / camera drag gesture — survives after end so contextmenu can
  // suppress the native menu when release lands on a panel (same fix as xi-zone-editor).
  const camGestureRef = useRef({ active: false, moved: false, btn: -1, pointerId: null });

  const endPointerDrag = useCallback((opts = {}) => {
    const {
      fromCanvasClick = false,
      clientX = 0,
      clientY = 0,
      pointerId = null,
    } = opts;
    const d = drag.current;
    const gest = camGestureRef.current;
    const gizmoDrag = gizmoDragRef.current;

    if (gizmoDrag) {
      if (gizmoDrag.group) {
        endGroupDrag(gizmoDrag);
      } else {
        endPlacementDrag(gizmoDrag.placement, gizmoDrag.startPose);
        const p = gizmoDrag.placement;
        const pos = (p.pos || []).map((n) => Number(n).toFixed(1)).join(', ');
        setStatusText(`${p.name}  #${p.index}${pos ? `  (${pos})` : ''}`);
      }
      gizmoDragRef.current = null;
      drag.current = { btn: -1, x: 0, y: 0, sx: 0, sy: 0, moved: false, gizmo: false };
      gest.active = false;
      gest.moved = false;
      gest.btn = -1;
      gest.pointerId = null;
      const canvas = canvasRef.current;
      if (canvas && pointerId != null) {
        try { canvas.releasePointerCapture(pointerId); } catch { /* */ }
      }
      if (canvas) {
        canvas.style.cursor = liveSelectionRef.current ? 'crosshair' : '';
      }
      syncZonePickHighlight();
      return;
    }

    if (actorGizmoDragRef.current) {
      actorGizmoDragRef.current = null;
      rendererRef.current?.setActorGizmoActive?.(null);
    }

    // No active camera/gizmo drag — nothing to tear down.
    if (!(d?.btn >= 0) && !gest.active) return;

    const wasClick = fromCanvasClick
      && d?.btn === 0 && !d.moved && !d.gizmo
      && Math.hypot(clientX - (d.sx ?? clientX), clientY - (d.sy ?? clientY)) <= 5;

    drag.current = { btn: -1, x: 0, y: 0, sx: 0, sy: 0, moved: false, gizmo: false };
    // Keep gest.moved until contextmenu so a look-drag can still swallow the menu.
    gest.active = false;
    gest.btn = -1;
    gest.pointerId = null;

    const canvas = canvasRef.current;
    if (canvas && pointerId != null) {
      try { canvas.releasePointerCapture(pointerId); } catch { /* already released */ }
    }

    // Actors › Add Actor / Move: a click on the terrain places the actor.
    if (fromCanvasClick && wasClick && actorPlacingRef.current && modelRef.current?.kind === 'zone') {
      const ground = pickZoneGroundAt(rendererRef.current, modelRef.current, clientX, clientY);
      if (ground) placeActorAt(ground.point);
      else setStatusText('No ground under the cursor — click on the zone terrain.');
      return;
    }

    // Camera Sequencer lock target: clicking the sphere selects it and puts the
    // transform gizmo on it. It is placed from the sequencer, where the Scenes
    // panel's actor pick is usually off, so it does not wait for that arming.
    if (fromCanvasClick && wasClick && modelRef.current?.kind === 'zone'
      && !(actorPickRef.current && scenesPanelOpenRef.current)) {
      const r0 = rendererRef.current;
      const hit = pickActorAt(r0, clientX, clientY);
      if (hit?.actor?.lockTarget) {
        selectActor(hit.actor.id);
        setStatusText('Lock actor selected — drag an axis to move it · 1 move · 2 rotate · 3 scale');
        return;
      }
      // Clicking off it drops the gizmo rather than leaving it on the zone.
      const sel = actorSelectedIdRef.current;
      if (sel != null && r0?.getActor?.(sel)?.lockTarget) selectActor(null);
    }

    // Actors live selection: pick the actor under the cursor.
    if (fromCanvasClick && wasClick && actorPickRef.current && scenesPanelOpenRef.current && modelRef.current?.kind === 'zone') {
      const hit = pickActorAt(rendererRef.current, clientX, clientY);
      if (hit) {
        // Select AND open its editor, like the row's edit button.
        selectActor(hit.actor.id);
        setActorEditId(hit.actor.id);
        setStatusText(`${zoneActorsRef.current.find((a) => a.id === hit.actor.id)?.name ?? 'Actor'} selected — 1 move · 2 rotate · 3 scale`);
      } else if (actorSelectedIdRef.current != null) {
        selectActor(null);
      }
      return;
    }

    // Live Selection: genuine canvas click only (not window teardown over UI).
    if (!fromCanvasClick || !liveSelectionRef.current || !wasClick) return;
    if (rendererRef.current?.camera?.sequenceLock) return;
    const model = modelRef.current;
    if (model?.kind !== 'zone') return;
    const hit = pickZoneAt(rendererRef.current, model, clientX, clientY);
    if (hit) {
      selectPlacementInstance(hit);
    } else {
      plcSelectedRef.current = '';
      setPlcSelected('');
      setStatusText('No object under cursor');
      syncZonePickHighlight();
    }
  }, [endPlacementDrag, endGroupDrag, selectPlacementInstance, syncZonePickHighlight, placeActorAt, selectActor]);

  // Robust camera-drag teardown (ported from xi-zone-editor): releasing RMB over a
  // panel used to open that UI's context menu and never deliver canvas pointerup,
  // leaving orbit/fly stuck. Window capture + blur + lostcapture always end it;
  // contextmenu is swallowed when the gesture was a look-drag.
  useEffect(() => {
    const releaseOverCanvas = (e) => {
      const canvas = canvasRef.current;
      if (!canvas) return false;
      const r = canvas.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX < r.right
        && e.clientY >= r.top && e.clientY < r.bottom;
    };
    const onWinPointerUp = (e) => {
      if (e.button !== 0 && e.button !== 2 && e.button !== 1) return;
      if (!(drag.current?.btn >= 0) && !gizmoDragRef.current && !camGestureRef.current.active) return;
      // Capture-phase so we win even when release is over a panel. Live-pick only
      // if the cursor is still over the viewport (not a UI chrome release).
      endPointerDrag({
        fromCanvasClick: e.button === 0 && releaseOverCanvas(e),
        clientX: e.clientX,
        clientY: e.clientY,
        pointerId: e.pointerId,
      });
    };
    const onWinBlur = () => endPointerDrag();
    const onLostCapture = () => endPointerDrag();
    const onWinContextMenu = (e) => {
      const g = camGestureRef.current;
      const dragging = drag.current?.btn >= 0 || g.active || !!gizmoDragRef.current;
      if (g.moved || dragging) {
        e.preventDefault();
        e.stopPropagation();
      }
      g.moved = false;
      g.active = false;
      endPointerDrag({ pointerId: g.pointerId });
    };
    window.addEventListener('pointerup', onWinPointerUp, true);
    window.addEventListener('pointercancel', onWinPointerUp, true);
    window.addEventListener('blur', onWinBlur);
    window.addEventListener('contextmenu', onWinContextMenu, true);
    const canvas = canvasRef.current;
    canvas?.addEventListener('lostpointercapture', onLostCapture);
    return () => {
      window.removeEventListener('pointerup', onWinPointerUp, true);
      window.removeEventListener('pointercancel', onWinPointerUp, true);
      window.removeEventListener('blur', onWinBlur);
      window.removeEventListener('contextmenu', onWinContextMenu, true);
      canvas?.removeEventListener('lostpointercapture', onLostCapture);
    };
  }, [endPointerDrag]);

  const onPointerDown = (e) => {
    // Ctrl/Cmd + left-drag pans (same as RMB) — lock at press so releasing the
    // key mid-gesture doesn't snap back to orbit.
    const panMod = e.button === 0 && (e.ctrlKey || e.metaKey);
    drag.current = {
      btn: e.button, x: e.clientX, y: e.clientY,
      sx: e.clientX, sy: e.clientY, moved: false, gizmo: false, pan: panMod,
    };
    camGestureRef.current = {
      active: true,
      moved: false,
      btn: e.button,
      pointerId: e.pointerId,
    };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* */ }
    if (panMod) e.preventDefault();

    // Prefer grabbing the XYZ gizmo over camera orbit / live pick.
    if (e.button !== 0) return;
    if (panMod) return; // Ctrl+LMB is pan, not gizmo / pick
    if (rendererRef.current?.camera?.sequenceLock) return;
    if (modelRef.current?.kind !== 'zone') return;

    // Selected actor's gizmo (move / rotate / scale) takes the press first.
    {
      const r = rendererRef.current;
      const agz = r?.getActorGizmo?.();
      const axis = agz ? pickActorGizmoAxis(r, agz, e.clientX, e.clientY) : null;
      if (axis) {
        actorGizmoDragRef.current = {
          id: agz.actorId, axis, mode: agz.mode, lastX: e.clientX, lastY: e.clientY,
        };
        actorGizmoHoverRef.current = axis;
        r.setActorGizmoActive(axis);
        drag.current.gizmo = true;
        drag.current.moved = true;
        camGestureRef.current.moved = true;
        e.preventDefault();
        return;
      }
    }

    const r = rendererRef.current;
    const gz = r?.getZoneGizmo?.();
    if (!gz?.pos) return;

    const axis = pickGizmoAxis(r, gz, e.clientX, e.clientY);
    if (!axis) return;

    // Resolve the selection. A `mesh:` group drags every instance together;
    // an `inst:` selection drags the one object.
    const key = plcSelectedRef.current;
    const list = modelRef.current.zonePlacements ?? [];

    if (key.startsWith('mesh:')) {
      const mesh = key.slice(5);
      const placements = list.filter((p) => p.mesh === mesh && !p.kind && !p.userHidden);
      if (!placements.length) return;
      const gb = combinedBounds(placements);
      const center = gb
        ? [
          (gb.min[0] + gb.max[0]) * 0.5,
          (gb.min[1] + gb.max[1]) * 0.5,
          (gb.min[2] + gb.max[2]) * 0.5,
        ]
        : (placementGizmoPos(placements[0]) || [0, 0, 0]);
      placements.forEach(rememberOriginalPose);
      gizmoDragRef.current = {
        axis,
        group: true,
        mesh,
        placements,
        startPoses: placements.map(clonePlacementPose),
        center,
        offset: [0, 0, 0],
        lastX: e.clientX,
        lastY: e.clientY,
      };
      gizmoHoverRef.current = axis;
      r.setGizmoHoverAxis?.(axis);
      drag.current.gizmo = true;
      drag.current.moved = true;
      camGestureRef.current.moved = true;
      setStatusText(`Move ${mesh} · ${placements.length} object${placements.length === 1 ? '' : 's'} · ${axis.toUpperCase()}-axis`);
      e.preventDefault();
      return;
    }

    let placement = null;
    if (key.startsWith('inst:')) {
      placement = list.find((p) => p.name === key.slice(5)) ?? null;
    }
    if (!placement) return;

    gizmoDragRef.current = {
      axis,
      placement,
      lastX: e.clientX,
      lastY: e.clientY,
      startPose: clonePlacementPose(placement),
    };
    gizmoHoverRef.current = axis;
    r.setGizmoHoverAxis?.(axis);
    drag.current.gizmo = true;
    drag.current.moved = true; // don't treat as object pick / orbit on release
    camGestureRef.current.moved = true;
    beginPlacementDrag(placement);
    setStatusText(`Move ${placement.name} · ${axis.toUpperCase()}-axis`);
    e.preventDefault();
  };
  const onPointerUp = (e) => {
    // Window capture-phase handler usually ends the drag first; this is a
    // fallback if that listener isn't mounted yet. Idempotent once cleared.
    endPointerDrag({
      fromCanvasClick: e.button === 0,
      clientX: e.clientX,
      clientY: e.clientY,
      pointerId: e.pointerId,
    });
  };
  const onPointerMove = (e) => {
    // Gizmo axis drag — screen-projected so mouse direction matches the arrow
    // (FFXI display X is mirrored; ray-t deltas felt inverted left/right).
    const agd = actorGizmoDragRef.current;
    if (agd) {
      const r = rendererRef.current;
      const gz = r?.getActorGizmo?.();
      const ra = r?.getActor?.(agd.id);
      if (!gz || !ra) { actorGizmoDragRef.current = null; return; }
      const { lastX, lastY } = agd;
      agd.lastX = e.clientX;
      agd.lastY = e.clientY;
      if (agd.mode === 'rotate') {
        const da = ringDragAngle(r, gz, agd.axis, lastX, lastY, e.clientX, e.clientY);
        if (da) {
          r.rotateActorWorld(agd.id, agd.axis.slice(1), da);
          updateActor(agd.id, { rot: Array.from(ra.rot) });
        }
      } else if (agd.mode === 'scale') {
        const d = axisDragDelta(r, gz, 'y', lastX, lastY, e.clientX, e.clientY);
        if (d && d.dy) {
          const next = Math.min(20, Math.max(0.05, (ra.scale ?? 1) * (1 + d.dy / Math.max(gz.size, 1e-3))));
          r.setActorTransform(agd.id, null, null, next);
          updateActor(agd.id, { scale: next });
        }
      } else {
        const d = axisDragDelta(r, gz, agd.axis, lastX, lastY, e.clientX, e.clientY);
        if (d && (Math.abs(d.dx) + Math.abs(d.dy) + Math.abs(d.dz)) > 1e-8) {
          const pos = [ra.pos[0] + d.dx, ra.pos[1] + d.dy, ra.pos[2] + d.dz];
          r.setActorTransform(agd.id, pos, null);
          updateActor(agd.id, { pos });
        }
      }
      e.preventDefault();
      return;
    }

    const gd = gizmoDragRef.current;
    if (gd) {
      const r = rendererRef.current;
      if (gd.group) {
        // Track a running offset only; the box + gizmo preview the move and the
        // meshes are shifted for real on release (see endGroupDrag).
        const gz = r?.getZoneGizmo?.() || {
          pos: [gd.center[0] + gd.offset[0], gd.center[1] + gd.offset[1], gd.center[2] + gd.offset[2]],
        };
        const delta = axisDragDelta(r, gz, gd.axis, gd.lastX, gd.lastY, e.clientX, e.clientY);
        gd.lastX = e.clientX;
        gd.lastY = e.clientY;
        if (!delta) return;
        if (Math.abs(delta.dx) + Math.abs(delta.dy) + Math.abs(delta.dz) < 1e-8) return;
        gd.offset = [gd.offset[0] + delta.dx, gd.offset[1] + delta.dy, gd.offset[2] + delta.dz];
        syncZonePickHighlight();
        e.preventDefault();
        return;
      }
      const gz = r?.getZoneGizmo?.() || { pos: gd.placement.pos };
      const delta = axisDragDelta(r, gz, gd.axis, gd.lastX, gd.lastY, e.clientX, e.clientY);
      gd.lastX = e.clientX;
      gd.lastY = e.clientY;
      if (!delta) return;
      if (Math.abs(delta.dx) + Math.abs(delta.dy) + Math.abs(delta.dz) < 1e-8) return;
      translatePlacementDisplay(gd.placement, delta.dx, delta.dy, delta.dz);
      updatePlacementDragProxy(gd.placement);
      e.preventDefault();
      return;
    }

    const dragging = drag.current.btn >= 0;
    if (dragging) {
      if (rendererRef.current?.camera.sequenceLock) return;
      // Never orbit if this press started on the gizmo.
      if (drag.current.gizmo) return;
      const dx = e.clientX - drag.current.x;
      const dy = e.clientY - drag.current.y;
      drag.current.x = e.clientX;
      drag.current.y = e.clientY;
      if (!drag.current.moved
        && Math.hypot(e.clientX - drag.current.sx, e.clientY - drag.current.sy) > 5) {
        drag.current.moved = true;
        camGestureRef.current.moved = true;
      }
      // Also mark moved while RMB is held even if events arrive via window.
      if ((e.buttons & 2) && (Math.abs(dx) > 0 || Math.abs(dy) > 0)) {
        camGestureRef.current.moved = true;
      }
      const cam = rendererRef.current.camera;
      // Pan: RMB / MMB, or Ctrl/Cmd + LMB (set at pointerdown).
      const doPan = drag.current.pan
        || drag.current.btn === 1
        || drag.current.btn === 2
        || (drag.current.btn === 0 && (e.ctrlKey || e.metaKey));
      if (wasdRef.current) {
        if (doPan && drag.current.btn === 0) cam.pan(dx, dy);
        else if (drag.current.btn === 0 || drag.current.btn === 2) cam.flyLook(dx, dy);
        else cam.pan(dx, dy);
      } else if (doPan) {
        cam.pan(dx, dy);
      } else if (drag.current.btn === 0) {
        // Orbit around the model pivot so a pan is preserved (the character —
        // or, in a zone, the Camera Sequencer's lock target — stays put on
        // screen). A zone with no lock target keeps free tumble about look-at.
        const pivot = rendererRef.current.getOrbitPivot?.() ?? null;
        cam.orbit(dx, dy, pivot);
      } else {
        cam.pan(dx, dy);
      }
      return;
    }

    // Hover: gizmo axis highlight + cursor, then live object pick.
    if (rendererRef.current?.camera?.sequenceLock) return;
    const model = modelRef.current;
    if (model?.kind === 'zone') {
      const r0 = rendererRef.current;
      const agz = r0?.getActorGizmo?.();
      if (agz) {
        const axis = pickActorGizmoAxis(r0, agz, e.clientX, e.clientY);
        if (axis !== actorGizmoHoverRef.current) {
          actorGizmoHoverRef.current = axis;
          r0.setActorGizmoHover(axis);
        }
        const canvas = canvasRef.current;
        if (canvas) {
          canvas.style.cursor = axis
            ? (axis.startsWith('r') ? 'grab' : axis === 'u' || axis === 'y' ? 'ns-resize' : 'ew-resize')
            : ((actorPickRef.current && scenesPanelOpenRef.current) || liveSelectionRef.current ? 'crosshair' : '');
        }
        if (axis) return;
      }
    }
    // Lock target: a pointer cursor over the sphere so the click is
    // discoverable, whether or not the Scenes panel is open to select actors.
    // Nothing below resets the cursor when no branch matches, so put it back
    // on the way out.
    if (model?.kind === 'zone' && !actorPlacingRef.current) {
      const r0 = rendererRef.current;
      const hit = r0 ? pickActorAt(r0, e.clientX, e.clientY) : null;
      const onLock = !!hit?.actor?.lockTarget;
      if (onLock !== lockHoverRef.current) {
        lockHoverRef.current = onLock;
        const canvas = canvasRef.current;
        if (canvas) canvas.style.cursor = onLock ? 'pointer' : (liveSelectionRef.current ? 'crosshair' : '');
      }
      if (onLock) return;
    } else if (lockHoverRef.current) {
      lockHoverRef.current = false;
    }
    // Actors live selection: highlight the actor under the cursor.
    if (model?.kind === 'zone' && actorPickRef.current && scenesPanelOpenRef.current && !actorPlacingRef.current) {
      const r0 = rendererRef.current;
      const hit = pickActorAt(r0, e.clientX, e.clientY);
      const id = hit ? hit.actor.id : null;
      if (id !== actorHoverIdRef.current) {
        actorHoverIdRef.current = id;
        r0?.setActorHover?.(id);
      }
      const canvas = canvasRef.current;
      if (canvas) canvas.style.cursor = id != null ? 'pointer' : 'crosshair';
      if (id != null) return;
    } else if (actorHoverIdRef.current != null) {
      actorHoverIdRef.current = null;
      rendererRef.current?.setActorHover?.(null);
    }
    if (model?.kind === 'zone') {
      const r = rendererRef.current;
      const gz = r?.getZoneGizmo?.();
      if (gz) {
        const axis = pickGizmoAxis(r, gz, e.clientX, e.clientY);
        const prevAxis = gizmoHoverRef.current;
        if (axis !== prevAxis) {
          gizmoHoverRef.current = axis;
          r.setGizmoHoverAxis?.(axis);
        }
        const canvas = canvasRef.current;
        if (canvas) {
          canvas.style.cursor = axis
            ? (axis === 'y' ? 'ns-resize' : 'ew-resize')
            : (liveSelectionRef.current ? 'crosshair' : '');
        }
        if (axis) return; // don't thrash object hover while aiming at gizmo
      } else if (gizmoHoverRef.current) {
        gizmoHoverRef.current = null;
      }
    }

    if (!liveSelectionRef.current) return;
    if (model?.kind !== 'zone') return;
    const hit = pickZoneAt(rendererRef.current, model, e.clientX, e.clientY);
    const prev = plcHoverRef.current;
    if ((hit?.name ?? null) === (prev?.name ?? null)) return;
    plcHoverRef.current = hit;
    syncZonePickHighlight();
  };

  // Keep selected wireframe in sync when panel selection changes without pick.
  useEffect(() => {
    plcSelectedRef.current = plcSelected;
    syncZonePickHighlight();
  }, [plcSelected, syncZonePickHighlight]);

  // Clear hover when leaving zone view or turning live selection off; keep gizmo if still selected.
  useEffect(() => {
    if (leftView !== 'zones' && browserKind !== 'zone') {
      plcHoverRef.current = null;
      rendererRef.current?.setZonePickHighlight?.(null);
      return;
    }
    if (!liveSelection) plcHoverRef.current = null;
    syncZonePickHighlight();
  }, [liveSelection, leftView, browserKind, syncZonePickHighlight]);

  // --- render --------------------------------------------------------------

  // The viewport, hoisted so the minimal tree below mounts the same element
  // (and therefore the same GL context) as the full one.
  const viewport = (
    <canvas
      id="canvas"
      ref={canvasRef}
      className={(actorPlacing || (actorPick && scenesPanelOpen) || (liveSelection && (leftView === 'zones' || browserKind === 'zone'))) ? 'live-pick' : undefined}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerMove={onPointerMove}
      onPointerLeave={() => {
        lockHoverRef.current = false;
        if (actorGizmoHoverRef.current) {
          actorGizmoHoverRef.current = null;
          rendererRef.current?.setActorGizmoHover?.(null);
        }
        if (actorHoverIdRef.current != null) {
          actorHoverIdRef.current = null;
          rendererRef.current?.setActorHover?.(null);
        }
        if (gizmoHoverRef.current) {
          gizmoHoverRef.current = null;
          rendererRef.current?.setGizmoHoverAxis?.(null);
        }
        if (plcHoverRef.current) {
          plcHoverRef.current = null;
          syncZonePickHighlight();
        }
        if (canvasRef.current) {
          canvasRef.current.style.cursor = liveSelectionRef.current ? 'crosshair' : '';
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
    />
  );

  const zonePanel = (
    <WeatherPanel
      weathers={weatherList}
      weather={weather}
      timeMinutes={timeMinutes}
      onChange={applyWeatherTime}
      todPlaying={todPlaying}
      onToggleTod={setTodPlaying}
      skyboxOn={showSkybox}
      onToggleSkybox={setSkybox}
      hasSkybox={hasSkybox}
      heading={minimal ? (modelInfo?.name || 'Zone') : 'Zone'}
      objectsOpen={!minimal && !!objectGroups && plcOpen}
      onClose={() => setWeatherOpen(false)}
      brightness={zoneBrightness}
      onBrightness={setZoneBrightness}
      fogOn={fogOn}
      onFogOn={setFogOn}
      fogScale={fogScale}
      onFogScale={setFogScale}
      sfxOn={sfxOn}
      onToggleSfx={toggleSfx}
      zoneTrack={zoneTrack}
      zoneTrackPlaying={
        !!zoneTrack && player.playing
        && player.current?.file === zoneTrack.file && player.current?.root === zoneTrack.root
      }
      onToggleZoneMusic={toggleZoneMusic}
    />
  );

  // Zone preview (`--zone … --minimal`): the viewport and the Zone panel, and
  // nothing else. Settings still mount — a preview launched before the game
  // path was ever set needs somewhere to set it.
  if (minimal) {
    return (
      <>
        {viewport}
        {modelInfo?.zone && zonePanel}
        {launchError && (
          <div id="launchError" className="panel" role="alert">
            <span className="icon">error</span>
            <span>{launchError}</span>
          </div>
        )}
        <SettingsModal
          open={settingsOpen}
          initial={{
            ...(settings ?? { gamePath: '', hdPath: '', hdEnabled: false, pivotPath: '', pivotEnabled: false, navmeshPath: '', bgColor: DEFAULT_BG, autoPlay: false, autoWasdZones: true, autoWeatherZones: true, autoFocusZoneObject: true, closeDatNotesOnSave: false, listsLocalOnly: false, dayLength: DAY_LENGTH_DEFAULT, weatherFadeMs: WEATHER_FADE_MS_DEFAULT, uiScale: 1, reframeOnSelect: false, showXiConsole: true, autoCloseXiConsole: false, xiPath: '' }),
            showGrid,
            showAxes,
          }}
          error={settingsError}
          initialTab={settingsTab}
          onGamePathValid={onGamePathValid}
          onXiReady={onXiReady}
          onSave={saveSettings}
          onClose={() => { setSettingsOpen(false); showSettingsError(''); }}
        />
        <LoadingOverlay
          open={!!loading}
          title={loading?.title}
          detail={loading?.detail}
        />
      </>
    );
  }

  return (
    <>
      {viewport}
      <MenuBar
        onAction={handleMenuAction}
        checks={{
          textures: showTex,
          hd: !!settings?.hdEnabled,
          pivot: !!settings?.pivotEnabled,
          wireframe: showWireframe,
          skeleton: showSkeleton,
          alpha: showAlpha,
          blendLequal,
          unlit: showUnlit,
          shadows: showShadows,
          explorer: explorerOpen,
          wasd,
          ortho,
          collision: showCollision,
          navmesh: showNavmesh,
          soundMarkers: showSoundMarkers,
          skybox: showSkybox,
          effects: showEffects,
          axes: showAxes,
          grid: showGrid,
          npcs: showNpcs,
          noZone: !modelInfo?.zone,
          noCollision: !hasCollision,
          noNavmesh: !hasNavmesh,
          noSkybox: !hasSkybox,
          noHdPath: !settings?.hdPath,
          noPivotPath: !settings?.pivotPath,
        }}
        flySpeed={flySpeed}
        fps={fps}
        fov={fov}
        onFov={setFov}
        renderDistance={renderDistance}
        onRenderDistance={setRenderDistance}
        effectDistanceScale={effectDistanceScale}
        onEffectDistanceScale={setEffectDistanceScale}
        zoneLod={zoneLod}
        onZoneLod={setZoneLod}
        zoneSubAreas={zoneSubAreas}
        onZoneSubAreas={setZoneSubAreasMode}
        sequencerOpen={sequencerOpen}
        bgColor={settings?.bgColor ?? DEFAULT_BG}
        onBgColor={setBg}
        bgImage={bgImage}
        onBgImage={setBgImage}
        onFloor={loadFloor}
        onClearFloor={clearFloor}
        selectedFloor={selectedFloor}
        floorTileScale={floorTileScale}
        onFloorTileScale={changeFloorTileScale}
        floorRadius={floorRadius}
        onFloorRadius={changeFloorRadius}
        floorFadeRadius={floorFadeRadius}
        onFloorFadeRadius={changeFloorFadeRadius}
        flatFloor={flatFloor}
        onFlatFloor={changeFlatFloor}
        flatFloorColor={flatFloorColor}
        onFlatFloorColor={changeFlatFloorColor}
        zoneLoaded={!!modelInfo?.zone}
        shadowsOn={showShadows}
        shadowDistance={shadowDistance}
        onShadowDistance={setShadowDistance}
        renderHeight={renderHeight}
        onRenderHeight={setRenderHeight}
        bufferSize={bufferSize}
        fpsCap={fpsCap}
        onFpsCap={setFpsCap}
        onGraphicsOpenChange={setGraphicsOpen}
        masterVolume={masterVolume}
        onMasterVolume={setMasterVolume}
        effectVolume={effectVolume}
        onEffectVolume={setEffectVolume}
        musicVolume={player.volume}
        onMusicVolume={player.setVolume}
        ambientVolume={sfxVolume}
        onAmbientVolume={setSfxVolume}
      />

      {/* Mounted only while open: unmounting is what releases the camera lock,
          clears the route overlay and un-hides the UI, all in one cleanup. */}
      {sequencerOpen && (
        <CameraSequencer
          onClose={() => setSequencerOpen(false)}
          zIndex={modalZ('camseq', 28)}
          onFocus={() => raiseModal('camseq')}
          rendererRef={rendererRef}
          tickRef={camSeqTick}
          weathers={weatherList}
          weather={weather}
          timeMinutes={timeMinutes}
          onScene={applyWeatherTime}
          onStopClock={() => setTodPlaying(false)}
          restingMode={wasd ? 'fly' : 'orbit'}
          zoneLoaded={!!modelInfo?.zone}
          zone={sceneZoneName == null ? null : { name: sceneZoneName, path: sceneZonePath }}
          lockActorId={camLockActorId}
          lockActorPlacing={!!actorPlacing?.lock}
          onPlaceLockActor={() => {
            if (modelRef.current?.kind !== 'zone') return;
            // Same terrain-click flow as Actors › Add Actor; with a lock actor
            // already down, the click moves it instead.
            setActorEditId(null);
            setActorPlacing({ forId: camLockActorId, lock: true });
          }}
          onCancelLockActor={() => setActorPlacing((cur) => (cur?.lock ? null : cur))}
          onRemoveLockActor={() => { if (camLockActorId != null) removeActor(camLockActorId); }}
          lockTarget={() => (camLockActorId != null
            ? (rendererRef.current?.getActorAimPoint?.(camLockActorId) ?? null)
            : null)}
          actors={zoneActors}
          selectedActorId={actorSelectedId ?? actorEditId}
          actorApi={actorSeqApi}
          addActor={seqActorAdd}
          onAddActorDone={() => setSeqActorAdd(null)}
          onPlayActorOnce={(seqFrame = 0, seqFps = 30) => {
            const r = rendererRef.current;
            // Only when a skinned actor clip is loaded (NPC / PC / creation).
            if (!r?.currentAnimation || !r.pose) return;
            if (r.model?.kind === 'zone') return;
            r.animLoop = false;
            // Enter the clip at the point of the shot the sequence is starting
            // from, not at its own frame 0 — the two run on different frame
            // rates, so the shared quantity is elapsed seconds.
            const secs = (Number(seqFrame) || 0) / (Number(seqFps) || 30);
            const clipFps = r.currentAnimation.fps ?? 30;
            r.seekTo(secs * clipFps * (r.playbackSpeed || 1));
            r.playing = true;
            r.effectPaused = false;
            setPlayingState(true);
            // Fire the paired routine too. It is normally re-triggered from the
            // clip's loop point, and a sequence runs the clip once with looping
            // off — so without this a shot played mesh-only, no VFX, no sound.
            if (pcFxArmed()) {
              r.particleSystem?.stopEffect?.();
              pcFxReplayRef.current();
            }
          }}
          onStopActor={() => {
            const r = rendererRef.current;
            if (!r) return;
            // Put the user's loop preference back; leave the clip parked where it is.
            r.animLoop = pcLoopRef.current;
          }}
        />
      )}

      {explorerOpen && <TreeResizer />}

      {explorerOpen && leftView === 'files' && (
        <FileTree
          rootPath={settings?.gamePath ?? ''}
          roots={[
            settings?.gamePath && { path: settings.gamePath, label: 'FINAL FANTASY XI', tag: 'Base' },
            settings?.hdPath && { path: settings.hdPath, label: 'HD', tag: 'HD' },
            settings?.pivotPath && { path: settings.pivotPath, label: 'PIVOT', tag: 'Pivot' },
          ].filter(Boolean)}
          selectedPath={selectedDat}
          revealTarget={revealTarget}
          onSelectFile={loadFromTree}
          onError={(msg) => setStatusText(msg)}
          pathIndex={filePathIndex}
          typeOf={datTypeOf}
          settings={settings}
        />
      )}
      {explorerOpen && leftView === 'database' && (
        <DatabaseList
          selectedKey={dbTable?.key ?? null}
          onSelectTable={setDbTable}
          lang={dbLang}
          counts={dbCounts}
          onOpenSlots={() => {
            setLeftView('mixer');
            setExplorerOpen(true);
            setMixerPanel('timeline', true);
            openMixerSlots();
          }}
        />
      )}
      {explorerOpen && leftView === 'npc' && (
        <NpcList
          onSelectEntry={loadNpcEntry}
          selectedPath={selectedDat}
          onError={(msg) => setStatusText(msg)}
        />
      )}
      {explorerOpen && leftView === 'pc' && <CharacterList pc={pc} />}
      {explorerOpen && leftView === 'creation' && (
        <CreationList
          cr={cr}
          info={crInfo}
          camera={{
            available: crHasCamera,
            on: crCameraOn,
            onToggle: setCrCameraOn,
            index: crCameraIndex,
            onIndex: setCrCameraIndex,
          }}
        />
      )}
      {explorerOpen && leftView === 'music' && (
        <MusicList
          gamePath={settings?.gamePath ?? ''}
          hdPath={settings?.hdPath ?? ''}
          hdEnabled={!!settings?.hdEnabled}
          player={player}
          onError={(msg) => setStatusText(msg)}
        />
      )}
      {explorerOpen && leftView === 'sfx' && (
        <SfxList
          gamePath={settings?.gamePath ?? ''}
          hdPath={settings?.hdPath ?? ''}
          hdEnabled={!!settings?.hdEnabled}
          player={player}
          onError={(msg) => setStatusText(msg)}
        />
      )}
      {explorerOpen && leftView === 'zones' && (
        <ZoneList
          selectedPath={selectedDat}
          onSelectZone={loadZone}
          onError={(msg) => setStatusText(msg)}
        />
      )}

      {explorerOpen && leftView === 'images' && (
        <ImageList
          selectedPath={imageEntry?.path}
          onSelectImage={loadImage}
          onError={(msg) => setStatusText(msg)}
        />
      )}

      {explorerOpen && leftView === 'effects' && (
        <EffectList onSelect={loadEffect} selectedPath={effectEntry?.path} />
      )}

      {explorerOpen && leftView === 'mixer' && (
        <MixerList
          catalog={mixerCatalog}
          catalogBusy={mixerCatalogBusy}
          onBuildCatalog={buildMixerCatalog}
          actions={pc.actions}
          race={pc.race}
          readDat={async (rel) => backend.readFile(await backend.resolvePrefer(gameCandidates(rel, settingsRef.current)))}
          lane={kindOf(mixerLane)}
          onLane={(kind) => { if (kindOf(mixerLane) !== kind) setMixerLane(kind); }}
          onPick={mixerPick}
          onPreview={mixerPreviewEntry}
          kind={mixKind}
          trackLabel={trackLabel(mixerLane)}
        />
      )}

      {leftView === 'database' && (
        <DatabaseViewer
          table={dbTable}
          settings={settings}
          lang={dbLang}
          onLang={setDbLang}
          fileIdOf={dbFileIdOf}
          onLoaded={(t, lang, n) => setDbCounts((prev) => ({ ...prev, [`${t.key}:${lang}`]: n }))}
          onRevealPath={openDbPathInBrowser}
          onStatus={setStatusText}
          reloadTick={dbReloadTick}
          exportTick={dbExportTick}
        />
      )}

      {/* Structure: owned page (empty browser / table / failed open) or overlay. */}
      {(dataStructOpen || dataOwnsPage) && (
        <>
          {dataDoc?.notice && (
            <div className="file-open-banner" role="status">
              <span className="icon">info</span>
              <span className="file-open-banner-text">{dataDoc.notice}</span>
            </div>
          )}
          <DataViewer
            doc={dataDoc}
            rawBytes={dataBufRef.current}
            sources={dataSources}
            onSelectSource={selectDataSource}
            onOpenTexture={openDataTexture}
            onOpenSkeleton={openDataSkeleton}
            onOpenZoneDef={openDataZoneDef}
            onOpenRoute={openDataRoute}
            onOpenUiMenu={openDataUiMenu}
            onOpenUiElementGroup={openDataUiElementGroup}
            onOpenDataTable={openDataTable}
            onOpenParticle={openDataParticle}
            onOpenZoneMesh={openDataZoneMesh}
            onPlaySound={playDataSound}
            playingSoundKey={playingSoundKey}
            onRevealPath={revealInExplorer}
            onOpenDat={openDatFromTable}
            onRenderFile={dataDoc?.fullPath ? () => {
              const path = dataDoc.fullPath;
              const fromOverlay = dataStructOpen || !dataOwnsPage;
              setDataStructOpen(false);
              // Composed character/NPC/creation already on screen — just dismiss.
              if (fromOverlay && modelRef.current
                && (leftView === 'pc' || leftView === 'npc' || leftView === 'creation')) {
                setDataDoc(null);
                dataBufRef.current = null;
                dataTexturesRef.current = null;
                return;
              }
              // Multi-DAT set (race + gear + …): load the whole set, not one
              // skeleton-only part that would fail alone and wipe the dropdown.
              const sources = dataSourcesRef.current;
              if (sources.length > 1) {
                setDataDoc(null);
                dataBufRef.current = null;
                dataTexturesRef.current = null;
                const keep = sources.slice();
                loadModel(keep.map((s) => s.path), modelInfo?.name || 'Model').then((r) => {
                  if (r?.ok !== false) setDataSources(keep);
                });
                return;
              }
              if (fromOverlay) {
                setDataDoc(null);
                dataBufRef.current = null;
                dataTexturesRef.current = null;
              }
              loadFromTree(path, {
                fromOverlay,
                keepSources: true,
                raceHint: gearRaceHintRef.current,
              });
            } : undefined}
          />
        </>
      )}

      {!dataStructOpen && (leftView === 'images' || (leftView === 'files' && browserKind === 'image'))
        && imageDoc && (
        <>
          <ImageViewer
            doc={imageDoc}
            set={imageSet}
            sprites={imageDoc.sprites || []}
            highlightSprite={imageSprite}
          />
          <ImageSetPanel
            file={imageEntry}
            sets={imageDoc.kind === 'sets' ? imageDoc.sets : []}
            selected={imageSet}
            onSelect={(s) => { setImageSet(s); setImageSprite(null); }}
            titlePack={!!imageDoc.titlePack}
            spriteCount={imageDoc.sprites?.length || 0}
          />
          {(imageDoc.sprites?.length > 0) && (
            <ImageSpritePanel
              sprites={imageDoc.sprites}
              selectedSet={imageSet}
              selectedSprite={imageSprite}
              onSelect={setImageSprite}
            />
          )}
        </>
      )}

      {/* Stays visible while zone music plays — the play button lives in here,
          so taking the panel over would pull the controls out from under it. */}
      {!dataStructOpen && weatherOpen && (leftView === 'zones' || browserKind === 'zone') && (
        <Floating id="zone-weather" defaultPos={{ right: 68, top: 12 }}>{zonePanel}</Floating>
      )}

      {!dataStructOpen && scenesPanelOpen && modelInfo?.zone && (
        <Floating id="zone-scenes" defaultPos={{ right: 400, top: 524 }}>
          <ScenesPanel
            scenes={zoneScenes}
            current={currentScene}
            view={sceneView}
            dirty={sceneDirty}
            zoneName={modelInfo.zone.name || modelInfo.name || ''}
            onNewScene={newScene}
            onOpenScene={openScene}
            onCloseScene={closeScene}
            onDeleteScene={removeScene}
            onBack={() => { setSceneView('list'); setActorPlacing(null); }}
            onSave={() => { if (currentScene) saveCurrentScene(currentScene.name, currentScene.id); }}
            onRename={renameCurrentScene}
            actors={zoneActors}
            placing={actorPlacing}
            editingId={actorEditId}
            selectedId={actorSelectedId}
            liveSelection={actorPick}
            onToggleLiveSelection={toggleActorPick}
            onAddActor={() => { setActorEditId(null); setActorPlacing({ forId: null }); }}
            onCancelPlace={() => setActorPlacing(null)}
            onEdit={(id) => { selectActor(id); setActorEditId(id); }}
            onRemove={removeActor}
            onToggleVisible={(id) => {
              const a = zoneActorsRef.current.find((x) => x.id === id);
              if (!a) return;
              rendererRef.current?.setActorVisible(id, !a.visible);
              updateActor(id, { visible: !a.visible });
            }}
            onClose={() => { setScenesPanelOpen(false); setActorPlacing(null); rememberRightPanel('none'); }}
          />
        </Floating>
      )}
      {editingActor && modelInfo?.zone && (
        <ActorEditorModal
          actor={editingActor}
          pc={actorPc}
          zIndex={modalZ('actor', 2150)}
          onFocus={() => raiseModal('actor')}
          onClose={() => setActorEditId(null)}
          currentSet={currentScene}
          sceneDirty={sceneDirty}
          onSaveSet={() => {
            // Title-bar save: write the stage into the open scene; actors
            // that belong to no scene yet (a pasted one, a lock actor placed
            // from the sequencer) become a new scene.
            saveCurrentScene(currentScene?.name ?? nextSceneName(scenes), currentScene?.id ?? null);
          }}
          onAddToSequence={() => addActorToSequence(editingActor.id)}
          onRename={(name) => updateActor(editingActor.id, { name })}
          onKind={(kind) => setActorKind(editingActor.id, kind)}
          onSelectNpc={(entry) => loadActorEntry(editingActor.id, 'npc', entry)}
          onMotion={(id) => setActorMotion(editingActor.id, id)}
          onPlaying={(playing) => {
            rendererRef.current?.setActorPlaying(editingActor.id, playing);
            updateActor(editingActor.id, { playing });
          }}
          onLoop={(loop) => {
            const ra = rendererRef.current?.getActor(editingActor.id);
            if (ra) ra.loop = loop;
            updateActor(editingActor.id, { loop });
          }}
          frameSink={actorAnimTick}
          onSeek={(f) => rendererRef.current?.seekActor(editingActor.id, f)}
          onFx={(on) => setActorFx(editingActor.id, on)}
          onLight={(patch) => updateActorLight(editingActor.id, patch)}
          gizmoMode={actorGizmoMode}
          onGizmoMode={(mode) => {
            actorGizmoModeRef.current = mode;
            setActorGizmoMode(mode);
            selectActor(editingActor.id);
          }}
          onResetTransform={() => {
            const identity = [1, 0, 0, 0, 1, 0, 0, 0, 1];
            rendererRef.current?.setActorTransform(editingActor.id, null, identity, 1);
            updateActor(editingActor.id, { rot: identity, scale: 1 });
          }}
        />
      )}
      {!dataStructOpen && objectGroups && plcOpen
        && (leftView === 'zones' || browserKind === 'zone') && (
        <Floating id="zone-objects" defaultPos={{ right: 400, top: 12 }}>
          <PlacementPanel
            groups={objectGroups}
            selectedKey={plcSelected}
            onSelectGroup={focusPlacementGroup}
            onSelectInstance={focusPlacementInstance}
            onClose={() => { setPlcOpen(false); rememberRightPanel('none'); }}
            showEnv={showSkybox}
            liveSelection={liveSelection}
            onToggleLiveSelection={toggleLiveSelection}
            hasDoors={hasDoors}
            doorsOpen={doorsOpen}
            onToggleDoors={toggleDoors}
            isPlacementMoved={isPlacementMoved}
            isPlacementHidden={(p) => !!p?.userHidden}
            hiddenTick={plcHiddenTick}
            onTogglePlacementVisible={togglePlacementVisible}
            onToggleGroupVisible={togglePlacementGroupVisible}
            effectGroups={effectGroups}
            vfxHiddenTick={vfxHiddenTick}
            onToggleEffectVisible={toggleEffectVisible}
            onToggleEffectGroupVisible={toggleEffectGroupVisible}
            onSelectEffect={focusEffectInstance}
            onSelectEffectGroup={focusEffectGroup}
            soundGroups={soundGroups}
            sfxListTick={sfxListTick}
            onRefreshSoundGroups={refreshSoundGroups}
            onSelectSound={focusSoundInstance}
            onSelectSoundGroup={focusSoundGroup}
            onPlaySound={playZoneSfx}
            playingSoundKey={playingSoundKey}
            onResetPlacement={(p) => {
              rememberOriginalPose(p);
              resetPlacementPose(p);
            }}
          />
        </Floating>
      )}

      {!dataStructOpen && player.current && leftView !== 'zones' && browserKind !== 'zone' && (
        <MusicPlayer player={player} />
      )}

      {/* Only the views that actually put a model on screen get playback
          controls — Images/Music/SFX have their own right-hand panels.
          Creation is ORBIT but not browserKind==='entity', so list it explicitly. */}
      {/* PC/NPC/Creation own the viewport directly (browserKind is cleared on
          view switch). DAT Browser needs browserKind==='entity'. */}
      {!dataStructOpen && !player.current && animOpen
        && (leftView === 'pc' || leftView === 'npc' || leftView === 'creation'
          || (ORBIT_VIEWS.has(leftView) && browserKind === 'entity'))
        && (
        <Floating id="view-anim" defaultPos={{ right: 68, top: 12 }}>
          <AnimationPanel
            pc={leftView === 'pc' ? pc : null}
            anim={leftView === 'creation' ? creationAnim : animControls}
            onClose={() => setAnimOpen(false)}
          />
        </Floating>
      )}

      {/* Effects: the transport and the Actors panel, each a window off the rail. */}
      {!dataStructOpen
        && ((leftView === 'effects') || (leftView === 'files' && browserKind === 'effect'))
        && effectEntry && (
        <>
          {animOpen && (
            <Floating id="effect-anim" defaultPos={{ right: 68, top: 12 }}>
              <AnimationPanel anim={effectAnim} onClose={() => setAnimOpen(false)} />
            </Floating>
          )}
          {actorsOpen && (
            <Floating id="effect-actors" defaultPos={{ right: 68, top: 300 }}>
              <EffectActorsPanel
                tab={effectActorTab}
                onTab={pickEffectActorTab}
                pc={pc}
                selectedPath={selectedDat}
                onSelectNpc={loadEffectNpc}
                onClose={() => setActorsOpenPersist(false)}
              />
            </Floating>
          )}
        </>
      )}

      {!dataStructOpen && leftView !== 'mixer' && viewRail.length > 0 && (
        <RightRail items={viewRail} open={Object.fromEntries(viewRail.map((i) => [i.id, i.open]))}
          onToggle={(id) => { const it = viewRail.find((i) => i.id === id); it?.set(!it.open); }} />
      )}

      {!dataStructOpen && leftView === 'mixer' && (
        <>
          <RightRail items={MIXER_RAIL} open={mixerPanels} onToggle={setMixerPanel} />
          <MixerPanel
            mixerZ={modalZ('mixer', 28)}
            onMixerFocus={() => raiseModal('mixer')}
            onStatus={setStatusText}
            recipe={mixerRecipe}
            onRecipe={mixerEdit}
            onAssignRows={mixerAssignRows}
            extraRows={mixerExtraRows}
            onHoldRows={mixerHoldRows}
            mixDirty={mixerDirty}
            lane={mixerLane}
            laneInfo={mixerLaneInfo[mixerLane]?.info ?? null}
            laneEntry={mixerLaneInfo[mixerLane]?.entry ?? null}
            tracks={mixerTracks}
            onActivateTrack={setMixerLane}
            onAddTrack={mixerAddTrack}
            onRemoveTrack={mixerRemoveTrack}
            transport={effectTransport}
            onPlay={mixerPlay}
            onStop={() => mixerSeek(0)}
            mixLoaded={mixerLoaded}
            onPublish={mixerPublish}
            publishCfg={mixerPublishCfg}
            onPublishCfg={setMixerPublishCfg}
            publishPlan={mixerPublishPlan}
            onCheckPublish={mixerCheckPublish}
            onOpenSlots={openMixerSlots}
            slotsOpen={!!mixerPanels.slots}
            onOpenPublishFolder={mixerOpenPublishFolder}
            serverInfo={mixerServerInfo}
            onOpenLocalServer={openLocalServerSettings}
            onConfirmDbRow={mixerConfirmDbRow}
            manageOpenTick={mixerManageTick}
            onSaveAs={mixerSaveAs}
            onDelete={mixerDelete}
            onRename={mixerRename}
            onDuplicate={mixerDuplicate}
            onImport={mixerImport}
            onExport={mixerExport}
            onSetCategory={mixerSetCategory}
            onShuffle={mixerShuffle}
            ghosts={mixerGhosts}
            stageName={mixerStageName}
            onOpen={mixerOpen}
            onReset={mixerReset}
            onPause={pauseEffect}
            onResume={playEffect}
            onSeek={mixerScrub}
            getPlayhead={mixerPlayhead}
            recipes={mixerRecipes}
            busy={mixerBusy}
            note={mixerNote}
            error={mixerError}
            onDismissError={() => setMixerError(null)}
            onSolo={mixerSolo}
            onLaneSource={mixerLaneSource}
            onSharedSource={mixerSharedSource}
            onPlaySound={mixerPlaySound}
            getSoundPeaks={mixerSoundPeaks}
            speed={effectSpeed}
            onSpeed={setEffectSpeed}
            loop={effectLoop}
            onLoop={setEffectLoop}
            onTake={mixerTake}
            onDropEntry={mixerDrop}
            linkTargets={mixerLinkTargets}
            onCopyKeep={mixerCopyKeep}
            playingSoundKey={playingSoundKey}
            kind={mixKind}
            onKind={(k) => setMixerPublishCfg({ kind: k })}
            baseMotionSpecs={mixerBaseMotionSpecs}
            animBands={settings?.animBands}
            viewerRace={RACE_TO_XI[pc.race] ?? 'HumeMale'}
            panels={mixerPanels}
            onPanel={setMixerPanel}
          />
          <Floating id="mixer-actors" open={!!mixerPanels.actors} defaultPos={{ right: 68, top: 330 }}>
            <EffectActorsPanel
              tab={effectActorTab}
              onTab={pickEffectActorTab}
              pc={pc}
              selectedPath={selectedDat}
              onSelectNpc={loadEffectNpc}
              onClose={() => setMixerPanel('actors', false)}
            />
          </Floating>
          <Floating id="mixer-slots" open={!!mixerPanels.slots} width={560} defaultPos={{ right: 68, top: 90 }}>
            <MixerSlotsPanel
              slots={mixerSlots}
              pivot={mixerSlotsPivot}
              onPivot={(p) => refreshSlots(p)}
              onRefresh={(p) => refreshSlots(p)}
              from={mixerPublishCfg.from}
              animation={mixKind === 'ws' ? mixerPublishCfg.animation : ''}
              onPick={(n) => setMixerPublishCfg({ kind: 'ws', animation: String(n) })}
              onClose={() => setMixerPanel('slots', false)}
            />
          </Floating>
        </>
      )}

      {/* Left floating bar: DAT path + Data Struct toggle */}
      <div id="statusFile" className="panel mono">
        {!player.current && modelPath && selectedDat ? (
            <Tooltip content="Show in Explorer · copies the path">
              <button
                id="statusPath"
                className="status-path-link"
                onClick={() => revealInExplorer(shownPathRef.current || modelPath || selectedDat)}
              >
                {modelPath}
              </button>
            </Tooltip>
        ) : (
          <span id="statusPath">
            {player.current ? relativeName(player.current.path) : (modelPath || '—')}
          </span>
        )}
        {(modelPath || selectedDat || player.current) && (
          <>
            <span className="status-sep">·</span>
            <button
              type="button"
              className={`status-link status-data-struct${dataStructOpen ? ' on' : ''}`}
              onClick={() => { toggleDataStruct(); }}
            >
              {dataStructOpen ? 'Hide Data Struct' : 'Data Struct'}
            </button>
            {(() => {
              const datPath = dataDoc?.fullPath
                || shownPathRef.current
                || selectedDat
                || player.current?.path
                || '';
              if (!datPath) return null;
              const nKey = datFileKey(datPath, settings);
              void datNotesTick;
              const has = !!(nKey && getNote(nKey));
              return (
                <>
                  <span className="status-sep">·</span>
                  <button
                    type="button"
                    className={`status-link status-dat-notes${datNotesOpen ? ' on' : ''}${has ? ' has-note' : ''}`}
                    onClick={() => {
                      loadNotes().then(() => setDatNotesTick((n) => n + 1));
                      setDatNotesOpen((v) => {
                        const next = !v;
                        if (next) raiseModal('datnotes');
                        return next;
                      });
                    }}
                  >
                    {datNotesOpen ? 'Hide Notes' : 'Notes'}
                  </button>
                </>
              );
            })()}
          </>
        )}
      </div>

      {/* Screenshot feedback: a brief flash around the screen edges. Keyed so a
          second shot mid-fade restarts it; removed once the animation ends. */}
      {shotFlash > 0 && (
        <div key={shotFlash} className="shot-flash" aria-hidden="true" onAnimationEnd={() => setShotFlash(0)} />
      )}

      {/* Right floating bar: live status + panel toggles */}
      <div id="status" className="panel mono">
        <span className="hints">
          {player.current ? (
            `${player.playing ? 'playing' : 'paused'}: ${player.current.name ?? `music${player.current.num?.padStart(3, '0')}`}`
          ) : statusText ? (
            <>
              {shotSaved && statusText === `Screenshot saved — ${shotSaved}` ? (
                <span>
                  Screenshot saved —{' '}
                  <Tooltip content="Show in Explorer" placement="top">
                    <button
                      type="button"
                      className="status-link"
                      onClick={() => backend.revealPath(shotSaved).catch((err) => setStatusText(`Could not show in Explorer: ${err?.message ?? err}`))}
                    >
                      {shotSaved}
                    </button>
                  </Tooltip>
                </span>
              ) : (
                <span>{statusText}</span>
              )}
              {objectGroups && (
                <>
                  <span className="status-sep">·</span>
                  <button className="status-link" onClick={() => { setPlcOpen((v) => { rememberRightPanel(v ? 'none' : 'objects'); return !v; }); }}>
                    {plcOpen ? 'Hide objects' : 'Objects'}
                  </button>
                </>
              )}
              {modelInfo?.zone && (
                <>
                  <span className="status-sep">·</span>
                  <button
                    className="status-link"
                    onClick={() => {
                      setScenesPanelOpen((v) => {
                        if (v) setActorPlacing(null);
                        rememberRightPanel(v ? 'none' : 'scenes');
                        return !v;
                      });
                    }}
                  >
                    {scenesPanelOpen ? 'Hide scenes' : 'Scenes'}
                  </button>
                </>
              )}
              {((leftView === 'effects') || (leftView === 'files' && browserKind === 'effect'))
                && effectEntry && (
                <>
                  <span className="status-sep">·</span>
                  <button className="status-link" onClick={() => setActorsOpenPersist((v) => !v)}>
                    {actorsOpen ? 'Hide actors' : 'Actors'}
                  </button>
                </>
              )}
            </>
          ) : modelInfo ? (
            <>
              <span className="status-actor">{modelInfo.name}</span>
              {!modelInfo.zone && (
                <>
                  <span className="status-sep">·</span>
                  <span>
                    {currentSchedule ? `Playing Schedule: ${currentSchedule}`
                      : currentAnim ? `Playing Animation: ${currentAnim}`
                        : 'Bind pose'}
                  </span>
                </>
              )}
              {objectGroups && (
                <>
                  <span className="status-sep">·</span>
                  <button className="status-link" onClick={() => { setPlcOpen((v) => { rememberRightPanel(v ? 'none' : 'objects'); return !v; }); }}>
                    {plcOpen ? 'Hide objects' : 'Objects'}
                  </button>
                </>
              )}
              {modelInfo?.zone && (
                <>
                  <span className="status-sep">·</span>
                  <button
                    className="status-link"
                    onClick={() => {
                      setScenesPanelOpen((v) => {
                        if (v) setActorPlacing(null);
                        rememberRightPanel(v ? 'none' : 'scenes');
                        return !v;
                      });
                    }}
                  >
                    {scenesPanelOpen ? 'Hide scenes' : 'Scenes'}
                  </button>
                </>
              )}
              {((leftView === 'effects') || (leftView === 'files' && browserKind === 'effect'))
                && effectEntry && (
                <>
                  <span className="status-sep">·</span>
                  <button className="status-link" onClick={() => setActorsOpenPersist((v) => !v)}>
                    {actorsOpen ? 'Hide actors' : 'Actors'}
                  </button>
                </>
              )}
            </>
          ) : ''}
          {showShadows && (
            <>
              {(statusText || modelInfo || player.current) && <span className="status-sep">·</span>}
              <Tooltip content={lightGizmoOpen ? 'Hide light control' : 'Show light control'} placement="top">
                <button
                  type="button"
                  className={`status-link status-light-btn${lightGizmoOpen ? ' on' : ''}`}
                  aria-label={lightGizmoOpen ? 'Hide light control' : 'Show light control'}
                  aria-pressed={lightGizmoOpen}
                  onClick={() => {
                    setLightGizmoOpen((v) => {
                      const next = !v;
                      try { localStorage.setItem('lightGizmo', next ? '1' : '0'); } catch { /* quota */ }
                      return next;
                    });
                  }}
                >
                  <span className="icon">light_mode</span>
                </button>
              </Tooltip>
            </>
          )}
        </span>
      </div>

      {skeletonOpen && !player.current && ORBIT_VIEWS.has(leftView)
        && !(leftView === 'files' && browserKind && browserKind !== 'entity') && (
        <Floating id="view-skeleton" width={360} defaultPos={{ right: 68, top: 340 }}>
          <SkeletonPanel
            pose={rendererRef.current?.pose ?? null}
            selectedJoint={selectedJoint}
            onSelectJoint={setSelectedJoint}
            onClose={() => { setSkeletonOpen(false); setSelectedJoint(-1); }}
          />
        </Floating>
      )}

      {showShadows && lightGizmoOpen && (
        <LightGizmo
          dir={customSunDir || (modelInfo?.zone ? sunDirDisplay(timeMinutes) : DEFAULT_LIGHT_DIR)}
          followingTime={!customSunDir && !!modelInfo?.zone}
          brightness={lightGain}
          onBrightness={setLightGain}
          onChange={(d) => setCustomSunDir(d)}
          onReset={() => {
            setCustomSunDir(null);
            setLightGain(1);
          }}
        />
      )}

      {detailsOpen && modelInfo && !player.current
        && (DETAIL_VIEWS.has(leftView) || (leftView === 'files' && (browserKind === 'zone' || browserKind === 'effect')))
        && !(leftView === 'files' && browserKind && !['entity', 'zone', 'effect'].includes(browserKind)) && (
        <Floating id="view-details" defaultPos={{ right: 68, top: 340 }}>
          <DetailsPanel
            info={modelInfo}
            animClip={animsRef.current.find((g) => g.id === currentAnim)?.clip ?? null}
            animId={currentAnim}
            schedule={schedules.find((s) => s.id === currentSchedule) ?? null}
            onClose={() => setDetailsOpen(false)}
            onOpenTexture={openTexture}
            onPlayClip={playClipId}
          />
        </Floating>
      )}

      {texWindows.map((w, i) => (
        <TextureModal
          key={w.id}
          tex={w.tex}
          cascadeOffset={w.cascade}
          initialPos={w.initialPos || null}
          zIndex={modalZ(`tex:${w.id}`, 210 + i)}
          onClose={() => closeTexture(w.id)}
          onFocus={() => focusTexture(w.id)}
        />
      ))}

      {skelWindows.map((w, i) => (
        <SkeletonModal
          key={w.id}
          joints={w.joints}
          title={w.title}
          cascadeOffset={w.cascade}
          zIndex={modalZ(`skel:${w.id}`, 500 + i)}
          onClose={() => closeSkeletonWin(w.id)}
          onFocus={() => focusSkeletonWin(w.id)}
        />
      ))}

      {zdefWindows.map((w, i) => (
        <ZoneDefModal
          key={w.id}
          placements={w.placements}
          loading={!!w.loading}
          error={w.error || ''}
          title={w.title}
          cascadeOffset={w.cascade}
          zIndex={modalZ(`zdef:${w.id}`, 2000 + i)}
          onClose={() => closeZdefWin(w.id)}
          onFocus={() => focusZdefWin(w.id)}
        />
      ))}

      {routeWindows.map((w, i) => (
        <RouteModal
          key={w.id}
          route={w.route}
          title={w.title}
          zIndex={modalZ(`route:${w.id}`, 2100 + i)}
          onClose={() => closeRouteWin(w.id)}
          onFocus={() => focusRouteWin(w.id)}
        />
      ))}

      {dataTableWindows.map((w, i) => (
        <DataTableModal
          key={w.id}
          table={w.table}
          title={w.title}
          initialPos={w.initialPos || null}
          zIndex={modalZ(`dtable:${w.id}`, 2110 + i)}
          onClose={() => setDataTableWindows((prev) => prev.filter((x) => x.id !== w.id))}
          onFocus={() => raiseModal(`dtable:${w.id}`)}
        />
      ))}

      {uiMenuWindows.map((w, i) => (
        <UiMenuModal
          key={w.id}
          menu={w.menu}
          title={w.title}
          datPath={dataDoc?.fullPath || shownPathRef.current || selectedDat || ''}
          xiPath={settings?.xiPath || ''}
          settings={settings}
          zIndex={modalZ(`uimenu:${w.id}`, 2120 + i)}
          onClose={() => closeUiMenuWin(w.id)}
          onFocus={() => focusUiMenuWin(w.id)}
          onSaved={reloadCurrentDat}
          onCliLog={(log) => {
            if (settingsRef.current?.showXiConsole === false) return;
            setCliOutput(log);
          }}
        />
      ))}

      {settings?.showXiConsole !== false && (
        <CliOutputPanel
          log={cliOutput}
          autoClose={!!settings?.autoCloseXiConsole}
          autoCloseMs={10000}
          onClose={() => setCliOutput(null)}
          onCancel={async () => {
            try { await backend.xiRunCancel(); } catch { /* */ }
            setCliOutput((prev) => (prev
              ? { ...prev, title: `${prev.title || 'xi'} · cancelled`, text: `${prev.text || ''}\n# cancelled` }
              : prev));
          }}
        />
      )}

      {datNotesOpen && (() => {
        const datPath = dataDoc?.fullPath
          || shownPathRef.current
          || selectedDat
          || player.current?.path
          || '';
        const nKey = datFileKey(datPath, settings);
        if (!nKey) return null;
        const label = relativeName(datPath) || datPath;
        return (
          <DatNotesModal
            noteKey={nKey}
            label={label}
            zIndex={modalZ('datnotes', 2200)}
            closeOnSave={!!settings?.closeDatNotesOnSave}
            onFocus={() => raiseModal('datnotes')}
            onClose={() => {
              setDatNotesOpen(false);
              setDatNotesTick((n) => n + 1);
            }}
          />
        );
      })()}

      {uiEgWindows.map((w, i) => (
        <UiElementGroupModal
          key={w.id}
          group={w.group}
          title={w.title}
          zIndex={modalZ(`uieg:${w.id}`, 2130 + i)}
          onClose={() => closeUiEgWin(w.id)}
          onFocus={() => focusUiEgWin(w.id)}
        />
      ))}

      {zmeshWindows.map((w, i) => (
        <ZoneMeshPreviewModal
          key={w.id}
          title={w.title}
          mesh={w.mesh}
          textures={w.textures}
          error={w.error || ''}
          loading={!!w.loading}
          cascadeOffset={w.cascade}
          zIndex={modalZ(`zmesh:${w.id}`, 2015 + i)}
          onFocus={() => raiseModal(`zmesh:${w.id}`)}
          onClose={() => setZmeshWindows((prev) => prev.filter((x) => x.id !== w.id))}
        />
      ))}

      {fxPreview && (
        <ParticlePreviewModal
          title={fxPreview.title}
          genId={fxPreview.genId}
          system={fxPreview.system}
          textures={fxPreview.textures}
          error={fxPreview.error || ''}
          loading={!!fxPreview.loading}
          zIndex={modalZ('fx', 2010)}
          onFocus={() => raiseModal('fx')}
          onClose={closeFxPreview}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        initial={{
          ...(settings ?? { gamePath: '', hdPath: '', hdEnabled: false, pivotPath: '', pivotEnabled: false, navmeshPath: '', bgColor: DEFAULT_BG, autoPlay: false, autoWasdZones: true, autoWeatherZones: true, autoFocusZoneObject: true, closeDatNotesOnSave: false, listsLocalOnly: false, dayLength: DAY_LENGTH_DEFAULT, weatherFadeMs: WEATHER_FADE_MS_DEFAULT, uiScale: 1, reframeOnSelect: false, showXiConsole: true, autoCloseXiConsole: false, xiPath: '' }),
          showGrid,
          showAxes,
        }}
        error={settingsError}
        initialTab={settingsTab}
        onGamePathValid={onGamePathValid}
        onXiReady={onXiReady}
        onSave={saveSettings}
        onClose={() => { setSettingsOpen(false); showSettingsError(''); }}
        zIndex={modalZ('settings', 5000)}
        onFocus={() => raiseModal('settings')}
        db={{
          dir: dbManagerDir,
          xiConnected: dbXiConnected,
          updating: dbUpdating,
          refreshTick: dbManagerTick,
          onUpdate: runDatabaseUpdate,
          onImport: importDatabase,
        }}
      />

      <ExportModal
        open={!!exportSpec}
        spec={exportSpec}
        onClose={() => setExportSpec(null)}
        onStatus={(msg) => setStatusText(msg)}
        onCliLog={(log) => {
          if (settingsRef.current?.showXiConsole === false) return;
          setCliOutput(log);
        }}
        onDone={(res) => setExportDone({ ...res, at: Date.now() })}
      />

      <ExportToast
        result={exportDone}
        onClose={() => setExportDone(null)}
        onStatus={(msg) => setStatusText(msg)}
      />

      <ListsToast info={listsUpdated} onClose={() => setListsUpdated(null)} />

      <BatchExportModal
        open={batchOpen}
        settings={settings}
        onClose={() => setBatchOpen(false)}
        onStatus={(msg) => setStatusText(msg)}
        onRunning={(v) => { batchRunningRef.current = v; }}
      />

      <HelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        zIndex={modalZ('about', 5000)}
        onFocus={() => raiseModal('about')}
      />

      <SetupWizard open={setupOpen} onFinish={finishSetup} />

      <TutorialBalloon
        open={tutorialOpen}
        anchor='#menubar [data-menu="Assets"]'
        title="Everything lives in Assets"
        onClose={dismissTutorial}
      >
        Characters, NPCs, Zones, Effects, Images, Music — pick what to browse from the
        Assets menu up here.
      </TutorialBalloon>

      {/* Queued behind the first-run wizard / About panel rather than stacked on one. */}
      <UpdateModal
        open={!!update && !helpOpen && !setupOpen}
        info={update}
        onClose={() => {
          // Only remember skip for a real available update, not "up to date".
          if (update?.version && !update.upToDate) dismissUpdate(update.version);
          setUpdate(null);
        }}
      />

      <LoadingOverlay
        open={!!loading}
        title={loading?.title}
        detail={loading?.detail}
      />
    </>
  );
}
