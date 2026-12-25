// B안 Phase B3-2: 어르신 1탭 15초 음성 답장 시트(VoiceReplySheet).
// - 토스 시니어 5대 오인지 + WCAG AAA 7:1+ + 한지 톤 준수(손가락 가이드 모션 금지, 질문형 CTA 금지).
// - 상태 1(준비): 정적 88dp '눌러서 말하기' + '최대 15초까지 담겨요' + '다음에'(64dp).
// - 상태 2(녹음 중): 실시간 초 표시(0:04 / 0:15) + 정적 88dp '다 말했어요' (15.0초 자동 정지 → 상태 3).
// - 상태 3(미리 듣기 & 전송): [내 목소리 듣기 (64dp)] + [다시 말하기 (64dp)] + Dock [가족에게 보내기 (72dp)].
// - 권한 거부·daily_limit·consent_required·오프라인(mediaOutbox 적재) 모두 따뜻한 한국어 안내(금지어·죄책감 0).
import React, {useCallback, useEffect, useRef, useState, type RefObject} from 'react';
import {StyleSheet, View} from 'react-native';
import {audio} from '../../audio/instance';
import {formatVoiceTime} from '../../audio/voicePlayer';
import {copy} from '../../copy/copy';
import {deleteLocalMediaFile} from '../../native/mediaCache';
import {
  MAX_VOICE_DURATION_MS,
  VoiceRecorderError,
  voiceRecorder,
  type VoiceRecordingResult,
} from '../../native/voiceRecorder';
import {submitParentVoiceReply} from '../../shared/familyMediaOutbox';
import {announce} from '../../ui/a11y';
import {AudienceProvider, Button, Sheet, Text} from '../../ui/ds';
import {ds} from '../../ui/ds/roles';
import {VoicePlayBar} from '../../ui/VoicePlayBar';
import {VoiceRecordButton} from '../../ui/VoiceRecordButton';
import type {Api} from '../types';

const v = copy.voice_reply;
const TICK_MS = 200;

type Stage = 'ready' | 'recording' | 'preview' | 'done';

export type VoiceReplySheetProps = {
  visible: boolean;
  api: Pick<Api, 'accountTag' | 'uploadFamilyMedia' | 'saveParentVoiceReply' | 'sendFamilyLetter'>;
  consented: boolean;
  onClose: () => void;
  returnFocusRef: RefObject<unknown>;
  onSent?: (outcome: 'sent' | 'queued') => void;
  testID?: string;
};

export function VoiceReplySheet({
  visible,
  api,
  consented,
  onClose,
  returnFocusRef,
  onSent,
  testID = 'voice-reply-sheet',
}: VoiceReplySheetProps) {
  const [stage, setStage] = useState<Stage>('ready');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [recorded, setRecorded] = useState<VoiceRecordingResult | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{tone: 'done' | 'muted' | 'danger'; text: string} | null>(null);

  const stageRef = useRef<Stage>('ready');
  stageRef.current = stage;
  const recordedRef = useRef<VoiceRecordingResult | null>(null);
  recordedRef.current = recorded;
  const queuedRef = useRef(false);
  const stoppingRef = useRef(false);
  const mountedRef = useRef(true);
  const startedAtRef = useRef(0);
  const tickTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (tickTimerRef.current !== null) {
      clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
    if (autoStopTimerRef.current !== null) {
      clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
  }, []);

  const cleanupUnqueuedMedia = useCallback(async () => {
    clearTimers();
    if (stageRef.current === 'recording') {
      await voiceRecorder().cancelRecording().catch(() => {});
    }
    const currentFile = recordedRef.current;
    if (currentFile && !queuedRef.current) {
      recordedRef.current = null;
      await deleteLocalMediaFile(currentFile.uri).catch(() => {});
    }
  }, [clearTimers]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanupUnqueuedMedia().catch(() => {});
    };
  }, [cleanupUnqueuedMedia]);

  useEffect(() => {
    if (visible) {
      queuedRef.current = false;
      stoppingRef.current = false;
      setStage('ready');
      setElapsedMs(0);
      setRecorded(null);
      setSending(false);
      setNotice(consented ? null : {tone: 'muted', text: v.consent_required});
    } else {
      cleanupUnqueuedMedia().catch(() => {});
    }
  }, [visible, consented, cleanupUnqueuedMedia]);

  const handleStop = useCallback(async () => {
    if (stoppingRef.current || stageRef.current !== 'recording') {
      return;
    }
    stoppingRef.current = true;
    clearTimers();
    try {
      const result = await voiceRecorder().stopRecording();
      if (!mountedRef.current) {
        await deleteLocalMediaFile(result.uri).catch(() => {});
        return;
      }
      setRecorded(result);
      setElapsedMs(result.durationMs);
      setStage('preview');
      setNotice(null);
      announce(v.preview_hint);
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      const msg = err instanceof VoiceRecorderError && err.code === 'too_short' ? v.too_short : v.record_failed;
      setStage('ready');
      setElapsedMs(0);
      setNotice({tone: 'danger', text: msg});
      announce(msg);
    } finally {
      stoppingRef.current = false;
    }
  }, [clearTimers]);

  const handleStart = useCallback(async () => {
    if (!consented) {
      setNotice({tone: 'muted', text: v.consent_required});
      announce(v.consent_required);
      return;
    }
    if (stageRef.current !== 'ready') {
      return;
    }
    setNotice(null);
    await audio().stopAll().catch(() => {});
    try {
      await voiceRecorder().startRecording(MAX_VOICE_DURATION_MS);
      if (!mountedRef.current) {
        await voiceRecorder().cancelRecording().catch(() => {});
        return;
      }
      startedAtRef.current = Date.now();
      setElapsedMs(0);
      setStage('recording');
      announce(v.recording_status);

      tickTimerRef.current = setInterval(() => {
        const next = Math.min(MAX_VOICE_DURATION_MS, Math.max(0, Date.now() - startedAtRef.current));
        setElapsedMs(next);
      }, TICK_MS);
      autoStopTimerRef.current = setTimeout(() => {
        handleStop().catch(() => {});
      }, MAX_VOICE_DURATION_MS);
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      const isDenied = err instanceof VoiceRecorderError && err.code === 'permission_denied';
      const msg = isDenied ? v.permission_denied : v.record_failed;
      setStage('ready');
      setNotice({tone: isDenied ? 'muted' : 'danger', text: msg});
      announce(msg);
    }
  }, [consented, handleStop]);

  const handleRetry = useCallback(async () => {
    const prev = recordedRef.current;
    setRecorded(null);
    recordedRef.current = null;
    setElapsedMs(0);
    setNotice(null);
    setStage('ready');
    if (prev) {
      await deleteLocalMediaFile(prev.uri).catch(() => {});
    }
  }, []);

  const handleSend = useCallback(async () => {
    const current = recordedRef.current;
    if (!current || sending) {
      return;
    }
    setSending(true);
    setNotice(null);
    try {
      const res = await submitParentVoiceReply(api, {
        localUri: current.uri,
        sizeBytes: current.sizeBytes,
        durationMs: current.durationMs,
      });
      if (!mountedRef.current) {
        return;
      }
      if (res.status === 'sent') {
        queuedRef.current = true;
        setRecorded(null);
        recordedRef.current = null;
        setStage('done');
        setNotice({tone: 'done', text: v.sent_done});
        announce(v.sent_done);
        onSent?.('sent');
      } else if (res.status === 'queued') {
        queuedRef.current = true;
        setRecorded(null);
        recordedRef.current = null;
        setStage('done');
        setNotice({tone: 'done', text: v.queued_offline});
        announce(v.queued_offline);
        onSent?.('queued');
      } else {
        setRecorded(null);
        recordedRef.current = null;
        const msg =
          res.reason === 'daily_limit'
            ? v.daily_limit
            : res.reason === 'consent_required'
              ? v.consent_required
              : v.record_failed;
        setStage('ready');
        setNotice({tone: res.reason === 'daily_limit' || res.reason === 'consent_required' ? 'muted' : 'danger', text: msg});
        announce(msg);
      }
    } finally {
      if (mountedRef.current) {
        setSending(false);
      }
    }
  }, [api, sending, onSent]);

  const handleClose = useCallback(() => {
    cleanupUnqueuedMedia().catch(() => {});
    onClose();
  }, [cleanupUnqueuedMedia, onClose]);

  const footer =
    stage === 'preview' ? (
      <Button
        kind="primary"
        size="dock"
        label={v.send_to_family}
        loading={sending}
        loadingLabel={v.sending}
        onPress={handleSend}
        testID="voice-reply-send"
      />
    ) : stage === 'done' ? (
      <Button kind="primary" size="dock" label={v.close} onPress={handleClose} testID="voice-reply-close" />
    ) : undefined;

  return (
    <AudienceProvider value="elder">
      <Sheet
        testID={testID}
        visible={visible}
        title={v.title}
        onClose={handleClose}
        returnFocusRef={returnFocusRef}
        footer={footer}>
        {notice ? (
          <View
            testID="voice-reply-notice"
            accessibilityLiveRegion="polite"
            style={[
              styles.noticeBox,
              notice.tone === 'done'
                ? styles.noticeDone
                : notice.tone === 'danger'
                  ? styles.noticeDanger
                  : styles.noticeMuted,
            ]}>
            <Text role="body" tone={notice.tone === 'done' ? 'done' : notice.tone === 'danger' ? 'danger' : 'default'}>
              {notice.text}
            </Text>
          </View>
        ) : null}

        {stage === 'ready' ? (
          <View style={styles.stageBox} testID="voice-reply-stage-ready">
            <VoiceRecordButton
              mode="ready"
              label={v.tap_to_speak}
              disabled={!consented}
              onPress={handleStart}
              testID="voice-reply-start"
            />
            <Text role="body" tone="muted" style={styles.center} testID="voice-reply-max-hint">
              {v.max_duration_hint}
            </Text>
            <Button
              kind="secondary"
              size="dock"
              label={v.later}
              onPress={handleClose}
              testID="voice-reply-later"
            />
          </View>
        ) : null}

        {stage === 'recording' ? (
          <View style={styles.stageBox} testID="voice-reply-stage-recording">
            <View style={styles.timerBox} accessibilityLiveRegion="polite">
              <Text role="sub" tone="muted">
                {v.recording_status}
              </Text>
              <Text role="numeral" testID="voice-reply-timer">
                {`${formatVoiceTime(elapsedMs)} / ${formatVoiceTime(MAX_VOICE_DURATION_MS)}`}
              </Text>
            </View>
            <VoiceRecordButton
              mode="recording"
              label={v.done_speaking}
              onPress={handleStop}
              testID="voice-reply-stop"
            />
          </View>
        ) : null}

        {stage === 'preview' && recorded ? (
          <View style={styles.stageBox} testID="voice-reply-stage-preview">
            <Text role="body" tone="muted" style={styles.center}>
              {v.preview_hint}
            </Text>
            <VoicePlayBar
              audience="elder"
              sourceUri={recorded.uri}
              durationMs={recorded.durationMs}
              playLabel={v.listen_mine}
              pauseLabel={v.pause_mine}
              errorLabel={v.play_failed}
              testID="voice-reply-preview-play"
            />
            <Button
              kind="secondary"
              size="dock"
              label={v.retry_speak}
              disabled={sending}
              onPress={handleRetry}
              testID="voice-reply-retry"
            />
          </View>
        ) : null}
      </Sheet>
    </AudienceProvider>
  );
}

const styles = StyleSheet.create({
  stageBox: {
    alignSelf: 'stretch',
    gap: 14,
  },
  timerBox: {
    alignItems: 'center',
    gap: 6,
    backgroundColor: ds.color.actionSoft,
    borderRadius: ds.radius.row,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  noticeBox: {
    alignSelf: 'stretch',
    borderRadius: ds.radius.row,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  noticeDone: {
    backgroundColor: ds.color.doneSoft,
  },
  noticeMuted: {
    backgroundColor: ds.color.paperSoft,
  },
  noticeDanger: {
    backgroundColor: ds.color.dangerSoft,
  },
  center: {
    textAlign: 'center',
  },
});
