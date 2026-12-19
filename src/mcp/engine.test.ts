import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialSnapshot,
  executeMcpTool,
  handleMcpJsonRpc,
  MCP_TOOLS,
  sanitizeDeskSyncPayload,
} from './engine.ts';

test('MCP initialize returns capabilities and server info', () => {
  const snap = createInitialSnapshot();
  const out = handleMcpJsonRpc(snap, {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {},
  });
  assert.equal(out.response?.jsonrpc, '2.0');
  assert.equal(out.response?.id, 1);
  const res = out.response?.result as { serverInfo: { name: string }; capabilities: { tools: object } };
  assert.equal(res.serverInfo.name, 'stilldesk-mcp');
  assert.ok(res.capabilities.tools);
});

test('MCP notifications return null response', () => {
  const snap = createInitialSnapshot();
  const out = handleMcpJsonRpc(snap, {
    jsonrpc: '2.0',
    method: 'notifications/initialized',
  });
  assert.equal(out.response, null);
});

test('MCP tools/list exposes all 15 Stilldesk tools', () => {
  const snap = createInitialSnapshot();
  const out = handleMcpJsonRpc(snap, {
    jsonrpc: '2.0',
    id: 't1',
    method: 'tools/list',
  });
  const res = out.response?.result as { tools: typeof MCP_TOOLS };
  assert.equal(res.tools.length, 15);
  assert.ok(res.tools.some((t) => t.name === 'control_timer'));
  assert.ok(res.tools.some((t) => t.name === 'trigger_ui_action'));
});

test('control_timer starts, pauses, switches mode, and rejects invalid mode', () => {
  const now = 1_700_000_000_000;
  let snap = createInitialSnapshot();

  const started = executeMcpTool(snap, 'control_timer', { action: 'start' }, now);
  assert.equal(started.mutated, true);
  assert.equal(started.snapshot.timer.isRunning, true);
  assert.equal(started.snapshot.timer.endTimestampMs, now + 1500 * 1000);

  const paused = executeMcpTool(started.snapshot, 'control_timer', { action: 'pause' }, now + 5000);
  assert.equal(paused.snapshot.timer.isRunning, false);
  assert.equal(paused.snapshot.timer.remainingSeconds, 1495);

  const badMode = executeMcpTool(paused.snapshot, 'control_timer', { action: 'set_mode', mode: 'turbo' }, now);
  assert.equal(badMode.result.isError, true);
  assert.equal(badMode.mutated, false);

  // Switching manually from a running Focus timer into Short Break keeps counting down seamlessly
  const switchedRunning = executeMcpTool(
    started.snapshot,
    'control_timer',
    { action: 'set_mode', mode: 'shortBreak' },
    now + 10_000,
  );
  assert.equal(switchedRunning.snapshot.timer.mode, 'shortBreak');
  assert.equal(switchedRunning.snapshot.timer.isRunning, true);
  assert.equal(switchedRunning.snapshot.timer.remainingSeconds, 300);
  assert.equal(switchedRunning.snapshot.timer.endTimestampMs, now + 10_000 + 300_000);
});

test('add_task, update_task, set_active_task, log_pomodoro, and delete_task work end-to-end', () => {
  let snap = createInitialSnapshot();
  const initialCount = snap.desk.tasks.length;

  const added = executeMcpTool(snap, 'add_task', {
    title: 'Practice calculus integrals',
    category: 'Study',
    estimatedPomodoros: 3,
    setActive: true,
  });
  assert.equal(added.mutated, true);
  const newTask = (added.result.structuredContent as { task: { id: string } }).task;
  assert.equal(added.snapshot.desk.tasks.length, initialCount + 1);
  assert.equal(added.snapshot.desk.activeTaskId, newTask.id);

  const logged = executeMcpTool(added.snapshot, 'log_pomodoro', {
    taskId: newTask.id,
    durationMinutes: 25,
    reflection: 'Clean flow',
  });
  const afterTask = logged.snapshot.desk.tasks.find((t) => t.id === newTask.id);
  assert.equal(afterTask?.completedPomodoros, 1);

  const deleted = executeMcpTool(logged.snapshot, 'delete_task', { id: newTask.id });
  assert.equal(deleted.snapshot.desk.tasks.length, initialCount);
});

test('update_settings clamps bounds and updates ambient volumes', () => {
  const snap = createInitialSnapshot();
  const res = executeMcpTool(snap, 'update_settings', {
    focusMinutes: 999,
    darkMode: true,
    ambientVolumes: { rain: 0.45, invalid: 1 } as unknown as Record<string, number>,
  });
  assert.equal(res.snapshot.desk.settings.focusMinutes, 120);
  assert.equal(res.snapshot.desk.settings.darkMode, true);
  assert.equal(res.snapshot.desk.settings.ambientVolumes.rain, 0.45);
  assert.equal(res.snapshot.timer.totalSeconds, 120 * 60);
});

test('manage_scratchpad promotes thought directly into tasks', () => {
  const snap = createInitialSnapshot();
  const added = executeMcpTool(snap, 'manage_scratchpad', {
    action: 'add',
    text: 'Check library hours',
  });
  const item = (added.result.structuredContent as { item: { id: string } }).item;
  const promoted = executeMcpTool(added.snapshot, 'manage_scratchpad', {
    action: 'promote_to_task',
    id: item.id,
  });
  assert.ok(promoted.snapshot.desk.tasks.some((t) => t.title === 'Check library hours'));
  assert.ok(!promoted.snapshot.desk.scratchpad.some((s) => s.id === item.id));
});

test('resources/read and trigger_ui_action validate URIs and actions', () => {
  const snap = createInitialSnapshot();
  const ok = handleMcpJsonRpc(snap, {
    jsonrpc: '2.0',
    id: 2,
    method: 'resources/read',
    params: { uri: 'stilldesk://timer' },
  });
  assert.ok(ok.response?.result);

  const missing = handleMcpJsonRpc(snap, {
    jsonrpc: '2.0',
    id: 3,
    method: 'resources/read',
    params: { uri: 'stilldesk://nonexistent' },
  });
  assert.equal(missing.response?.error?.code, -32002);

  const ui = executeMcpTool(snap, 'trigger_ui_action', {
    action: 'navigate',
    value: 'insights',
  });
  assert.equal(ui.snapshot.activeView, 'insights');
  assert.equal(ui.uiAction?.type, 'navigate');
});

test('sanitizeDeskSyncPayload rejects malformed bodies and clamps valid settings', () => {
  const snap = createInitialSnapshot();
  assert.equal(sanitizeDeskSyncPayload(null, snap), null);
  assert.equal(sanitizeDeskSyncPayload({ desk: {} }, snap), null);
  const freshBadge = new Date().toISOString();
  const valid = sanitizeDeskSyncPayload(
    {
      activeView: 'notes',
      desk: {
        ...snap.desk,
        settings: {
          ...snap.desk.settings,
          focusMinutes: 0,
          celebrationSoundEnabled: false,
        },
        unlockBadges: {
          tasks: freshBadge,
          expired: '2020-01-01T00:00:00.000Z',
        },
      },
    },
    snap,
  );
  assert.equal(valid?.activeView, 'notes');
  assert.equal(valid?.desk.settings.focusMinutes, 1);
  assert.equal(valid?.desk.settings.celebrationSoundEnabled, false);
  assert.equal(valid?.desk.unlockBadges?.tasks, freshBadge);
  assert.equal(valid?.desk.unlockBadges?.expired, undefined);
});
