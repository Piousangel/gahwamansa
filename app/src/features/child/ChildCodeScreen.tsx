import React, {useState} from 'react';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {ChildParams} from '../../navigation/childParams';
import {useBackDestination} from '../../navigation/backRegistry';
import {copy, withTitle} from '../../copy/copy';
import {CodeShow} from '../../shared/CodeShow';
import {GhdsBackBar} from '../../ui/ghds/GhdsBackBar';
import {formatExpiry} from '../../lib/childFormat';
import {appShareLink, getAppEnv} from '../../lib/env';
import {
  buildInviteShareMessage,
  DEFAULT_INVITE_GREETING,
  titleKeyFromLabel,
  type InviteGreetingKey,
} from '../../shared/inviteGreeting';
import {InviteGreetingPicker} from '../../shared/InviteGreetingPicker';
import {useApi} from '../../shared/useChildData';
import {Banner, Button} from '../../ui/ds';
import {copyText} from '../../ui/clipboard';
import {buildChildInviteShareMessage} from '../../shared/inviteCodeFlow';
import {track} from '../track';

// C2: 번호가 만들어졌어요(큰 숫자) + 1탭 인사말 고르기(B2) + 보내기 + 돌아가기.
// v4(V9)부터 가입 흐름(C1)은 C2 없이 C3 로 가고, 이 화면은 재연결 번호(설정·홈 끊김 배너)에서만 쓴다.
// 대기 화면에서 "번호 다시 보기"로 왔으면 돌아가고(goBack), 처음 만든 뒤면 대기 화면으로 바꾼다(replace).
// 그래서 스택에 대기 화면이 둘 쌓이지 않는다. 이전 바는 돌아갈 화면이 있을 때만 보인다.
export function ChildCodeScreen({navigation, route}: NativeStackScreenProps<ChildParams, 'Code'>) {
  const {code, title, renewed, expiresAt} = route.params;
  const [greetingKey, setGreetingKey] = useState<InviteGreetingKey>(DEFAULT_INVITE_GREETING);
  const [copiedMsg, setCopiedMsg] = useState(0);
  const t = copy.code;
  const api = useApi();
  const backTo = useBackDestination();
  const titleKey = titleKeyFromLabel(title);
  const link = appShareLink(code, {titleKey, greetingKey});
  const expiryLabel = expiresAt ? formatExpiry(expiresAt) : null;
  const shareMessage = buildInviteShareMessage({
    share: t.share,
    safe: copy.safe.money,
    code,
    expiry: expiryLabel,
    link,
    greetingKey,
    titleLabel: title,
  });
  const handleCopyMessage = () => {
    const formatted = buildChildInviteShareMessage({
      code,
      parentTitle: title,
      linkHost: getAppEnv().APP_LINK_HOST || undefined,
      expiryLabel,
      greetingKey,
    });
    if (formatted && copyText(formatted)) {
      track(api, 'invite_share_tapped', {channel: 'copy'});
      setCopiedMsg(n => n + 1);
    }
  };
  return (
    <CodeShow
      onShare={() => track(api, 'invite_share_tapped', {channel: 'share_sheet'})} // AC-05
      top={<GhdsBackBar />} // 감사 M10: C1 에서 왔으면 '‹ 이전'은 C1(호칭)으로
      code={code}
      title={t.title}
      lines={renewed ? [withTitle(t.use_on, title), t.valid, t.old_invalid] : [withTitle(t.use_on, title), t.valid]}
      afterLines={
        <>
          <Button
            kind="secondary"
            size="inline"
            label="초대 문구 복사하기"
            onPress={handleCopyMessage}
            testID="code-copy-message"
          />
          {copiedMsg ? (
            <Banner
              key={copiedMsg}
              testID="code-message-copied"
              tone="done"
              text="카톡·문자에 바로 붙여 넣을 초대 문구를 복사했어요"
            />
          ) : null}
          <InviteGreetingPicker
            value={greetingKey}
            onChange={setGreetingKey}
            titleLabel={title}
            testID="code-greeting-picker"
          />
        </>
      }
      shareMessage={shareMessage}
      sendLabel={t.send}
      // #152 리뷰 L(W-09·NAMES '뒤로 = 목적지 문구'): 보조 버튼은 실제로 돌아갈 화면 이름. 옛 '연결 기다리기'(code.wait)는 목적지와 달랐다.
      //   스택 아래 화면(설정·앨범)이 있으면 그 이름, 없으면 바꿔 갈 C3 '기다리는 화면으로'(nav.to.Wait — 라이터 확인 전, backDestination 주석)
      primaryLabel={backTo ?? copy.nav.to.Wait}
      // 재연결 번호(설정 '새 폰 연결 번호'·홈 끊김 배너)에서만 온다 — 온 화면으로 돌아간다(C1 가입 흐름은 C2 없이 바로 C3, V9)
      onPrimary={() => (navigation.canGoBack() ? navigation.goBack() : navigation.replace('Wait'))}
    />
  );
}
