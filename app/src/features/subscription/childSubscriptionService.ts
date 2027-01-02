/**
 * 자녀 전용 가족 구독 서비스 (Android Google Play Billing · iOS StoreKit 2 선택적 네이티브 브리지).
 * - 오직 ChildStack 경로에서만 사용한다 (ParentStack 도달 0%).
 * - 부모님 화면은 영구 무료이며 어떤 결제벽도 표시되지 않는다.
 * - 네이티브 결제 모듈 미연결 또는 오프라인 상태에서도 예외 없이 우아한 폴백을 반환한다.
 */
import {NativeModules, Platform} from 'react-native';

export type ChildSubscriptionStore = 'play_billing' | 'storekit2';
export type ChildSubscriptionPlanId = 'monthly' | 'annual';

export interface ChildSubscriptionPlanSpec {
  readonly id: ChildSubscriptionPlanId;
  readonly productId: string;
  readonly title: string;
  readonly priceKrw: number;
  readonly displayPrice: string;
  readonly billingCycleLabel: string;
  readonly maxSharedMembers: number;
  readonly perPersonMonthlyHint: string;
}

export const CHILD_SUBSCRIPTION_PLANS: Readonly<
  Record<ChildSubscriptionPlanId, ChildSubscriptionPlanSpec>
> = {
  monthly: {
    id: 'monthly',
    productId: 'gahwa_family_memory_monthly_2900',
    title: '가화 가족 추억록 월간 구독',
    priceKrw: 2900,
    displayPrice: '₩2,900/월',
    billingCycleLabel: '매월 자동 갱신',
    maxSharedMembers: 5,
    perPersonMonthlyHint: '가족 5명 공유 시 1인당 월 약 ₩580',
  },
  annual: {
    id: 'annual',
    productId: 'gahwa_family_memory_annual_24900',
    title: '가화 가족 추억록 연간 구독',
    priceKrw: 24900,
    displayPrice: '연 ₩24,900',
    billingCycleLabel: '매년 자동 갱신 (월간 대비 약 28% 절약)',
    maxSharedMembers: 5,
    perPersonMonthlyHint: '가족 5명 공유 시 1인당 월 약 ₩415',
  },
} as const;

export const CHILD_SUBSCRIPTION_MAX_FAMILY_MEMBERS = 5;

export interface NativeBillingBridgeLike {
  readonly purchaseSubscription?: (
    productId: string,
  ) => Promise<{
    readonly ok: boolean;
    readonly cancelled?: boolean;
    readonly transactionId?: string;
    readonly active?: boolean;
  }>;
  readonly restorePurchases?: () => Promise<{
    readonly ok: boolean;
    readonly restoredProductIds?: readonly string[];
  }>;
}

export type ChildPurchaseStatus =
  | 'purchased'
  | 'cancelled'
  | 'offline_fallback'
  | 'store_unavailable'
  | 'error';

export interface ChildPurchaseResult {
  readonly ok: boolean;
  readonly status: ChildPurchaseStatus;
  readonly store: ChildSubscriptionStore;
  readonly planId: ChildSubscriptionPlanId;
  readonly productId: string;
  readonly entitlementActive: boolean;
  readonly maxSharedMembers: number;
  readonly userMessage: string;
}

export type ChildRestoreStatus =
  | 'restored'
  | 'no_active_purchase'
  | 'offline_fallback'
  | 'store_unavailable'
  | 'error';

export interface ChildRestoreResult {
  readonly ok: boolean;
  readonly status: ChildRestoreStatus;
  readonly store: ChildSubscriptionStore;
  readonly restoredProductIds: readonly string[];
  readonly entitlementActive: boolean;
  readonly userMessage: string;
}

export interface ChildBillingOptions {
  readonly platform?: 'android' | 'ios';
  readonly isOnline?: () => boolean;
  readonly nativeBridge?: NativeBillingBridgeLike | null;
}

export function resolveBillingStore(platform?: 'android' | 'ios'): ChildSubscriptionStore {
  const resolved = platform ?? (Platform.OS === 'ios' ? 'ios' : 'android');
  return resolved === 'ios' ? 'storekit2' : 'play_billing';
}

export function resolveOptionalNativeBillingBridge(
  platform?: 'android' | 'ios',
): NativeBillingBridgeLike | null {
  const store = resolveBillingStore(platform);
  const modules = NativeModules as Record<string, unknown> | undefined;
  if (!modules) {
    return null;
  }
  const candidate =
    store === 'storekit2'
      ? modules.GahwaStoreKit2 ?? modules.GahwaBillingBridge
      : modules.GahwaPlayBilling ?? modules.GahwaBillingBridge;

  if (candidate && typeof candidate === 'object') {
    return candidate as NativeBillingBridgeLike;
  }
  return null;
}

export function getAutoRenewalDisclosure(platform?: 'android' | 'ios'): {
  readonly storeName: string;
  readonly summary: string;
  readonly cancellationSteps: string;
} {
  const store = resolveBillingStore(platform);
  if (store === 'storekit2') {
    return {
      storeName: 'App Store',
      summary:
        '구독은 현재 이용 기간이 끝나기 최소 24시간 전에 해지하지 않으면 동일한 요금으로 자동 갱신되며, Apple ID 계정으로 결제됩니다.',
      cancellationSteps:
        '해지 방법: iPhone 설정 > Apple 계정 > 구독 > 가화만사성에서 언제든 자동 갱신을 끌 수 있어요.',
    };
  }
  return {
    storeName: 'Google Play',
    summary:
      '구독은 현재 이용 기간이 끝나기 최소 24시간 전에 해지하지 않으면 동일한 요금으로 자동 갱신되며, Google Play 계정으로 결제됩니다.',
    cancellationSteps:
      '해지 방법: Google Play 스토어 > 프로필 > 결제 및 정기 결제 > 정기 결제에서 언제든 해지할 수 있어요.',
  };
}

export async function purchaseChildSubscription(
  planId: ChildSubscriptionPlanId = 'monthly',
  options: ChildBillingOptions = {},
): Promise<ChildPurchaseResult> {
  const store = resolveBillingStore(options.platform);
  const plan = CHILD_SUBSCRIPTION_PLANS[planId];
  const online = options.isOnline ? options.isOnline() : true;

  if (!online) {
    return {
      ok: false,
      status: 'offline_fallback',
      store,
      planId,
      productId: plan.productId,
      entitlementActive: false,
      maxSharedMembers: plan.maxSharedMembers,
      userMessage:
        '지금은 오프라인 상태예요. 인터넷에 연결되면 스토어에서 안전하게 구독을 진행할 수 있으며, 부모님 화면은 언제나 무료로 그대로 이용하실 수 있어요.',
    };
  }

  const bridge =
    options.nativeBridge !== undefined
      ? options.nativeBridge
      : resolveOptionalNativeBillingBridge(options.platform);

  if (!bridge?.purchaseSubscription) {
    const storeName = store === 'storekit2' ? 'App Store' : 'Google Play';
    return {
      ok: false,
      status: 'store_unavailable',
      store,
      planId,
      productId: plan.productId,
      entitlementActive: false,
      maxSharedMembers: plan.maxSharedMembers,
      userMessage: `${storeName} 결제 연결이 아직 활성화되지 않은 환경이에요. 정식 스토어 앱에서 ${plan.displayPrice} (가족 최대 ${plan.maxSharedMembers}명 공유) 구독을 시작할 수 있어요.`,
    };
  }

  try {
    const res = await bridge.purchaseSubscription(plan.productId);
    if (res.cancelled) {
      return {
        ok: false,
        status: 'cancelled',
        store,
        planId,
        productId: plan.productId,
        entitlementActive: false,
        maxSharedMembers: plan.maxSharedMembers,
        userMessage: '구독 결제를 취소했어요. 필요할 때 언제든 다시 시작할 수 있어요.',
      };
    }
    if (res.ok && res.active !== false) {
      return {
        ok: true,
        status: 'purchased',
        store,
        planId,
        productId: plan.productId,
        entitlementActive: true,
        maxSharedMembers: plan.maxSharedMembers,
        userMessage: `${plan.title}(가족 최대 ${plan.maxSharedMembers}명 공유) 이용이 시작되었어요.`,
      };
    }
    return {
      ok: false,
      status: 'error',
      store,
      planId,
      productId: plan.productId,
      entitlementActive: false,
      maxSharedMembers: plan.maxSharedMembers,
      userMessage: '스토어 결제 확인을 마치지 못했어요. 잠시 후 다시 시도해 주세요.',
    };
  } catch {
    return {
      ok: false,
      status: 'error',
      store,
      planId,
      productId: plan.productId,
      entitlementActive: false,
      maxSharedMembers: plan.maxSharedMembers,
      userMessage: '스토어 결제 연결 중 일시적인 문제가 생겼어요. 잠시 후 다시 시도해 주세요.',
    };
  }
}

/**
 * Apple App Store Guideline 3.1.1 필수: 이전 구독 구매 내역 복원.
 */
export async function restoreChildPurchases(
  options: ChildBillingOptions = {},
): Promise<ChildRestoreResult> {
  const store = resolveBillingStore(options.platform);
  const online = options.isOnline ? options.isOnline() : true;

  if (!online) {
    return {
      ok: false,
      status: 'offline_fallback',
      store,
      restoredProductIds: [],
      entitlementActive: false,
      userMessage:
        '오프라인 상태에서는 구매 내역을 확인할 수 없어요. 인터넷에 연결한 뒤 구매 복원을 다시 눌러 주세요.',
    };
  }

  const bridge =
    options.nativeBridge !== undefined
      ? options.nativeBridge
      : resolveOptionalNativeBillingBridge(options.platform);

  if (!bridge?.restorePurchases) {
    const storeName = store === 'storekit2' ? 'App Store' : 'Google Play';
    return {
      ok: false,
      status: 'store_unavailable',
      store,
      restoredProductIds: [],
      entitlementActive: false,
      userMessage: `${storeName} 구매 내역 조회가 아직 연결되지 않은 환경이에요. 정식 스토어 로그인 기기에서 구매 복원을 이용하실 수 있어요.`,
    };
  }

  try {
    const res = await bridge.restorePurchases();
    const restoredIds = res.restoredProductIds ? [...res.restoredProductIds] : [];
    const knownIds = new Set<string>([
      CHILD_SUBSCRIPTION_PLANS.monthly.productId,
      CHILD_SUBSCRIPTION_PLANS.annual.productId,
    ]);
    const hasFamilyPlan = restoredIds.some(id => knownIds.has(id));
    if (res.ok && hasFamilyPlan) {
      return {
        ok: true,
        status: 'restored',
        store,
        restoredProductIds: restoredIds,
        entitlementActive: true,
        userMessage: '이전 가족 추억록 구독 내역을 안전하게 복원했어요.',
      };
    }
    return {
      ok: true,
      status: 'no_active_purchase',
      store,
      restoredProductIds: restoredIds,
      entitlementActive: false,
      userMessage: '현재 계정에서 복원할 활성 구독 내역이 없어요.',
    };
  } catch {
    return {
      ok: false,
      status: 'error',
      store,
      restoredProductIds: [],
      entitlementActive: false,
      userMessage: '구매 복원 확인 중 일시적인 오류가 발생했어요. 잠시 후 다시 시도해 주세요.',
    };
  }
}
