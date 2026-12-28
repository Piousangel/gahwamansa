import {
  getQuestionByWeek,
  getQuestionsByChapter,
  LIFE_STORY_CHAPTERS,
  SUNDAY_LIFE_QUESTIONS_52,
} from '../src/data/sundayLifeQuestions52';
import {FEATURE_DEFAULTS, isFeatureOn, resetFeaturesForTest, setFeature} from '../src/lib/features';
import {
  fillObject,
  hasBatchim,
  objectParticle,
  toRecipientLabel,
  withFriendlyName,
  withSubjectParticle,
} from '../src/lib/josa';
import {kstDateLine, kstYmd} from '../src/lib/kstDate';
import {PERMANENT_FAMILY_PROMISES} from '../src/shared/familyPromises';
import {getRelationQuickReplies, RELATION_QUICK_REPLIES, type SenderRelation} from '../src/shared/relationQuickReplies';
import {calculateAutobiographyPrice} from '../src/features/home/ChildPrintStoreScreen';

const FORBIDDEN_RE = /치매|감시|효도|테스트|수고했어요|응원해요|!/;

describe('Stage A 바이블 직연동 코어 데이터 & 유틸', () => {
  test('일요일 1분 구술 인생 질문 52선: 4부 x 13주 = 52문항, 글자수 및 금지어 0건', () => {
    expect(LIFE_STORY_CHAPTERS).toHaveLength(4);
    expect(SUNDAY_LIFE_QUESTIONS_52).toHaveLength(52);

    for (const ch of LIFE_STORY_CHAPTERS) {
      const items = getQuestionsByChapter(ch.id);
      expect(items).toHaveLength(13);
      expect(items[0].week).toBe(ch.weekRange[0]);
      expect(items[items.length - 1].week).toBe(ch.weekRange[1]);
    }

    SUNDAY_LIFE_QUESTIONS_52.forEach((q, idx) => {
      expect(q.week).toBe(idx + 1);
      expect(q.parentQuestion.length).toBeLessThanOrEqual(28);
      expect(q.hint.length).toBeLessThanOrEqual(24);
      expect(q.parentQuestion).not.toMatch(FORBIDDEN_RE);
      expect(q.hint).not.toMatch(FORBIDDEN_RE);
      expect(q.childNotification).not.toMatch(FORBIDDEN_RE);
      expect(q.chapter).not.toMatch(FORBIDDEN_RE);
    });

    expect(getQuestionByWeek(1).parentQuestion).toBe('어릴 적 뛰놀던 골목은 어떤 모습이었나요?');
    expect(getQuestionByWeek(52).parentQuestion).toBe('한 해를 채운 오늘의 나에게 건네는 인사는요?');
  });

  test('한국어 받침 조사 자동화(josa.ts) + 기존 objectParticle/fillObject 호환', () => {
    expect(hasBatchim('수진')).toBe(true);
    expect(hasBatchim('민수')).toBe(false);
    expect(hasBatchim('ABC')).toBeNull();

    expect(withFriendlyName('수진')).toBe('수진이');
    expect(withFriendlyName('민수')).toBe('민수');

    expect(toRecipientLabel('수진', true)).toBe('수진이에게');
    expect(toRecipientLabel('민수', true)).toBe('민수에게');
    expect(toRecipientLabel('현우 씨', false)).toBe('현우 씨에게');

    expect(withSubjectParticle('수진', true)).toBe('수진이가');
    expect(withSubjectParticle('민수', true)).toBe('민수가');
    expect(withSubjectParticle('엄마', false)).toBe('엄마가');

    expect(objectParticle('누룽지')).toBe('를');
    expect(objectParticle('밥상')).toBe('을');
    expect(fillObject('사진 보고 {것}{을를} 떠올리셨어요', '것', '누룽지')).toBe('사진 보고 누룽지를 떠올리셨어요');
  });

  test('관계별 1탭 간편 답장 자동 분기: 친자녀 반말 · 사위/며느리 해요체 · 손주 애정체', () => {
    expect(RELATION_QUICK_REPLIES.daughter.useFriendlyNameSuffix).toBe(true);
    expect(RELATION_QUICK_REPLIES.daughter.primaryTwo).toEqual(['잘 봤다, 고맙다', '주말에 맛있는 거 먹자']);
    expect(RELATION_QUICK_REPLIES.son.primaryTwo).toEqual(['잘 봤다, 고맙다', '주말에 맛있는 거 먹자']);

    expect(RELATION_QUICK_REPLIES.son_in_law.useFriendlyNameSuffix).toBe(false);
    expect(RELATION_QUICK_REPLIES.son_in_law.primaryTwo).toEqual(['잘 봤어요, 고마워요', '바쁠 텐데 사진 보내줘서 고마워요']);
    expect(RELATION_QUICK_REPLIES.daughter_in_law.primaryTwo[0]).toMatch(/요$/);

    expect(RELATION_QUICK_REPLIES.grandchild.useFriendlyNameSuffix).toBe(true);
    expect(RELATION_QUICK_REPLIES.grandchild.primaryTwo).toEqual(['우리 강아지 많이 컸네', '목소리 들으니 참 반갑구나']);

    const relations: SenderRelation[] = ['daughter', 'son', 'son_in_law', 'daughter_in_law', 'grandchild', 'other_family'];
    for (const rel of relations) {
      const set = getRelationQuickReplies(rel);
      expect(set.primaryTwo).toHaveLength(2);
      expect(set.extended).toHaveLength(4);
      for (const line of set.extended) {
        expect(line).not.toMatch(FORBIDDEN_RE);
      }
    }
  });

  test('3대 영구 가족 약속(PERMANENT_FAMILY_PROMISES) 정본 검증', () => {
    expect(PERMANENT_FAMILY_PROMISES).toHaveLength(3);
    expect(PERMANENT_FAMILY_PROMISES.map(p => p.id)).toEqual([
      'lifetime_voice_archive',
      'single_unified_frame',
      'zero_ai_training_family_owned',
    ]);
    for (const p of PERMANENT_FAMILY_PROMISES) {
      expect(p.parentDisplaySafe).toBe(true);
      expect(p.shortBadge).not.toMatch(FORBIDDEN_RE);
      expect(p.title).not.toMatch(FORBIDDEN_RE);
      expect(p.body).not.toMatch(FORBIDDEN_RE);
    }
  });

  test('Stage A 기능 게이트(features.ts): fiveSteps 제거 및 Stage A 5대 게이트 활성화', () => {
    resetFeaturesForTest();
    expect('fiveSteps' in FEATURE_DEFAULTS).toBe(false);
    expect(isFeatureOn('livingFrame')).toBe(true);
    expect(isFeatureOn('sundayInterview')).toBe(true);
    expect(isFeatureOn('hearingMode')).toBe(true);
    expect(isFeatureOn('dreamFrame')).toBe(true);
    expect(isFeatureOn('annualBook')).toBe(true);

    setFeature('dreamFrame', false);
    expect(isFeatureOn('dreamFrame')).toBe(false);
    resetFeaturesForTest();
    expect(isFeatureOn('dreamFrame')).toBe(true);
  });

  test('KST 날짜 유틸 및 연간 오트밀 린넨 양장 가족 연감 가격 계산', () => {
    const sample = new Date('2026-11-16T00:00:00Z'); // KST 2026-11-16 월요일 09:00
    expect(kstYmd(sample)).toBe('2026-11-16');
    expect(kstDateLine(sample)).toBe('11월 16일 월요일');

    expect(calculateAutobiographyPrice(1)).toBe(45000);
    expect(calculateAutobiographyPrice(2)).toBe(84000);
    expect(calculateAutobiographyPrice(3)).toBe(124000);
    expect(calculateAutobiographyPrice(4)).toBe(164000);
  });
});
