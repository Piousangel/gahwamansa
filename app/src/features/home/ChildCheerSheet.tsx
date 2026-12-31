// B안 Phase B3-2: 자녀 응원 시트 3탭([따뜻한 한마디] / [사진 + 한마디] / [목소리 응원 (15초)]).
// - voicePhotoLetters === true 일 때만 ChildHome 에서 사용된다(꺼짐 시 기존 4문구 Choice 시트 100% 유지).
// - 사진 탭: PhotoPickerModule(저장소 권한 0, EXIF 스트립 1080px JPEG) → mediaOutbox → uploadFamilyMedia + sendFamilyLetter.
// - 목소리 탭: VoiceRecorderModule(15초 하드캡 .m4a, 미리듣기·다시녹음) → mediaOutbox → uploadFamilyMedia + sendFamilyLetter.
// - DS v4 규칙 준수: ui/ds + ui/SegmentTabs + ui/FamilyMediaPhoto + ui/VoicePlayBar 만 사용(하드코딩 hex/fontSize/height 0).
import React, {useCallback, useEffect, useRef, useState, type RefObject} from 'react';
import {AppState, StyleSheet, View} from 'react-native';
import {audio} from '../../audio/instance';
import {formatVoiceTime} from '../../audio/voicePlayer';
import {copy, withTitle} from '../../copy/copy';
import {FAMILY_PHOTO_MIME, FAMILY_VOICE_MIME} from '../../api/contract/familyLetters';
import {deleteLocalMediaFile} from '../../native/mediaCache';
import {photoPicker, type PickedPhoto} from '../../native/photoPicker';
import {
  MAX_VOICE_DURATION_MS,
  VoiceRecorderError,
  voiceRecorder,
  type VoiceRecordingResult,
} from '../../native/voiceRecorder';
import {submitChildFamilyLetter} from '../../shared/familyMediaOutbox';
import {announce} from '../../ui/a11y';
import type {IconName} from '../../ui/assets/icons';
import {
  GHDS_COLORS,
  GHDS_DURATIONS,
  GHDS_RADIUS,
  GHDS_SPACING,
} from '../../design-system';
import {AudienceProvider, Button, Choice, Sheet, Text} from '../../ui/ds';
import {GhdsText} from '../../ui/ghds/GhdsText';
import {FamilyMediaPhoto} from '../../ui/FamilyMediaPhoto';
import {SegmentTabs, type SegmentTabItem} from '../../ui/SegmentTabs';
import {useToast} from '../../ui/Toast';
import {VoicePlayBar} from '../../ui/VoicePlayBar';
import {CHILD_CHEER_KEYS, type Api, type CheerKey, type ChildParent} from '../types';

const c = copy.child;
const l = c.letter;
const TICK_MS = GHDS_DURATIONS.voiceRecordTickMs;

export type CheerSheetTab = 'text' | 'photo' | 'voice';

const TABS: readonly SegmentTabItem<CheerSheetTab>[] = [
  {key: 'text', label: l.tab_text},
  {key: 'photo', label: l.tab_photo},
  {key: 'voice', label: l.tab_voice},
];

const CHEER_ICON = {
  love_you: 'icon-sun',
  warm_day: 'icon-teacup',
  thanks_always: 'icon-sprout',
  peaceful_day: 'icon-note',
} as const satisfies Record<(typeof CHILD_CHEER_KEYS)[number], IconName>;

export type ChildCheerSheetProps = {
  visible: boolean;
  api: Pick<Api, 'accountTag' | 'uploadFamilyMedia' | 'saveParentVoiceReply' | 'sendFamilyLetter'>;
  targets: ChildParent[];
  onClose: () => void;
  onSelectTextCheer: (key: (typeof CHILD_CHEER_KEYS)[number]) => void;
  onMediaSent?: () => void;
  returnFocusRef: RefObject<unknown>;
  /** 초기 선택 탭 (기본 'text', 10초 사진·목소리 보내기 및 대화 소재 넣기에서 'photo'/'voice' 지정) */
  initialTab?: CheerSheetTab;
  /** 목소리 탭 상단에 띄울 맞춤 대화 소재 대본 */
  voiceScriptPrompt?: string | null;
  testID?: string;
};

export function ChildCheerSheet({
  visible,
  api,
  targets,
  onClose,
  onSelectTextCheer,
  onMediaSent,
  returnFocusRef,
  initialTab = 'text',
  voiceScriptPrompt = null,
  testID = 'sheet',
}: ChildCheerSheetProps) {
  const {show} = useToast();
  const [tab, setTab] = useState<CheerSheetTab>('text');
  const [caption, setCaption] = useState<CheerKey>('love_you');
  const [targetId, setTargetId] = useState<string>(targets[0]?.parentId ?? '');
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [recorded, setRecorded] = useState<VoiceRecordingResult | null>(null);
  const [sending, setSending] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const targetsRef = useRef(targets);
  targetsRef.current = targets;
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const prevVisibleRef = useRef(false);
  const photoRef = useRef<PickedPhoto | null>(null);
  photoRef.current = photo;
  const recordedRef = useRef<VoiceRecordingResult | null>(null);
  recordedRef.current = recorded;
  const recordingRef = useRef(false);
  recordingRef.current = recording;
  const queuedUriRef = useRef<string | null>(null);
  const inFlightUriRef = useRef<string | null>(null);
  const startingRef = useRef(false);
  const stoppingRef = useRef(false);
  const sendingRef = useRef(false);
  const mountedRef = useRef(true);
  const startedAtRef = useRef(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (tickRef.current !== null) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (autoStopRef.current !== null) {
      clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
  }, []);

  const cleanupTempMedia = useCallback(async () => {
    clearTimers();
    if (recordingRef.current) {
      recordingRef.current = false;
      await voiceRecorder().cancelRecording().catch(() => {});
    }
    const p = photoRef.current;
    // M-4: 전송 중(sendingRef / inFlightUriRef)이거나 아웃박스 적재 완료(queuedUriRef)된 파일은 삭제하지 않는다
    if (p && queuedUriRef.current !== p.uri && (!sendingRef.current || inFlightUriRef.current !== p.uri) && inFlightUriRef.current !== p.uri) {
      photoRef.current = null;
      await deleteLocalMediaFile(p.uri).catch(() => {});
    }
    const r = recordedRef.current;
    if (r && queuedUriRef.current !== r.uri && (!sendingRef.current || inFlightUriRef.current !== r.uri) && inFlightUriRef.current !== r.uri) {
      recordedRef.current = null;
      await deleteLocalMediaFile(r.uri).catch(() => {});
    }
  }, [clearTimers]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanupTempMedia().catch(() => {});
    };
  }, [cleanupTempMedia]);

  // H-3: 녹음 중 백그라운드 이탈 시 진행 중인 녹음·타이머를 즉시 취소 정리한다
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (s !== 'active' && recordingRef.current) {
        clearTimers();
        recordingRef.current = false;
        setRecording(false);
        setElapsedMs(0);
        voiceRecorder().cancelRecording().catch(() => {});
      }
    });
    return () => sub.remove();
  }, [clearTimers]);

  // H-2: 시트 전체 초기화는 visible 이 false -> true 로 열릴 때만 수행(열린 중 부모 리렌더 시 상태 보존)
  useEffect(() => {
    const wasVisible = prevVisibleRef.current;
    prevVisibleRef.current = visible;
    if (visible && !wasVisible) {
      queuedUriRef.current = null;
      inFlightUriRef.current = null;
      startingRef.current = false;
      stoppingRef.current = false;
      setTab(initialTab);
      setCaption('love_you');
      setTargetId(targetsRef.current[0]?.parentId ?? '');
      setPhoto(null);
      setRecording(false);
      setElapsedMs(0);
      setRecorded(null);
      setSending(false);
      setErrorText(null);
    } else if (!visible && wasVisible) {
      cleanupTempMedia().catch(() => {});
    }
  }, [visible, initialTab, cleanupTempMedia]);

  // H-2: targets 목록 변경에 따른 targetId 보정은 시트 상태를 초기화하지 않고 별도로 처리한다
  useEffect(() => {
    if (targets.length === 0) {
      return;
    }
    if (!targets.some(t => t.parentId === targetId)) {
      setTargetId(targets[0].parentId);
    }
  }, [targets, targetId]);

  const handleClose = useCallback(() => {
    cleanupTempMedia().catch(() => {});
    onClose();
  }, [cleanupTempMedia, onClose]);

  const handleSelectTab = useCallback(
    (next: CheerSheetTab) => {
      if (next === tab || sending || sendingRef.current) {
        return;
      }
      setErrorText(null);
      // M-3: 탭을 떠날 때 미전송 사진·녹음 임시 파일을 즉시 파기해 family-media-cache 누수를 막는다
      if (tab === 'photo' && photoRef.current) {
        const prevPhoto = photoRef.current;
        photoRef.current = null;
        setPhoto(null);
        deleteLocalMediaFile(prevPhoto.uri).catch(() => {});
      }
      if (tab === 'voice') {
        if (recordingRef.current) {
          clearTimers();
          recordingRef.current = false;
          setRecording(false);
          setElapsedMs(0);
          voiceRecorder().cancelRecording().catch(() => {});
        }
        if (recordedRef.current) {
          const prevRec = recordedRef.current;
          recordedRef.current = null;
          setRecorded(null);
          setElapsedMs(0);
          deleteLocalMediaFile(prevRec.uri).catch(() => {});
        }
      }
      setTab(next);
    },
    [tab, sending, clearTimers],
  );

  const handlePickPhoto = useCallback(async () => {
    setErrorText(null);
    try {
      const picked = await photoPicker().pickPhoto();
      if (!mountedRef.current || !picked) {
        return;
      }
      const prev = photoRef.current;
      setPhoto(picked);
      if (prev && prev.uri !== picked.uri) {
        await deleteLocalMediaFile(prev.uri).catch(() => {});
      }
    } catch {
      if (mountedRef.current) {
        setErrorText(l.media_failed);
        announce(l.media_failed);
      }
    }
  }, []);

  const handleRemovePhoto = useCallback(async () => {
    const prev = photoRef.current;
    setPhoto(null);
    photoRef.current = null;
    setErrorText(null);
    if (prev) {
      await deleteLocalMediaFile(prev.uri).catch(() => {});
    }
  }, []);

  const handleStopVoice = useCallback(async () => {
    if (stoppingRef.current || !recordingRef.current) {
      return;
    }
    stoppingRef.current = true;
    clearTimers();
    try {
      const res = await voiceRecorder().stopRecording();
      if (!mountedRef.current) {
        await deleteLocalMediaFile(res.uri).catch(() => {});
        return;
      }
      setRecording(false);
      setRecorded(res);
      setElapsedMs(res.durationMs);
      setErrorText(null);
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      setRecording(false);
      setElapsedMs(0);
      const msg = err instanceof VoiceRecorderError && err.code === 'too_short' ? l.too_short : l.media_failed;
      setErrorText(msg);
      announce(msg);
    } finally {
      stoppingRef.current = false;
    }
  }, [clearTimers]);

  const handleStartVoice = useCallback(async () => {
    // M-4: 권한 다이얼로그 대기 중 연타 재진입 차단(타이머·녹음 누수 방지)
    if (startingRef.current || recordingRef.current) {
      return;
    }
    startingRef.current = true;
    setErrorText(null);
    try {
      const prev = recordedRef.current;
      if (prev) {
        setRecorded(null);
        recordedRef.current = null;
        await deleteLocalMediaFile(prev.uri).catch(() => {});
      }
      await audio().stopAll().catch(() => {});
      await voiceRecorder().startRecording(MAX_VOICE_DURATION_MS);
      if (!mountedRef.current || !visibleRef.current) {
        await voiceRecorder().cancelRecording().catch(() => {});
        return;
      }
      clearTimers();
      startedAtRef.current = Date.now();
      setElapsedMs(0);
      recordingRef.current = true;
      setRecording(true);
      tickRef.current = setInterval(() => {
        const next = Math.min(MAX_VOICE_DURATION_MS, Math.max(0, Date.now() - startedAtRef.current));
        setElapsedMs(next);
      }, TICK_MS);
      autoStopRef.current = setTimeout(() => {
        handleStopVoice().catch(() => {});
      }, MAX_VOICE_DURATION_MS);
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      const denied = err instanceof VoiceRecorderError && err.code === 'permission_denied';
      const msg = denied ? l.permission_denied : l.media_failed;
      setErrorText(msg);
      announce(msg);
    } finally {
      startingRef.current = false;
    }
  }, [clearTimers, handleStopVoice]);

  const handleSendMedia = useCallback(async () => {
    if (sending || sendingRef.current || targets.length === 0) {
      return;
    }
    const isPhoto = tab === 'photo';
    const media = isPhoto ? photoRef.current : recordedRef.current;
    if (!media) {
      return;
    }
    sendingRef.current = true;
    inFlightUriRef.current = media.uri;
    setSending(true);
    setErrorText(null);
    const target = targets.find(t => t.parentId === targetId) ?? targets[0];
    const titleLabel = target.title;
    try {
      const res = await submitChildFamilyLetter(api, {
        targetParentId: target.parentId,
        captionKey: caption,
        localUri: media.uri,
        mimeType: isPhoto ? FAMILY_PHOTO_MIME : FAMILY_VOICE_MIME,
        sizeBytes: media.sizeBytes,
        durationMs: isPhoto ? undefined : (media as VoiceRecordingResult).durationMs,
      });
      if (!mountedRef.current) {
        return;
      }
      if (res.status === 'sent') {
        queuedUriRef.current = media.uri;
        setPhoto(null);
        setRecorded(null);
        onMediaSent?.();
        onClose();
        show({text: withTitle(l.sent, titleLabel)});
      } else if (res.status === 'queued') {
        queuedUriRef.current = media.uri;
        setPhoto(null);
        setRecorded(null);
        onMediaSent?.();
        onClose();
        show({text: withTitle(l.queued_offline, titleLabel)});
      } else {
        if (isPhoto) {
          setPhoto(null);
        } else {
          setRecorded(null);
        }
        const msg = res.reason === 'daily_limit' ? l.daily_limit : l.media_failed;
        setErrorText(msg);
        announce(msg);
      }
    } catch {
      if (mountedRef.current) {
        setErrorText(l.media_failed);
        announce(l.media_failed);
      }
    } finally {
      sendingRef.current = false;
      if (mountedRef.current) {
        setSending(false);
      }
    }
  }, [api, caption, onClose, onMediaSent, sending, show, tab, targetId, targets]);

  const footer =
    tab === 'photo' ? (
      <Button
        kind="primary"
        size="dock"
        label={l.send_photo}
        loading={sending}
        loadingLabel={l.sending}
        disabled={!photo}
        disabledReason={!photo ? l.need_photo : undefined}
        onPress={handleSendMedia}
        testID="cheer-send-photo"
      />
    ) : tab === 'voice' ? (
      <Button
        kind="primary"
        size="dock"
        label={l.send_voice}
        loading={sending}
        loadingLabel={l.sending}
        disabled={!recorded || recording}
        disabledReason={!recorded ? l.need_voice : undefined}
        onPress={handleSendMedia}
        testID="cheer-send-voice"
      />
    ) : undefined;

  return (
    <AudienceProvider value="child">
      <Sheet
        visible={visible}
        onClose={handleClose}
        title={c.cheer.title}
        sub={tab === 'text' ? c.cheer.hint : l.daily_limit_note}
        returnFocusRef={returnFocusRef}
        footer={footer}
        testID={testID}>
        <SegmentTabs items={TABS} selected={tab} onSelect={handleSelectTab} testID="cheer-tabs" />

        {errorText ? (
          <View testID="cheer-media-error" style={styles.errorBox} accessibilityLiveRegion="polite">
            <GhdsText role="childBody" tone="error">
              {errorText}
            </GhdsText>
          </View>
        ) : null}

        {tab === 'text' ? (
          <Choice
            mode="action"
            testID="cheer"
            items={CHILD_CHEER_KEYS.map(k => ({key: k, label: copy.cheers[k], icon: CHEER_ICON[k]}))}
            onSelect={k => {
              onClose();
              onSelectTextCheer(k as (typeof CHILD_CHEER_KEYS)[number]);
            }}
          />
        ) : null}

        {tab === 'photo' ? (
          <View style={styles.pane} testID="cheer-tab-panel-photo">
            <Text role="sub" tone="muted">
              {l.photo_hint}
            </Text>
            {targets.length > 1 ? (
              <Choice
                mode="radio"
                testID="cheer-photo-target"
                value={targetId}
                items={targets.map(t => ({key: t.parentId, label: t.title}))}
                onSelect={k => setTargetId(k)}
              />
            ) : null}
            {photo ? (
              <View style={styles.previewWrap}>
                <FamilyMediaPhoto uri={photo.uri} alt={l.photo_preview_alt} testID="cheer-photo-preview" />
                <View style={styles.photoActions}>
                  <Button
                    kind="secondary"
                    size="inline"
                    label={l.change_photo}
                    disabled={sending}
                    onPress={handlePickPhoto}
                    testID="cheer-photo-change"
                  />
                  <Button
                    kind="text"
                    size="inline"
                    label={l.remove_photo}
                    disabled={sending}
                    onPress={handleRemovePhoto}
                    testID="cheer-photo-remove"
                  />
                </View>
              </View>
            ) : (
              <Button
                kind="secondary"
                size="dock"
                icon="icon-photo"
                label={l.pick_photo}
                onPress={handlePickPhoto}
                testID="cheer-photo-pick"
              />
            )}
            <Text role="sub" tone="muted">
              {l.caption_label}
            </Text>
            <Choice
              mode="radio"
              testID="cheer-photo-caption"
              value={caption}
              items={CHILD_CHEER_KEYS.map(k => ({key: k, label: copy.cheers[k], icon: CHEER_ICON[k]}))}
              onSelect={k => setCaption(k as CheerKey)}
            />
          </View>
        ) : null}

        {tab === 'voice' ? (
          <View style={styles.pane} testID="cheer-tab-panel-voice">
            {voiceScriptPrompt ? (
              <View style={styles.scriptBox} testID="cheer-voice-script">
                <GhdsText role="childCaption" tone="accent">
                  {c.home.voice_script_label}
                </GhdsText>
                <GhdsText role="childBody" tone="primary">{`“${voiceScriptPrompt}”`}</GhdsText>
              </View>
            ) : null}
            <Text role="sub" tone="muted">
              {l.voice_hint}
            </Text>
            {targets.length > 1 ? (
              <Choice
                mode="radio"
                testID="cheer-voice-target"
                value={targetId}
                items={targets.map(t => ({key: t.parentId, label: t.title}))}
                onSelect={k => setTargetId(k)}
              />
            ) : null}
            {recording ? (
              <View style={styles.recordingBox} testID="cheer-voice-recording">
                <GhdsText role="elderTitle" tone="primary" testID="cheer-voice-timer">
                  {`${formatVoiceTime(elapsedMs)} / ${formatVoiceTime(MAX_VOICE_DURATION_MS)}`}
                </GhdsText>
                <Button
                  kind="primary"
                  size="dock"
                  label={l.record_stop}
                  onPress={handleStopVoice}
                  testID="cheer-voice-stop"
                />
              </View>
            ) : recorded ? (
              <View style={styles.previewWrap} testID="cheer-voice-ready">
                <VoicePlayBar
                  audience="child"
                  sourceUri={recorded.uri}
                  durationMs={recorded.durationMs}
                  playLabel={l.preview_voice}
                  pauseLabel={l.pause_voice}
                  errorLabel={c.voice_reply.play_failed}
                  testID="cheer-voice-preview"
                />
                <Button
                  kind="secondary"
                  size="dock"
                  label={l.record_retry}
                  disabled={sending}
                  onPress={handleStartVoice}
                  testID="cheer-voice-retry"
                />
              </View>
            ) : (
              <Button
                kind="secondary"
                size="dock"
                icon="icon-speaker"
                label={l.record_start}
                onPress={handleStartVoice}
                testID="cheer-voice-start"
              />
            )}
            <Text role="sub" tone="muted">
              {l.caption_label}
            </Text>
            <Choice
              mode="radio"
              testID="cheer-voice-caption"
              value={caption}
              items={CHILD_CHEER_KEYS.map(k => ({key: k, label: copy.cheers[k], icon: CHEER_ICON[k]}))}
              onSelect={k => setCaption(k as CheerKey)}
            />
          </View>
        ) : null}
      </Sheet>
    </AudienceProvider>
  );
}

const styles = StyleSheet.create({
  pane: {
    alignSelf: 'stretch',
    gap: GHDS_SPACING.s3,
  },
  previewWrap: {
    alignSelf: 'stretch',
    gap: 10,
  },
  photoActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: GHDS_SPACING.s3,
  },
  recordingBox: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: GHDS_SPACING.s3,
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    borderRadius: GHDS_RADIUS.row,
    padding: GHDS_SPACING.s35,
  },
  errorBox: {
    alignSelf: 'stretch',
    backgroundColor: GHDS_COLORS.hanji.surfaceError,
    borderRadius: GHDS_RADIUS.row,
    paddingVertical: 10,
    paddingHorizontal: GHDS_SPACING.s35,
  },
  scriptBox: {
    alignSelf: 'stretch',
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.row,
    borderWidth: 2,
    borderColor: GHDS_COLORS.hanji.accentSecondary,
    paddingVertical: 10,
    paddingHorizontal: GHDS_SPACING.s3,
    gap: GHDS_SPACING.s1,
  },
});
