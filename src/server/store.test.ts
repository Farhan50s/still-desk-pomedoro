import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createJsonDeskStore, resolveStoreFilePath } from './store.ts';
import { handleMcpJsonRpc } from '../mcp/engine.ts';

test('resolveStoreFilePath confines file path inside base directory', () => {
  const base = path.resolve(os.tmpdir(), 'stilldesk-path-test');
  const resolved = resolveStoreFilePath(base, '../../etc/evil.json');
  assert.equal(resolved, path.join(base, 'evil.json'));
  assert.throws(() => resolveStoreFilePath(base, 'not-json.txt'));
});

test('createJsonDeskStore persists and reloads desk state across store instances', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stilldesk-store-'));
  try {
    const storeA = createJsonDeskStore({ baseDir: tmpDir });
    const initial = storeA.load();
    assert.equal(storeA.exists(), true);

    const updated = handleMcpJsonRpc(
      initial,
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'add_task',
          arguments: { title: 'Persisted MCP Task', category: 'Study', setActive: true },
        },
      },
      Date.now(),
    );
    assert.equal(updated.mutated, true);
    storeA.save(updated.snapshot);

    // Simulate server restart with a fresh store instance reading the same file
    const storeB = createJsonDeskStore({ baseDir: tmpDir });
    const reloaded = storeB.load();
    assert.equal(reloaded.desk.tasks[0]?.title, 'Persisted MCP Task');
    assert.equal(reloaded.desk.activeTaskId, reloaded.desk.tasks[0]?.id);
    assert.equal(reloaded.lastAgentAction?.tool, 'add_task');
    assert.equal(reloaded.revision, updated.snapshot.revision);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('createJsonDeskStore recomputes running timer remaining seconds from endTimestampMs on reload', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stilldesk-timer-store-'));
  try {
    const store = createJsonDeskStore({ baseDir: tmpDir });
    const initial = store.load();
    const futureEnd = Date.now() + 90_000;
    const running = {
      ...initial,
      timer: {
        ...initial.timer,
        isRunning: true,
        totalSeconds: 1500,
        remainingSeconds: 1500,
        endTimestampMs: futureEnd,
      },
    };
    store.save(running);

    const reloaded = store.load();
    assert.equal(reloaded.timer.isRunning, true);
    assert.ok(reloaded.timer.remainingSeconds >= 88 && reloaded.timer.remainingSeconds <= 91);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('createJsonDeskStore recovers gracefully from corrupted JSON', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stilldesk-corrupt-'));
  try {
    const filePath = path.join(tmpDir, 'stilldesk-state.json');
    fs.writeFileSync(filePath, '{corrupted-json', 'utf8');
    const store = createJsonDeskStore({ baseDir: tmpDir });
    const recovered = store.load();
    assert.ok(Array.isArray(recovered.desk.tasks));
    assert.equal(recovered.version, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
