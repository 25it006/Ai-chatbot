import test from 'node:test';
import assert from 'node:assert';
import { hashPassword, comparePassword, generateAccessToken, verifyAccessToken } from '../utils/security.js';
import { db } from '../db/index.js';

test('Security Utils: Password hashing and comparison', async () => {
  const password = 'SecretPassword123!';
  const hash = await hashPassword(password);

  assert.notStrictEqual(password, hash);
  const isValid = await comparePassword(password, hash);
  assert.strictEqual(isValid, true);

  const isInvalid = await comparePassword('WrongPassword', hash);
  assert.strictEqual(isInvalid, false);
});

test('Security Utils: JWT Token generation and verification', () => {
  const userId = 'user-test-uuid-1234';
  const token = generateAccessToken(userId);

  assert.strictEqual(typeof token, 'string');
  const payload = verifyAccessToken(token);

  assert.ok(payload);
  assert.strictEqual(payload?.userId, userId);
});

test('Database: User and Conversation CRUD Operations', async () => {
  await db.init();
  const testEmail = `test-${Date.now()}@example.com`;

  // 1. Create User
  const user = await db.createUser({
    name: 'Unit Tester',
    email: testEmail,
    password_hash: 'hashed_pw',
    email_verified: true,
    failed_login_attempts: 0,
  });

  assert.ok(user.id);
  assert.strictEqual(user.email, testEmail);

  // 2. Fetch User by Email
  const fetched = await db.getUserByEmail(testEmail);
  assert.strictEqual(fetched?.id, user.id);

  // 3. Create Conversation
  const conv = await db.createConversation(user.id, 'Test Conversation');
  assert.strictEqual(conv.title, 'Test Conversation');
  assert.strictEqual(conv.user_id, user.id);

  // 4. Create Message
  const msg = await db.createMessage({
    conversation_id: conv.id,
    role: 'user',
    content: 'Hello Antigravity Bot',
  });
  assert.strictEqual(msg.content, 'Hello Antigravity Bot');

  // 5. Clean up
  await db.deleteUser(user.id);
  const deleted = await db.getUserById(user.id);
  assert.strictEqual(deleted, null);
});
