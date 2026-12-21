import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminHealthWhatsappAlert,
  buildGroupWhatsappDigest,
  buildPicWhatsappDigests,
  buildSafeWhatsappUrl,
  classifyDueProjects,
  getBackupAgeStatus,
  getIsoWeekKey,
} from './whatsappReminder';
import { Project, UserAccount } from '../types';

function makeProject(overrides: Partial<Project>): Project {
  return {
    id: overrides.id || 'p-1',
    kodeProject: overrides.kodeProject || 'NPL-001',
    namaProject: overrides.namaProject || 'Menu Baru',
    section: overrides.section || 'NPL',
    kategori: overrides.kategori || 'Medium',
    requestBy: overrides.requestBy || 'MARKETING',
    pic: overrides.pic || 'DEWI',
    targetPenyelesaian: overrides.targetPenyelesaian ?? '2026-06-15',
    progress: overrides.progress ?? 50,
    delayDays: overrides.delayDays ?? 0,
    status: overrides.status || 'On-Going',
    steps: overrides.steps || Array(12).fill(false),
    actualDates: overrides.actualDates || {},
    notes: overrides.notes || '',
    year: overrides.year || '2026',
  };
}

test('getIsoWeekKey computes ISO 8601 week key consistently', () => {
  assert.equal(getIsoWeekKey('2026-01-01'), '2026-W01');
  assert.equal(getIsoWeekKey('2026-06-15'), '2026-W25');
});

test('classifyDueProjects buckets Overdue, H-1, H-3, H-7 and skips Completed/Hold/Far future', () => {
  const today = '2026-06-10';
  const projects: Project[] = [
    makeProject({ id: 'ov', kodeProject: 'P-OV', targetPenyelesaian: '2026-06-05' }),
    makeProject({ id: 'h1', kodeProject: 'P-H1', targetPenyelesaian: '2026-06-11' }),
    makeProject({ id: 'h3', kodeProject: 'P-H3', targetPenyelesaian: '2026-06-13' }),
    makeProject({ id: 'h7', kodeProject: 'P-H7', targetPenyelesaian: '2026-06-17' }),
    makeProject({ id: 'far', kodeProject: 'P-FAR', targetPenyelesaian: '2026-06-25' }),
    makeProject({
      id: 'done',
      kodeProject: 'P-DONE',
      targetPenyelesaian: '2026-06-05',
      status: 'Completed',
      progress: 100,
    }),
    makeProject({
      id: 'hold',
      kodeProject: 'P-HOLD',
      targetPenyelesaian: '2026-06-05',
      status: 'Hold/Cancel',
    }),
  ];

  const buckets = classifyDueProjects(projects, today);
  assert.deepEqual(
    buckets.all.map((i) => `${i.project.id}:${i.bucket}`),
    ['ov:overdue', 'h1:h1', 'h3:h3', 'h7:h7']
  );
  assert.equal(buckets.overdue.length, 1);
  assert.equal(buckets.h1.length, 1);
  assert.equal(buckets.h3.length, 1);
  assert.equal(buckets.h7.length, 1);
});

test('buildGroupWhatsappDigest & buildPicWhatsappDigests generate clean Indonesian WA messages and safe URLs', () => {
  const today = '2026-06-10';
  const users: UserAccount[] = [
    {
      id: 'u-dewi',
      username: 'dewi',
      fullName: 'Dewi Anggraini',
      picKey: 'DEWI',
      role: 'PIC / Staff',
      section: 'NPL',
      title: 'PIC NPL',
      initials: 'DA',
      whatsappNumber: '6281234567890',
    },
    {
      id: 'u-head',
      username: 'headnpl',
      fullName: 'Siti Rahma',
      picKey: 'SITI',
      role: 'Section Head',
      section: 'NPL',
      title: 'NPL Section Head',
      initials: 'SR',
      whatsappNumber: '628111222333',
    },
  ];
  const buckets = classifyDueProjects(
    [
      makeProject({ id: '1', kodeProject: 'NPL-001', pic: 'DEWI', targetPenyelesaian: '2026-06-08' }),
      makeProject({ id: '2', kodeProject: 'NPL-002', pic: 'DEWI', targetPenyelesaian: '2026-06-11' }),
    ],
    today
  );

  const groupMsg = buildGroupWhatsappDigest(buckets, today, '2026');
  assert.match(groupMsg, /NPL-001/);
  assert.match(groupMsg, /NPL-002/);
  assert.match(groupMsg, /Overdue/i);

  const digests = buildPicWhatsappDigests(buckets, users, today);
  assert.equal(digests.length, 2); // 1 PIC + 1 Section Head
  const dewiDigest = digests.find((d) => d.recipientType === 'pic');
  assert.ok(dewiDigest);
  assert.equal(dewiDigest.whatsappNumber, '6281234567890');
  assert.ok(dewiDigest.waUrl.startsWith('https://wa.me/6281234567890?text='));

  const headDigest = digests.find((d) => d.recipientType === 'section-head');
  assert.ok(headDigest);
  assert.equal(headDigest.whatsappNumber, '628111222333');
  assert.match(headDigest.message, /Section NPL/);

  // Safe URL without phone falls back to api.whatsapp.com/send
  const groupUrl = buildSafeWhatsappUrl('Halo Tim');
  assert.ok(groupUrl.startsWith('https://api.whatsapp.com/send?text='));
  // Sanitized invalid phone falls back cleanly
  const badPhoneUrl = buildSafeWhatsappUrl('Halo', 'javascript:alert(1)');
  assert.ok(badPhoneUrl.startsWith('https://api.whatsapp.com/send?text='));
});

test('getBackupAgeStatus & buildAdminHealthWhatsappAlert detect >30 days stale backup and >=70% D1 usage', () => {
  const neverBackedUp = getBackupAgeStatus(undefined, '2026-06-10', 30);
  assert.equal(neverBackedUp.status, 'never');
  assert.equal(neverBackedUp.daysSince, null);

  const recent = getBackupAgeStatus('2026-06-01T10:00:00.000Z', '2026-06-10', 30);
  assert.equal(recent.status, 'fresh');
  assert.equal(recent.daysSince, 9);

  const old = getBackupAgeStatus('2026-04-01T10:00:00.000Z', '2026-06-10', 30);
  assert.equal(old.status, 'stale');
  assert.ok((old.daysSince || 0) > 30);

  const okAlert = buildAdminHealthWhatsappAlert({
    storagePercentUsed: 12,
    staleBackupYears: [],
    defaultPasswordConfigured: true,
    todayIso: '2026-06-10',
  });
  assert.equal(okAlert.hasAlert, false);
  assert.equal(okAlert.reasons.length, 0);

  const warnAlert = buildAdminHealthWhatsappAlert({
    storagePercentUsed: 78.4,
    staleBackupYears: [{ year: '2026', status: 'stale', daysSince: old.daysSince }],
    defaultPasswordConfigured: false,
    todayIso: '2026-06-10',
  });
  assert.equal(warnAlert.hasAlert, true);
  assert.equal(warnAlert.reasons.length, 3);
  assert.match(warnAlert.message, /78\.4%/);
  assert.match(warnAlert.message, /DEFAULT_USER_PASSWORD/);
});
