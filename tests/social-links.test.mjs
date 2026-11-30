import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeSocialUrl, safeWhatsAppUrl } from '../app/lib/social-links.mjs';

test('WhatsApp accepts only HTTPS wa.me links with a phone number', () => {
  assert.equal(safeWhatsAppUrl(' https://wa.me/79221502311?text=hello '), 'https://wa.me/79221502311?text=hello');
  for (const value of ['https://vk.com/example', 'http://wa.me/79221502311', 'https://wa.me/', 'https://wa.me.evil.test/79221502311', 'https://wa.me/name']) {
    assert.equal(safeWhatsAppUrl(value), null);
  }
});

test('only valid HTTPS social links become clickable', () => {
  assert.equal(safeSocialUrl('  https://t.me/example  '), 'https://t.me/example');
  for (const value of ['', undefined, 'javascript:alert(1)', 'http://example.com', 'invalid']) {
    assert.equal(safeSocialUrl(value), null);
  }
});
