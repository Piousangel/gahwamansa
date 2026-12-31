import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Modal, StyleSheet, View} from 'react-native';
import {STAGE_A_SUNDAY_ARCHIVE, type SundayInterviewArchiveItem} from '../../data/stageADemoData';
import {
  fnv1a32Hex,
  getSharedFamilySyncAdapter,
  type FamilySyncAdapter,
} from '../../lib/syncConfig';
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
  GHDS_COLORS,
  GHDS_ELEVATION,
  GHDS_RADIUS,
  GHDS_SPACING,
} from '../../design-system';
import {
  StageAButton,
  StageACard,
  StageADivider,
  StageAInput,
  StageAScreen,
  StageAText,
  StageATouchChip,
  StageAWaveform,
} from '../../ui/stageA/Primitives';

export interface ChildDialectPolishSheetProps {
  readonly visible: boolean;
  readonly story?: SundayInterviewArchiveItem;
  readonly initialDraft?: string;
  readonly initialSlowClear?: boolean;
  readonly standalone?: boolean;
  readonly syncAdapter?: FamilySyncAdapter;
  readonly onClose?: () => void;
  readonly onSaved?: (polishedText: string) => void;
}

/**
 * 자녀 10초 방언·옛말 오타 교정 시트 (Stage B 핵심 UX).
 * - 상단 엄마 목소리 재생 바(0.85x 또렷 듣기 EQ 브리지 연동)
 * - 저신뢰 사투리/옛 어휘 원터치 교정 후보 칩
 * - 직접 수정 입력창 + "교정 마치고 영구 보관" 단일 CTA -> 가족 앨범 & 16쪽 소식지 p.15 즉시 동기화
 */
export function ChildDialectPolishSheet({
  visible,
  story = STAGE_A_SUNDAY_ARCHIVE[0],
  initialDraft,
  initialSlowClear = true,
  standalone = false,
  syncAdapter,
  onClose,
  onSaved,
}: ChildDialectPolishSheetProps) {
  const [draft, setDraft] = useState(initialDraft ?? story.rawTranscript);
  const [appliedMap, setAppliedMap] = useState<Record<string, string>>({});
  const [playing, setPlaying] = useState(false);
  const [slowClear, setSlowClear] = useState(initialSlowClear);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const audioRef = useRef<AudioClarityController | null>(null);

  const tokens: readonly LowConfidenceToken[] = useMemo(
    () => detectLowConfidenceTokens(story.rawTranscript),
    [story.rawTranscript],
  );

  // [M-4] 다른 주차 story로 전환될 때 이전 주차 draft/appliedMap 잔존 방지
  useEffect(() => {
    setDraft(initialDraft ?? story.rawTranscript);
    setAppliedMap({});
    setSavedNotice(null);
  }, [story.week, story.rawTranscript, initialDraft]);

  useEffect(() => {
    audioRef.current = createAudioClarityController({
      playbackRate: initialSlowClear ? 0.85 : 1.0,
      consonantBoostDb: initialSlowClear ? 4 : 0,
    });
    return () => {
      audioRef.current?.release().catch(() => {});
      audioRef.current = null;
    };
  }, [initialSlowClear]);

  if (!visible) {
    return null;
  }

  const handleTogglePlay = async () => {
    const ctrl = audioRef.current;
    if (!ctrl) {
      return;
    }
    if (playing) {
      await ctrl.stop();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    await ctrl.play(story.voiceUri, {
      playbackRate: slowClear ? 0.85 : 1.0,
      consonantBoostDb: slowClear ? 4 : 0,
    });
  };

  const handleToggleSlow = async () => {
    const next = !slowClear;
    setSlowClear(next);
    await audioRef.current?.setSlowClearMode(next);
  };

  const handleApplySuggestion = (token: LowConfidenceToken, replacement: string) => {
    const previousValue = appliedMap[token.id] ?? token.original;
    setDraft(prev => applyTokenCorrection(prev, previousValue, replacement));
    setAppliedMap(prev => ({...prev, [token.id]: replacement}));
    setSavedNotice(null);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const adapter = syncAdapter ?? getSharedFamilySyncAdapter();
      const normalized = (draft.trim() || story.editedTranscript).normalize('NFC');
      const res = await adapter.savePolishedTranscript({
        idempotencyKey: `polish-w${story.week}-${fnv1a32Hex(normalized)}`,
        familyId: 'family-gahwa-1',
        week: story.week,
        editedTranscript: normalized,
      });
      setSavedNotice(
        res.status === 'queued'
          ? '오프라인 대기열에 담겼어요. 연결되면 가족 앨범과 16쪽 소식지에 바로 반영돼요'
          : '교정 원고를 저장했어요. 가족 앨범과 이번 달 16쪽 소식지 15쪽에 바로 반영됐어요',
      );
      onSaved?.(normalized);
    } finally {
      setSaving(false);
    }
  };

  const header = (
    <View style={styles.headerRow} testID="dialect-polish-header">
      <View style={styles.headerTextCol}>
        <StageAText role="childHeading" tone="walnut" serif accessibilityRole="header">
          엄마 목소리 들으며 오타 다듬기
        </StageAText>
        <StageAText role="childMeta" tone="pine">
          {`${story.chapterTitle} · ${story.week}주차 · ${story.recordedDate}`}
        </StageAText>
      </View>
      {onClose ? (
        <StageAButton
          testID="dialect-polish-close"
          label="닫기"
          variant="paper"
          minHeight={GHDS_SPACING.touchChildMin}
          elder={false}
          onPress={onClose}
          style={styles.closeBtn}
        />
      ) : null}
    </View>
  );

  const body = (
    <StageAScreen
      testID="child-dialect-polish-sheet"
      header={header}
      contentPadding={16}
      gap={14}>
      <StageACard tone="sage" padding={16} gap={12} testID="dialect-audio-bar">
        <View style={styles.rowBetween}>
          <View style={styles.flexOne}>
            <StageAText role="childTitle" tone="pine">
              {`엄마 원본 목소리 · ${story.durationLabel}`}
            </StageAText>
            <StageAText role="childMeta" tone="muted">
              {story.question}
            </StageAText>
          </View>
        </View>

        <StageAWaveform active={playing} tone="pine" />

        <View style={styles.audioControlsRow}>
          <StageAButton
            testID="dialect-play-btn"
            label={playing ? '잠시 멈추기' : '목소리 듣기'}
            icon={playing ? 'pause' : 'volume'}
            variant="pine"
            minHeight={GHDS_SPACING.touchChildMin}
            elder={false}
            onPress={() => {
              handleTogglePlay().catch(() => {});
            }}
            style={styles.flexOne}
          />
          <StageAButton
            testID="dialect-slow-btn"
            label={slowClear ? '0.85x 또렷 켜짐' : '0.85x 또렷 끔'}
            variant="paper"
            selected={slowClear}
            minHeight={GHDS_SPACING.touchChildMin}
            elder={false}
            onPress={() => {
              handleToggleSlow().catch(() => {});
            }}
            style={styles.flexOne}
          />
        </View>

        <StageAText role="childMeta" tone="pine">
          변환 직후 음성 임시 데이터는 즉시 삭제되며 AI 학습에 사용하지 않아요
        </StageAText>
      </StageACard>

      <StageACard tone="white" padding={16} gap={12} testID="dialect-tokens-card">
        <View style={styles.sectionHead}>
          <StageAText role="childTitle" tone="primary">
            방언 · 옛말 한 번 눌러 바로 고치기
          </StageAText>
          <StageAText role="childMeta" tone="muted">
            {`확인이 필요한 표현 ${tokens.length}곳을 찾았어요`}
          </StageAText>
        </View>

        {tokens.map(token => {
          const chosen = appliedMap[token.id];
          return (
            <View key={token.id} style={styles.tokenBox} testID={`dialect-token-${token.id}`}>
              <View style={styles.tokenTopRow}>
                <StageAText role="childTitle" tone="walnut">
                  {`"${token.original}"`}
                </StageAText>
                <StageAText role="childMeta" tone={chosen ? 'pine' : 'muted'}>
                  {chosen ? `→ ${chosen} 적용됨` : token.dialectNote}
                </StageAText>
              </View>
              <View style={styles.suggestionRow}>
                {token.suggestions.map((sug, sIdx) => (
                  <StageATouchChip
                    key={sug}
                    testID={`dialect-chip-${token.id}-${sIdx}`}
                    label={sug}
                    selected={chosen === sug}
                    minHeight={GHDS_SPACING.touchChildMin}
                    onPress={() => handleApplySuggestion(token, sug)}
                  />
                ))}
              </View>
            </View>
          );
        })}
      </StageACard>

      <StageACard tone="white" padding={16} gap={10} testID="dialect-editor-card">
        <StageAText role="childTitle" tone="primary">
          직접 다듬어 적기
        </StageAText>
        <StageAText role="childMeta" tone="muted">
          저장하면 가족 앨범과 이번 달 16쪽 종이 소식지 15쪽 원고에 함께 반영됩니다
        </StageAText>
        <StageAInput
          testID="dialect-polish-input"
          value={draft}
          onChangeText={text => {
            setDraft(text);
            setSavedNotice(null);
          }}
          accessibilityLabel="엄마 일요일 이야기 교정 원고"
          multiline
        />
      </StageACard>

      <StageADivider />

      <View style={styles.ctaCol}>
        <StageAButton
          testID="dialect-polish-save-btn"
          label={saving ? '보관하는 중' : '교정 마치고 영구 보관'}
          icon="check"
          variant="pine"
          minHeight={GHDS_SPACING.touchChildPrimary}
          elder={false}
          disabled={saving}
          onPress={() => {
            handleSave().catch(() => {});
          }}
        />
        {savedNotice ? (
          <StageAText role="childMeta" tone="pine" align="center" testID="dialect-polish-saved-notice">
            {savedNotice}
          </StageAText>
        ) : null}
      </View>
    </StageAScreen>
  );

  if (standalone) {
    return body;
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalRoot}>{body}</View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTextCol: {
    flex: 1,
    gap: 3,
  },
  closeBtn: {
    paddingHorizontal: GHDS_SPACING.s35,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
  },
  flexOne: {flex: 1},
  audioControlsRow: {
    flexDirection: 'row',
    gap: GHDS_SPACING.s2,
  },
  sectionHead: {gap: 3},
  tokenBox: {
    backgroundColor: GHDS_COLORS.hanji.bgPrimary,
    borderRadius: GHDS_RADIUS.surface,
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
    padding: GHDS_SPACING.s3,
    gap: GHDS_SPACING.s2,
  },
  tokenTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  suggestionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
  ctaCol: {
    gap: GHDS_SPACING.s2,
    paddingBottom: GHDS_SPACING.s2,
  },
});
