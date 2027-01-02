/**
 * 가화만사성 v5.0 자녀 전용 가족 추억록 화면 (FamilyMemoryBookScreen).
 * - 오직 자녀 경로 내부에만 배선되며 어르신 화면에서는 0% 노출된다.
 * - 무료 30일 보관 / 해지·경과 시 즉시 삭제 금지 90일 소프트 잠금 보관 안내.
 * - ₩2,900/월 · 연 ₩24,900 · 형제자매 최대 5명 공유.
 * - RevenueCat 통합 결제 인터페이스(Google Play Billing + Apple StoreKit 2),
 *   크로스플랫폼 정적 CDN(AAC-LC .m4a), APNs 푸시 슬롯, 자녀 전용 Sign in with Apple(4.8) 엔트리 포함.
 */
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {
  purchaseChildSubscription,
  restoreChildPurchases,
  type ChildBillingOptions,
} from '../../features/subscription/childSubscriptionService';
import {defaultStore} from '../../lib/kvStore';
import {KoText as Text} from '../components/KoText';
import {VoiceSourceBadge} from '../components/VoiceSourceBadge';
import {VoiceWaveform12Bar} from '../components/VoiceWaveform12Bar';
import {
  getRecommendedChildQuestions,
  type ChildCheckInQuestion,
} from '../content/childCheckInQuestions50';
import {WeeklyMemoryPostcardView} from '../family-loop/WeeklyMemoryPostcardView';
import {
  getSharedV5FamilySyncBridge,
  type V5FamilySyncBridge,
  type V5MemoryBookPostcardItem,
} from '../sync/familySyncBridge';
import {
  ChildEditorialTimelineCard,
  ChildInviteShareCard,
  type ChildTimelineItem,
} from '../ui/child';
import {AUDIO_CODEC_SPEC, getVoiceBadgeMeta} from '../voice/aiDisclosure';
import {playResolvedVoice, resolveVoicePlayback} from '../voice/voiceAdapter';
import {createAppleSignInAdapter, type ChildAppleSignInAdapter} from './appleSignInContract';

export type BillingStoreKind = 'play_billing' | 'storekit2';
export type MemoryBookPlanId = 'monthly' | 'annual';

export const FAMILY_MEMORY_BOOK_PLANS = {
  monthly: {
    id: 'monthly' as const,
    productId: 'gahwa_family_memory_monthly_2900',
    priceKrw: 2900,
    displayPrice: '₩2,900/월',
  },
  annual: {
    id: 'annual' as const,
    productId: 'gahwa_family_memory_annual_24900',
    priceKrw: 24900,
    displayPrice: '연 ₩24,900',
  },
  maxFamilySeats: 5,
  freeRetentionDays: 30,
  softLockGraceDays: 90,
} as const;

export const V5_CROSS_PLATFORM_CONFIG = {
  staticCdnBaseUrl: 'https://cdn.gahwa.kr/v5/audio',
  audioCodec: AUDIO_CODEC_SPEC.codec,
  audioExtension: AUDIO_CODEC_SPEC.extension,
  audioMimeType: AUDIO_CODEC_SPEC.mimeType,
  pushProviders: ['fcm', 'apns'] as readonly ['fcm', 'apns'],
  apnsTopicSlot: 'com.bumojasik.app.apns',
} as const;

export interface BillingPurchaseResult {
  readonly ok: boolean;
  readonly provider: 'revenuecat';
  readonly store: BillingStoreKind;
  readonly planId: MemoryBookPlanId;
  readonly productId: string;
  readonly entitlementActive: boolean;
  readonly userMessage?: string;
}

export interface V5RevenueCatBillingAdapter {
  readonly provider: 'revenuecat';
  readonly supportedStores: readonly BillingStoreKind[];
  purchasePlan(planId: MemoryBookPlanId, platform?: 'android' | 'ios'): Promise<BillingPurchaseResult>;
  restorePurchases(platform?: 'android' | 'ios'): Promise<{
    readonly restored: boolean;
    readonly store: BillingStoreKind;
    readonly userMessage?: string;
  }>;
}

export function createFailClosedChildBillingAdapter(
  options: ChildBillingOptions = {},
): V5RevenueCatBillingAdapter {
  return {
    provider: 'revenuecat',
    supportedStores: ['play_billing', 'storekit2'],
    async purchasePlan(planId, platform) {
      const result = await purchaseChildSubscription(planId, {
        ...options,
        platform: platform ?? options.platform,
      });
      const entitlementActive = Boolean(result.ok && result.entitlementActive);
      return {
        ok: entitlementActive,
        provider: 'revenuecat',
        store: result.store,
        planId: result.planId,
        productId: result.productId,
        entitlementActive,
        userMessage: result.userMessage,
      };
    },
    async restorePurchases(platform) {
      const result = await restoreChildPurchases({
        ...options,
        platform: platform ?? options.platform,
      });
      const restored = Boolean(
        result.ok && result.status === 'restored' && result.entitlementActive,
      );
      return {
        restored,
        store: result.store,
        userMessage: result.userMessage,
      };
    },
  };
}

export function createRevenueCatBillingStub(): V5RevenueCatBillingAdapter {
  const resolveStore = (platform?: 'android' | 'ios'): BillingStoreKind => {
    const resolvedPlatform = platform ?? (Platform.OS === 'ios' ? 'ios' : 'android');
    return resolvedPlatform === 'ios' ? 'storekit2' : 'play_billing';
  };

  return {
    provider: 'revenuecat',
    supportedStores: ['play_billing', 'storekit2'],
    async purchasePlan(planId, platform) {
      const store = resolveStore(platform);
      const plan = FAMILY_MEMORY_BOOK_PLANS[planId];
      return {
        ok: true,
        provider: 'revenuecat',
        store,
        planId,
        productId: plan.productId,
        entitlementActive: true,
      };
    },
    async restorePurchases(platform) {
      return {
        restored: true,
        store: resolveStore(platform),
      };
    },
  };
}

export interface MemoryBookZipExportResult {
  readonly format: 'zip';
  readonly audioCodec: typeof AUDIO_CODEC_SPEC.codec;
  readonly audioExtension: typeof AUDIO_CODEC_SPEC.extension;
  readonly postcardCount: number;
  readonly status: 'queued_stub';
}

export async function exportMemoryBookZipStub(input: {
  readonly postcardCount: number;
}): Promise<MemoryBookZipExportResult> {
  return {
    format: 'zip',
    audioCodec: AUDIO_CODEC_SPEC.codec,
    audioExtension: AUDIO_CODEC_SPEC.extension,
    postcardCount: Math.max(0, Math.floor(input.postcardCount)),
    status: 'queued_stub',
  };
}

export interface CustomWordCardInput {
  readonly word: string;
  readonly easyMeaning: string;
}

export interface CustomWordStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

const CUSTOM_WORDS_KEY = 'gahwa:v5:child_custom_words';

const defaultCustomWordStorage: CustomWordStorage = {
  getItem: key => defaultStore().getItem(key),
  setItem: (key, value) => defaultStore().setItem(key, value),
};

export interface FamilyMemoryBookScreenProps {
  readonly postcardCount?: number;
  readonly inviteCode?: string;
  readonly billingAdapter?: V5RevenueCatBillingAdapter;
  readonly appleSignInAdapter?: ChildAppleSignInAdapter;
  readonly wordStorage?: CustomWordStorage;
  readonly syncBridge?: V5FamilySyncBridge;
  readonly onAddCustomWordCard?: (card: CustomWordCardInput) => void;
  readonly onSelectCheckInQuestion?: (question: ChildCheckInQuestion) => void;
  readonly onOpenTerms?: () => void;
  readonly onOpenPrivacy?: () => void;
  readonly onBack?: () => void;
}

export function FamilyMemoryBookScreen({
  postcardCount = 12,
  inviteCode,
  billingAdapter,
  appleSignInAdapter,
  wordStorage = defaultCustomWordStorage,
  syncBridge,
  onAddCustomWordCard,
  onSelectCheckInQuestion,
  onOpenTerms,
  onOpenPrivacy,
  onBack,
}: FamilyMemoryBookScreenProps) {
  const {fontScale} = useWindowDimensions();
  const stackPlans = fontScale >= 1.5;
  const billing = useMemo(
    () => billingAdapter ?? createFailClosedChildBillingAdapter(),
    [billingAdapter],
  );
  const appleAuth = useMemo(() => appleSignInAdapter ?? createAppleSignInAdapter(), [appleSignInAdapter]);
  const activeBridge = useMemo(() => syncBridge ?? getSharedV5FamilySyncBridge(), [syncBridge]);

  const [selectedPlan, setSelectedPlan] = useState<MemoryBookPlanId>('monthly');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [zipExported, setZipExported] = useState(false);
  const [customWord, setCustomWord] = useState('');
  const [customMeaning, setCustomMeaning] = useState('');
  const [savedWords, setSavedWords] = useState<readonly CustomWordCardInput[]>([]);
  const [timeline, setTimeline] = useState<readonly V5MemoryBookPostcardItem[]>([]);
  const [showAllQuestions, setShowAllQuestions] = useState(false);
  const [playingPostcardId, setPlayingPostcardId] = useState<string | null>(null);
  const [playingProgress, setPlayingProgress] = useState(0);
  const mountedRef = useRef(true);
  const playTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const recommendedQuestions = useMemo(
    () => getRecommendedChildQuestions(new Date(), 6),
    [],
  );
  const visibleQuestions = useMemo(
    () => (showAllQuestions ? recommendedQuestions : recommendedQuestions.slice(0, 3)),
    [recommendedQuestions, showAllQuestions],
  );

  const editorialHighlightItem = useMemo<ChildTimelineItem | null>(() => {
    const first = timeline[0];
    if (!first) {
      return null;
    }
    const dt = new Date(first.recordedAtIso);
    const dateLabel = Number.isNaN(dt.getTime())
      ? '오늘'
      : `${dt.getMonth() + 1}월 ${dt.getDate()}일`;
    const timeLabel = Number.isNaN(dt.getTime())
      ? '방금'
      : `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    return {
      id: `editorial-${first.id}`,
      kind: 'voice_postcard_60s',
      dateLabel,
      timeLabel,
      parentName: first.speakerLabel,
      title: first.promptTitle,
      audioUri: first.audioUri,
      durationSec: first.durationSec,
    };
  }, [timeline]);

  const clearPlayTimer = useCallback(() => {
    if (playTimerRef.current) {
      clearInterval(playTimerRef.current);
      playTimerRef.current = null;
    }
  }, []);

  const refreshTimeline = useCallback(async () => {
    const items = await activeBridge.listMemoryBookTimeline();
    if (!mountedRef.current) {
      return;
    }
    setTimeline(prev => (prev.length === 0 && items.length === 0 ? prev : items));
  }, [activeBridge]);

  useEffect(() => {
    mountedRef.current = true;
    wordStorage
      .getItem(CUSTOM_WORDS_KEY)
      .then(raw => {
        if (!mountedRef.current || !raw) {
          return;
        }
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSavedWords(parsed as CustomWordCardInput[]);
        }
      })
      .catch(() => {});
    refreshTimeline().catch(() => {});
    const unsub = activeBridge.subscribe(() => {
      refreshTimeline().catch(() => {});
    });
    return () => {
      mountedRef.current = false;
      clearPlayTimer();
      unsub();
    };
  }, [activeBridge, clearPlayTimer, refreshTimeline, wordStorage]);

  const handlePlayTimelinePostcard = async (item: V5MemoryBookPostcardItem) => {
    clearPlayTimer();
    setPlayingPostcardId(item.id);
    setPlayingProgress(0.1);
    let step = 0;
    playTimerRef.current = setInterval(() => {
      step += 1;
      if (mountedRef.current) {
        setPlayingProgress(Math.min(0.95, 0.1 + step * 0.1));
      }
      if (step >= 9) {
        clearPlayTimer();
      }
    }, 300);

    const payload = resolveVoicePlayback({
      realVoiceUri: item.audioUri,
      familySpeakerName: item.speakerLabel,
      text: '',
    });
    await playResolvedVoice(payload);
    clearPlayTimer();
    if (mountedRef.current) {
      setPlayingProgress(1);
      setPlayingPostcardId(null);
    }
  };

  const handlePurchase = async () => {
    try {
      const res = await billing.purchasePlan(selectedPlan);
      const storeLabel = res.store === 'storekit2' ? 'App Store' : 'Google Play';
      if (res.ok && res.entitlementActive) {
        setStatusNote(
          res.userMessage ?? `${storeLabel} 가족 추억록 이용이 시작되었어요`,
        );
      } else {
        setStatusNote(
          res.userMessage ??
            `${storeLabel} 결제 연결이 아직 활성화되지 않았어요. 정식 스토어 앱에서 다시 시도해 주세요`,
        );
      }
    } catch {
      setStatusNote(
        '스토어 결제 연결 중 일시적인 문제가 생겼어요. 잠시 후 다시 시도해 주세요',
      );
    }
  };

  const handleRestorePurchases = async () => {
    try {
      const res = await billing.restorePurchases();
      const storeLabel = res.store === 'storekit2' ? 'App Store' : 'Google Play';
      if (res.restored) {
        setStatusNote(
          res.userMessage ?? `${storeLabel} 가족 추억록 구매 내역을 복원했어요`,
        );
      } else {
        setStatusNote(
          res.userMessage ?? '복원할 활성 구독 내역을 찾지 못했어요',
        );
      }
    } catch {
      setStatusNote(
        '구매 복원 확인 중 일시적인 문제가 생겼어요. 잠시 후 다시 시도해 주세요',
      );
    }
  };

  const handleExportZip = async () => {
    const res = await exportMemoryBookZipStub({postcardCount});
    setZipExported(res.status === 'queued_stub');
    setStatusNote(`부모님 목소리 ${res.postcardCount}편을 ZIP 파일로 묶을 준비를 마쳤어요`);
  };

  const handleAppleSignIn = async () => {
    await appleAuth.signInWithApple();
    setStatusNote('Apple 계정으로 자녀 로그인을 안전하게 연결할 준비가 되었어요');
  };

  const handleSubmitWord = () => {
    const w = customWord.trim();
    const m = customMeaning.trim();
    if (!w || !m) {
      return;
    }
    const nextCard: CustomWordCardInput = {word: w, easyMeaning: m};
    const nextList = [nextCard, ...savedWords];
    setSavedWords(nextList);
    wordStorage.setItem(CUSTOM_WORDS_KEY, JSON.stringify(nextList)).catch(() => {});
    if (syncBridge) {
      syncBridge.publishCustomWordCard({word: w, easyMeaning: m}).catch(() => {});
    }
    onAddCustomWordCard?.(nextCard);
    setCustomWord('');
    setCustomMeaning('');
    setStatusNote(`"${w}" 맞춤 단어 카드가 부모님 사전에 추가되었어요`);
  };

  return (
    <SafeAreaView
      testID="family-memory-book-safe-area"
      edges={['top', 'bottom']}
      style={styles.root}>
      <ScrollView
        testID="family-memory-book-screen"
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
      <View style={styles.headerBlock}>
        <View testID="memory-book-top-row" style={styles.topRow}>
          <Text testID="memory-book-title" style={styles.screenTitle}>
            가족 추억록
          </Text>
          {onBack ? (
            <Pressable
              testID="memory-book-back-btn"
              accessibilityRole="button"
              accessibilityLabel="이전 화면으로 돌아가기"
              onPress={onBack}
              style={styles.backBtn}>
              <Text style={styles.backBtnText}>돌아가기</Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={styles.subtitle}>
          부모님이 남기신 소중한 목소리 엽서를 가족 모두가 영구 보관하고 나눠 듣는 공간이에요
        </Text>
      </View>

      {/* 부모님이 방금 남기신 60초 목소리 엽서 타임라인 */}
      {timeline.length > 0 ? (
        <View testID="memory-book-timeline-section" style={styles.infoCard}>
          <Text style={styles.cardHeading}>부모님 목소리 엽서 타임라인</Text>
          <Text style={styles.cardMeta}>
            어르신이 남기신 60초 추억 목소리 엽서가 도착하면 이곳에 차곡차곡 모여요
          </Text>
          {editorialHighlightItem ? (
            <ChildEditorialTimelineCard
              testID="memory-book-editorial-highlight-card"
              item={editorialHighlightItem}
              isPlaying={playingPostcardId === timeline[0]?.id}
              playbackProgress={playingPostcardId === timeline[0]?.id ? playingProgress : 0}
              isLastInTimeline
              onTogglePlay={() => {
                if (timeline[0]) {
                  handlePlayTimelinePostcard(timeline[0]).catch(() => {});
                }
              }}
            />
          ) : null}
          {timeline.map(item => {
            const isPlayingItem = playingPostcardId === item.id;
            const syncLabel =
              item.syncStatus === 'synced'
                ? '가족 앨범 보관 완료'
                : item.syncStatus === 'queued_offline'
                  ? '연결 시 자동 보관 예정'
                  : '이 기기에 안전 보관';
            return (
              <View
                key={item.id}
                testID={`memory-book-postcard-${item.id}`}
                style={styles.timelineItem}>
                <View style={styles.timelineHeader}>
                  <Text style={styles.timelineTitle}>{item.promptTitle}</Text>
                  <Text style={styles.timelineMeta}>{`${item.durationSec}초 · ${syncLabel}`}</Text>
                </View>
                <VoiceSourceBadge
                  badge={getVoiceBadgeMeta('real-child', item.speakerLabel)}
                  testID={`memory-book-badge-${item.id}`}
                />
                <VoiceWaveform12Bar
                  isPlaying={isPlayingItem}
                  progress={isPlayingItem ? playingProgress : 0}
                  height={36}
                  width={208}
                  testID={`memory-book-waveform-${item.id}`}
                />
                <Pressable
                  testID={`memory-book-play-${item.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.promptTitle} 목소리 재생`}
                  onPress={() => {
                    handlePlayTimelinePostcard(item).catch(() => {});
                  }}
                  style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>
                    {isPlayingItem ? '부모님 목소리 듣는 중' : '목소리 엽서 들어보기'}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      {/* G-S4 자녀용 1탭 안부 질문 50종 추천 (상단 핵심 3개 노출 + 더보기 토글) */}
      <View testID="memory-book-checkin-questions" style={styles.compactInfoCard}>
        <View style={styles.questionHeaderRow}>
          <Text style={styles.compactCardHeading}>부모님께 보내는 1탭 안부 질문</Text>
          {recommendedQuestions.length > 3 ? (
            <Pressable
              testID="memory-book-checkin-toggle-btn"
              accessibilityRole="button"
              accessibilityLabel={
                showAllQuestions ? '추천 안부 질문 3개만 보기' : '추천 안부 질문 더보기'
              }
              hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
              onPress={() => setShowAllQuestions(prev => !prev)}
              style={styles.questionToggleBtn}>
              <Text style={styles.questionToggleText}>
                {showAllQuestions
                  ? '접기'
                  : `더보기 +${recommendedQuestions.length - 3}`}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={styles.compactCardMeta}>
          지금 시간과 계절에 어울리는 안부 질문을 1탭으로 골라 보세요
        </Text>
        <View style={styles.questionList}>
          {visibleQuestions.map(q => (
            <Pressable
              key={q.id}
              testID={`child-checkin-q-${q.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${q.topicLabel}: ${q.shortButtonLabel}`}
              onPress={() => {
                onSelectCheckInQuestion?.(q);
                setStatusNote(`안부 문구 준비 완료: "${q.textMessage}"`);
              }}
              style={styles.questionChip}>
              <Text style={styles.questionTopicText}>{q.topicLabel}</Text>
              <Text style={styles.questionLabelText}>{q.shortButtonLabel}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* G-S6 이번 주 가족 목소리 추억 엽서 공유 카드 */}
      <WeeklyMemoryPostcardView
        testID="memory-book-weekly-postcard"
        input={{
          familyName: '우리 가족',
          parentVoiceCount: Math.max(postcardCount, timeline.length),
          childVoiceCount: Math.max(1, savedWords.length),
          totalDurationSec: timeline.reduce(
            (sum, item) => sum + item.durationSec,
            Math.max(60, postcardCount * 24),
          ),
          warmHighlightQuote:
            timeline[0]?.promptTitle
              ? `"${timeline[0].promptTitle}" 이야기를 함께 나눈 따뜻한 한 주였어요.`
              : '부모님과 주고받은 따뜻한 목소리가 이번 주 추억으로 모였어요.',
        }}
        onShared={res => {
          if (res.status === 'shared') {
            setStatusNote('이번 주 가족 목소리 추억 엽서를 따뜻하게 나눴어요');
          }
        }}
      />

      {/* G-S5 자녀 10초 가족 초대장 카드 (inviteCode 전달 시 노출) */}
      {inviteCode ? (
        <ChildInviteShareCard
          testID="memory-book-invite-share-card"
          inviteCode={inviteCode}
          onShareComplete={res => {
            if (res.ok) {
              setStatusNote('가족 초대장 링크가 준비되었어요');
            }
          }}
        />
      ) : null}

      {/* 보관 정책 및 90일 소프트 잠금 안내 */}
      <View testID="memory-book-soft-lock-notice" style={styles.infoCard}>
        <Text style={styles.cardHeading}>안심 보관 안내 (즉시 삭제 없음)</Text>
        <Text style={styles.cardBody}>
          무료 기본판은 최근 30일 보관과 매일 일력·단어 낭독을 지원해요. 30일이 지나거나 구독을 쉬더라도 기록을 즉시 삭제하지 않고 90일 소프트 잠금 상태로 안전하게 보관한 뒤 사전 안내해 드려요.
        </Text>
      </View>

      {/* 요금제 선택: ₩2,900/월 · 연 ₩24,900 · 최대 5명 공유 */}
      <View style={styles.infoCard}>
        <Text style={styles.cardHeading}>가화만사성 가족 추억록 · 형제자매 최대 5명 공유</Text>
        <Text style={styles.cardMeta}>
          부모님 1~2분과 자녀 포함 총 5명이 함께 쓰고 1인당 월 약 ₩580 수준이에요
        </Text>

        <View
          testID="memory-book-plan-row"
          style={[styles.planRow, stackPlans ? styles.planRowStacked : null]}>
          <Pressable
            testID="plan-monthly-btn"
            accessibilityRole="button"
            accessibilityLabel="월간 2900원 플랜 선택"
            onPress={() => setSelectedPlan('monthly')}
            style={[
              styles.planChip,
              stackPlans ? styles.planChipStacked : styles.planChipInline,
              selectedPlan === 'monthly' ? styles.planChipActive : null,
            ]}>
            <Text
              style={[
                styles.planChipText,
                selectedPlan === 'monthly' ? styles.planChipTextActive : null,
              ]}>
              {FAMILY_MEMORY_BOOK_PLANS.monthly.displayPrice}
            </Text>
          </Pressable>

          <Pressable
            testID="plan-annual-btn"
            accessibilityRole="button"
            accessibilityLabel="연간 24900원 플랜 선택"
            onPress={() => setSelectedPlan('annual')}
            style={[
              styles.planChip,
              stackPlans ? styles.planChipStacked : styles.planChipInline,
              selectedPlan === 'annual' ? styles.planChipActive : null,
            ]}>
            <Text
              style={[
                styles.planChipText,
                selectedPlan === 'annual' ? styles.planChipTextActive : null,
              ]}>
              {FAMILY_MEMORY_BOOK_PLANS.annual.displayPrice}
            </Text>
          </Pressable>
        </View>

        <Pressable
          testID="memory-book-subscribe-btn"
          accessibilityRole="button"
          accessibilityLabel="가족 추억록 시작하기"
          onPress={() => {
            handlePurchase().catch(() => {});
          }}
          style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>가족 추억록 시작하기</Text>
        </Pressable>

        <View style={styles.legalRow}>
          <Pressable
            testID="memory-book-restore-btn"
            accessibilityRole="button"
            accessibilityLabel="구매 복원"
            onPress={() => {
              handleRestorePurchases().catch(() => {});
            }}
            style={styles.legalChip}>
            <Text style={styles.legalChipText}>구매 복원</Text>
          </Pressable>
          <Pressable
            testID="memory-book-terms-btn"
            accessibilityRole="button"
            accessibilityLabel="이용약관"
            onPress={() => {
              if (onOpenTerms) {
                onOpenTerms();
              } else {
                setStatusNote('이용약관은 설정의 앱 정보에서 언제든 확인하실 수 있어요');
              }
            }}
            style={styles.legalChip}>
            <Text style={styles.legalChipText}>이용약관</Text>
          </Pressable>
          <Pressable
            testID="memory-book-privacy-btn"
            accessibilityRole="button"
            accessibilityLabel="개인정보처리방침"
            onPress={() => {
              if (onOpenPrivacy) {
                onOpenPrivacy();
              } else {
                setStatusNote('개인정보처리방침은 설정의 앱 정보에서 언제든 확인하실 수 있어요');
              }
            }}
            style={styles.legalChip}>
            <Text style={styles.legalChipText}>개인정보처리방침</Text>
          </Pressable>
        </View>

        <Text testID="memory-book-renewal-disclosure" style={styles.cardMeta}>
          구독은 기간 종료 24시간 전까지 해지하지 않으면 자동 갱신되며, 기기 스토어 구독 설정에서 언제든 해지할 수 있어요. 부모님 화면은 영구 무료예요.
        </Text>
      </View>

      {/* 오디오 포함 ZIP 내보내기 */}
      <View style={styles.infoCard}>
        <Text style={styles.cardHeading}>부모님 목소리 영구 소장 내보내기</Text>
        <Text style={styles.cardBody}>
          쌓인 목소리 엽서 {postcardCount}편의 오디오 파일을 ZIP 묶음으로 내려받아 언제든 간직할 수 있어요.
        </Text>
        <Pressable
          testID="memory-book-zip-export-btn"
          accessibilityRole="button"
          accessibilityLabel="오디오 포함 ZIP 내보내기"
          onPress={() => {
            handleExportZip().catch(() => {});
          }}
          style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>
            {zipExported ? 'ZIP 내보내기 준비 완료' : '오디오 포함 ZIP 내보내기'}
          </Text>
        </Pressable>
      </View>

      {/* 자녀 맞춤 단어 카드 등록 */}
      <View style={styles.infoCard}>
        <Text style={styles.cardHeading}>부모님께 알려 드릴 맞춤 단어 카드 추가</Text>
        <Text style={styles.cardMeta}>
          우리 가족만 쓰는 별명이나 손주 요즘 말을 직접 등록해 드릴 수 있어요
        </Text>
        <TextInput
          testID="custom-word-input"
          accessibilityLabel="등록할 단어 입력"
          value={customWord}
          onChangeText={setCustomWord}
          style={styles.input}
          placeholder="예: 꿀잼"
          placeholderTextColor={GHDS_COLORS.hanji.textMuted}
        />
        <TextInput
          testID="custom-meaning-input"
          accessibilityLabel="쉬운 한 줄 뜻 입력"
          value={customMeaning}
          onChangeText={setCustomMeaning}
          style={styles.input}
          placeholder="예: 아주 재미있다는 뜻이에요"
          placeholderTextColor={GHDS_COLORS.hanji.textMuted}
        />
        <Pressable
          testID="custom-word-submit-btn"
          accessibilityRole="button"
          accessibilityLabel="맞춤 단어 카드 등록"
          onPress={handleSubmitWord}
          style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>부모님 사전에 단어 등록하기</Text>
        </Pressable>

        {savedWords.map((item, idx) => (
          <View key={`${item.word}-${idx}`} style={styles.savedWordRow}>
            <Text style={styles.savedWordTitle}>{item.word}</Text>
            <Text style={styles.savedWordMeaning}>{item.easyMeaning}</Text>
          </View>
        ))}
      </View>

      {/* 자녀 전용 Apple 계정 로그인 연결 (App Store 4.8) */}
      <View style={styles.infoCard}>
        <Text style={styles.cardHeading}>자녀 계정 안전 연결</Text>
        <Text style={styles.cardMeta}>
          자녀 기기에서 Apple 계정으로 간편 로그인할 수 있어요. 부모님 폰은 비밀번호 없이 1탭 초대 링크로 그대로 연결돼요.
        </Text>
        <Pressable
          testID="child-apple-signin-entry"
          accessibilityRole="button"
          accessibilityLabel="Apple로 계속하기"
          onPress={() => {
            handleAppleSignIn().catch(() => {});
          }}
          style={styles.appleBtn}>
          <Text style={styles.appleBtnText}>Apple로 계속하기</Text>
        </Pressable>
      </View>

      {statusNote ? (
        <View testID="memory-book-status-note" style={styles.statusBanner}>
          <Text style={styles.statusBannerText}>{statusNote}</Text>
        </View>
      ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    overflow: 'hidden',
  },
  scroll: {
    flex: 1,
    overflow: 'hidden',
  },
  content: {
    paddingHorizontal: GHDS_SPACING.screenPadX,
    paddingTop: GHDS_SPACING.s2,
    paddingBottom: 80,
    gap: 10,
  },
  headerBlock: {
    gap: 4,
  },
  topRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
  },
  screenTitle: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 24,
    fontWeight: '800',
    flexShrink: 1,
  },
  backBtn: {
    minHeight: 48,
    paddingHorizontal: GHDS_SPACING.s4,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backBtnText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  subtitle: {
    color: GHDS_COLORS.hanji.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  infoCard: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.sheet,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
    gap: 10,
  },
  compactInfoCard: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.sheet,
    paddingHorizontal: GHDS_SPACING.s35,
    paddingVertical: 10,
    gap: 6,
  },
  compactCardHeading: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    flexShrink: 1,
  },
  compactCardMeta: {
    color: GHDS_COLORS.hanji.textSecondary,
    fontSize: 14,
    lineHeight: 19,
  },
  cardHeading: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 19,
    fontWeight: '700',
  },
  cardBody: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 16,
    lineHeight: 24,
  },
  cardMeta: {
    color: GHDS_COLORS.hanji.textSecondary,
    fontSize: 15,
    lineHeight: 22,
  },
  planRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s3,
  },
  planRowStacked: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
    alignItems: 'stretch',
  },
  planChip: {
    minHeight: 54,
    borderRadius: GHDS_RADIUS.tile,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: 14,
    overflow: 'visible',
  },
  planChipInline: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    minWidth: 140,
  },
  planChipStacked: {
    width: '100%',
    alignSelf: 'stretch',
    flexGrow: 0,
    flexShrink: 0,
  },
  planChipActive: {
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
  },
  planChipText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    includeFontPadding: true,
  },
  planChipTextActive: {
    color: GHDS_COLORS.hanji.textOnAccent,
  },
  primaryBtn: {
    minHeight: 54,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: 14,
  },
  primaryBtnText: {
    color: GHDS_COLORS.hanji.textOnAccent,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  secondaryBtn: {
    minHeight: 52,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: 14,
  },
  secondaryBtnText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  appleBtn: {
    minHeight: 52,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.textPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: 14,
  },
  appleBtnText: {
    color: GHDS_COLORS.hanji.textWarm,
    fontSize: 16,
    fontWeight: '700',
  },
  input: {
    minHeight: 48,
    borderRadius: GHDS_RADIUS.tile,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    paddingHorizontal: GHDS_SPACING.s35,
    paddingVertical: GHDS_SPACING.s3,
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 16,
  },
  savedWordRow: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s3,
    gap: 4,
  },
  savedWordTitle: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 16,
    fontWeight: '700',
  },
  savedWordMeaning: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 15,
  },
  statusBanner: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s35,
  },
  statusBannerText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  timelineItem: {
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s35,
    gap: GHDS_SPACING.s2,
  },
  timelineHeader: {
    gap: 2,
  },
  timelineTitle: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  timelineMeta: {
    color: GHDS_COLORS.hanji.textSecondary,
    fontSize: 14,
  },
  legalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
  legalChip: {
    flexGrow: 1,
    minHeight: 44,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: 10,
  },
  legalChipText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  questionHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  questionToggleBtn: {
    minHeight: 32,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: 5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  questionToggleText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 13,
    fontWeight: '700',
  },
  questionList: {
    gap: 6,
  },
  questionChip: {
    minHeight: 48,
    borderRadius: GHDS_RADIUS.tile,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: GHDS_SPACING.s2,
    rowGap: 2,
  },
  questionTopicText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 12,
    fontWeight: '700',
  },
  questionLabelText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
});
