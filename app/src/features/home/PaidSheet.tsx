import React, {useEffect, useRef, useState, type RefObject} from 'react';
import {StyleSheet, useWindowDimensions, View} from 'react-native';
import {AudienceProvider, Button, Sheet, Text} from '../../ui/ds';
import {ds} from '../../ui/ds/roles';
import {Icon} from '../../ui/assets/icons';
import {announce} from '../../ui/a11y';
import {copy} from '../../copy/copy';
import {keepTail} from '../../lib/keepTail';
import {defaultStore, type KeyValueStore} from '../../lib/kvStore';
import {accountKey, PAID_INTEREST_KEY} from '../../lib/accountStore';
import {isQuietEventFailure, type EventName} from '../../api/contract/events';
import type {Api} from '../types';

const t = copy.paid;

// 예상 후원가 (Painted-Door 사전 수요 확인 전용 — 실제 결제 SDK·자동결제 연동 0건).
// FamilyAlbum · Locket · 토스 시니어 대조 명세(Studio OS v5 Wave 3): 월 4,900원 · 연 39,000원(초기 가족 얼리버드 연 29,000원) · 선물 이용권 39,000원.
export const PAID_PRICES = {
  monthly: '4,900원',
  yearly: '39,000원',
  earlyBirdYearly: '29,000원',
  gift: '39,000원',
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
  const {fontScale, width} = useWindowDimensions();
  const compact = fontScale >= 1.5 || width <= 340;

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
        title={t.title}
        sub={t.body}
        onClose={onClose}
        returnFocusRef={returnFocusRef ?? fallbackFocus}
        footer={
          <>
            {justNow ? (
              // 디자인 판정 11-18 ③: 버튼 바로 위 초록 면 + 체크 한 줄. 화면 읽기는 announce 1회(포커스 이동 없음), 다시 열면 없음
              <View testID="paid-done" style={styles.done}>
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <Icon name="icon-check" size={22} color={ds.color.doneInk} />
                </View>
                <View style={styles.doneText}>
                  <Text role="body" tone="done">
                    {t.toast}
                  </Text>
                </View>
              </View>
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
          </>
        }>
        {/* ① 최상단 비대칭 신뢰 약속: 부모님 화면 평생 0원 · 무광고 · 무결제창 */}
        <View testID="paid-parent-promise" style={styles.promiseBox} accessible>
          <View style={styles.promiseHead}>
            {compact ? null : (
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Icon name="icon-check" size={20} color={ds.color.doneInk} />
              </View>
            )}
            <View style={styles.flexText}>
              <Text role="sub" tone="done">
                {t.parent_promise_badge}
              </Text>
            </View>
          </View>
          <Text role="bodyLg">{keepTail(t.parent_promise)}</Text>
        </View>

        {/* ② 핵심 지갑 가치 2가지: 영구 보관함 + 월간 PDF 가족 앨범 */}
        <View testID="paid-benefits" style={styles.benefits}>
          <View testID="paid-benefit-vault" style={[styles.benefitCard, compact ? styles.col : null]} accessible>
            {compact ? null : (
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Icon name="icon-speaker" size={22} color={ds.color.info} />
              </View>
            )}
            <View style={compact ? styles.fullText : styles.flexText}>
              <Text role="bodyLg">{keepTail(t.benefit_vault_title)}</Text>
              <Text role="sub" tone="muted">
                {keepTail(t.benefit_vault_body)}
              </Text>
            </View>
          </View>

          <View testID="paid-benefit-album" style={[styles.benefitCard, compact ? styles.col : null]} accessible>
            {compact ? null : (
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Icon name="icon-photo" size={22} color={ds.color.info} />
              </View>
            )}
            <View style={compact ? styles.fullText : styles.flexText}>
              <Text role="bodyLg">{keepTail(t.benefit_album_title)}</Text>
              <Text role="sub" tone="muted">
                {keepTail(t.benefit_album_body)}
              </Text>
            </View>
          </View>
        </View>

        {/* ③ 인질극 0% 무료 수동 저장 보장 */}
        <View testID="paid-free-save" style={[styles.freeSaveBox, compact ? styles.col : null]} accessible>
          {compact ? null : (
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Icon name="icon-info" size={20} color={ds.color.info} />
            </View>
          )}
          <View style={compact ? styles.fullText : styles.flexText}>
            <Text role="body">{keepTail(t.free_save_title)}</Text>
            <Text role="sub" tone="muted">
              {keepTail(t.free_save_body)}
            </Text>
          </View>
        </View>

        {/* ④ 투명한 예상 후원가 (고르기/결제 없음 — 사전 수요 확인) */}
        <View testID="paid-prices" style={styles.prices} accessible>
          <Text role="sub" tone="muted">
            {t.price_label}
          </Text>
          <Text role="body">{price(t.plan_month, PAID_PRICES.monthly)}</Text>
          <Text role="body">{price(t.plan_year, PAID_PRICES.yearly)}</Text>
          <View testID="paid-early-bird" style={styles.earlyBird}>
            <Text role="body" tone="done">
              {price(t.plan_early_bird, PAID_PRICES.earlyBirdYearly)}
            </Text>
          </View>
          <Text role="body">{price(t.plan_gift, PAID_PRICES.gift)}</Text>
          <Text role="sub" tone="muted">
            {keepTail(t.plan_gift_sub)}
          </Text>
        </View>

        <Text testID="paid-notice" role="sub" tone="muted">
          {keepTail(t.notice)}
        </Text>
      </Sheet>
    </AudienceProvider>
  );
}

const styles = StyleSheet.create({
  promiseBox: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.doneSoft,
    borderWidth: 1.5,
    borderColor: ds.color.doneInk,
    borderRadius: ds.radius.row,
    padding: 14,
    gap: 6,
  },
  promiseHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  benefits: {
    alignSelf: 'stretch',
    gap: 10,
  },
  benefitCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderWidth: 1.5,
    borderColor: ds.color.paperEdge,
    borderRadius: ds.radius.row,
    padding: 16,
  },
  freeSaveBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    alignSelf: 'stretch',
    backgroundColor: ds.color.noticeSoft,
    borderWidth: 1.5,
    borderColor: ds.color.lineSoft,
    borderRadius: ds.radius.row,
    padding: 14,
  },
  col: {
    flexDirection: 'column',
  },
  flexText: {
    flex: 1,
    gap: 4,
  },
  fullText: {
    alignSelf: 'stretch',
    gap: 4,
  },
  prices: {
    backgroundColor: ds.color.paperSoft,
    borderWidth: 1.5,
    borderColor: ds.color.paperEdge,
    borderRadius: ds.radius.row,
    padding: 16,
    gap: 6,
    alignSelf: 'stretch',
  },
  earlyBird: {
    alignSelf: 'flex-start',
    backgroundColor: ds.color.doneSoft,
    borderRadius: ds.radius.row,
    paddingVertical: 4,
    paddingHorizontal: 10,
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
  doneText: {flex: 1},
});
