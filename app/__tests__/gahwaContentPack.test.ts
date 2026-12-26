/**
 * @jest-environment node
 */
// B-3 단위 테스트: 30일치 정품 콘텐츠 JSON 96종 스키마·1:1 FK 무결성·결정론적 셔플·금지어 0건·v5.1 3D 촉각 AAA 대비 검증.
import {
  daySlot30FromKstYmd,
  GAHWA_CONTENT_PACK,
  getChildConversationChipsForAnswer,
  getChildOpenerForChoice,
  getStampSummary,
  getTodayGahwaRounds,
  shuffleProverbChoicesForDay,
} from '../src/shared/gahwaContentPack';
import {tokensV4} from '../src/ui/tokensV4';

function lum(hex: string): number {
  const n = hex.replace('#', '');
  const ch = [0, 2, 4].map(i => parseInt(n.slice(i, i + 2), 16) / 255);
  const [r, g, b] = ch.map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('가화만사성 30일치 정품 콘텐츠 팩(96종)', () => {
  test('스키마·총량 96종(30 + 30 + 30 + 6) 무결성을 충족한다', () => {
    expect(GAHWA_CONTENT_PACK.schemaVersion).toBe('gahwa.family.content-pack.v1');
    expect(GAHWA_CONTENT_PACK.dailyMemoryQuestions).toHaveLength(30);
    expect(GAHWA_CONTENT_PACK.proverbSongCompletions).toHaveLength(30);
    expect(GAHWA_CONTENT_PACK.childConversationChips).toHaveLength(30);
    expect(GAHWA_CONTENT_PACK.stampSummaries).toHaveLength(6);
    const total =
      GAHWA_CONTENT_PACK.dailyMemoryQuestions.length +
      GAHWA_CONTENT_PACK.proverbSongCompletions.length +
      GAHWA_CONTENT_PACK.childConversationChips.length +
      GAHWA_CONTENT_PACK.stampSummaries.length;
    expect(total).toBe(96);
  });

  test('1:1 FK 무결성: 모든 dailyMemoryQuestions(30)의 questionId + choiceId 가 childConversationChips 에 매핑된다', () => {
    for (const q of GAHWA_CONTENT_PACK.dailyMemoryQuestions) {
      expect(q.choices.length).toBeGreaterThanOrEqual(2);
      for (const ch of q.choices) {
        const opener = getChildOpenerForChoice(q.id, ch.choiceId);
        expect(opener).not.toBeNull();
        expect(opener!.callOpenerChip.length).toBeGreaterThan(5);
        expect(opener!.followUpHint.length).toBeGreaterThan(5);
        expect(opener!.smsFallback.length).toBeGreaterThan(5);
      }
    }
    expect(getChildOpenerForChoice('GMQ-99', 'GMQ-99-A')).toBeNull();
  });

  test('결정론적 30일 순환 및 속담·민요 보기 셔플이 날짜별로 안정적이고 30일 전 범위를 커버한다', () => {
    const slots = new Set<number>();
    for (let d = 1; d <= 30; d += 1) {
      const ymd = `2026-12-${String(d).padStart(2, '0')}`;
      slots.add(daySlot30FromKstYmd(ymd));
    }
    expect(slots.size).toBe(30);

    const round = getTodayGahwaRounds('2026-12-26');
    expect(round.memoryQuestion.day).toBe(round.day);
    expect(round.proverbSong.day).toBe(round.day);

    const a = shuffleProverbChoicesForDay(round.proverbSong, '2026-12-26');
    const b = shuffleProverbChoicesForDay(round.proverbSong, '2026-12-26');
    expect(a.map(x => x.choiceId)).toEqual(b.map(x => x.choiceId));
    expect(a).toHaveLength(round.proverbSong.choices.length);
  });

  test('자녀 홈 대화 소재 조회 및 도장 요약 조회가 정상 동작한다', () => {
    const chips = getChildConversationChipsForAnswer('2026-12-26', '붕어빵', 3);
    expect(chips.length).toBeGreaterThanOrEqual(2);
    expect(chips[0].entry.callOpenerChip).toContain('붕어빵');

    const fresh = getStampSummary('fresh');
    expect(fresh.stampId).toBe('fresh');
    expect(fresh.seniorButtonLabel.length).toBeGreaterThan(0);
    expect(fresh.childToneBadge.length).toBeGreaterThan(0);
  });

  test('전 96종 텍스트에 금지어(의료·감시·채점·안부·안심·자녀 어르신·개발자 크롬)가 0건이다', () => {
    const BANNED = [
      /아직/,
      /못 ?했/,
      /미완료/,
      /\d+일째/,
      /틀렸/,
      /치매|치료|예방|진단|호전|감시|이상 ?감지|자동 ?결제|무료 ?체험/,
      /안부|안심|효도|연속|두뇌|점수|등급|순위|빠진 날|실시간/,
      /\b(?:Wave\s*[0-9]+|AAA|WCAG|ParentStack|ChildStack|SDK\s*0줄)\b/i,
    ];
    const allStrings: string[] = [];
    const walk = (v: unknown) => {
      if (typeof v === 'string') {
        allStrings.push(v);
      } else if (Array.isArray(v)) {
        v.forEach(walk);
      } else if (v && typeof v === 'object') {
        Object.values(v).forEach(walk);
      }
    };
    walk(GAHWA_CONTENT_PACK.dailyMemoryQuestions);
    walk(GAHWA_CONTENT_PACK.proverbSongCompletions);
    walk(GAHWA_CONTENT_PACK.childConversationChips);
    walk(GAHWA_CONTENT_PACK.stampSummaries);

    const hits = allStrings.filter(s => BANNED.some(re => re.test(s)));
    expect(hits).toEqual([]);

    const childStrings: string[] = [];
    const walkChild = (v: unknown) => {
      if (typeof v === 'string') {
        childStrings.push(v);
      } else if (Array.isArray(v)) {
        v.forEach(walkChild);
      } else if (v && typeof v === 'object') {
        Object.values(v).forEach(walkChild);
      }
    };
    walkChild(GAHWA_CONTENT_PACK.childConversationChips);
    expect(childStrings.filter(s => /어르신/.test(s))).toEqual([]);
  });

  test('v5.1 3D 촉각 확장 컬러(actionBlue·warmTerracotta·actionBlueSoft)가 WCAG AAA 7:1+ 를 충족한다', () => {
    const c = tokensV4.color;
    expect(contrast(c.onAction, c.actionBlue)).toBeGreaterThanOrEqual(7.0);
    expect(contrast(c.onAction, c.warmTerracotta)).toBeGreaterThanOrEqual(7.0);
    expect(contrast(c.actionBlue, c.actionBlueSoft)).toBeGreaterThanOrEqual(7.0);
    expect(contrast(c.onAction, c.action)).toBeGreaterThanOrEqual(7.0);
    expect(contrast(c.onAction, c.doneInk)).toBeGreaterThanOrEqual(7.0);
    expect(tokensV4.tactile.buttonLip).toEqual({elder: 5, child: 4});
  });
});
