// رسالة الخادم هي اللي بتوصل للمستخدم. الواجهة كانت بتستبدلها برسالة الحالة العامة
// («بيانات الطلب غير مكتملة…» على ٤٠٠)، فمحامي سجّل إيداع ورجع له ٤٠٠ ورسالة
// الخادم الصح كانت «الميعاد مالوش تاريخ انتهاء معتمد — اعتمد التاريخ الأول».
import test from 'node:test';
import assert from 'node:assert/strict';
import { serverMessage } from '../lib/server-message.ts';

test('رسالة الخادم العربية بتغلب رسالة الحالة العامة', () => {
  const msg = 'الميعاد مالوش تاريخ انتهاء معتمد — اعتمد التاريخ الأول من مراجعة الميعاد وبعدين سجّل الإيداع';
  assert.equal(serverMessage({ message: msg }), msg);
});

test('رسالة الخادم جوه error.message كمان', () => {
  const msg = 'القضية دي متأرشفة — رجّعها من الأرشيف الأول';
  assert.equal(serverMessage({ error: { message: msg } }), msg);
});

test('مفيش رسالة → null عشان الترتيب يكمل لرسالة الحالة', () => {
  assert.equal(serverMessage({}), null);
  assert.equal(serverMessage({ message: 'قصير' }), null);
});

test('رسالة إنجليزي أو JSON خام ماتوصلش للشاشة', () => {
  assert.equal(serverMessage({ message: 'Validation failed: field dueDate' }), null);
  assert.equal(serverMessage({ message: '{"error":"boom","path":"/x"}' }), null);
});

test('رسالة عربية طويلة بتتقتطع مش بتترفض', () => {
  const long = 'ا'.repeat(600);
  const out = serverMessage({ message: long });
  assert.ok(out && out.length <= 401 && out.endsWith('…'));
});
