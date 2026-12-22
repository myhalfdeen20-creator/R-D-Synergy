import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GUIDE_VERSION,
  StorageLike,
  clearGuideRecord,
  computeSpotlightCardLayout,
  getDefaultSectionGuideId,
  getGuideStorageKey,
  getOwnedSectionGuideId,
  getSpotlightStepsForUser,
  hasSkipTourQueryParam,
  readGuideRecord,
  searchQuickGuide,
  shouldAutoLaunchTour,
  writeGuideRecord,
} from './guideEngine';
import { getUserPermissions } from '../auth/users';
import { UserAccount } from '../types';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

const makeUser = (overrides: Partial<UserAccount>): UserAccount => ({
  id: 'u-test',
  fullName: 'Test User',
  picKey: 'TEST',
  role: 'PIC / Staff',
  section: 'MTPP',
  title: 'Staff R&D',
  initials: 'TU',
  ...overrides,
});

test('localStorage guide record reads, writes, isolates per user, and clears safely', () => {
  const storage = createMemoryStorage();
  assert.equal(getGuideStorageKey('u-manager'), `rd_synergy_guide_${GUIDE_VERSION}_u-manager`);
  assert.equal(readGuideRecord('u-manager', storage), null);

  writeGuideRecord('u-manager', 'completed', storage, '2026-05-01T08:00:00.000Z');
  const rec = readGuideRecord('u-manager', storage);
  assert.deepEqual(rec, {
    status: 'completed',
    updatedAt: '2026-05-01T08:00:00.000Z',
    version: GUIDE_VERSION,
  });

  // Different user remains unseen
  assert.equal(readGuideRecord('u-staff', storage), null);

  clearGuideRecord('u-manager', storage);
  assert.equal(readGuideRecord('u-manager', storage), null);
});

test('shouldAutoLaunchTour respects first login, seen state, blocking modals, and autostart param', () => {
  const user = makeUser({ id: 'u-1' });
  assert.equal(
    shouldAutoLaunchTour({ user, record: null, hasBlockingModal: false }),
    true
  );
  assert.equal(
    shouldAutoLaunchTour({ user: null, record: null, hasBlockingModal: false }),
    false
  );
  assert.equal(
    shouldAutoLaunchTour({ user, record: null, hasBlockingModal: true }),
    false
  );
  assert.equal(
    shouldAutoLaunchTour({
      user,
      record: null,
      hasBlockingModal: false,
      skipAutostartParam: true,
    }),
    false
  );
  assert.equal(
    shouldAutoLaunchTour({
      user,
      record: { status: 'skipped', updatedAt: '2026-05-01T00:00:00Z', version: GUIDE_VERSION },
      hasBlockingModal: false,
    }),
    false
  );
  assert.equal(hasSkipTourQueryParam('?autostart=1'), true);
  assert.equal(hasSkipTourQueryParam('?notour=1'), true);
  assert.equal(hasSkipTourQueryParam('?year=2026'), false);
});

test('getSpotlightStepsForUser adapts steps strictly to each role permissions', () => {
  const manager = makeUser({ id: 'u-mgr', role: 'Manager R&D', section: 'All' });
  const admin = makeUser({ id: 'u-adm', role: 'Admin R&D', section: 'ADM' });
  const sectionHead = makeUser({ id: 'u-sh', role: 'Section Head', section: 'NPL' });
  const staff = makeUser({ id: 'u-stf', role: 'PIC / Staff', section: 'IMP' });

  const mgrSteps = getSpotlightStepsForUser(manager, getUserPermissions(manager));
  const admSteps = getSpotlightStepsForUser(admin, getUserPermissions(admin));
  const shSteps = getSpotlightStepsForUser(sectionHead, getUserPermissions(sectionHead));
  const staffSteps = getSpotlightStepsForUser(staff, getUserPermissions(staff));

  assert.equal(mgrSteps.length, 7);
  assert.equal(mgrSteps.some((s) => s.view === 'team'), true);
  assert.equal(mgrSteps.some((s) => s.view === 'system'), false);

  assert.equal(admSteps.length, 7);
  assert.equal(admSteps.some((s) => s.view === 'system'), true);
  assert.equal(admSteps.some((s) => s.view === 'team'), false);

  assert.equal(shSteps.length, 7);
  assert.equal(shSteps.some((s) => s.id === 'sh-semester-note'), true);
  assert.equal(shSteps.some((s) => s.view === 'team' || s.view === 'system'), false);

  assert.equal(staffSteps.length, 7);
  assert.equal(staffSteps.some((s) => s.id === 'help-replay'), true);
  assert.equal(staffSteps.some((s) => s.view === 'team' || s.view === 'system'), false);
});

test('getDefaultSectionGuideId matches section and Section Head overrides accurately', () => {
  assert.equal(
    getDefaultSectionGuideId(makeUser({ role: 'PIC / Staff', section: 'MTPP' })),
    'mtpp-npl'
  );
  assert.equal(
    getDefaultSectionGuideId(makeUser({ role: 'PIC / Staff', section: 'NPL' })),
    'mtpp-npl'
  );
  assert.equal(
    getDefaultSectionGuideId(makeUser({ role: 'PIC / Staff', section: 'IMP' })),
    'imp-staff'
  );
  assert.equal(
    getDefaultSectionGuideId(makeUser({ role: 'PIC / Staff', section: 'RTL' })),
    'rtl'
  );
  assert.equal(
    getDefaultSectionGuideId(makeUser({ role: 'Section Head', section: 'RTL' })),
    'rtl'
  );
  assert.equal(
    getDefaultSectionGuideId(makeUser({ role: 'Section Head', section: 'NPL' })),
    'sh-standard'
  );
  assert.equal(
    getDefaultSectionGuideId(makeUser({ role: 'Section Head', section: 'LAB' })),
    'sh-standard'
  );
  assert.equal(
    getDefaultSectionGuideId(makeUser({ role: 'PIC / Staff', section: 'LAB' })),
    'lab-adm-interim'
  );
  assert.equal(
    getDefaultSectionGuideId(makeUser({ role: 'Admin R&D', section: 'ADM' })),
    'lab-adm-interim'
  );
  assert.equal(
    getOwnedSectionGuideId(makeUser({ role: 'Manager R&D', section: 'All' })),
    null
  );
  assert.equal(
    getOwnedSectionGuideId(makeUser({ role: 'PIC / Staff', section: 'IMP' })),
    'imp-staff'
  );
});

test('searchQuickGuide returns accurate role-filtered matches for domain keywords', () => {
  const pptHits = searchQuickGuide('PPT', 'PIC / Staff');
  assert.equal(pptHits.some((h) => h.id === 'exp-ppt'), true);

  const rtlHits = searchQuickGuide('RTL', 'PIC / Staff');
  assert.equal(rtlHits.some((h) => h.sectionProfileId === 'rtl'), true);

  const waHitsAdmin = searchQuickGuide('WhatsApp', 'Admin R&D');
  assert.equal(waHitsAdmin.some((h) => h.id === 'ops-admin'), true);

  // Staff should not see Admin-only operational guide or Backup JSON row
  const backupHitsStaff = searchQuickGuide('Backup JSON', 'PIC / Staff');
  assert.equal(backupHitsStaff.some((h) => h.id === 'exp-backup-json'), false);

  const backupHitsAdmin = searchQuickGuide('Backup JSON', 'Admin R&D');
  assert.equal(backupHitsAdmin.some((h) => h.id === 'exp-backup-json'), true);

  assert.deepEqual(searchQuickGuide('   ', 'Manager R&D'), []);
  assert.deepEqual(searchQuickGuide('zzzznonexistentkeyword', 'Manager R&D'), []);
});

test('computeSpotlightCardLayout prevents clipping on desktop and flips top/bottom on mobile', () => {
  // Desktop anchored near right edge clamps safely within viewport
  const desktopEdge = computeSpotlightCardLayout({
    viewportWidth: 1440,
    viewportHeight: 900,
    targetRect: { top: 12, left: 1300, width: 120, height: 36 },
    cardWidth: 380,
    cardHeight: 240,
    preferredPlacement: 'bottom',
  });
  assert.equal(desktopEdge.mode, 'anchored');
  assert.equal(desktopEdge.left + desktopEdge.width <= 1440 - 16, true);
  assert.equal(desktopEdge.top! >= 16, true);

  // Mobile with target in bottom nav flips card to top
  const mobileBottomTarget = computeSpotlightCardLayout({
    viewportWidth: 390,
    viewportHeight: 844,
    targetRect: { top: 784, left: 0, width: 390, height: 60 },
    cardWidth: 380,
    cardHeight: 240,
  });
  assert.equal(mobileBottomTarget.mode, 'mobile-top');
  assert.equal(mobileBottomTarget.left, 16);
  assert.equal(mobileBottomTarget.width, 358);

  // Mobile with target near header anchors card at bottom
  const mobileTopTarget = computeSpotlightCardLayout({
    viewportWidth: 390,
    viewportHeight: 844,
    targetRect: { top: 10, left: 180, width: 90, height: 36 },
    cardWidth: 380,
    cardHeight: 240,
  });
  assert.equal(mobileTopTarget.mode, 'mobile-bottom');
  assert.equal(mobileTopTarget.bottom, 16);

  // Null target falls back cleanly to centered card
  const fallback = computeSpotlightCardLayout({
    viewportWidth: 1440,
    viewportHeight: 900,
    targetRect: null,
    cardWidth: 380,
    cardHeight: 240,
  });
  assert.equal(fallback.mode, 'centered');
  assert.equal(fallback.placement, 'center');
});
