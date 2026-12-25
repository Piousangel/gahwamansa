// B안 Phase B4-A: 자녀용 9:16 주간 가족 앨범 공유 카드 UI 및 안전 공유 파이프라인 ($0 OSS · RN Share.share).
// - src/ui/ds(Card·Button·Text·Sheet)와 따뜻한 한지 v5.1 토큰만 사용(하드코딩 hex/fontSize/height 0, deprecatedColor/radiusAlias 0).
// - R-04 준수: Entry 는 굵기 700 역할 0개 추가(ChildHome/ChildReport 상한 <= 3 보존), Sheet 내부는 heading + button.primary 2개(<= 3).
// - R-08 준수: 비대화형 장식 아이콘은 info 색만 사용(action 색은 누를 수 있는 Button 전용).
// - 200%/320dp 대응: compact 분기에서 세로 스택 전환·장식 심볼 숨김·고정 높이 0.
import React, {useEffect, useRef, useState, type RefObject} from 'react';
import {Share, StyleSheet, useWindowDimensions, View} from 'react-native';
import {AudienceProvider, Button, Card, Sheet, Text, type ButtonHandle} from '../../ui/ds';
import {ds} from '../../ui/ds/roles';
import {Icon} from '../../ui/assets/icons';
import {BrandSymbol} from '../../ui/assets/brandSymbol';
import {announce} from '../../ui/a11y';
import {useBusyLatch} from '../../ui/useBusyLatch';
import {copy} from '../../copy/copy';
import {keepTail} from '../../lib/keepTail';
import type {WeeklyAlbumCardData} from '../../shared/weeklyAlbumCard';

const w = copy.child.weekly_card;

/** ChildHome · ChildReport 진입 카드 (굵기 700 역할 0개 추가, 48dp+ 터치, R-08 준수) */
export function WeeklyAlbumEntry({
  onOpen,
  buttonRef,
  testID = 'weekly-album-entry',
}: {
  onOpen: () => void;
  buttonRef: RefObject<ButtonHandle | null>;
  testID?: string;
}) {
  const {fontScale, width} = useWindowDimensions();
  const compact = fontScale >= 1.5 || width <= 340;
  return (
    <AudienceProvider value="child">
      <View style={styles.entryWrap}>
        <Card tone="outlined" testID={testID}>
          <View testID={`${testID}-head`} style={[styles.entryHead, compact ? styles.col : null]}>
            {compact ? null : (
              <View testID={`${testID}-icon`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Icon name="icon-photo" size={24} color={ds.color.info} />
              </View>
            )}
            <View testID={`${testID}-text`} style={compact ? styles.entryTextCol : styles.entryText}>
              <Text role="bodyLg">{keepTail(w.entry_title)}</Text>
              <Text role="sub" tone="muted">
                {keepTail(w.entry_sub)}
              </Text>
            </View>
          </View>
          <Button
            kind="text"
            size="dock"
            align="start"
            icon="icon-note"
            label={w.entry_button}
            onPress={onOpen}
            buttonRef={buttonRef}
            testID={`${testID}-button`}
          />
        </Card>
      </View>
    </AudienceProvider>
  );
}

/** 9:16 한지 엽서 스타일 주간 가족 앨범 미리보기 카드 */
export function WeeklyAlbumPreview({card, testID = 'weekly-album-preview'}: {card: WeeklyAlbumCardData; testID?: string}) {
  const {fontScale, width} = useWindowDimensions();
  const compact = fontScale >= 1.5 || width <= 340;

  return (
    <AudienceProvider value="child">
      <View
        testID={testID}
        style={[styles.poster, compact ? styles.posterCompact : styles.posterTall]}
        accessible
        accessibilityLabel={[
          card.brandHeader,
          card.titleText,
          card.dateRangeLabel,
          card.daysBadgeText,
          ...card.highlights.map(h => (h.promptShort ? `${h.dateLabel}, ${h.promptShort}, ${h.choiceLabel}` : `${h.dateLabel}, ${h.choiceLabel}`)),
          card.summaryLine,
        ].join(', ')}>
        <View style={[styles.posterTop, compact ? styles.col : null]} testID="weekly-card-head">
          {compact ? null : (
            <View testID="weekly-card-emblem" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <BrandSymbol size={40} />
            </View>
          )}
          <View testID="weekly-card-head-text" style={compact ? styles.posterTopTextCol : styles.posterTopText}>
            <Text role="sub" tone="muted" testID="weekly-card-brand">
              {card.brandHeader}
            </Text>
            <Text role="sub" tone="muted" testID="weekly-card-range">
              {card.dateRangeLabel}
            </Text>
          </View>
        </View>

        <View style={styles.innerPaper}>
          <Text role="heading" testID="weekly-card-title">
            {keepTail(card.titleText)}
          </Text>
          <View style={styles.badge}>
            <Text role="body" testID="weekly-card-days">
              {keepTail(card.daysBadgeText)}
            </Text>
          </View>

          {card.hasRecords ? (
            <View style={styles.highlights} testID="weekly-card-highlights">
              <Text role="sub" tone="muted">
                {w.highlights_title}
              </Text>
              {card.highlights.map((item, idx) => (
                <View key={`${item.dateLabel}-${item.choiceLabel}-${idx}`} style={styles.highlightRow} testID={`weekly-card-highlight-${idx + 1}`}>
                  <Text role="sub" tone="muted">
                    {item.promptShort ? `${item.dateLabel}\u00A0· ${keepTail(item.promptShort)}` : item.dateLabel}
                  </Text>
                  <Text role="bodyLg">{`「${item.choiceLabel}」`}</Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptyBox} testID="weekly-card-empty">
              <Text role="bodyLg">{keepTail(card.summaryLine)}</Text>
            </View>
          )}

          {card.hasRecords ? (
            <>
              <View style={styles.divider} />
              <Text role="bodyLg" testID="weekly-card-summary">
                {keepTail(card.summaryLine)}
              </Text>
            </>
          ) : null}
        </View>

        <View style={styles.signatureRow} testID="weekly-card-signature-row">
          {compact ? null : (
            <View testID="weekly-card-sig-icon" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Icon name="icon-note" size={18} color={ds.color.info} />
            </View>
          )}
          <Text role="sub" tone="muted" style={styles.signatureText} testID="weekly-card-signature">
            {card.brandSignature}
          </Text>
        </View>
      </View>
    </AudienceProvider>
  );
}

/** 9:16 주간 가족 앨범 미리보기 & 1탭 RN Share 공유 시트 */
export function WeeklyAlbumCardSheet({
  visible,
  card,
  onClose,
  returnFocusRef,
  testID = 'weekly-album-sheet',
}: {
  visible: boolean;
  card: WeeklyAlbumCardData;
  onClose: () => void;
  returnFocusRef?: RefObject<unknown>;
  testID?: string;
}) {
  const {busy: sharing, begin, end} = useBusyLatch();
  const mountedRef = useRef(true);
  const visibleRef = useRef(visible);
  const openGenRef = useRef(0);
  const fallbackFocus = useRef(null);
  const [sharedOk, setSharedOk] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    visibleRef.current = visible;
    openGenRef.current += 1;
    if (visible) {
      setSharedOk(false);
      setShareError(null);
    }
  }, [visible]);

  const handleShare = async () => {
    if (!card.hasRecords || !card.shareText) {
      return;
    }
    if (!begin()) {
      return;
    }
    const gen = openGenRef.current;
    setShareError(null);
    setSharedOk(false);
    try {
      const res = await Share.share({
        message: card.shareText,
        title: card.titleText,
      });
      if (!mountedRef.current || !visibleRef.current || openGenRef.current !== gen) {
        return;
      }
      if (res?.action === Share.sharedAction) {
        setSharedOk(true);
        announce(w.shared_done);
      }
    } catch {
      if (!mountedRef.current || !visibleRef.current || openGenRef.current !== gen) {
        return;
      }
      setShareError(w.share_failed);
      announce(w.share_failed);
    } finally {
      if (mountedRef.current) {
        end();
      }
    }
  };

  return (
    <AudienceProvider value="child">
      <Sheet
        testID={testID}
        visible={visible}
        title={w.sheet_title}
        sub={w.sheet_sub}
        onClose={onClose}
        returnFocusRef={returnFocusRef ?? fallbackFocus}
        footer={
          <>
            {sharedOk ? (
              <View testID="weekly-card-shared" style={styles.statusDone} accessibilityLiveRegion="polite">
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <Icon name="icon-check" size={20} color={ds.color.doneInk} />
                </View>
                <View style={styles.statusText}>
                  <Text role="body" tone="done">
                    {w.shared_done}
                  </Text>
                </View>
              </View>
            ) : null}
            {shareError ? (
              <View testID="weekly-card-error" style={styles.statusError} accessibilityLiveRegion="polite">
                <Text role="body" tone="danger">
                  {shareError}
                </Text>
              </View>
            ) : null}
            <Button
              kind="primary"
              size="dock"
              label={w.share_button}
              loading={sharing}
              loadingLabel={w.sharing}
              disabled={!card.hasRecords}
              disabledReason={!card.hasRecords ? w.empty_share_reason : undefined}
              onPress={handleShare}
              testID="weekly-card-share-button"
            />
          </>
        }>
        <WeeklyAlbumPreview card={card} />
      </Sheet>
    </AudienceProvider>
  );
}

const styles = StyleSheet.create({
  entryWrap: {marginTop: 16, alignSelf: 'stretch'},
  entryHead: {flexDirection: 'row', alignItems: 'flex-start', gap: 12},
  entryText: {flex: 1, gap: 4},
  entryTextCol: {alignSelf: 'stretch', gap: 4},
  col: {flexDirection: 'column', alignItems: 'stretch'},
  poster: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.paper,
    borderWidth: 1.5,
    borderColor: ds.color.line,
    borderRadius: ds.radius.sheet,
    padding: 18,
    gap: 14,
  },
  posterTall: {minHeight: 320, justifyContent: 'space-between'},
  posterCompact: {padding: 14, gap: 12},
  posterTop: {flexDirection: 'row', alignItems: 'center', gap: 12},
  posterTopText: {flex: 1, gap: 2},
  posterTopTextCol: {alignSelf: 'stretch', gap: 2},
  innerPaper: {
    backgroundColor: ds.color.card,
    borderWidth: 1.5,
    borderColor: ds.color.paperEdge,
    borderRadius: ds.radius.row,
    padding: 16,
    gap: 12,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: ds.color.actionSoft,
    borderRadius: ds.radius.row,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  highlights: {gap: 8},
  highlightRow: {
    backgroundColor: ds.color.paperSoft,
    borderRadius: ds.radius.row,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
  },
  emptyBox: {
    backgroundColor: ds.color.paperSoft,
    borderRadius: ds.radius.row,
    padding: 14,
  },
  divider: {
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: ds.color.lineSoft,
  },
  signatureRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  signatureText: {flexShrink: 1},
  statusDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ds.color.doneSoft,
    borderRadius: ds.radius.row,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  statusError: {
    backgroundColor: ds.color.dangerSoft,
    borderRadius: ds.radius.row,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  statusText: {flex: 1},
});
