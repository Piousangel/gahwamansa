import React, {useEffect, useMemo, useRef, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import type {SundayInterviewArchiveItem} from '../../data/stageADemoData';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {fnv1a32Hex, getSharedFamilySyncAdapter, type FamilySyncAdapter} from '../../lib/syncConfig';
import {
  createAudioClarityController,
  type AudioClarityController,
} from '../../native/audioClarityBridge';
import {
  applyTokenCorrection,
  detectLowConfidenceTokens,
  type LowConfidenceToken,
} from '../../shared/zeroRetentionStt';
import {
  HybridCapsule,
  HybridHairline,
  HybridText,
  HybridToneSurface,
} from '../../ui/hybrid/HybridPrimitives';
import {
  StageAButton,
  StageAInput,
  StageAScreen,
  StageAText,
  StageATouchChip,
  StageAWaveform,
} from '../../ui/stageA/Primitives';

export interface ChildSundayInboxScreenProps {
  readonly syncAdapter?: FamilySyncAdapter;
  readonly initialWeek?: number;
  readonly onBack?: () => void;
  readonly onAddedToBook?: (week: number, editedTranscript: string) => void;
}

/**
 * Day 6~7 신규 자녀 화면: 일요 구술 도착함 & 오타 다듬기.
 * - 어르신이 녹음한 일요일 구술 목록·음성 재생(0.85x 또렷 듣기) + 전사 텍스트(STT/로컬 목) 오타·사투리 교정 + [책자에 담기].
 * - [책자에 담기] 저장 시 단일 진실 소스(FamilySyncAdapter)를 통해 가족 앨범과 16쪽 한지 소식지 15쪽에 즉시 반영된다.
 */
export function ChildSundayInboxScreen({
  syncAdapter,
  initialWeek,
  onBack,
  onAddedToBook,
}: ChildSundayInboxScreenProps) {
  const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
  const [archive, setArchive] = useState<readonly SundayInterviewArchiveItem[]>(
    () => adapter.getSnapshot().sundayArchive,
  );
  const [selectedWeek, setSelectedWeek] = useState<number | null>(() => {
    if (initialWeek !== undefined) {
      return initialWeek;
    }
    const list = adapter.getSnapshot().sundayArchive;
    return (list.find(item => !item.reviewedByChild) ?? list[0])?.week ?? null;
  });
  const [playingWeek, setPlayingWeek] = useState<number | null>(null);
  const [slowClear, setSlowClear] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const audioRef = useRef<AudioClarityController | null>(null);

  useEffect(() => {
    setArchive(adapter.getSnapshot().sundayArchive);
    return adapter.subscribe(snap => {
      setArchive(snap.sundayArchive);
    });
  }, [adapter]);

  useEffect(() => {
    audioRef.current = createAudioClarityController({
      playbackRate: 0.85,
      consonantBoostDb: 4,
    });
    return () => {
      audioRef.current?.release().catch(() => {});
      audioRef.current = null;
    };
  }, []);

  const activeStory = useMemo(() => {
    if (archive.length === 0) {
      return null;
    }
    return (
      archive.find(item => item.week === selectedWeek) ??
      archive.find(item => !item.reviewedByChild) ??
      archive[0]
    );
  }, [archive, selectedWeek]);

  const [draft, setDraft] = useState(activeStory?.editedTranscript ?? activeStory?.rawTranscript ?? '');
  const [appliedMap, setAppliedMap] = useState<Record<string, string>>({});

  const activeStoryWeek = activeStory?.week ?? null;
  const activeStoryInitText = activeStory
    ? activeStory.reviewedByChild
      ? activeStory.editedTranscript
      : activeStory.rawTranscript
    : '';
  const prevWeekRef = useRef<number | null>(activeStoryWeek);

  useEffect(() => {
    if (prevWeekRef.current === activeStoryWeek) {
      return;
    }
    prevWeekRef.current = activeStoryWeek;
    setDraft(activeStoryInitText);
    setAppliedMap({});
    setSavedNotice(null);
  }, [activeStoryWeek, activeStoryInitText]);

  const tokens: readonly LowConfidenceToken[] = useMemo(
    () => (activeStory ? detectLowConfidenceTokens(activeStory.rawTranscript) : []),
    [activeStory],
  );

  const handleTogglePlay = async (story: SundayInterviewArchiveItem) => {
    const ctrl = audioRef.current;
    if (!ctrl) {
      return;
    }
    if (playingWeek === story.week) {
      await ctrl.stop();
      setPlayingWeek(null);
      return;
    }
    setPlayingWeek(story.week);
    await ctrl.play(story.voiceUri, {
      playbackRate: slowClear ? 0.85 : 1.0,
      consonantBoostDb: slowClear ? 4 : 0,
    });
  };

  const handleApplySuggestion = (token: LowConfidenceToken, replacement: string) => {
    const prevVal = appliedMap[token.id] ?? token.original;
    setDraft(prev => applyTokenCorrection(prev, prevVal, replacement));
    setAppliedMap(prev => ({...prev, [token.id]: replacement}));
    setSavedNotice(null);
  };

  const handleAddToBook = async () => {
    if (!activeStory || saving) {
      return;
    }
    setSaving(true);
    try {
      const normalized = (draft.trim() || activeStory.editedTranscript).normalize('NFC');
      const familyId = adapter.getSnapshot().familyProfile?.familyId ?? 'family-gahwa-1';
      await adapter.savePolishedTranscript({
        idempotencyKey: `inbox-polish-w${activeStory.week}-${fnv1a32Hex(normalized)}`,
        familyId,
        week: activeStory.week,
        editedTranscript: normalized,
      });
      setSavedNotice('오타를 다듬어 이번 달 16쪽 한지 소식지 15쪽에 바로 담았어요');
      onAddedToBook?.(activeStory.week, normalized);
    } finally {
      setSaving(false);
    }
  };

  const header = (
    <View style={styles.headerRow}>
      <View style={styles.headerTitleCol}>
        <HybridText variant="sectionHeading" accessibilityRole="header">
          일요 구술 도착함
        </HybridText>
        <HybridText variant="cardMeta">
          어르신 목소리를 듣고 오타·사투리를 다듬어 책자에 담아요
        </HybridText>
      </View>
      {onBack ? (
        <HybridCapsule
          testID="sunday-inbox-back-btn"
          variant="childTopPill"
          label="닫기"
          onPress={onBack}
        />
      ) : null}
    </View>
  );

  return (
    <StageAScreen
      testID="child-sunday-inbox-screen"
      header={header}
      contentPadding={GHDS_SPACING.screenPadX}
      gap={GHDS_SPACING.s4}>
      {archive.length === 0 ? (
        <HybridToneSurface
          testID="sunday-inbox-empty"
          tone="pressed"
          padding={GHDS_SPACING.s5}
          gap={GHDS_SPACING.s2}>
          <HybridText variant="cardTitle">아직 도착한 일요일 구술이 없어요</HybridText>
          <HybridText variant="cardBody">
            부모님이 일요일 인생 이야기를 녹음하시면 여기에 목소리와 받아쓰기 원고가 자동으로 도착해요
          </HybridText>
        </HybridToneSurface>
      ) : (
        <>
          <View style={styles.listSection} testID="sunday-inbox-list">
            <HybridText variant="eyebrow">{`도착한 구술 목록 (${archive.length}편)`}</HybridText>
            {archive.map(story => {
              const isSelected = activeStory?.week === story.week;
              const isPlaying = playingWeek === story.week;
              return (
                <HybridToneSurface
                  key={story.week}
                  testID={`sunday-inbox-item-${story.week}`}
                  tone={isSelected ? 'pressed' : 'hanji'}
                  padding={GHDS_SPACING.s35}
                  gap={GHDS_SPACING.s2}
                  style={isSelected ? styles.selectedCard : undefined}>
                  <View style={styles.rowBetween}>
                    <HybridText variant="cardMeta">
                      {`${story.recordedDate} · ${story.durationLabel}`}
                    </HybridText>
                    <View style={styles.badgeRow}>
                      {isSelected ? (
                        <View
                          testID={`sunday-inbox-selected-badge-${story.week}`}
                          style={styles.selectedBadge}>
                          <HybridText
                            variant="eyebrow"
                            colorOverride={GHDS_COLORS.hanji.textOnAccent}>
                            편집 중
                          </HybridText>
                        </View>
                      ) : null}
                      <HybridText
                        variant="eyebrow"
                        colorOverride={
                          story.reviewedByChild
                            ? GHDS_COLORS.hanji.textSecondary
                            : GHDS_COLORS.hanji.textAccent
                        }>
                        {story.reviewedByChild ? '책자 수록됨' : '오타 확인 대기'}
                      </HybridText>
                    </View>
                  </View>
                  <HybridText variant="cardTitle">{story.question}</HybridText>
                  <View style={styles.itemActions}>
                    <HybridCapsule
                      testID={`sunday-inbox-play-${story.week}`}
                      variant="waxMini"
                      icon={isPlaying ? 'pause' : 'play'}
                      label={isPlaying ? '멈춤' : '목소리 듣기'}
                      onPress={() => {
                        setSelectedWeek(story.week);
                        handleTogglePlay(story).catch(() => {});
                      }}
                    />
                    <HybridCapsule
                      testID={`sunday-inbox-select-${story.week}`}
                      variant={isSelected ? 'espresso' : 'hanjiPill'}
                      label={isSelected ? '다듬는 중' : '원고 다듬기'}
                      onPress={() => setSelectedWeek(story.week)}
                    />
                  </View>
                </HybridToneSurface>
              );
            })}
          </View>

          {activeStory ? (
            <HybridToneSurface
              testID="sunday-inbox-editor-card"
              padding={GHDS_SPACING.s4}
              gap={GHDS_SPACING.s3}>
              <View style={styles.rowBetween}>
                <HybridText variant="eyebrow">오타 · 사투리 다듬기</HybridText>
                <HybridCapsule
                  testID="sunday-inbox-clarity-toggle"
                  variant={slowClear ? 'pillTerracotta' : 'pill'}
                  selected={slowClear}
                  label={slowClear ? '0.85x 또렷 켜짐' : '1.0x 보통 속도'}
                  onPress={() => {
                    const next = !slowClear;
                    setSlowClear(next);
                    audioRef.current?.setSlowClearMode(next).catch(() => {});
                  }}
                />
              </View>

              <View testID="sunday-inbox-editor-target" style={styles.editorTargetBox}>
                <HybridText variant="cardTitle">{activeStory.question}</HybridText>
                <HybridText variant="cardMeta">
                  {`${activeStory.recordedDate} · ${activeStory.durationLabel}`}
                </HybridText>
              </View>

              <StageAWaveform active={playingWeek === activeStory.week} tone="pine" />

              {tokens.length > 0 ? (
                <View style={styles.tokensWrap}>
                  <HybridText variant="cardMeta">추천 교정 표현 (눌러서 바로 반영)</HybridText>
                  {tokens.map(token => (
                    <View key={token.id} style={styles.tokenRow}>
                      <HybridText variant="cardMeta">{`"${token.original}" →`}</HybridText>
                      {token.suggestions.map((sug, idx) => (
                        <StageATouchChip
                          key={sug}
                          testID={`sunday-inbox-token-${token.id}-${idx}`}
                          label={sug}
                          selected={appliedMap[token.id] === sug}
                          minHeight={GHDS_SPACING.touchChildMin}
                          onPress={() => handleApplySuggestion(token, sug)}
                        />
                      ))}
                    </View>
                  ))}
                </View>
              ) : null}

              <StageAInput
                testID="sunday-inbox-editor-input"
                value={draft}
                onChangeText={text => {
                  setDraft(text);
                  setSavedNotice(null);
                }}
                accessibilityLabel="일요 구술 전사 원고 교정 입력"
                multiline
              />

              <HybridHairline />

              <StageAButton
                testID="sunday-inbox-add-to-book-btn"
                label={saving ? '책자에 담는 중' : '책자에 담기'}
                icon="book"
                variant="pine"
                minHeight={GHDS_SPACING.touchChildPrimary}
                elder={false}
                disabled={saving}
                onPress={() => {
                  handleAddToBook().catch(() => {});
                }}
              />

              {savedNotice ? (
                <StageAText
                  testID="sunday-inbox-saved-notice"
                  role="childMeta"
                  tone="pine"
                  align="center">
                  {savedNotice}
                </StageAText>
              ) : null}
            </HybridToneSurface>
          ) : null}
        </>
      )}
    </StageAScreen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
  },
  headerTitleCol: {
    flex: 1,
    gap: 2,
  },
  listSection: {
    gap: GHDS_SPACING.s3,
  },
  selectedCard: {
    borderRadius: GHDS_RADIUS.tile,
    borderWidth: 2,
    borderColor: GHDS_COLORS.hanji.accentPrimary,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
  },
  selectedBadge: {
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s2,
    paddingVertical: 2,
  },
  editorTargetBox: {
    gap: 2,
    paddingBottom: GHDS_SPACING.s1,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
  itemActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
  tokensWrap: {
    gap: GHDS_SPACING.s2,
  },
  tokenRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
  },
});
