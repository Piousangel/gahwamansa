import React, {useEffect, useMemo, useState} from 'react';
import {Modal, ScrollView, StyleSheet, Text, View} from 'react-native';
import {
  createDefaultMonthlyMagazine,
  groupMagazineSpreads,
  type MagazinePage,
  type MagazineSpread,
  type MonthlyMagazineDocument,
} from '../../shared/magazineLayoutCore';
import type {HanjiTransitionDirection} from '../../shared/tactileStaging';
import {hybridFontStyle} from '../../theme/typography';
import {HanjiSpreadTransitionView} from '../tactile/HanjiSpreadTransitionView';
import {
  StageAButton,
  StageADivider,
  StageAPhoto,
  StageAText,
} from './Primitives';
import {QrCodeSvg} from './QrCodeSvg';
import {stageAColors, stageARadii} from './stageATokens';

export interface MagazinePageSheetProps {
  readonly page: MagazinePage;
  readonly compact?: boolean;
  readonly qrSize?: number;
}

/**
 * 종이 소식지 단일 지면(A5 무광 코튼지) 렌더러.
 * - 사진 위 텍스트 오버레이 0건, 큰글씨 명조 캡션, 실제 스캔 가능한 ISO/IEC 18004 QR 배치.
 */
export function MagazinePageSheet({page, compact = false, qrSize}: MagazinePageSheetProps) {
  const resolvedQr = qrSize ?? (compact ? 72 : 104);
  const milestoneCover = page.kind === 'cover' ? page.milestoneCover : undefined;
  const mcPalette = milestoneCover?.palette;

  return (
    <View
      style={[
        styles.paperSheet,
        compact ? styles.paperSheetCompact : styles.paperSheetWide,
        mcPalette ? {backgroundColor: mcPalette.surface} : null,
      ]}
      testID={`magazine-page-${page.pageNumber}`}>
      <View style={styles.folioTop} testID={`magazine-folio-top-${page.pageNumber}`}>
        {mcPalette ? (
          <>
            <Text
              testID={`magazine-folio-label-${page.pageNumber}`}
              maxFontSizeMultiplier={1.5}
              style={[styles.milestoneFolioText, {color: mcPalette.accentInk}]}>
              가화만사성 특별판 소책자
            </Text>
            <Text
              testID={`magazine-folio-page-${page.pageNumber}`}
              maxFontSizeMultiplier={1.5}
              style={[styles.milestoneFolioText, {color: mcPalette.bodyInk}]}>
              {`${page.pageNumber} / 16쪽`}
            </Text>
          </>
        ) : (
          <>
            <StageAText
              testID={`magazine-folio-label-${page.pageNumber}`}
              role="childMeta"
              tone="muted"
              style={styles.folioTextShrink}>
              가화만사성 월간 소식지
            </StageAText>
            <StageAText
              testID={`magazine-folio-page-${page.pageNumber}`}
              role="childMeta"
              tone="walnut"
              style={styles.folioTextShrink}>
              {`${page.pageNumber} / 16쪽`}
            </StageAText>
          </>
        )}
      </View>

      {mcPalette ? (
        <View
          accessible={false}
          style={[
            styles.milestoneDivider,
            {backgroundColor: mcPalette.ornamentStroke, opacity: mcPalette.ornamentAlpha},
          ]}
        />
      ) : (
        <StageADivider />
      )}

      {page.kind === 'cover' && milestoneCover && mcPalette ? (
        <View style={styles.milestoneCoverWrap}>
          <View
            accessible={false}
            style={[styles.milestoneSpineBar, {backgroundColor: mcPalette.spineAccent}]}
          />
          <View style={styles.coverBodyFlex}>
            <View style={styles.milestoneTopRow}>
              <View style={styles.milestoneBadgeGroup}>
                {milestoneCover.sealStamp ? (
                  <View
                    testID="magazine-cover-milestone-seal"
                    accessible={false}
                    style={[styles.milestoneVerticalSeal, {backgroundColor: mcPalette.sealBg}]}>
                    <Text
                      maxFontSizeMultiplier={1.5}
                      style={[styles.milestoneVerticalSealText, {color: mcPalette.sealInk}]}>
                      {milestoneCover.sealStamp}
                    </Text>
                  </View>
                ) : null}
                <View style={[styles.milestoneSealBadge, {backgroundColor: mcPalette.sealBg}]}>
                  <Text
                    testID="magazine-cover-milestone-badge"
                    maxFontSizeMultiplier={1.5}
                    style={[styles.milestoneSealText, {color: mcPalette.sealInk}]}>
                    {milestoneCover.badgeLabel}
                  </Text>
                </View>
              </View>
              <Text
                testID="magazine-cover-milestone-vertical"
                maxFontSizeMultiplier={2.0}
                style={[styles.milestoneVerticalText, {color: mcPalette.accentInk}]}>
                {milestoneCover.verticalTitle}
              </Text>
            </View>
            <Text maxFontSizeMultiplier={1.5} style={[styles.milestoneIssueText, {color: mcPalette.accentInk}]}>
              {page.issueLabel}
            </Text>
            <Text
              testID="magazine-cover-milestone-title"
              accessibilityRole="header"
              maxFontSizeMultiplier={2.0}
              style={[styles.milestoneTitleText, {color: mcPalette.titleInk}]}>
              {page.title}
            </Text>
            <Text maxFontSizeMultiplier={2.0} style={[styles.milestoneSubtitleText, {color: mcPalette.bodyInk}]}>
              {page.subtitle}
            </Text>
            <StageAPhoto
              source={page.heroPhoto}
              aspectRatio={4 / 3}
              radius={10}
              accessibilityLabel={page.heroPhotoAlt}
            />
            <View style={[styles.milestoneDedicationBox, {backgroundColor: mcPalette.innerMat}]}>
              <Text maxFontSizeMultiplier={1.5} style={[styles.milestoneDedicationLabel, {color: mcPalette.accentInk}]}>
                가족의 헌사
              </Text>
              <Text
                testID="magazine-cover-milestone-dedication"
                maxFontSizeMultiplier={2.0}
                style={[styles.milestoneDedicationText, {color: mcPalette.bodyInk}]}>
                {milestoneCover.dedication}
              </Text>
            </View>
            <View style={[styles.coverColophon, {backgroundColor: mcPalette.innerMat}]}>
              <Text maxFontSizeMultiplier={1.5} style={[styles.milestoneColophonText, {color: mcPalette.bodyInk}]}>
                {`${milestoneCover.editorialToneNote} · ${page.paperSpecLabel}`}
              </Text>
            </View>
          </View>
        </View>
      ) : null}

      {page.kind === 'cover' && !milestoneCover ? (
        <View style={styles.coverBody}>
          <StageAText role="childMeta" tone="pine">
            {page.issueLabel}
          </StageAText>
          <StageAText role={compact ? 'childHeading' : 'elderQuestion'} tone="primary" serif>
            {page.title}
          </StageAText>
          <StageAText role={compact ? 'childBody' : 'elderBody'} tone="muted">
            {page.subtitle}
          </StageAText>
          <StageAPhoto
            source={page.heroPhoto}
            aspectRatio={4 / 3}
            radius={10}
            accessibilityLabel={page.heroPhotoAlt}
          />
          <View style={styles.coverColophon}>
            <StageAText role="childMeta" tone="walnut">
              {page.paperSpecLabel}
            </StageAText>
          </View>
        </View>
      ) : null}

      {page.kind === 'toc' ? (
        <View style={styles.tocBody}>
          <StageAText role="childMeta" tone="pine">
            {page.issueLabel}
          </StageAText>
          <StageAText role={compact ? 'childHeading' : 'elderCaption'} tone="primary" serif>
            {page.heading}
          </StageAText>
          <View style={styles.tocList}>
            {page.sections.map(sec => (
              <View key={sec.label} style={styles.tocRow}>
                <StageAText role="childBody" tone="primary" style={styles.flexOne}>
                  {sec.label}
                </StageAText>
                <StageAText role="childMeta" tone="pine">
                  {sec.pageRange}
                </StageAText>
              </View>
            ))}
          </View>
          <StageADivider />
          <StageAText role="childTitle" tone="walnut">
            {`함께한 가족 (${page.participants.length}명)`}
          </StageAText>
          <View style={styles.participantGrid}>
            {page.participants.length > 0 ? (
              page.participants.map(p => (
                <View key={p.id} style={styles.participantChip}>
                  <StageAText role="childMeta" tone="primary">
                    {`${p.roleLabel} ${p.name}`}
                  </StageAText>
                  {p.contributionNote ? (
                    <StageAText role="childMeta" tone="muted">
                      {p.contributionNote}
                    </StageAText>
                  ) : null}
                </View>
              ))
            ) : (
              <StageAText role="childMeta" tone="muted">
                이달의 사진과 목소리가 모이면 함께한 가족 이름이 여기에 담겨요
              </StageAText>
            )}
          </View>
        </View>
      ) : null}

      {page.kind === 'photo_page' ? (
        <View style={styles.photoPageBody}>
          <StageAText role="childMeta" tone="pine">
            {`${page.spreadIndex}장 · ${page.sectionTitle}`}
          </StageAText>
          {page.slots.length > 0 ? (
            page.slots.map(slot => (
              <View key={slot.id} style={styles.photoSlot}>
                <StageAPhoto
                  source={slot.photo}
                  aspectRatio={16 / 10}
                  radius={10}
                  accessibilityLabel={slot.photoAlt}
                />
                <View style={styles.captionAndQr}>
                  <View style={styles.captionCol}>
                    <StageAText role="childMeta" tone="pine">
                      {`${slot.senderLine} · ${slot.dateLabel}`}
                    </StageAText>
                    <StageAText role={compact ? 'childTitle' : 'elderCaption'} tone="primary" serif>
                      {slot.caption}
                    </StageAText>
                    {slot.voiceUrl ? (
                      <StageAText role="childMeta" tone="muted">
                        {`목소리 듣기${slot.voiceDurationLabel ? ` (${slot.voiceDurationLabel})` : ''} · 카메라로 QR 비추기`}
                      </StageAText>
                    ) : null}
                  </View>
                  {slot.qr ? (
                    <View style={styles.qrCol}>
                      <QrCodeSvg
                        testID={`magazine-qr-${slot.id}`}
                        qr={slot.qr}
                        size={resolvedQr}
                        accessibilityLabel={`${slot.senderLine} 목소리 편지 QR 코드`}
                      />
                    </View>
                  ) : null}
                </View>
              </View>
            ))
          ) : (
            <View style={styles.quietSlot}>
              <StageAText role="childBody" tone="muted" serif>
                {page.quietNote}
              </StageAText>
            </View>
          )}
        </View>
      ) : null}

      {page.kind === 'sunday_story' ? (
        <View style={styles.sundayBody}>
          <StageAText role="childMeta" tone="pine">
            {`이달의 일요일 인생 이야기 · ${page.week}주차`}
          </StageAText>
          {page.seasonLabel || page.holidayTag ? (
            <StageAText role="childMeta" tone="pine" testID="magazine-sunday-season-tag">
              {[page.seasonLabel, page.holidayTag].filter(Boolean).join(' · ')}
            </StageAText>
          ) : null}
          <StageAText role="childMeta" tone="walnut">
            {`${page.chapterTitle} · ${page.recordedDate} · ${page.durationLabel}`}
          </StageAText>
          <StageAText role={compact ? 'childHeading' : 'elderCaption'} tone="primary" serif>
            {page.question}
          </StageAText>
          <View style={styles.transcriptQuote}>
            <StageAText role={compact ? 'childBody' : 'elderBody'} tone="primary" serif>
              {page.editedTranscript}
            </StageAText>
          </View>
          <View style={styles.sundayQrRow}>
            <View style={styles.flexOne}>
              <StageAText role="childTitle" tone="pine">
                부모님 육성 그대로 다시 듣기
              </StageAText>
              <StageAText role="childMeta" tone="muted">
                휴대폰 카메라로 QR을 비추면 원본 목소리가 바로 재생됩니다
              </StageAText>
            </View>
            <QrCodeSvg
              testID="magazine-qr-sunday-story"
              qr={page.qr}
              size={resolvedQr}
              accessibilityLabel="일요일 인생 이야기 원본 목소리 QR 코드"
            />
          </View>
          <StageAText role="childMeta" tone="muted" testID="magazine-sunday-booklet-note">
            단권 주문형 16쪽 코튼 한지 책자 · 음성 QR 영구 보관
          </StageAText>
        </View>
      ) : null}

      {page.kind === 'sunday_story_rest' ? (
        <View style={styles.sundayBody}>
          <StageAText role="childMeta" tone="pine">
            이달의 일요일 인생 이야기 · 한지 여백
          </StageAText>
          <StageAText role="childMeta" tone="walnut">
            {`${page.chapterTitle} · ${page.recordedDate}`}
          </StageAText>
          <StageAText role={compact ? 'childHeading' : 'elderCaption'} tone="primary" serif>
            {page.question}
          </StageAText>
          <View style={styles.transcriptQuote}>
            <StageAText role={compact ? 'childBody' : 'elderBody'} tone="primary" serif>
              {page.editedTranscript}
            </StageAText>
          </View>
          <View style={styles.quietSlot}>
            <StageAText role="childMeta" tone="muted">
              부모님이 일요일 이야기를 들려주시면 원본 목소리 QR이 자동으로 실려요
            </StageAText>
          </View>
          <StageAText role="childMeta" tone="muted" testID="magazine-sunday-booklet-note">
            단권 주문형 16쪽 코튼 한지 책자 · 음성 QR 영구 보관
          </StageAText>
        </View>
      ) : null}

      {page.kind === 'back_cover' ? (
        <View style={styles.backCoverBody}>
          <StageAText role="childMeta" tone="pine">
            {`${page.familyName} · ${page.issueLabel}`}
          </StageAText>
          <StageAText role={compact ? 'childHeading' : 'elderCaption'} tone="walnut" serif>
            가화만사성 3대 영구 가족 약속
          </StageAText>
          <View style={styles.guaranteeBox}>
            <StageAText role="childTitle" tone="pine">
              {page.lifetimeGuaranteeLine}
            </StageAText>
          </View>
          <View style={styles.promiseList}>
            {page.promises.map((p, i) => (
              <View key={p.id} style={styles.promiseItem}>
                <StageAText role="childTitle" tone="primary">
                  {`${i + 1}. ${p.title}`}
                </StageAText>
                <StageAText role="childMeta" tone="muted">
                  {p.body}
                </StageAText>
              </View>
            ))}
          </View>
          <StageADivider />
          <StageAText role="childMeta" tone="muted">
            {page.colophon}
          </StageAText>
        </View>
      ) : null}
    </View>
  );
}

/**
 * 2쪽 나란히 펼침면 캔버스 (가로형 고해상도 미리보기 및 모달 공용).
 */
export function MagazineSpreadCanvas({
  spread,
  document,
  sideBySide = true,
  qrSize,
}: {
  readonly spread: MagazineSpread;
  readonly document: MonthlyMagazineDocument;
  readonly sideBySide?: boolean;
  readonly qrSize?: number;
}) {
  return (
    <View style={styles.spreadCanvas} testID="magazine-spread-canvas">
      <View style={styles.spreadHeader}>
        <View style={styles.spreadTitleCol}>
          <StageAText role="childHeading" tone="walnut" serif>
            {`${document.familyName} · ${document.issueLabel}`}
          </StageAText>
          <StageAText role="childMeta" tone="muted">
            {`${document.paperSpec.format} · ${document.paperSpec.paperStock} · ${document.paperSpec.typography} · 총 16쪽`}
          </StageAText>
        </View>
        <View style={styles.spreadBadge}>
          <StageAText role="childMeta" tone="pine">
            {`펼침면 ${spread.spreadNumber} / 8 (${spread.label})`}
          </StageAText>
        </View>
      </View>

      <View style={sideBySide ? styles.bookSpreadRow : styles.bookSpreadStack}>
        <View style={sideBySide ? styles.bookHalfLeft : styles.bookHalfStack}>
          <MagazinePageSheet page={spread.left} compact={!sideBySide} qrSize={qrSize} />
        </View>
        {sideBySide ? <View style={styles.bookSpine} /> : null}
        <View style={sideBySide ? styles.bookHalfRight : styles.bookHalfStack}>
          <MagazinePageSheet page={spread.right} compact={!sideBySide} qrSize={qrSize} />
        </View>
      </View>
    </View>
  );
}

export interface MagazineSpreadModalProps {
  readonly visible: boolean;
  readonly document?: MonthlyMagazineDocument;
  readonly initialSpreadIndex?: number;
  readonly onClose: () => void;
}

/**
 * 16쪽 종이 소식지 펼침면 탐색 모달 (ChildPrintStoreScreen 실연동).
 * - p.1~16 전체 8개 펼침면을 좌/우 탐색하며 실제 사진·큰글씨 명조·스캔 가능 QR을 확인한다.
 * - "구독" 문구 0건, 디지털 패스 언급 0건.
 */
export function MagazineSpreadModal({
  visible,
  document,
  initialSpreadIndex = 1,
  onClose,
}: MagazineSpreadModalProps) {
  const doc = useMemo(() => document ?? createDefaultMonthlyMagazine(), [document]);
  const spreads = useMemo(() => groupMagazineSpreads(doc), [doc]);
  const [spreadIdx, setSpreadIdx] = useState(
    Math.max(0, Math.min(spreads.length - 1, initialSpreadIndex)),
  );
  const [spreadDirection, setSpreadDirection] = useState<HanjiTransitionDirection>('open');

  useEffect(() => {
    if (visible) {
      setSpreadDirection('open');
      setSpreadIdx(Math.max(0, Math.min(spreads.length - 1, initialSpreadIndex)));
    }
  }, [visible, initialSpreadIndex, spreads.length]);

  if (!visible) {
    return null;
  }

  const current = spreads[spreadIdx] ?? spreads[0];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.scrim} testID="magazine-spread-modal">
        <View style={styles.modalCard}>
          <View style={styles.modalTop}>
            <View style={styles.flexOne}>
              <StageAText role="childHeading" tone="walnut" serif>
                16쪽 종이 소식지 펼침면
              </StageAText>
              <StageAText role="childMeta" tone="pine">
                {`${doc.issueLabel} · ${current.label} · 음성 QR ${doc.qrUrls.length}개 수록`}
              </StageAText>
            </View>
            <StageAButton
              testID="magazine-spread-close"
              label="닫기"
              variant="paper"
              minHeight={44}
              elder={false}
              onPress={onClose}
              style={styles.closeBtn}
            />
          </View>

          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalScrollContent}>
            <HanjiSpreadTransitionView
              testID="magazine-hanji-spread-transition"
              transitionKey={`${doc.issueLabel}-${spreadIdx}`}
              direction={spreadDirection}
              pageIndex={spreadIdx}
              totalPages={spreads.length}>
              <MagazineSpreadCanvas spread={current} document={doc} sideBySide={false} qrSize={78} />
            </HanjiSpreadTransitionView>
          </ScrollView>

          <View style={styles.pagerRow}>
            <StageAButton
              testID="magazine-spread-prev"
              label="이전 펼침면"
              icon="chevronLeft"
              variant="paper"
              minHeight={46}
              elder={false}
              disabled={spreadIdx <= 0}
              onPress={() => {
                setSpreadDirection('prev');
                setSpreadIdx(i => Math.max(0, i - 1));
              }}
              style={styles.pagerBtn}
            />
            <StageAText role="childMeta" tone="walnut" testID="magazine-spread-indicator">
              {`${spreadIdx + 1} / ${spreads.length} (${current.label})`}
            </StageAText>
            <StageAButton
              testID="magazine-spread-next"
              label="다음 펼침면"
              trailingIcon="chevronRight"
              variant="pine"
              minHeight={46}
              elder={false}
              disabled={spreadIdx >= spreads.length - 1}
              onPress={() => {
                setSpreadDirection('next');
                setSpreadIdx(i => Math.min(spreads.length - 1, i + 1));
              }}
              style={styles.pagerBtn}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: stageAColors.scrim,
    justifyContent: 'center',
    padding: 12,
  },
  modalCard: {
    maxHeight: '92%',
    backgroundColor: stageAColors.paper,
    borderRadius: stageARadii.card,
    borderWidth: 0,
    padding: 16,
    gap: 12,
  },
  modalTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  closeBtn: {paddingHorizontal: 14},
  modalScroll: {flexGrow: 0},
  modalScrollContent: {gap: 12, paddingBottom: 8},
  pagerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 4,
  },
  pagerBtn: {flex: 1, paddingHorizontal: 10},
  spreadCanvas: {
    backgroundColor: stageAColors.paperSoft,
    borderRadius: 16,
    borderWidth: 0,
    padding: 20,
    gap: 16,
  },
  spreadHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  spreadTitleCol: {gap: 3, flexShrink: 1},
  spreadBadge: {
    backgroundColor: stageAColors.sage,
    borderWidth: 0,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  bookSpreadRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: stageAColors.card,
    borderRadius: 12,
    borderWidth: 0,
    elevation: 2,
    overflow: 'hidden',
  },
  bookSpreadStack: {
    gap: 12,
  },
  bookHalfLeft: {flex: 1},
  bookHalfRight: {flex: 1},
  bookHalfStack: {width: '100%'},
  bookSpine: {
    width: 2,
    backgroundColor: stageAColors.borderStrong,
  },
  paperSheet: {
    backgroundColor: stageAColors.card,
    gap: 12,
  },
  paperSheetWide: {
    padding: 24,
    minHeight: 720,
  },
  paperSheetCompact: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 0,
  },
  folioTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  folioTextShrink: {
    flexShrink: 1,
  },
  coverBody: {gap: 12},
  milestoneDivider: {
    height: 2,
    width: '100%',
    borderRadius: 2,
  },
  milestoneFolioText: {
    fontSize: 13,
    lineHeight: 19,
    flexShrink: 1,
    ...hybridFontStyle('sansMedium'),
  },
  milestoneCoverWrap: {
    flexDirection: 'row',
    gap: 12,
  },
  milestoneSpineBar: {
    width: 6,
    borderRadius: 3,
  },
  coverBodyFlex: {
    flex: 1,
    gap: 12,
  },
  milestoneTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  milestoneBadgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    flexShrink: 1,
  },
  milestoneVerticalSeal: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 4,
    minWidth: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  milestoneVerticalSealText: {
    fontSize: 12,
    lineHeight: 15,
    textAlign: 'center',
    ...hybridFontStyle('serifSemiBold'),
  },
  milestoneSealBadge: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  milestoneSealText: {
    fontSize: 13,
    lineHeight: 18,
    flexShrink: 1,
    ...hybridFontStyle('serifSemiBold'),
  },
  milestoneVerticalText: {
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: 1.2,
    flexShrink: 1,
    ...hybridFontStyle('serifSemiBold'),
  },
  milestoneIssueText: {
    fontSize: 13.5,
    lineHeight: 20,
    ...hybridFontStyle('sansSemiBold'),
  },
  milestoneTitleText: {
    fontSize: 23,
    lineHeight: 32,
    letterSpacing: -0.45,
    ...hybridFontStyle('serifBold'),
  },
  milestoneSubtitleText: {
    fontSize: 16,
    lineHeight: 24,
    ...hybridFontStyle('sansRegular'),
  },
  milestoneDedicationBox: {
    borderRadius: 10,
    padding: 12,
    gap: 6,
  },
  milestoneDedicationLabel: {
    fontSize: 13,
    lineHeight: 18,
    ...hybridFontStyle('serifSemiBold'),
  },
  milestoneDedicationText: {
    fontSize: 20,
    lineHeight: 28,
    ...hybridFontStyle('serifRegular'),
  },
  milestoneColophonText: {
    fontSize: 13,
    lineHeight: 19,
    ...hybridFontStyle('sansMedium'),
  },
  coverColophon: {
    backgroundColor: stageAColors.paperSoft,
    borderRadius: 10,
    padding: 10,
  },
  tocBody: {gap: 12},
  tocList: {gap: 8},
  tocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 4,
  },
  participantGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  participantChip: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: stageAColors.paperSoft,
    borderRadius: 10,
    padding: 10,
    gap: 2,
  },
  photoPageBody: {gap: 14},
  photoSlot: {gap: 12},
  captionAndQr: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 14,
  },
  captionCol: {flex: 1, gap: 6},
  qrCol: {alignItems: 'center', justifyContent: 'center'},
  quietSlot: {
    paddingVertical: 32,
    paddingHorizontal: 14,
    backgroundColor: stageAColors.paperSoft,
    borderRadius: 12,
  },
  sundayBody: {gap: 12},
  transcriptQuote: {
    backgroundColor: stageAColors.paper,
    borderLeftWidth: 3,
    borderLeftColor: stageAColors.pine,
    borderRadius: 8,
    padding: 14,
  },
  sundayQrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    backgroundColor: stageAColors.sage,
    borderRadius: 12,
    borderWidth: 0,
    padding: 14,
  },
  backCoverBody: {gap: 12},
  guaranteeBox: {
    backgroundColor: stageAColors.sage,
    borderRadius: 10,
    borderWidth: 0,
    padding: 12,
  },
  promiseList: {gap: 10},
  promiseItem: {gap: 3},
  flexOne: {flex: 1},
});
