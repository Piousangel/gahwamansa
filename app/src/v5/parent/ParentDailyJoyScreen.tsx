/**
 * 가화만사성 v5.0 어르신 오늘의 일력 · 낱말 · 추억 · 놀이 허브 화면 (ParentDailyJoyScreen).
 * - 어르신 4대 핵심 경험(종이 일력 찢기 · 30단어 전 카테고리 터치 낭독 · 60초 추억 목소리 엽서 · 스트레스 0% 두뇌 놀이)을
 *   한지 팔레트와 큰 버튼(>= 56dp, 마이크 >= 72dp)으로 단정하게 제공한다.
 * - H-2: TearOffCalendar 드래그 중 ScrollView 스크롤 잠금 연동(scrollEnabled={!scrollLocked}).
 * - M-1: 3개 카테고리(손주 요즘 말 / 생활·건강 말 / 추억 옛말) 전환 칩으로 30단어 전체 접근.
 * - 상업·가격·잠금·의료 표현 0건.
 */
import React, {useMemo, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {BrainJoyGames} from '../components/BrainJoyGames';
import {KoText as Text} from '../components/KoText';
import {TapWordCardModal} from '../components/TapWordCardModal';
import {TearOffCalendar} from '../components/TearOffCalendar';
import {VoicePostcardComposer} from '../components/VoicePostcardComposer';
import {
  getSeedWordsByCategory,
  type SeedWordCategory,
  type SeedWordEntry,
} from '../dictionary/seedWords';
import {getPromptForDate} from '../reminiscence/prompts';

export interface ParentDailyJoyScreenProps {
  readonly onGoHome?: () => void;
}

const WORD_CATEGORIES: readonly {readonly key: SeedWordCategory; readonly label: string}[] = [
  {key: 'grandkid_slang', label: '손주 요즘 말'},
  {key: 'digital_health', label: '생활·건강 말'},
  {key: 'retro_nostalgia', label: '추억 옛말'},
] as const;

export function ParentDailyJoyScreen({onGoHome}: ParentDailyJoyScreenProps) {
  const [selectedWord, setSelectedWord] = useState<SeedWordEntry | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<SeedWordCategory>('grandkid_slang');
  const [scrollLocked, setScrollLocked] = useState(false);

  const todayPrompt = useMemo(() => getPromptForDate(), []);
  const visibleWords = useMemo(
    () => getSeedWordsByCategory(selectedCategory),
    [selectedCategory],
  );

  return (
    <SafeAreaView
      testID="parent-daily-joy-screen"
      edges={['top', 'bottom']}
      style={styles.root}>
      <ScrollView
        scrollEnabled={!scrollLocked}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>오늘의 가족 일력</Text>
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

        {/* 1. 물리 종이 일력 찢기 (스크롤 잠금 중재 연동) */}
        <TearOffCalendar onScrollLockChange={setScrollLocked} />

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
                onPress={() => setSelectedWord(item)}
                style={styles.wordChip}>
                <Text style={styles.wordChipText}>{item.word}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* 3. 60~90년대 추억 회상 목소리 엽서 */}
        <VoicePostcardComposer prompt={todayPrompt} />

        {/* 4. 스트레스 0% 두뇌 놀이 3종 */}
        <BrainJoyGames />
      </ScrollView>

      <TapWordCardModal
        visible={selectedWord !== null}
        wordEntry={selectedWord}
        onClose={() => setSelectedWord(null)}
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
