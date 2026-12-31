import React, {useEffect, useRef, useState} from 'react';
import {Linking, StyleSheet, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {GhdsBackBar} from '../../ui/ghds/GhdsBackBar';
import {GhdsPressable} from '../../ui/ghds/GhdsPressable';
import {GhdsText} from '../../ui/ghds/GhdsText';
import {AudienceProvider, Banner, Card, DsScreen, Heading, Text} from '../../ui/ds';
import {Icon} from '../../ui/assets/icons';
import {announce} from '../../ui/a11y';
import {copy} from '../../copy/copy';
import {readAppInfo} from '../../lib/appInfo';
import {getAppEnv} from '../../lib/env';
import {useInAppWeb} from '../../shared/useInAppWeb';
import {hasAiVoiceClips} from '../../audio/voiceClips';
import {useAppVersionTaps} from '../../dev/devGate';

const a = copy.child.app_info;
const ai = copy.app_info;
// 값이 비었을 때 개발·staging 에서만 보이는 표시(사용자 문구 아님 — production 은 빌드가 막는다, AppInfoRows 와 동일)
const NEEDS_SETUP = '[설정 필요]';

// C8 앱 정보(법률 in-app-notices §3 순서, 어르신 P13 AppInfoRows 와 일관):
//  1 이용약관 · 2 개인정보 처리방침(앱 안 웹 화면 useInAppWeb: 인터넷 확인 동안 진행 표시·중복 탭 차단·오프라인 한 줄)
//  3 오픈소스 라이선스(Oss) · 4 AI 안내(사진 + 미리 생성 음성이 있을 때만 목소리, 배경 음악은 어르신 전용) · 5 병원 앱 아님
//  6 사업자 정보(누르면 펼침) · 7 문의하기(열람·정정·삭제 요청 제목·안내) · 8 버전(staging·개발 빌드 7번 탭 → 개발자 메뉴)
// v4(V4-INDEX '시안 없음, 토큰 효과만'): 부품은 ui/ds(DsScreen·Text 역할·Card notice·Banner). 굵은 역할은 제목(title)·AI 고지 제목(heading) 둘(R-04).
export function ChildAppInfo() {
  // 라우트 Web·Oss 는 어르신·자녀 스택 공통 이름(app/ import 를 늘리지 않으려 최소 타입만 둔다, 레이어 기준선)
  const navigation = useNavigation<NativeStackNavigationProp<{Web: {target: 'terms' | 'privacy'}; Oss: undefined}>>();
  const info = readAppInfo();
  const dev = getAppEnv().APP_ENV !== 'production';
  const versionTap = useAppVersionTaps();
  const [offline, setOffline] = useState(false);
  const [bizOpen, setBizOpen] = useState(false);
  const alive = useRef(true);
  const openingRef = useRef(false);
  const web = useInAppWeb(target => {
    // 느린 망 HEAD 확인 중 뒤로가기(언마운트)나 다른 화면(Oss 등)으로 이동한 뒤에는 Web 을 강제 push 하지 않는다
    if (alive.current && navigation.isFocused()) {
      navigation.navigate('Web', {target});
    }
  });
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  // 오프라인 한 줄은 화면에 다시 들어오면 지운다(연결이 돌아와도 남지 않게)
  useEffect(() => navigation.addListener('focus', () => setOffline(false)), [navigation]);
  const openWeb = async (target: 'terms' | 'privacy') => {
    if (openingRef.current) {
      return;
    }
    openingRef.current = true;
    setOffline(false);
    announce(copy.app.loading);
    try {
      const r = await web.open(target);
      if (alive.current && navigation.isFocused() && r === 'offline') {
        setOffline(true);
      }
    } finally {
      openingRef.current = false;
    }
  };
  const openMail = (mail: string) => {
    Linking.openURL(`mailto:${mail}?subject=${encodeURIComponent(ai.contact_request_subject)}`).catch(() => {});
  };
  const badge = dev ? NEEDS_SETUP : undefined;
  const versionInner = (
    <>
      <GhdsText role="childTitle" tone="primary" style={styles.versionLabel}>
        {a.version}
      </GhdsText>
      <GhdsText role="childBody" tone="secondary">
        {info.version}
      </GhdsText>
    </>
  );
  return (
    <AudienceProvider value="child">
      <DsScreen
        variant="step"
        header={
          <>
            <GhdsBackBar />
            <Heading level={1}>{a.title}</Heading>
          </>
        }>
        <View style={styles.section}>
          <InfoRow
            testID="child-appinfo-terms"
            title={ai.terms}
            sub={info.termsUrl && web.busy === 'terms' ? copy.app.loading : undefined}
            badge={info.termsUrl ? undefined : badge}
            accessibilityState={{busy: web.busy === 'terms'}}
            onPress={info.termsUrl ? () => openWeb('terms') : undefined}
          />
          <InfoRow
            testID="child-appinfo-privacy"
            title={ai.privacy}
            sub={info.privacyUrl && web.busy === 'privacy' ? copy.app.loading : undefined}
            badge={info.privacyUrl ? undefined : badge}
            accessibilityState={{busy: web.busy === 'privacy'}}
            onPress={info.privacyUrl ? () => openWeb('privacy') : undefined}
          />
          {offline ? (
            <View style={styles.bannerWrap}>
              <Banner testID="app-info-offline" tone="offline" text={ai.link_offline} />
            </View>
          ) : null}
          <InfoRow testID="child-appinfo-oss" title={ai.oss} sub={ai.oss_intro} onPress={() => navigation.navigate('Oss')} />
        </View>
        <Card tone="notice" testID="ai-notice">
          <Heading level={2}>{ai.ai_title}</Heading>
          <Text role="body">{ai.ai_photo}</Text>
          {hasAiVoiceClips() ? <Text role="body">{ai.ai_voice}</Text> : null}
        </Card>
        <Card tone="notice" testID="child-not-medical">
          <Text role="body">{ai.not_medical}</Text>
        </Card>
        <View style={styles.section}>
          {info.business ? (
            <>
              <InfoRow
                testID="child-appinfo-business"
                title={ai.business_title}
                accessibilityState={{expanded: bizOpen}}
                onPress={() => setBizOpen(o => !o)}
                noChevron
              />
              {bizOpen ? (
                <View testID="child-appinfo-business-detail" accessible style={styles.business}>
                  <GhdsText role="childBody" tone="primary">{`${ai.business.name} ${info.business.name}`}</GhdsText>
                  <GhdsText role="childBody" tone="primary">{`${ai.business.ceo} ${info.business.ceo}`}</GhdsText>
                  <GhdsText role="childBody" tone="primary">{`${ai.business.reg_no} ${info.business.regNo}`}</GhdsText>
                  <GhdsText role="childBody" tone="primary">{`${ai.business.address} ${info.business.address}`}</GhdsText>
                </View>
              ) : null}
            </>
          ) : (
            <InfoRow testID="child-appinfo-business" title={ai.business_title} badge={badge} />
          )}
          {info.contactEmail ? (
            <InfoRow
              testID="child-appinfo-contact"
              title={ai.contact}
              sub={`${ai.contact_sub} · ${info.contactEmail}\n${ai.contact_request_hint}`}
              accessibilityHint={ai.contact_request_hint}
              role="link"
              onPress={() => openMail(info.contactEmail!)}
            />
          ) : (
            <InfoRow
              testID="child-appinfo-contact"
              title={ai.contact}
              badge={badge}
              sub={`${ai.contact_pending}\n${ai.contact_request_hint}`}
            />
          )}
          {/* 버전 줄: staging·개발 빌드에서만 7번 탭 → 개발자 메뉴(devGate). production 은 누를 수 없는 줄 */}
          {versionTap ? (
            <GhdsPressable
              testID="version-tap"
              onPress={versionTap}
              pressedFeedback="surface"
              style={styles.versionRow}
              accessible
              accessibilityLabel={`${a.version}, ${info.version}`}>
              {versionInner}
            </GhdsPressable>
          ) : (
            // production: 누를 수 없는 줄(화면 읽기에 '사용 안 함'으로 읽히지 않게, 보안 리뷰 L1)
            <View testID="version-line" style={styles.versionRow} accessible accessibilityRole="text" accessibilityLabel={`${a.version}, ${info.version}`}>
              {versionInner}
            </View>
          )}
        </View>
      </DsScreen>
    </AudienceProvider>
  );
}

type InfoRowProps = {
  testID: string;
  title: string;
  sub?: string;
  badge?: string;
  onPress?: () => void;
  noChevron?: boolean;
  role?: 'button' | 'link';
  accessibilityHint?: string;
  accessibilityState?: {expanded?: boolean; busy?: boolean};
};

// 앱 정보 행: 제목 + 배지/보조 글을 세로로 쌓아 200%·320dp 에서도 가로 찌그러짐·잘림이 없다. 터치 56dp(>=48dp)
function InfoRow({testID, title, sub, badge, onPress, noChevron, role = 'button', accessibilityHint, accessibilityState}: InfoRowProps) {
  const subText = [badge, sub].filter(Boolean).join(' ');
  const inner = (
    <>
      <View style={styles.textCol}>
        <GhdsText role="childTitle" tone="primary">
          {title}
        </GhdsText>
        {badge ? (
          <GhdsText role="childCaption" tone="error">
            {badge}
          </GhdsText>
        ) : null}
        {sub ? (
          <GhdsText role="childCaption" tone="secondary">
            {sub}
          </GhdsText>
        ) : null}
      </View>
      {onPress && !noChevron ? <Icon name="icon-chevron-right" size={22} color={GHDS_COLORS.hanji.textSecondary} /> : null}
    </>
  );
  if (!onPress) {
    return (
      <View
        testID={testID}
        style={styles.row}
        accessible
        accessibilityRole="text"
        accessibilityLabel={subText ? `${title}, ${subText}` : title}
        accessibilityState={accessibilityState}>
        {inner}
      </View>
    );
  }
  return (
    <GhdsPressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint ?? (subText || undefined)}
      accessibilityState={accessibilityState}
      pressedFeedback="surface"
      onPress={onPress}
      style={styles.row}>
      {inner}
    </GhdsPressable>
  );
}

const styles = StyleSheet.create({
  section: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.surface,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s1,
    alignSelf: 'stretch',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
    minHeight: GHDS_SPACING.touchChildPrimary,
    paddingVertical: 10,
  },
  textCol: {flex: 1, minWidth: 0, gap: 2},
  versionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: GHDS_SPACING.s3,
    rowGap: GHDS_SPACING.s1,
    minHeight: GHDS_SPACING.touchChildPrimary,
    paddingVertical: 10,
  },
  versionLabel: {flexShrink: 1},
  bannerWrap: {paddingVertical: GHDS_SPACING.s2},
  business: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.row,
    padding: GHDS_SPACING.s3,
    marginBottom: GHDS_SPACING.s2,
    gap: GHDS_SPACING.s1,
  },
});
