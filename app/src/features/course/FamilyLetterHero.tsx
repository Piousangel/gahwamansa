import React, {useEffect, type RefObject} from 'react';
import {StyleSheet, useWindowDimensions, View, type ImageSourcePropType} from 'react-native';
import {Button, Card, PolaroidPhotoCard, Text, VoiceWavePlayerCard, type ButtonHandle} from '../../ui/ds';
import {ds} from '../../ui/ds/roles';
import {Icon} from '../../ui/assets/icons';
import {resolveBundledPhotoSource} from '../../ui/assets/bundledPhotos';
import {copy} from '../../copy/copy';
import type {CachedCheer} from '../../lib/lastCheerCache';
import type {FamilyLetter} from '../types';
import {ReadAloudNotice, ttsText, useReadAloudAction} from './ReadAloud';
import {kstYmd} from './stamps';

const l = copy.letter;

function isTodayKst(iso: string): boolean {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    return false;
  }
  return kstYmd(new Date(ms)) === kstYmd();
}

export type FamilyLetterHeroProps = {
  cheer: CachedCheer | null;
  preview: boolean;
  /** B안 Phase B3-2: voicePhotoLetters 스위치 켬 시 수신된 가족 사진·음성 편지 */
  familyLetter?: FamilyLetter | null;
  photoUrl?: string | null;
  voiceUrl?: string | null;
  onMarkRead?: (letterId: string) => void;
  /** 연결 + 동의 완료 어르신에게 64dp '목소리로 바로 답장하기' 진입 버튼 제공 */
  onVoiceReply?: () => void;
  voiceReplyButtonRef?: RefObject<ButtonHandle | null>;
  /**
   * Phase 4 H1: 가족이 보낸 사진이 없을 때(voicePhotoLetters 꺼짐 출시 빌드 포함) 첫 폴드를 지키는 번들 옛 풍경 실사.
   * '가족이 보낸 사진'이라 거짓 표기하지 않도록 별도 testID·대체 글·칩('오늘의 옛 풍경')으로 렌더한다.
   */
  fallbackPhotoSource?: ImageSourcePropType | null;
};

// B안 Phase B1 + B3-2 + 12-27 v2 거실 리뉴얼: 어르신 홈 최상단 '오늘의 가족 편지' 카드.
// - PolaroidPhotoCard(-1.5deg, 4:3, 글래스 칩) + VoiceWavePlayerCard(24바 파형 + 64dp 남청 #174A8B) + 64dp 테라코타 #9B3215 답장.
// - fontScale >= 1.5 또는 폭 <= 320dp 에서는 장식 아이콘을 숨기고 수평/세로 스택으로 전환해 글자 꺾임을 막는다.
export function FamilyLetterHero({
  cheer,
  preview,
  familyLetter = null,
  photoUrl = null,
  voiceUrl = null,
  onMarkRead,
  onVoiceReply,
  voiceReplyButtonRef,
  fallbackPhotoSource = null,
}: FamilyLetterHeroProps) {
  const {width, fontScale} = useWindowDimensions();
  const compact = fontScale >= 1.5 || width <= 320;
  const activeLetter = preview ? null : familyLetter;
  const activeCheer = preview ? null : cheer;

  useEffect(() => {
    if (activeLetter && activeLetter.readAt === null && onMarkRead) {
      onMarkRead(activeLetter.id);
    }
  }, [activeLetter, onMarkRead]);

  const letterText = activeLetter ? copy.cheers[activeLetter.messageKey] : null;
  const spokenBody = letterText ?? (activeCheer ? activeCheer.text : preview ? l.unlinked_body : l.default_body);
  const shownBody = letterText ? `“${letterText}”` : activeCheer ? `“${activeCheer.text}”` : spokenBody;
  const chipLabel = activeLetter
    ? isTodayKst(activeLetter.sentAt)
      ? l.today_chip
      : l.saved_chip
    : activeCheer
      ? isTodayKst(activeCheer.sentAt) || isTodayKst(activeCheer.savedAt)
        ? l.today_chip
        : l.saved_chip
      : null;
  const read = useReadAloudAction(ttsText.letter(spokenBody), undefined, l.listen);
  const photoSource = activeLetter && photoUrl ? resolveBundledPhotoSource(photoUrl) : null;
  const hasVoiceAudio = !!(activeLetter && voiceUrl && activeLetter.voiceDurationMs);

  return (
    <Card tone="paper" testID="family-letter-hero">
      <View style={compact ? styles.headCol : styles.headRow} testID="family-letter-head">
        {compact ? null : (
          <View style={styles.badge} testID="family-letter-icon">
            <Icon name="icon-mail" size={24} color={ds.color.info} />
          </View>
        )}
        <View style={styles.titleRow}>
          <Text role="label" testID="family-letter-title">
            {l.title}
          </Text>
          {chipLabel ? (
            <View style={styles.chip} testID="family-letter-chip">
              <Text role="sub" tone="done">{chipLabel}</Text>
            </View>
          ) : null}
        </View>
      </View>
      {photoSource ? (
        <PolaroidPhotoCard
          source={photoSource}
          alt={l.photo_alt}
          aspect="16/10"
          embedded
          glassChip={l.photo_chip}
          caption={shownBody}
          captionTestID="family-letter-body"
          testID="family-letter-photo"
        />
      ) : fallbackPhotoSource ? (
        <PolaroidPhotoCard
          source={fallbackPhotoSource}
          alt={l.curated_photo_alt}
          aspect="16/10"
          embedded
          glassChip={l.curated_photo_chip}
          caption={shownBody}
          captionTestID="family-letter-body"
          testID="family-letter-curated-photo"
        />
      ) : (
        <Text role="bodyLg" testID="family-letter-body">
          {shownBody}
        </Text>
      )}
      {hasVoiceAudio && activeLetter && voiceUrl && activeLetter.voiceDurationMs ? (
        <VoiceWavePlayerCard
          audience="elder"
          sourceUri={voiceUrl}
          durationMs={activeLetter.voiceDurationMs}
          headingLabel={l.voice_heading}
          playLabel={l.voice_play}
          pauseLabel={l.voice_pause}
          loadingLabel={l.voice_loading}
          errorLabel={l.voice_play_failed}
          loudLabel={l.voice_loud}
          slowLabel={l.voice_slow}
          loudOnA11y={l.voice_loud_on_a11y}
          loudOffA11y={l.voice_loud_off_a11y}
          slowOnA11y={l.voice_slow_on_a11y}
          slowOffA11y={l.voice_slow_off_a11y}
          isNew={activeLetter.readAt === null}
          onFirstPlay={() => onMarkRead?.(activeLetter.id)}
          testID="family-letter-voice-play"
        />
      ) : null}
      {read.allowed && !hasVoiceAudio ? (
        <View style={styles.listenWrap} testID="family-letter-listen-wrap">
          <Button
            kind="secondary"
            size="inline"
            icon="icon-speaker"
            label={read.label}
            loading={read.busy}
            onPress={read.onPress}
            testID="family-letter-listen"
          />
          <ReadAloudNotice notice={read.notice} />
        </View>
      ) : null}
      {!preview && onVoiceReply ? (
        <View style={styles.replyWrap} testID="family-letter-reply-wrap">
          <Button
            kind="primary"
            accent="wood"
            size="dock"
            label={l.reply_button}
            onPress={onVoiceReply}
            buttonRef={voiceReplyButtonRef}
            testID="family-letter-voice-reply"
          />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  headRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6},
  headCol: {flexDirection: 'column', alignItems: 'flex-start', rowGap: 6},
  badge: {
    backgroundColor: ds.color.actionSoft,
    borderRadius: ds.radius.row,
    padding: 8,
  },
  titleRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4, flexShrink: 1},
  chip: {
    backgroundColor: ds.color.doneSoft,
    borderRadius: ds.radius.row,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  listenWrap: {gap: 8, marginTop: 4},
  replyWrap: {marginTop: 4, alignSelf: 'stretch'},
});
