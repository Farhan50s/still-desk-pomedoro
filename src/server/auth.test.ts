import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  formatTokenHint,
  generateOpaqueToken,
  hashPassword,
  hashToken,
  isRequestCsrfSafe,
  normalizeEmail,
  parseCookies,
  validatePassword,
  verifyPassword,
} from './auth.ts';
import { createJsonDeskRepository } from './repository.ts';
import { handleMcpJsonRpc } from '../mcp/engine.ts';

test('scrypt password hashing produces unique salts and verifies accurately', () => {
  const h1 = hashPassword('calm-focus-2026');
  const h2 = hashPassword('calm-focus-2026');
  assert.notEqual(h1, h2);
  assert.equal(verifyPassword('calm-focus-2026', h1), true);
  assert.equal(verifyPassword('wrong-password', h1), false);
  assert.equal(verifyPassword('calm-focus-2026', 'invalid-hash'), false);
});

test('email normalization and password validation enforce clean inputs', () => {
  assert.equal(normalizeEmail('  Alice@Example.COM '), 'alice@example.com');
  assert.equal(normalizeEmail('not-an-email'), null);
  assert.equal(validatePassword('short') !== null, true);
  assert.equal(validatePassword('long-enough-pass'), null);
});

test('cookie parser and CSRF guard validate origins safely', () => {
  const parsed = parseCookies('stilldesk_session=abc%20123; theme=dark');
  assert.equal(parsed.stilldesk_session, 'abc 123');
  assert.equal(parsed.theme, 'dark');

  assert.equal(
    isRequestCsrfSafe((name) =>
      name === 'origin' ? 'https://stilldesk.app' : name === 'host' ? 'stilldesk.app' : undefined,
    ),
    true,
  );
  assert.equal(
    isRequestCsrfSafe((name) =>
      name === 'origin' ? 'https://evil.example' : name === 'host' ? 'stilldesk.app' : undefined,
    ),
    false,
  );
  assert.equal(
    isRequestCsrfSafe((name) =>
      name === 'x-requested-with' ? 'Stilldesk' : name === 'origin' ? 'https://evil.example' : undefined,
    ),
    true,
  );
});

test('multi-user repository isolates desk state and routes personal MCP tokens strictly per user', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stilldesk-auth-'));
  try {
    const repo = createJsonDeskRepository({ baseDir: tmpDir });
    const tokenA = generateOpaqueToken('sd_mcp_');
    const tokenB = generateOpaqueToken('sd_mcp_');

    const alice = repo.createUser({
      email: 'alice@example.com',
      displayName: 'Alice',
      passwordHash: hashPassword('alice-secret-123'),
      mcpTokenHash: hashToken(tokenA),
      mcpTokenHint: formatTokenHint(tokenA),
    });

    const bob = repo.createUser({
      email: 'bob@example.com',
      displayName: 'Bob',
      passwordHash: hashPassword('bob-secret-456'),
      mcpTokenHash: hashToken(tokenB),
      mcpTokenHint: formatTokenHint(tokenB),
    });

    // MCP call with Alice's token updates ONLY Alice's snapshot
    const matchedAlice = repo.findUserByMcpTokenHash(hashToken(tokenA));
    assert.equal(matchedAlice?.id, alice.id);

    const aliceOutcome = handleMcpJsonRpc(
      repo.getUserSnapshot(matchedAlice!.id),
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'add_task',
          arguments: { title: 'Alice private dissertation draft', setActive: true },
        },
      },
      Date.now(),
    );
    repo.saveUserSnapshot(matchedAlice!.id, aliceOutcome.snapshot);

    // Bob's desk stays completely empty and isolated
    assert.equal(repo.getUserSnapshot(alice.id).desk.tasks[0]?.title, 'Alice private dissertation draft');
    assert.equal(repo.getUserSnapshot(bob.id).desk.tasks.length, 0);

    // Owner fallback snapshot also remains untouched
    assert.equal(
      repo.getOwnerSnapshot().desk.tasks.some((t) => t.title.includes('Alice')),
      false,
    );

    // Regenerating Alice's token immediately revokes the old token
    const tokenA2 = generateOpaqueToken('sd_mcp_');
    repo.setUserMcpToken(alice.id, hashToken(tokenA2), formatTokenHint(tokenA2));
    assert.equal(repo.findUserByMcpTokenHash(hashToken(tokenA)), null);
    assert.equal(repo.findUserByMcpTokenHash(hashToken(tokenA2))?.id, alice.id);

    // Reloading repository from disk preserves isolation and revoked token state
    const repoReloaded = createJsonDeskRepository({ baseDir: tmpDir });
    assert.equal(repoReloaded.findUserByMcpTokenHash(hashToken(tokenA)), null);
    assert.equal(repoReloaded.findUserByMcpTokenHash(hashToken(tokenA2))?.id, alice.id);
    assert.equal(
      repoReloaded.getUserSnapshot(alice.id).desk.tasks[0]?.title,
      'Alice private dissertation draft',
    );
    assert.equal(repoReloaded.getUserSnapshot(bob.id).desk.tasks.length, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sessions expire and can be revoked on logout', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stilldesk-sess-'));
  try {
    const repo = createJsonDeskRepository({ baseDir: tmpDir });
    const mcp = generateOpaqueToken('sd_mcp_');
    const user = repo.createUser({
      email: 'u@example.com',
      displayName: 'User',
      passwordHash: hashPassword('password-1234'),
      mcpTokenHash: hashToken(mcp),
      mcpTokenHint: formatTokenHint(mcp),
    });

    const sessionToken = generateOpaqueToken('sd_s_');
    const sHash = hashToken(sessionToken);
    repo.createSession(user.id, sHash, 1000);
    assert.equal(repo.findSessionByTokenHash(sHash, Date.now())?.userId, user.id);
    assert.equal(repo.findSessionByTokenHash(sHash, Date.now() + 5000), null);

    repo.deleteSessionByTokenHash(sHash);
    assert.equal(repo.findSessionByTokenHash(sHash, Date.now()), null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
