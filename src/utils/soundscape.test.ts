import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AMBIENT_CATEGORIES,
  AMBIENT_CHANNELS,
  DEFAULT_VISIBLE_AMBIENT_CHANNELS,
  SOUNDSCAPE_PRESETS,
  VISIBLE_AMBIENT_COUNT,
  computePresetVisibleChannels,
  createZeroAmbientVolumes,
  normalizeAmbientVolumes,
  normalizeVisibleAmbientChannels,
} from '../types/desk.ts';

test('ambient catalog has 15 sounds across 3 categories and preserves original 6 IDs', () => {
  assert.equal(AMBIENT_CHANNELS.length, 15);
  assert.equal(AMBIENT_CATEGORIES.length, 3);

  const ids = new Set(AMBIENT_CHANNELS.map((c) => c.id));
  assert.equal(ids.size, 15);

  for (const legacyId of ['rain', 'fireplace', 'cafe', 'wind', 'brown', 'binaural']) {
    assert.ok(ids.has(legacyId as never), `Missing legacy channel ${legacyId}`);
  }

  for (const cat of AMBIENT_CATEGORIES) {
    const count = AMBIENT_CHANNELS.filter((c) => c.category === cat.id).length;
    assert.ok(count >= 4, `Category ${cat.id} should have at least 4 sounds`);
  }
});

test('createZeroAmbientVolumes initializes all 15 channels to 0', () => {
  const zero = createZeroAmbientVolumes();
  assert.equal(Object.keys(zero).length, 15);
  for (const ch of AMBIENT_CHANNELS) {
    assert.equal(zero[ch.id], 0);
  }
});

test('normalizeAmbientVolumes safely merges legacy data and clamps bounds', () => {
  const normalized = normalizeAmbientVolumes({
    rain: 0.42,
    thunder: 1.8,
    waves: -0.5,
    brown: Number.NaN,
    invalidKey: 0.9,
  });
  assert.equal(normalized.rain, 0.42);
  assert.equal(normalized.thunder, 1);
  assert.equal(normalized.waves, 0);
  assert.equal(normalized.brown, 0);
  assert.equal(normalized.library, 0);
  assert.equal('invalidKey' in normalized, false);
});

test('normalizeVisibleAmbientChannels returns exactly 6 unique valid channels', () => {
  assert.equal(DEFAULT_VISIBLE_AMBIENT_CHANNELS.length, VISIBLE_AMBIENT_COUNT);

  const fromEmpty = normalizeVisibleAmbientChannels(undefined);
  assert.deepEqual(fromEmpty, DEFAULT_VISIBLE_AMBIENT_CHANNELS);

  const fromDirty = normalizeVisibleAmbientChannels([
    'waves',
    'waves',
    'nonexistent',
    'vinyl',
    'drone',
  ]);
  assert.equal(fromDirty.length, VISIBLE_AMBIENT_COUNT);
  assert.equal(new Set(fromDirty).size, VISIBLE_AMBIENT_COUNT);
  assert.ok(fromDirty.includes('waves'));
  assert.ok(fromDirty.includes('vinyl'));
  assert.ok(fromDirty.includes('drone'));
});

test('all soundscape presets reference valid channels and bring active sounds into visible 6', () => {
  const validIds = new Set(AMBIENT_CHANNELS.map((c) => c.id));
  assert.ok(SOUNDSCAPE_PRESETS.length >= 4);

  for (const preset of SOUNDSCAPE_PRESETS) {
    const entries = Object.entries(preset.volumes);
    assert.ok(entries.length >= 2 && entries.length <= VISIBLE_AMBIENT_COUNT);
    for (const [id, vol] of entries) {
      assert.ok(validIds.has(id as never), `Preset ${preset.id} has invalid channel ${id}`);
      assert.ok(typeof vol === 'number' && vol >= 0 && vol <= 1);
    }

    const nextVisible = computePresetVisibleChannels(
      preset.volumes,
      DEFAULT_VISIBLE_AMBIENT_CHANNELS,
    );
    assert.equal(nextVisible.length, VISIBLE_AMBIENT_COUNT);
    for (const [id, vol] of entries) {
      if (typeof vol === 'number' && vol > 0.01) {
        assert.ok(
          nextVisible.includes(id as never),
          `Preset ${preset.id} active sound ${id} must be visible`,
        );
      }
    }
  }
});
