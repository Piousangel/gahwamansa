/**
 * 가화만사성 v5.0 어르신 오늘의 일력 · 가족 새 소식 · 낱말 · 추억 · 놀이 허브 화면 (ParentDailyJoyScreen).
 * - 최상단에 자녀가 보낸 사진·목소리·오늘의 가족 낱말이 실시간/포그라운드 폴링으로 도착해
 *   부드러운 새 소식 배지와 12바 파형·출처 배지로 따뜻하게 반겨준다.
 * - 어르신 4대 핵심 경험(물리 한지 일력 찢기 · 30단어+가족 맞춤 낱말 터치 낭독 ·
 *   60초 추억 목소리 엽서 · 스트레스 0% 꽃잎 축하 두뇌 놀이)을 한지 팔레트와 큰 버튼(>= 56dp, 마이크 >= 72dp)으로 제공.
 * - 상업·가격·잠금·기술·업데이트 문구 0건.
 */
import React, {useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {Image, Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {SessionContext} from '../../state/session';
import {BrandSymbol} from '../../ui/assets/brandSymbol';
import {useSafeInsetsOptional} from '../../ui/safeInsets';
import {BrainJoyGames} from '../components/BrainJoyGames';
import {KoText as Text} from '../components/KoText';
import {TapWordCardModal} from '../components/TapWordCardModal';
import {TearOffCalendar} from '../components/TearOffCalendar';
import {VoicePostcardComposer} from '../components/VoicePostcardComposer';
import {VoiceSourceBadge} from '../components/VoiceSourceBadge';
import {VoiceWaveform12Bar} from '../components/VoiceWaveform12Bar';
import {getMorningTeacupWatercolor} from '../content/hanjiWatercolorRegistry';
import {getCalendarEntryForDate} from '../content/seasonalCalendar365';
import {
  getSeedWordsByCategory,
  type SeedWordCategory,
  type SeedWordEntry,
} from '../dictionary/seedWords';
import {getPromptForDate, type ReminiscencePrompt} from '../reminiscence/prompts';
import {
  createV5FamilySyncBridge,
  getSharedV5FamilySyncBridge,
  type V5CustomWordCard,
  type V5FamilyArrivalBundle,
  type V5FamilySyncBridge,
} from '../sync/familySyncBridge';
import {
  playResolvedVoice,
  resolveDynamicSeniorVoice,
  type VoiceBadgeMeta,
} from '../voice/voiceAdapter';

export interface ParentDailyJoyScreenProps {
  readonly syncBridge?: V5FamilySyncBridge;
  readonly onGoHome?: () => void;
}

const WORD_CATEGORIES: readonly {readonly key: SeedWordCategory; readonly label: string}[] = [
  {key: 'grandkid_slang', label: '손주 요즘 말'},
  {key: 'digital_health', label: '생활·건강 말'},
  {key: 'retro_nostalgia', label: '추억 옛말'},
] as const;

function customWordToSeedEntry(card: V5CustomWordCard): SeedWordEntry {
  return {
    id: card.id,
    word: card.word,
    category: 'grandkid_slang',
    categoryLabel: card.senderName ? `${card.senderName}님이 보낸 낱말` : '우리 가족 낱말',
    pronunciation: card.word,
    easyMeaning: card.easyMeaning,
    example: `가족과 "${card.word}" 이야기를 나누며 웃어 보세요`,
    studioAudioUri: '',
  };
}

export function ParentDailyJoyScreen({syncBridge, onGoHome}: ParentDailyJoyScreenProps) {
  const insets = useSafeInsetsOptional();
  const session = useContext(SessionContext);
  const bridge = useMemo<V5FamilySyncBridge>(() => {
    if (syncBridge) {
      return syncBridge;
    }
    if (session?.api) {
      return createV5FamilySyncBridge({
        api: session.api,
        connectedFamilyId: session.content?.linked ? 'linked-family' : null,
      });
    }
    return getSharedV5FamilySyncBridge();
  }, [session?.api, session?.content?.linked, syncBridge]);

  const [selectedWord, setSelectedWord] = useState<SeedWordEntry | null>(null);
  const [selectedWordSpeaker, setSelectedWordSpeaker] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<SeedWordCategory>('grandkid_slang');
  const [linkedWordPrompt, setLinkedWordPrompt] = useState<ReminiscencePrompt | null>(null);
  const [scrollLocked, setScrollLocked] = useState(false);
  const [arrivals, setArrivals] = useState<V5FamilyArrivalBundle | null>(null);
  const [arrivalPlaying, setArrivalPlaying] = useState(false);
  const [arrivalProgress, setArrivalProgress] = useState(0);
  const [arrivalBadge, setArrivalBadge] = useState<VoiceBadgeMeta | null>(null);
  const [morningArtFailed, setMorningArtFailed] = useState(false);

  const mountedRef = useRef(true);
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const postcardYRef = useRef(0);
  const arrivalTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const todayCalendar = useMemo(() => getCalendarEntryForDate(), []);
  const morningTeacupArt = useMemo(() => getMorningTeacupWatercolor(), []);
  const todayPrompt = useMemo(() => getPromptForDate(), []);
  const activePostcardPrompt = linkedWordPrompt ?? todayPrompt;
  const visibleWords = useMemo(
    () => getSeedWordsByCategory(selectedCategory),
    [selectedCategory],
  );

  const handleOpenWordMemoryPostcard = useCallback(
    (entry: SeedWordEntry, memoryQuestion: string) => {
      setSelectedWord(null);
      setSelectedWordSpeaker(null);
      setLinkedWordPrompt({
        id: `word-memory-${entry.id}`,
        eraLabel: `${entry.categoryLabel} · 추억 한마디`,
        seasonTag: todayPrompt.seasonTag,
        title: `'${entry.word}' 추억 이야기`,
        question: memoryQuestion,
        studioAudioUri: entry.studioAudioUri || todayPrompt.studioAudioUri,
      });
      if (postcardYRef.current > 0) {
        scrollViewRef.current?.scrollTo({
          y: Math.max(0, postcardYRef.current - GHDS_SPACING.s3),
          animated: true,
        });
      }
    },
    [todayPrompt.seasonTag, todayPrompt.studioAudioUri],
  );

  const clearArrivalTimer = useCallback(() => {
    if (arrivalTimerRef.current) {
      clearInterval(arrivalTimerRef.current);
      arrivalTimerRef.current = null;
    }
  }, []);

  const refreshArrivals = useCallback(async () => {
    const next = await bridge.fetchParentArrivals();
    if (!mountedRef.current) {
      return;
    }
    setArrivals(prev => {
      if (!prev && !next.latestLetter && next.customWords.length === 0) {
        return prev;
      }
      return next;
    });
  }, [bridge]);

  useEffect(() => {
    mountedRef.current = true;
    refreshArrivals().catch(() => {});
    const unsub = bridge.subscribe(() => {
      refreshArrivals().catch(() => {});
    });
    const stopPolling = bridge.startArrivalPolling({intervalMs: 30_000});
    return () => {
      mountedRef.current = false;
      clearArrivalTimer();
      unsub();
      stopPolling();
    };
  }, [bridge, clearArrivalTimer, refreshArrivals]);

  const handlePlayArrivedLetter = async () => {
    const letter = arrivals?.latestLetter;
    if (!letter) {
      return;
    }
    clearArrivalTimer();
    const payload = resolveDynamicSeniorVoice({
      realVoiceUri: letter.voiceUrl,
      familySpeakerName: letter.senderName,
      text: `${letter.senderName}님이 보낸 소식이에요. ${letter.caption}`,
    });
    setArrivalBadge(payload.voiceBadge);
    setArrivalPlaying(true);
    setArrivalProgress(0.1);

    let step = 0;
    arrivalTimerRef.current = setInterval(() => {
      step += 1;
      if (mountedRef.current) {
        setArrivalProgress(Math.min(0.95, 0.1 + step * 0.1));
      }
      if (step >= 9) {
        clearArrivalTimer();
      }
    }, 320);

    const res = await playResolvedVoice(payload);
    clearArrivalTimer();
    if (mountedRef.current) {
      if (res.voiceBadge) {
        setArrivalBadge(res.voiceBadge);
      }
      setArrivalProgress(1);
      setArrivalPlaying(false);
    }
    if (letter.unread) {
      bridge.markArrivalRead([letter.id]).catch(() => {});
    }
  };

  const latestLetter = arrivals?.latestLetter ?? null;
  const customWords = arrivals?.customWords ?? [];
  const showArrivalCard = Boolean(latestLetter || customWords.length > 0);

  return (
    <SafeAreaView
      testID="parent-daily-joy-screen"
      edges={['top', 'bottom']}
      style={styles.root}>
      <ScrollView
        ref={scrollViewRef}
        scrollEnabled={!scrollLocked}
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          {paddingBottom: Math.max(GHDS_SPACING.s6, insets.bottom + GHDS_SPACING.s5)},
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <View style={styles.headerBrandRow}>
            <BrandSymbol size={34} />
            <Text style={styles.title}>오늘의 가족 일력</Text>
          </View>
          {onGoHome ? (
            <Pressable
              testID="parent-daily-joy-home-btn"
              accessibilityRole="button"
              accessibilityLabel="홈으로 돌아가기"
              onPress={onGoHome}
              style={styles.homeBtn}>
              <Text style={styles.homeBtnText}>홈으로</Text>
            </Pressable>
          ) : null}
        </View>

        <View testID="daily-joy-solar-greeting-strip" style={styles.solarStrip}>
          {!morningArtFailed ? (
            <Image
              testID="daily-joy-morning-watercolor"
              source={morningTeacupArt.source}
              style={styles.solarThumb}
              resizeMode="cover"
              accessibilityLabel={morningTeacupArt.altKo}
              onError={() => setMorningArtFailed(true)}
            />
          ) : null}
          <View style={styles.solarTextWrap}>
            <Text style={styles.solarBadgeText}>
              {`${todayCalendar.currentSolarTerm.name} 절기 · ${todayCalendar.dailyMessage.themeLabel}`}
            </Text>
            <Text style={styles.solarMessageText}>{todayCalendar.primaryHanjiCopy}</Text>
          </View>
        </View>

        {/* 0. 자녀가 보낸 사진·목소리·오늘의 가족 낱말 최상단 도착 카드 */}
        {showArrivalCard ? (
          <View testID="daily-joy-family-arrival-card" style={styles.arrivalCard}>
            {arrivals?.hasNewArrival ? (
              <View testID="daily-joy-new-arrival-badge" style={styles.newArrivalBadge}>
                <View style={styles.newArrivalDot} accessible={false} />
                <Text style={styles.newArrivalBadgeText}>{arrivals.arrivalBadgeText}</Text>
              </View>
            ) : null}

            {latestLetter ? (
              <View style={styles.arrivalLetterWrap}>
                {latestLetter.photoUrl ? (
                  <Image
                    testID="daily-joy-arrival-photo"
                    source={{uri: latestLetter.photoUrl}}
                    style={styles.arrivalPhoto}
                    resizeMode="cover"
                    accessibilityLabel={`${latestLetter.senderName}님이 보낸 가족 사진`}
                  />
                ) : null}
                <Text style={styles.arrivalSender}>{`${latestLetter.senderName}님의 안부`}</Text>
                <Text style={styles.arrivalCaption}>{latestLetter.caption}</Text>

                {arrivalBadge ? <VoiceSourceBadge badge={arrivalBadge} /> : null}
                <VoiceWaveform12Bar
                  isPlaying={arrivalPlaying}
                  progress={arrivalProgress}
                  height={38}
                  width={216}
                />

                <Pressable
                  testID="daily-joy-arrival-play-btn"
                  accessibilityRole="button"
                  accessibilityLabel={`${latestLetter.senderName}님 소식 목소리로 듣기`}
                  onPress={() => {
                    handlePlayArrivedLetter().catch(() => {});
                  }}
                  style={styles.arrivalPlayBtn}>
                  <Text style={styles.arrivalPlayBtnText}>
                    {arrivalPlaying ? '따뜻하게 들려 드리는 중' : '가족 소식 목소리로 듣기'}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {customWords.length > 0 ? (
              <View testID="daily-joy-family-words-row" style={styles.familyWordsBox}>
                <Text style={styles.familyWordsHeading}>가족이 보내준 오늘의 낱말</Text>
                <View style={styles.wordGrid}>
                  {customWords.map(card => (
                    <Pressable
                      key={card.id}
                      testID={`daily-joy-custom-word-${card.word}`}
                      accessibilityRole="button"
                      accessibilityLabel={`가족이 보낸 ${card.word} 뜻과 발음 듣기`}
                      onPress={() => {
                        setSelectedWordSpeaker(card.senderName ?? null);
                        setSelectedWord(customWordToSeedEntry(card));
                      }}
                      style={styles.customWordChip}>
                      <Text style={styles.customWordChipText}>{card.word}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* 1. 물리 한지 종이 일력 찢기 (스크롤 잠금 중재 연동 + 오늘의 가족 메시지 연결) */}
        <TearOffCalendar
          realMorningVoiceUri={latestLetter?.voiceUrl}
          familyMessage={latestLetter?.caption}
          familySpeakerName={latestLetter?.senderName}
          onScrollLockChange={setScrollLocked}
        />

        {/* 2. 30단어 전 카테고리 터치 즉석 낭독·뜻 풀이 */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>오늘의 재미난 낱말 톡 눌러 듣기</Text>
          <Text style={styles.sectionSub}>
            궁금한 낱말을 톡 누르면 발음과 쉬운 뜻, 예문까지 다정하게 읽어 드려요
          </Text>

          <View style={styles.categoryRow}>
            {WORD_CATEGORIES.map(cat => {
              const active = selectedCategory === cat.key;
              return (
                <Pressable
                  key={cat.key}
                  testID={`daily-joy-cat-${cat.key}`}
                  accessibilityRole="button"
                  accessibilityState={{selected: active}}
                  accessibilityLabel={`${cat.label} 묶음 보기`}
                  onPress={() => setSelectedCategory(cat.key)}
                  style={[styles.categoryChip, active ? styles.categoryChipActive : null]}>
                  <Text
                    style={[
                      styles.categoryChipText,
                      active ? styles.categoryChipTextActive : null,
                    ]}>
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.wordGrid}>
            {visibleWords.map(item => (
              <Pressable
                key={item.id}
                testID={`daily-joy-word-${item.id}`}
                accessibilityRole="button"
                accessibilityLabel={`${item.word} 뜻과 발음 듣기`}
                onPress={() => {
                  setSelectedWordSpeaker(null);
                  setSelectedWord(item);
                }}
                style={styles.wordChip}>
                <Text style={styles.wordChipText}>{item.word}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* 3. 60~90년대 추억 회상 목소리 엽서 (단어 톡 추억질문 자연 연결 + 실사용 브리지 & 오프라인 큐 연동) */}
        <View
          onLayout={evt => {
            postcardYRef.current = evt.nativeEvent.layout.y;
          }}>
          <VoicePostcardComposer prompt={activePostcardPrompt} syncBridge={bridge} />
        </View>

        {/* 4. 스트레스 0% 두뇌 놀이 3종 */}
        <BrainJoyGames />
      </ScrollView>

      <TapWordCardModal
        visible={selectedWord !== null}
        wordEntry={selectedWord}
        familySpeakerName={selectedWordSpeaker}
        onOpenMemoryPostcard={handleOpenWordMemoryPostcard}
        onClose={() => {
          setSelectedWord(null);
          setSelectedWordSpeaker(null);
        }}
      />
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
    paddingTop: GHDS_SPACING.s4,
    paddingBottom: GHDS_SPACING.s6,
    gap: GHDS_SPACING.s5,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
  },
  headerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GHDS_SPACING.s3,
    flexShrink: 1,
  },
  title: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 26,
    fontWeight: '800',
    flexShrink: 1,
  },
  homeBtn: {
    minHeight: 56,
    minWidth: 96,
    paddingHorizontal: GHDS_SPACING.s4,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  homeBtnText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  solarStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GHDS_SPACING.s3,
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s35,
  },
  solarThumb: {
    width: 60,
    height: 60,
    borderRadius: GHDS_RADIUS.tile,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
  },
  solarTextWrap: {
    flex: 1,
    gap: 4,
  },
  solarBadgeText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 15,
    fontWeight: '700',
  },
  solarMessageText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 17,
    lineHeight: 25,
    fontWeight: '600',
  },
  arrivalCard: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.sheet,
    padding: GHDS_SPACING.s5,
    gap: GHDS_SPACING.s3,
  },
  newArrivalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    paddingHorizontal: GHDS_SPACING.s35,
    paddingVertical: GHDS_SPACING.s2,
    borderRadius: GHDS_RADIUS.capsule,
  },
  newArrivalDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
  },
  newArrivalBadgeText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 16,
    fontWeight: '700',
  },
  arrivalLetterWrap: {
    gap: GHDS_SPACING.s2,
  },
  arrivalPhoto: {
    width: '100%',
    height: 184,
    borderRadius: GHDS_RADIUS.photo,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
  },
  arrivalSender: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 18,
    fontWeight: '700',
  },
  arrivalCaption: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 20,
    lineHeight: 29,
    fontWeight: '600',
  },
  arrivalPlayBtn: {
    minHeight: 56,
    width: '100%',
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  arrivalPlayBtnText: {
    color: GHDS_COLORS.hanji.textOnAccent,
    fontSize: 18,
    fontWeight: '700',
  },
  familyWordsBox: {
    gap: GHDS_SPACING.s2,
    paddingTop: GHDS_SPACING.s2,
  },
  familyWordsHeading: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  customWordChip: {
    minHeight: 56,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    justifyContent: 'center',
    alignItems: 'center',
  },
  customWordChipText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 19,
    fontWeight: '800',
  },
  sectionCard: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.sheet,
    padding: GHDS_SPACING.s5,
    gap: GHDS_SPACING.s3,
  },
  sectionTitle: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 21,
    fontWeight: '800',
  },
  sectionSub: {
    color: GHDS_COLORS.hanji.textSecondary,
    fontSize: 17,
    lineHeight: 26,
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
  categoryChip: {
    minHeight: 56,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  categoryChipActive: {
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
  },
  categoryChipText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  categoryChipTextActive: {
    color: GHDS_COLORS.hanji.textOnAccent,
  },
  wordGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s3,
  },
  wordChip: {
    minHeight: 56,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  wordChipText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 19,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
