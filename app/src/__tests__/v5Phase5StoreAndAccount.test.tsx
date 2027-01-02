declare const __dirname: string;
const fs: {
  existsSync(p: string): boolean;
  readdirSync(p: string): string[];
  readFileSync(p: string, e: 'utf8'): string;
  statSync(p: string): {isFile(): boolean};
} = require('fs');
const path: {
  dirname(p: string): string;
  join(...p: string[]): string;
  relative(a: string, b: string): string;
  resolve(...p: string[]): string;
} = require('path');

import React from 'react';
import {fireEvent, render, waitFor, within} from '@testing-library/react-native';
import {ChildSubscriptionScreen} from '../features/subscription/ChildSubscriptionScreen';
import {
  CHILD_SUBSCRIPTION_MAX_FAMILY_MEMBERS,
  CHILD_SUBSCRIPTION_PLANS,
  getAutoRenewalDisclosure,
  purchaseChildSubscription,
  restoreChildPurchases,
} from '../features/subscription/childSubscriptionService';
import {AccountDeletionFlow} from '../features/account/AccountDeletionFlow';
import {
  ACCOUNT_DELETION_CONFIRM_KEYWORD,
  ACCOUNT_DELETION_DATA_SCOPES,
  executeChildAccountDeletion,
} from '../features/account/accountDeletionService';
import {
  FamilyMemoryBookScreen,
  createFailClosedChildBillingAdapter,
} from '../v5/child/FamilyMemoryBookScreen';
import {createMemoryCheckinStorage} from '../v5/checkin/dailyCheckin';
import {createFakeApi} from '../features/fakeApi';
import {OfflineError} from '../features/types';
import {memoryStore} from '../lib/kvStore';

const APP_ROOT = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(APP_ROOT, '..');
const SRC_ROOT = path.resolve(__dirname, '..');

function stripSqlComments(sql: string): string {
  return sql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
}

function stripTsComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function resolveLocalModule(fromFile: string, spec: string): string | null {
  const base = path.resolve(path.dirname(fromFile), spec);
  for (const cand of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ]) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
      return cand;
    }
  }
  return null;
}

function collectRuntimeGraph(entryFile: string): Set<string> {
  const visited = new Set<string>();
  const queue = [entryFile];
  const SPEC_RE =
    /(?:^|[;\n])\s*(?:import|export)\s+(?!type\b)(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|\brequire\(\s*['"]([^'"]+)['"]\s*\)|(?<![.\w$])import\(\s*['"`]([^'"`$]+)['"`]\s*\)/g;

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) {
      continue;
    }
    visited.add(current);
    const stripped = stripTsComments(fs.readFileSync(current, 'utf8'));
    for (const m of stripped.matchAll(SPEC_RE)) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (!spec || !spec.startsWith('.')) {
        continue;
      }
      const target = resolveLocalModule(current, spec);
      if (target && !visited.has(target)) {
        queue.push(target);
      }
    }
  }
  return visited;
}

describe('Phase 5 Session 4: Supabase RLS · 자녀 구독(₩2,900/5명·복원 3.1.1) · 계정 탈퇴(5.1.1) · 양 스토어 심사 마감', () => {
  test('A. Supabase 전수 마이그레이션 RLS 누락 0건 + voice_postcards & family_invites 가족 격리/TTL/1회성/무작위 대입 방어 정적 검증', () => {
    const migrationsDir = path.join(REPO_ROOT, 'supabase/migrations');
    const files = fs
      .readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();
    expect(files.length).toBeGreaterThanOrEqual(76);

    const createdTables = new Set<string>();
    const rlsEnabledTables = new Set<string>();

    for (const file of files) {
      const clean = stripSqlComments(
        fs.readFileSync(path.join(migrationsDir, file), 'utf8'),
      );
      for (const m of clean.matchAll(
        /create\s+table(?:\s+if\s+not\s+exists)?\s+public\.([a-z0-9_]+)/gi,
      )) {
        createdTables.add(m[1].toLowerCase());
      }
      if (
        /execute\s+format\s*\(\s*'alter\s+table\s+public\.%I\s+enable\s+row\s+level\s+security'/i.test(
          clean,
        )
      ) {
        for (const t of createdTables) {
          rlsEnabledTables.add(t);
        }
      }
      for (const m of clean.matchAll(
        /alter\s+table(?:\s+if\s+exists)?\s+public\.([a-z0-9_]+)\s+enable\s+row\s+level\s+security/gi,
      )) {
        rlsEnabledTables.add(m[1].toLowerCase());
      }
    }

    const missingRls = Array.from(createdTables).filter(t => !rlsEnabledTables.has(t));
    expect(missingRls).toEqual([]);
    expect(createdTables.has('voice_postcards')).toBe(true);
    expect(createdTables.has('family_invites')).toBe(true);
    expect(createdTables.has('family_invite_attempts')).toBe(true);
    expect(createdTables.has('invite_codes')).toBe(true);
    expect(createdTables.has('family_letters')).toBe(true);

    // 신규 v5 마이그레이션 + 롤백 파일 정적 검증
    const newMigPath = path.join(
      migrationsDir,
      '20270102000001_v5_voice_postcards_and_invite_rls_hardening.sql',
    );
    const downPath = path.join(
      REPO_ROOT,
      'supabase/down/20270102000001_v5_voice_postcards_and_invite_rls_hardening.down.sql',
    );
    expect(fs.existsSync(newMigPath)).toBe(true);
    expect(fs.existsSync(downPath)).toBe(true);

    const migRaw = fs.readFileSync(newMigPath, 'utf8');
    const migClean = stripSqlComments(migRaw).toLowerCase();

    // 1) 시크릿/개인키 0건 & balanced $$ delimiters
    const secretLeakRe = new RegExp(`${'PRIVATE'} ${'KEY'}|sb_secret_|eyJ[a-zA-Z0-9_-]{20,}`);
    expect(migRaw).not.toMatch(secretLeakRe);
    expect((migClean.match(/\$\$/g) ?? []).length % 2).toBe(0);

    // 2) voice_postcards 60초 계약 + 무재귀 가족 격리 + AI 학습 금지
    expect(migClean).toContain('duration_sec int not null check (duration_sec between 1 and 60)');
    expect(migClean).toContain(
      'allow_ai_training boolean not null default false check (allow_ai_training = false)',
    );
    expect(migClean).toContain('alter table public.voice_postcards enable row level security');
    expect(migClean).toContain('auth.uid() is not null');
    expect(migClean).toContain('family_id = public.my_family_id()');

    // 3) 6자리 초대코드 TTL(7일 상한) + 1회성(used_at) + 무작위 대입 방어(failed_attempts/locked_until + attempts 테이블)
    expect(migClean).toContain("code char(6) not null check (code ~ '^[0-9]{6}$')");
    expect(migClean).toContain("interval '7 days'");
    expect(migClean).toContain('family_invites_single_use_chk');
    expect(migClean).toContain('failed_attempts int not null default 0 check (failed_attempts between 0 and 5)');
    expect(migClean).toContain('locked_until');
    expect(migClean).toContain('alter table public.family_invites enable row level security');
    expect(migClean).toContain('alter table public.family_invite_attempts enable row level security');

    // 4) 무재귀 RLS (자기참조 42P17 0건) & 46개 authenticated definer 허용 목록 무훼손(신규 authenticated definer 0건)
    expect(migClean).not.toMatch(/security\s+definer/);
    for (const m of migClean.matchAll(
      /create\s+policy\s+([a-z0-9_]+)\s+on\s+public\.([a-z0-9_]+)([\s\S]*?);/g,
    )) {
      const [, , tbl, body] = m;
      expect(body).not.toMatch(new RegExp(`(?:from|join)\\s+(?:public\\.)?${tbl}\\b`));
      expect(body).not.toMatch(/(?:from|join)\s+(?:public\.)?family_members\b/);
    }

    // 5) familySyncBridge.ts RPC 계약 대조
    const bridgeSrc = fs.readFileSync(path.join(SRC_ROOT, 'v5/sync/familySyncBridge.ts'), 'utf8');
    expect(bridgeSrc).toContain('getParentLatestLetter');
    expect(bridgeSrc).toContain('saveParentVoiceReply');
    expect(bridgeSrc).toContain('getChildVoiceReplies');
    expect(bridgeSrc).toContain('uploadFamilyMedia');
  });

  test('B-1. 자녀 전용 구독(₩2,900/월 · 가족 5명 공유) + 구매 복원(Apple 3.1.1) + 자동갱신 안내(3.1.2) + 오프라인/미연결 우아한 폴백', async () => {
    expect(CHILD_SUBSCRIPTION_PLANS.monthly.priceKrw).toBe(2900);
    expect(CHILD_SUBSCRIPTION_PLANS.monthly.maxSharedMembers).toBe(5);
    expect(CHILD_SUBSCRIPTION_MAX_FAMILY_MEMBERS).toBe(5);

    // 1) 오프라인 폴백 (크래시 0건)
    const offlinePurchase = await purchaseChildSubscription('monthly', {
      platform: 'android',
      isOnline: () => false,
    });
    expect(offlinePurchase.ok).toBe(false);
    expect(offlinePurchase.status).toBe('offline_fallback');
    expect(offlinePurchase.store).toBe('play_billing');
    expect(offlinePurchase.userMessage).toContain('오프라인');

    const offlineRestore = await restoreChildPurchases({
      platform: 'ios',
      isOnline: () => false,
    });
    expect(offlineRestore.ok).toBe(false);
    expect(offlineRestore.status).toBe('offline_fallback');
    expect(offlineRestore.store).toBe('storekit2');

    // 2) 네이티브 스토어 미연결 시 우아한 폴백 (크래시 0건)
    const unavailable = await purchaseChildSubscription('monthly', {
      platform: 'ios',
      nativeBridge: null,
    });
    expect(unavailable.ok).toBe(false);
    expect(unavailable.status).toBe('store_unavailable');
    expect(unavailable.store).toBe('storekit2');

    // 3) Play Billing & StoreKit 2 브리지 실결제·복원 성공 경로
    const storekitPurchase = await purchaseChildSubscription('monthly', {
      platform: 'ios',
      nativeBridge: {
        purchaseSubscription: async () => ({ok: true, active: true, transactionId: 'tx-ios-1'}),
      },
    });
    expect(storekitPurchase).toMatchObject({
      ok: true,
      status: 'purchased',
      store: 'storekit2',
      entitlementActive: true,
      maxSharedMembers: 5,
    });

    const playRestore = await restoreChildPurchases({
      platform: 'android',
      nativeBridge: {
        restorePurchases: async () => ({
          ok: true,
          restoredProductIds: [CHILD_SUBSCRIPTION_PLANS.monthly.productId],
        }),
      },
    });
    expect(playRestore).toMatchObject({
      ok: true,
      status: 'restored',
      store: 'play_billing',
      entitlementActive: true,
    });

    // 4) Apple 3.1.2 자동갱신 해지 안내 문구 검증
    const iosDisclosure = getAutoRenewalDisclosure('ios');
    const androidDisclosure = getAutoRenewalDisclosure('android');
    expect(iosDisclosure.summary).toContain('자동 갱신');
    expect(iosDisclosure.cancellationSteps).toContain('Apple');
    expect(androidDisclosure.cancellationSteps).toContain('Google Play');

    // 5) ChildSubscriptionScreen UI 렌더링 & 구매/복원/약관 인터랙션
    const onOpenTerms = jest.fn();
    const onOpenPrivacy = jest.fn();
    const {getByTestId, getByText, getAllByText} = render(
      <ChildSubscriptionScreen
        billingOptions={{
          platform: 'ios',
          nativeBridge: {
            purchaseSubscription: async () => ({ok: true, active: true}),
            restorePurchases: async () => ({
              ok: true,
              restoredProductIds: [CHILD_SUBSCRIPTION_PLANS.monthly.productId],
            }),
          },
        }}
        onOpenTerms={onOpenTerms}
        onOpenPrivacy={onOpenPrivacy}
      />,
    );

    expect(getByTestId('child-subscription-screen')).toBeTruthy();
    expect(getByTestId('child-subscription-parent-free-card')).toBeTruthy();
    expect(getByText(/부모님 화면은 평생 무료예요/)).toBeTruthy();
    expect(getAllByText(/₩2,900\/월/).length).toBeGreaterThanOrEqual(1);
    expect(getByText(/최대 5명 공유/)).toBeTruthy();
    expect(getByTestId('child-subscription-renewal-notice')).toBeTruthy();

    fireEvent.press(getByTestId('child-subscription-restore-btn'));
    await waitFor(() => {
      expect(getByTestId('child-subscription-status')).toBeTruthy();
      expect(getByText(/복원했어요/)).toBeTruthy();
    });

    fireEvent.press(getByTestId('child-subscription-terms-btn'));
    fireEvent.press(getByTestId('child-subscription-privacy-btn'));
    expect(onOpenTerms).toHaveBeenCalledTimes(1);
    expect(onOpenPrivacy).toHaveBeenCalledTimes(1);

    // 6) FamilyMemoryBookScreen 구매 복원 + 약관/갱신 고지 보강 확인
    const memBook = render(
      <FamilyMemoryBookScreen wordStorage={createMemoryCheckinStorage()} />,
    );
    expect(memBook.getByTestId('memory-book-restore-btn')).toBeTruthy();
    expect(memBook.getByTestId('memory-book-terms-btn')).toBeTruthy();
    expect(memBook.getByTestId('memory-book-privacy-btn')).toBeTruthy();
    expect(memBook.getByTestId('memory-book-renewal-disclosure')).toBeTruthy();

    // 7) [High-3] 기본 어댑터(미연결/오프라인) 구매·복원 탭 시 Fail-Closed: 절대 성공/복원 완료 문구 미노출
    const offlineAdapter = createFailClosedChildBillingAdapter({
      platform: 'android',
      isOnline: () => false,
    });
    const offlinePlanRes = await offlineAdapter.purchasePlan('monthly', 'android');
    expect(offlinePlanRes.ok).toBe(false);
    expect(offlinePlanRes.entitlementActive).toBe(false);
    const offlineRestoreRes = await offlineAdapter.restorePurchases('android');
    expect(offlineRestoreRes.restored).toBe(false);

    const unlinkedAdapter = createFailClosedChildBillingAdapter({
      platform: 'ios',
      nativeBridge: null,
    });
    const unlinkedPlanRes = await unlinkedAdapter.purchasePlan('annual', 'ios');
    expect(unlinkedPlanRes.ok).toBe(false);
    expect(unlinkedPlanRes.entitlementActive).toBe(false);
    const unlinkedRestoreRes = await unlinkedAdapter.restorePurchases('ios');
    expect(unlinkedRestoreRes.restored).toBe(false);

    fireEvent.press(memBook.getByTestId('memory-book-subscribe-btn'));
    await waitFor(() => {
      const note = within(memBook.getByTestId('memory-book-status-note'));
      expect(note.queryByText(/연결 준비가 완료되었어요/)).toBeNull();
      expect(note.queryByText(/이용이 시작되었어요/)).toBeNull();
      expect(note.getByText(/결제 연결이 아직 활성화되지 않은|오프라인/)).toBeTruthy();
    });

    fireEvent.press(memBook.getByTestId('memory-book-restore-btn'));
    await waitFor(() => {
      const note = within(memBook.getByTestId('memory-book-status-note'));
      expect(note.queryByText(/구매 내역을 복원했어요/)).toBeNull();
      expect(
        note.getByText(/구매 내역 조회가 아직 연결되지 않은|오프라인|복원할 활성 구독/),
      ).toBeTruthy();
    });
  });

  test('B-2. Apple 5.1.1(v) 계정 탈퇴 플로우(안내→명시적 확인→Supabase RPC/로컬 세션 정리→완료 + 오프라인 폴백) & ParentStack 도달 0%', async () => {
    expect(ACCOUNT_DELETION_DATA_SCOPES.map(s => s.title)).toEqual([
      '계정 정보',
      '가족방 연결',
      '개인 설정',
    ]);

    // 1) 오프라인 폴백 & 로컬 세션 정리 훅 검증
    const memStore = memoryStore();
    await memStore.setItem('account:u1:draft', 'secret');
    const clearOutbox = jest.fn(async () => {});
    const onClearLocalSession = jest.fn();

    const offlineRes = await executeChildAccountDeletion({
      api: createFakeApi({childFamily: true, childLinked: true}),
      isOnline: () => false,
      store: memStore,
      clearOutbox,
      onClearLocalSession,
    });
    expect(offlineRes.ok).toBe(false);
    expect(offlineRes.status).toBe('offline');
    expect(clearOutbox).not.toHaveBeenCalled();

    const offlineLocalClean = await executeChildAccountDeletion({
      api: createFakeApi({childFamily: true, childLinked: true}),
      isOnline: () => false,
      cleanupLocalOnlyOnOffline: true,
      store: memStore,
      clearOutbox,
      onClearLocalSession,
    });
    expect(offlineLocalClean.ok).toBe(true);
    expect(offlineLocalClean.status).toBe('local_only_cleaned');
    expect(offlineLocalClean.localCleaned).toBe(true);
    expect(clearOutbox).toHaveBeenCalledTimes(1);
    expect(onClearLocalSession).toHaveBeenCalledTimes(1);

    // 2) 네트워크 오류 throw 시 크래시 없이 offline 응답
    const throwingRes = await executeChildAccountDeletion({
      api: {
        deleteMyAccount: async () => {
          throw new OfflineError('network lost');
        },
      },
      localAccountTag: 'u1',
      store: memStore,
      clearOutbox,
    });
    expect(throwingRes.ok).toBe(false);
    expect(throwingRes.status).toBe('offline');

    // 3) AccountDeletionFlow 모달 3단계 (안내 -> 명시적 확인 -> 완료 피드백)
    const deleteMyAccount = jest.fn(async () => ({scope: 'child' as const}));
    const onClose = jest.fn();
    const onCompleted = jest.fn();
    const onClearSessionHook = jest.fn();

    const {getByTestId, getByText} = render(
      <AccountDeletionFlow
        visible
        api={{
          deleteMyAccount,
        }}
        deletionOptions={{
          localAccountTag: 'child-u1',
          store: memoryStore(),
          clearOutbox: async () => {},
          onClearLocalSession: onClearSessionHook,
        }}
        onClose={onClose}
        onCompleted={onCompleted}
      />,
    );

    // 1단계: 삭제 범위 3종 한국어 안내
    expect(getByTestId('account-deletion-step-notice')).toBeTruthy();
    expect(getByTestId('account-deletion-scope-account')).toBeTruthy();
    expect(getByTestId('account-deletion-scope-family_room')).toBeTruthy();
    expect(getByTestId('account-deletion-scope-preferences')).toBeTruthy();

    // 2단계 이동
    fireEvent.press(getByTestId('account-deletion-next-btn'));
    expect(getByTestId('account-deletion-step-confirm')).toBeTruthy();

    // 체크·입력 전에는 제출 불가
    expect(getByTestId('account-deletion-submit-btn').props.accessibilityState?.disabled).toBe(
      true,
    );
    fireEvent.press(getByTestId('account-deletion-confirm-check'));
    fireEvent.changeText(
      getByTestId('account-deletion-confirm-input'),
      ACCOUNT_DELETION_CONFIRM_KEYWORD,
    );
    expect(getByTestId('account-deletion-submit-btn').props.accessibilityState?.disabled).toBe(
      false,
    );

    // 실행 -> RPC 호출 + 완료 피드백
    fireEvent.press(getByTestId('account-deletion-submit-btn'));
    await waitFor(() => {
      expect(deleteMyAccount).toHaveBeenCalledTimes(1);
      expect(onClearSessionHook).toHaveBeenCalledTimes(1);
      expect(getByTestId('account-deletion-done')).toBeTruthy();
      expect(getByText(/계정 탈퇴가 완료되었어요/)).toBeTruthy();
    });

    fireEvent.press(getByTestId('account-deletion-finish-btn'));
    expect(onCompleted).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);

    // 4) ChildStack 배선 확인 + ParentStack 도달 0% 확인
    const childStackSrc = fs.readFileSync(path.join(SRC_ROOT, 'app/ChildStack.tsx'), 'utf8');
    const childSettingsSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'features/child/ChildSettings.tsx'),
      'utf8',
    );
    expect(childStackSrc).toContain('ChildSubscriptionScreen');
    expect(childStackSrc).toContain('AccountDeletionFlow');
    expect(childSettingsSrc).toContain('child-settings-account-deletion');
    expect(childSettingsSrc).toContain('child-settings-subscription');
    expect(childSettingsSrc).not.toContain("navigate('DeleteAccount')");

    const parentVisited = Array.from(
      collectRuntimeGraph(path.join(SRC_ROOT, 'app/ParentStack.tsx')),
    ).map(f => path.relative(SRC_ROOT, f));
    expect(parentVisited.filter(f => f.startsWith('features/subscription/'))).toEqual([]);
    expect(parentVisited).not.toContain('features/account/AccountDeletionFlow.tsx');
    expect(parentVisited).not.toContain('features/account/accountDeletionService.ts');
  });

  test('C. iOS PrivacyInfo.xcprivacy(4대 API + pbxproj Resources 등록) · Info.plist(한국어 60초 마이크 + 비면제 암호화 false) · Android 15 Edge-to-Edge 검증', () => {
    // 1) iOS PrivacyInfo.xcprivacy: 4대 Required Reason APIs 전부 등록
    const privacyPath = path.join(APP_ROOT, 'ios/BumoJasik/PrivacyInfo.xcprivacy');
    const privacyXml = fs.readFileSync(privacyPath, 'utf8');
    expect(privacyXml).toContain('NSPrivacyAccessedAPICategoryUserDefaults');
    expect(privacyXml).toContain('<string>CA92.1</string>');
    expect(privacyXml).toContain('NSPrivacyAccessedAPICategoryFileTimestamp');
    expect(privacyXml).toContain('<string>C617.1</string>');
    expect(privacyXml).toContain('NSPrivacyAccessedAPICategorySystemBootTime');
    expect(privacyXml).toContain('<string>35F9.1</string>');
    expect(privacyXml).toContain('NSPrivacyAccessedAPICategoryDiskSpace');
    expect(privacyXml).toContain('<string>E174.1</string>');
    expect(privacyXml).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/);

    // 2) Xcode project.pbxproj: PrivacyInfo.xcprivacy 가 FileRef + BuildFile + Resources BuildPhase 에 모두 등록됨
    const pbxproj = fs.readFileSync(
      path.join(APP_ROOT, 'ios/BumoJasik.xcodeproj/project.pbxproj'),
      'utf8',
    );
    expect(pbxproj).toContain('PrivacyInfo.xcprivacy */ = {isa = PBXFileReference;');
    expect(pbxproj).toContain('PrivacyInfo.xcprivacy in Resources */ = {isa = PBXBuildFile;');
    const resourcesPhase = pbxproj.slice(
      pbxproj.indexOf('/* Begin PBXResourcesBuildPhase section */'),
      pbxproj.indexOf('/* End PBXResourcesBuildPhase section */'),
    );
    expect(resourcesPhase).toContain('PrivacyInfo.xcprivacy in Resources');

    // 3) iOS Info.plist: 한국어 60초 가족 목소리 엽서 마이크 권한 문구 + ITSAppUsesNonExemptEncryption=false
    const infoPlist = fs.readFileSync(path.join(APP_ROOT, 'ios/BumoJasik/Info.plist'), 'utf8');
    const micMatch = infoPlist.match(
      /<key>NSMicrophoneUsageDescription<\/key>\s*<string>([^<]+)<\/string>/,
    );
    expect(micMatch).not.toBeNull();
    expect(micMatch![1]).toContain('60초');
    expect(micMatch![1]).toContain('목소리 엽서');
    expect(micMatch![1]).toMatch(/[가-힣]/);
    expect(infoPlist).toMatch(/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);

    // 4) Android 15/16 (targetSdk >= 35) Edge-to-Edge 준수 검증
    const rootGradle = fs.readFileSync(path.join(APP_ROOT, 'android/build.gradle'), 'utf8');
    const targetSdkMatch = rootGradle.match(/targetSdkVersion\s*=\s*(\d+)/);
    expect(targetSdkMatch).not.toBeNull();
    expect(Number(targetSdkMatch![1])).toBeGreaterThanOrEqual(35);

    const mainActivity = fs.readFileSync(
      path.join(APP_ROOT, 'android/app/src/main/java/com/bumojasik/app/MainActivity.kt'),
      'utf8',
    );
    expect(mainActivity).toContain('import androidx.activity.enableEdgeToEdge');
    expect(mainActivity).toContain('enableEdgeToEdge(');
    expect(mainActivity).not.toMatch(/window\.statusBarColor\s*=|window\.navigationBarColor\s*=/);

    const styleFiles = [
      'android/app/src/main/res/values/styles.xml',
      'android/app/src/main/res/values-v29/styles.xml',
      'android/app/src/main/res/values-v35/styles.xml',
    ];
    for (const rel of styleFiles) {
      const xml = fs.readFileSync(path.join(APP_ROOT, rel), 'utf8');
      expect(xml).toContain('parent="Theme.AppCompat.Light.NoActionBar"');
      expect(xml).toContain('<item name="android:windowLightStatusBar">true</item>');
      expect(xml).not.toContain('android:statusBarColor');
      expect(xml).not.toContain('android:navigationBarColor');
    }
  });
});
