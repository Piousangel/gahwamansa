import React, {useEffect, useRef, useState, type RefObject} from 'react';
import {Animated, StyleSheet, useWindowDimensions, View} from 'react-native';
import {AudienceProvider, Button, Sheet, Text} from '../../ui/ds';
import {ds} from '../../ui/ds/roles';
import {Icon} from '../../ui/assets/icons';
import {announce} from '../../ui/a11y';
import {fadeMs, useReduceMotion} from '../../ui/motion';
import {copy} from '../../copy/copy';
import {keepTail} from '../../lib/keepTail';
import {defaultStore, type KeyValueStore} from '../../lib/kvStore';
import {accountKey, PAID_INTEREST_KEY} from '../../lib/accountStore';
import {isQuietEventFailure, type EventName} from '../../api/contract/events';
import type {Api} from '../types';

const t = copy.paid;

// O-10 정본 예정 가격 (Painted-Door 사전 수요 확인 전용 — 실제 결제 SDK·자동결제 연동 0건).
// origin/main & 03-GAHWA-FAMILY-VALUE-PRD 정본 예정가: 월 3,900원 · 연 34,900원 · 선물 이용권 3,900원.
export const PAID_PRICES = {
  monthly: '3,900원',
  yearly: '34,900원',
  gift: '3,900원',
} as const;

// 계측은 기다리지 않고 실패해도 화면은 그대로(course/track 과 같은 규칙, 기능 간 import 금지라 여기 둔다)
function track(api: Api, name: EventName) {
  api
    .logEvent(name)
    .then(r => {
      if (!r.ok && !isQuietEventFailure(r) && __DEV__) {
        console.warn(`[log_event] ${name}: ${r.reason}`);
      }
    })
    .catch(() => {});
}

const price = (tpl: string, v: string) => tpl.split('{가격}').join(v);

// C6 자녀 전용 가족 서포터 · 영구 보관함 Painted-Door 시트(Studio OS v5 Wave 3 Stage 2):
// - ParentStack 0% 침투(layerBaseline.test.ts 정적 의존성 가드 강제)
// - 최상단 부모님 화면 평생 0원·무광고·무결제창 비대칭 신뢰 약속
// - 핵심 지갑 가치 2가지: ① 부모님 목소리·사진 영구 보관함 ② 월간 PDF 가족 앨범
// - 인질극 0% 무료 수동 저장 보장 명시 + 투명 예상 후원가(고르기/결제 SDK 없음)
// - 동등 시인성(even, 56dp >= 48dp) '무료로 계속하기' 버튼 + 기존 paid_sheet_opened / paid_interest_tapped 계측(PII 0건) 100% 보존
export function PaidSheet({
  api,
  visible,
  onClose,
  returnFocusRef,
  store: given,
}: {
  api: Api;
  visible: boolean;
  onClose: () => void;
  returnFocusRef?: RefObject<unknown>;
  store?: KeyValueStore;
}) {
  const store = useRef(given ?? defaultStore()).current;
  const [done, setDone] = useState(false);
  const [justNow, setJustNow] = useState(false);
  const fallbackFocus = useRef(null); // ds Sheet 는 돌려줄 포커스가 필수 — 호출부가 안 주면(단독 테스트) 빈 ref
  const {fontScale, width, height} = useWindowDimensions();
  const compact = fontScale >= 1.5 || width <= 340;
  const tightVertical = compact || height <= 660;
  const reduceMotion = useReduceMotion();
  const doneOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let alive = true;
    api
      .accountTag()
      .then(tag => (tag ? store.getItem(accountKey(PAID_INTEREST_KEY, tag)) : null))
      .then(v => {
        if (alive && v === '1') {
          setDone(true); // 켜기만(늦게 온 읽기가 방금 누른 '관심 남김'을 되돌리지 않게)
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [store, api]);

  useEffect(() => {
    if (visible) {
      setJustNow(false);
      track(api, 'paid_sheet_opened');
    }
  }, [visible, api]);

  useEffect(() => {
    if (!justNow) {
      doneOpacity.stopAnimation();
      doneOpacity.setValue(0);
      return;
    }
    const ms = fadeMs(reduceMotion);
    if (ms === 0) {
      doneOpacity.setValue(1);
      return;
    }
    doneOpacity.setValue(0);
    Animated.timing(doneOpacity, {toValue: 1, duration: ms, useNativeDriver: true}).start();
  }, [justNow, reduceMotion, doneOpacity]);

  const interest = () => {
    if (done) {
      return;
    }
    setDone(true);
    setJustNow(true);
    track(api, 'paid_interest_tapped'); // 고르기가 없어 plan 은 싣지 않는다
    api
      .accountTag()
      .then(tag => (tag ? store.setItem(accountKey(PAID_INTEREST_KEY, tag), '1') : undefined))
      .catch(() => {});
    announce(t.toast);
  };

  return (
    <AudienceProvider value="child">
      <Sheet
        testID="paid-sheet"
        visible={visible}
        title={keepTail(t.title)}
        sub={t.body}
        onClose={onClose}
        returnFocusRef={returnFocusRef ?? fallbackFocus}
        footer={
          <View testID="paid-footer-actions" style={[styles.footerActions, tightVertical ? styles.footerActionsCompact : null]}>
            {justNow ? (
              // 디자인 판정 11-18 ③: 버튼 바로 위 초록 면 + 체크 한 줄. 동작 줄이기면 즉시(0ms) 표시, 화면 읽기는 announce 1회
              <Animated.View testID="paid-done" style={[styles.done, {opacity: doneOpacity}]}>
                {compact ? null : (
                  <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    <Icon name="icon-check" size={22} color={ds.color.doneInk} />
                  </View>
                )}
                <View style={styles.doneText}>
                  <Text role="body" tone="done">
                    {t.toast}
                  </Text>
                </View>
              </Animated.View>
            ) : null}
            <Button
              testID="paid-interest-button"
              kind="primary"
              size="dock"
              label={done ? t.button_done : t.button}
              onPress={interest}
              disabled={done}
            />
            <Button
              testID="paid-continue-free"
              kind="secondary"
              size="dock"
              even
              label={t.continue_free}
              onPress={onClose}
            />
          </View>
        }>
        <View testID="paid-content" style={[styles.content, tightVertical ? styles.contentCompact : null]}>
          {/* ① 최상단 법무 안전 가족 약속: 부모님은 기본 이용 무료 · 자녀 1구독 시 부모님·형제 무료 포함(구독 유지 기간 중) */}
          <View testID="paid-parent-promise" style={[styles.promiseBox, compact ? styles.cardCompact : null]} accessible>
            <View style={styles.promiseHead}>
              {compact ? null : (
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <Icon name="icon-check" size={20} color={ds.color.doneInk} />
                </View>
              )}
              <View style={styles.flexText}>
                <Text role="sub" tone="done">
                  {t.family_free_badge}
                </Text>
              </View>
            </View>
            <Text role="body">{keepTail(t.family_free_promise)}</Text>
          </View>

          {/* ② 핵심 지갑 가치 2가지 + 미니 소식지 펼침면 견본 */}
          <View testID="paid-benefits" style={[styles.benefits, compact ? styles.benefitsCompact : null]}>
            <View
              testID="paid-benefit-vault"
              style={[styles.benefitCard, compact ? styles.col : null, compact ? styles.cardCompact : null]}
              accessible>
              {compact ? null : (
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <Icon name="icon-speaker" size={20} color={ds.color.info} />
                </View>
              )}
              <View style={compact ? styles.fullText : styles.flexText}>
                <Text role="body">{keepTail(t.benefit_vault_title)}</Text>
                <Text role="sub" tone="muted">
                  {keepTail(t.benefit_vault_body)}
                </Text>
              </View>
            </View>

            <View
              testID="paid-benefit-album"
              style={[styles.benefitCard, compact ? styles.col : null, compact ? styles.cardCompact : null]}
              accessible>
              {compact ? null : (
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <Icon name="icon-photo" size={20} color={ds.color.info} />
                </View>
              )}
              <View style={compact ? styles.fullText : styles.flexText}>
                <Text role="body">{keepTail(t.benefit_album_title)}</Text>
                <Text role="sub" tone="muted">
                  {keepTail(t.benefit_album_body)}
                </Text>
              </View>
            </View>

            {/* 월간 PDF 가족 앨범 실물 스프레드 미니 견본 (순수 RN + tokens-v5) */}
            <View
              testID="paid-album-sample"
              style={[styles.albumSample, compact ? styles.cardCompact : null]}
              accessible
              accessibilityLabel={[
                t.album_sample_badge,
                t.album_sample_issue,
                t.album_sample_left_date,
                t.album_sample_left_quote,
                t.album_sample_left_voice,
                t.album_sample_right_label,
                t.album_sample_right_letter,
                t.album_sample_right_footer,
                t.album_sample_note,
              ].join('. ')}>
              <View style={styles.albumSampleHead}>
                <View testID="paid-album-sample-badge" style={styles.albumSampleBadge}>
                  <Text role="sub" tone="done">
                    {t.album_sample_badge}
                  </Text>
                </View>
                <Text role="sub" tone="muted">
                  {t.album_sample_issue}
                </Text>
              </View>

              <View testID="paid-album-spread" style={compact ? styles.albumSpreadCol : styles.albumSpread}>
                <View testID="paid-album-spread-left" style={compact ? styles.albumPageCol : styles.albumPage}>
                  <View style={styles.albumPhotoBand}>
                    {compact ? null : (
                      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                        <Icon name="icon-photo" size={16} color={ds.color.info} />
                      </View>
                    )}
                    <View style={styles.flexText}>
                      <Text role="sub" tone="muted">
                        {t.album_sample_left_date}
                      </Text>
                    </View>
                  </View>
                  <Text role="body">{keepTail(t.album_sample_left_quote)}</Text>
                  <View style={styles.albumVoiceTag}>
                    {compact ? null : (
                      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                        <Icon name="icon-speaker" size={14} color={ds.color.doneInk} />
                      </View>
                    )}
                    <View style={styles.shrinkText}>
                      <Text role="sub" tone="done">
                        {t.album_sample_left_voice}
                      </Text>
                    </View>
                  </View>
                </View>

                <View
                  testID="paid-album-spread-spine"
                  style={compact ? styles.albumSpineH : styles.albumSpineV}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                />

                <View testID="paid-album-spread-right" style={compact ? styles.albumPageCol : styles.albumPage}>
                  <View style={styles.albumRightHead}>
                    {compact ? null : (
                      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                        <Icon name="icon-mail" size={16} color={ds.color.info} />
                      </View>
                    )}
                    <View style={styles.flexText}>
                      <Text role="sub" tone="muted">
                        {t.album_sample_right_label}
                      </Text>
                    </View>
                  </View>
                  <Text role="body">{keepTail(t.album_sample_right_letter)}</Text>
                  <View style={styles.albumRightFoot}>
                    <Text role="sub" tone="muted">
                      {t.album_sample_right_footer}
                    </Text>
                  </View>
                </View>
              </View>

              <Text role="sub" tone="muted">
                {keepTail(t.album_sample_note)}
              </Text>
            </View>
          </View>

          {/* ②-B Free vs 가족 보관함 4행 비교표 (compact 시 카드 수직 스택, R-04 굵기 상한 준수) */}
          <View testID="paid-comparison-table" style={[styles.compareBox, compact ? styles.cardCompact : null]}>
            {compact ? null : (
              <View style={styles.compareHeaderRow}>
                <View style={styles.compareLabelCol} />
                <View style={styles.compareValCol}>
                  <Text role="sub" tone="muted">
                    {t.compare_head_free}
                  </Text>
                </View>
                <View style={styles.compareValCol}>
                  <Text role="sub" tone="done">
                    {t.compare_head_plus}
                  </Text>
                </View>
              </View>
            )}
            {t.compare_rows.map(row =>
              compact ? (
                <View key={row.label} style={styles.compareStackItem}>
                  <Text role="body">{row.label}</Text>
                  <Text role="sub" tone="muted">{`${t.compare_head_free}: ${row.free}`}</Text>
                  <Text role="sub" tone="done">{`${t.compare_head_plus}: ${row.plus}`}</Text>
                </View>
              ) : (
                <View key={row.label} style={styles.compareRow}>
                  <View style={styles.compareLabelCol}>
                    <Text role="sub">{row.label}</Text>
                  </View>
                  <View style={styles.compareValCol}>
                    <Text role="sub" tone="muted">
                      {row.free}
                    </Text>
                  </View>
                  <View style={styles.compareValCol}>
                    <Text role="sub" tone="done">
                      {row.plus}
                    </Text>
                  </View>
                </View>
              ),
            )}
          </View>

          {/* ③ O-10 정본 예정 가격 (고르기/결제 없음 — 사전 수요 확인) */}
          <View testID="paid-prices" style={[styles.prices, compact ? styles.cardCompact : null]} accessible>
            <View style={styles.priceHeadRow}>
              <Text role="sub" tone="muted">
                {t.price_planned_label}
              </Text>
              <View testID="paid-year-badge" style={styles.yearBadge}>
                <Text role="sub" tone="done">
                  {t.plan_year_badge}
                </Text>
              </View>
            </View>
            <View style={compact ? styles.priceCol : styles.priceRow}>
              <Text role="body">{price(t.plan_month, PAID_PRICES.monthly)}</Text>
              <Text role="body">{price(t.plan_year, PAID_PRICES.yearly)}</Text>
              <Text role="body">{price(t.plan_gift, PAID_PRICES.gift)}</Text>
            </View>
            <Text role="sub" tone="muted">
              {keepTail(t.price_coffee_note)}
            </Text>
            <Text role="sub" tone="muted">
              {keepTail(t.plan_gift_sub)}
            </Text>
          </View>

          {/* ④ 인질극 0% 무료 수동 저장 보장 */}
          <View
            testID="paid-free-save"
            style={[styles.freeSaveBox, compact ? styles.col : null, compact ? styles.cardCompact : null]}
            accessible>
            {compact ? null : (
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Icon name="icon-info" size={18} color={ds.color.info} />
              </View>
            )}
            <View style={compact ? styles.fullText : styles.flexText}>
              <Text role="sub" tone="muted">
                {keepTail(t.free_save_body)}
              </Text>
            </View>
          </View>

          <Text testID="paid-notice" role="sub" tone="muted">
            {keepTail(t.notice)}
          </Text>
        </View>
      </Sheet>
    </AudienceProvider>
  );
}

const styles = StyleSheet.create({
  content: {
    alignSelf: 'stretch',
    gap: 8,
  },
  contentCompact: {
    gap: 8,
    paddingBottom: 4,
  },
  footerActions: {
    alignSelf: 'stretch',
    gap: 8,
  },
  footerActionsCompact: {
    gap: 6,
  },
  promiseBox: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.doneSoft,
    borderWidth: 2,
    borderBottomWidth: ds.tactile.buttonLip.child,
    borderColor: ds.color.doneInk,
    borderBottomColor: ds.color.doneLip,
    borderRadius: ds.radius.row + 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  cardCompact: {
    padding: 10,
    gap: 6,
  },
  promiseHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  benefits: {
    alignSelf: 'stretch',
    gap: 8,
  },
  benefitsCompact: {
    gap: 6,
  },
  benefitCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderWidth: 1.5,
    borderBottomWidth: 3.5,
    borderColor: ds.color.paperEdge,
    borderBottomColor: ds.color.cardLip,
    borderRadius: ds.radius.row + 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  albumSample: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.paperSoft,
    borderWidth: 1.5,
    borderBottomWidth: 3.5,
    borderColor: ds.color.line,
    borderBottomColor: ds.color.cardLip,
    borderRadius: ds.radius.row + 8,
    padding: 10,
    gap: 8,
  },
  albumSampleHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  albumSampleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: ds.color.doneSoft,
    borderRadius: ds.radius.row,
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  albumSpread: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  albumSpreadCol: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 8,
  },
  albumPage: {
    flex: 1,
    minWidth: 0,
    backgroundColor: ds.color.card,
    borderWidth: 1.5,
    borderColor: ds.color.paperEdge,
    borderRadius: ds.radius.row,
    padding: 10,
    gap: 6,
  },
  albumPageCol: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderWidth: 1.5,
    borderColor: ds.color.paperEdge,
    borderRadius: ds.radius.row,
    padding: 12,
    gap: 6,
  },
  albumSpineV: {
    borderLeftWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: ds.color.lineSoft,
    alignSelf: 'stretch',
  },
  albumSpineH: {
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: ds.color.lineSoft,
    alignSelf: 'stretch',
  },
  albumPhotoBand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: ds.color.noticeSoft,
    borderRadius: ds.radius.row,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  albumVoiceTag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: ds.color.doneSoft,
    borderRadius: ds.radius.row,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  albumRightHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  albumRightFoot: {
    borderTopWidth: 1,
    borderColor: ds.color.lineGhost,
    paddingTop: 6,
  },
  freeSaveBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    alignSelf: 'stretch',
    backgroundColor: ds.color.noticeSoft,
    borderWidth: 1.5,
    borderColor: ds.color.lineSoft,
    borderRadius: ds.radius.row + 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  col: {
    flexDirection: 'column',
  },
  flexText: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    gap: 2,
  },
  shrinkText: {
    flexShrink: 1,
    minWidth: 0,
  },
  fullText: {
    alignSelf: 'stretch',
    flexShrink: 1,
    gap: 4,
  },
  prices: {
    backgroundColor: ds.color.paperSoft,
    borderWidth: 1.5,
    borderBottomWidth: 3.5,
    borderColor: ds.color.paperEdge,
    borderBottomColor: ds.color.cardLip,
    borderRadius: ds.radius.row + 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
    alignSelf: 'stretch',
  },
  priceHeadRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  yearBadge: {
    backgroundColor: ds.color.doneSoft,
    borderRadius: ds.radius.row,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  compareBox: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    borderColor: ds.color.paperEdge,
    borderBottomColor: ds.color.cardLip,
    borderRadius: ds.radius.row + 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  compareHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: 1,
    borderColor: ds.color.lineSoft,
    paddingBottom: 6,
  },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderColor: ds.color.lineGhost,
  },
  compareLabelCol: {
    flex: 0.9,
    minWidth: 0,
  },
  compareValCol: {
    flex: 1.05,
    minWidth: 0,
  },
  compareStackItem: {
    gap: 2,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderColor: ds.color.lineGhost,
  },
  priceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 14,
    rowGap: 4,
  },
  priceCol: {
    flexDirection: 'column',
    gap: 4,
  },
  done: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ds.color.doneSoft,
    borderRadius: ds.radius.row,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  doneText: {flex: 1, minWidth: 0, flexShrink: 1},
});
