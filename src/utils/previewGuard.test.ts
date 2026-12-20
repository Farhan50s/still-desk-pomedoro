import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createEmptyDeskData, createSeedData } from './seedData';
import {
  READ_ONLY_PREVIEW_NOTICE,
  cloneDeskSnapshot,
  hasDeskProgress,
  shouldPersistLocally,
  shouldSyncToServer,
} from './previewGuard';

describe('previewGuard', () => {
  describe('shouldSyncToServer', () => {
    it('allows syncing only when signed in, hydrated, not suppressed, and NOT in preview mode', () => {
      assert.equal(
        shouldSyncToServer({
          isSignedIn: true,
          isHydrated: true,
          suppressSync: false,
          isPreviewMode: false,
        }),
        true,
      );
    });

    it('strictly blocks server sync during read-only Example Overview', () => {
      assert.equal(
        shouldSyncToServer({
          isSignedIn: true,
          isHydrated: true,
          suppressSync: false,
          isPreviewMode: true,
        }),
        false,
      );
    });

    it('blocks server sync when signed out, unhydrated, or suppressed', () => {
      assert.equal(
        shouldSyncToServer({
          isSignedIn: false,
          isHydrated: true,
          suppressSync: false,
          isPreviewMode: false,
        }),
        false,
      );
      assert.equal(
        shouldSyncToServer({
          isSignedIn: true,
          isHydrated: false,
          suppressSync: false,
          isPreviewMode: false,
        }),
        false,
      );
      assert.equal(
        shouldSyncToServer({
          isSignedIn: true,
          isHydrated: true,
          suppressSync: true,
          isPreviewMode: false,
        }),
        false,
      );
    });
  });

  describe('shouldPersistLocally', () => {
    it('allows localStorage persistence only in real Guest Mode after auth check', () => {
      assert.equal(
        shouldPersistLocally({
          authChecked: true,
          isSignedIn: false,
          isPreviewMode: false,
        }),
        true,
      );
    });

    it('strictly blocks localStorage writes during read-only Example Overview', () => {
      assert.equal(
        shouldPersistLocally({
          authChecked: true,
          isSignedIn: false,
          isPreviewMode: true,
        }),
        false,
      );
    });

    it('blocks localStorage writes before auth check or while signed in', () => {
      assert.equal(
        shouldPersistLocally({
          authChecked: false,
          isSignedIn: false,
          isPreviewMode: false,
        }),
        false,
      );
      assert.equal(
        shouldPersistLocally({
          authChecked: true,
          isSignedIn: true,
          isPreviewMode: false,
        }),
        false,
      );
    });
  });

  describe('cloneDeskSnapshot', () => {
    it('deep clones desk state so mutations never leak back to the saved real snapshot', () => {
      const real = createSeedData();
      const cloned = cloneDeskSnapshot(real);

      assert.notEqual(cloned, real);
      assert.notEqual(cloned.settings, real.settings);
      assert.notEqual(cloned.settings.ambientVolumes, real.settings.ambientVolumes);
      assert.notEqual(cloned.tasks, real.tasks);
      assert.notEqual(cloned.sessions, real.sessions);

      const originalTitle = real.tasks[0]?.title;
      const originalRain = real.settings.ambientVolumes.rain;
      cloned.tasks[0]!.title = 'Mutated preview title';
      cloned.tasks.push({
        ...cloned.tasks[0]!,
        id: 'task-extra-preview',
        title: 'Should not leak',
      });
      cloned.settings.ambientVolumes.rain = 0.99;
      cloned.totalXp = 99999;

      assert.equal(real.tasks[0]?.title, originalTitle);
      assert.equal(real.tasks.some((t) => t.id === 'task-extra-preview'), false);
      assert.equal(real.settings.ambientVolumes.rain, originalRain);
      assert.notEqual(real.totalXp, 99999);
    });
  });

  describe('hasDeskProgress', () => {
    it('returns false for a clean zero-condition Lv. 1 Guest desk', () => {
      const empty = createEmptyDeskData();
      assert.equal(hasDeskProgress(empty), false);
    });

    it('detects real progress from tasks, sessions, notes, scratchpad, or totalXp', () => {
      const withXp = createEmptyDeskData();
      withXp.totalXp = 100;
      assert.equal(hasDeskProgress(withXp), true);

      const withScratch = createEmptyDeskData();
      withScratch.scratchpad.push({
        id: 'scr-1',
        text: 'Draft outline',
        createdAt: new Date().toISOString(),
      });
      assert.equal(hasDeskProgress(withScratch), true);

      const withNote = createEmptyDeskData();
      withNote.notes.push({
        id: 'note-1',
        title: 'Study plan',
        content: '',
        category: 'Study',
        pinned: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      assert.equal(hasDeskProgress(withNote), true);

      const seeded = createSeedData();
      assert.equal(hasDeskProgress(seeded), true);
    });
  });

  it('provides a clear calm read-only preview message', () => {
    assert.match(READ_ONLY_PREVIEW_NOTICE, /read-only/i);
  });
});
