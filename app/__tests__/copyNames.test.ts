import {copy} from '../src/copy/copy';

const NAMES = {
  frame: '가족 액자',
  past: '지난 날',
  album: '앨범',
  firstScreen: '처음으로',
};

function strings(v: unknown, path: string, out: [string, string][] = []): [string, string][] {
  if (typeof v === 'string') {
    out.push([path, v]);
  } else if (Array.isArray(v)) {
    v.forEach((x, i) => strings(x, `${path}[${i}]`, out));
  } else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      if (!k.startsWith('_')) {
        strings(x, path ? `${path}.${k}` : k, out);
      }
    }
  }
  return out;
}
const all = strings(copy, '');

describe('이름 사전: 대상 이름', () => {
  test('가족 액자 목적지 이름 일관성', () => {
    expect(copy.nav.to.LivingFrame).toBe(`${NAMES.frame}로`);
    expect(copy.nav.to.CourseHome).toBe(`${NAMES.frame}로`);
    expect(copy.nav.back_course_a11y).toBe(`${NAMES.frame}로 돌아가기`);
  });
  test('지난 기록 = 지난 날', () => {
    expect(copy.child.tab_past).toBe(NAMES.past);
    expect(copy.child.past_title).toBe(NAMES.past);
    expect(copy.child.past.title_many).toBe(NAMES.past);
    expect(copy.child.past.title).toBe(`{호칭}의 ${NAMES.past}`);
  });
});

describe('이름 사전: 링크·버튼 문구 = 도착 화면 제목', () => {
  test('자녀 탭 이름이 도착 화면 제목에 들어 있다', () => {
    expect(copy.child.home.bar_title).toContain(copy.child.tab_album);
    expect(copy.child.tab_album).toBe(NAMES.album);
    expect(copy.child.past.title).toContain(copy.child.tab_past);
    expect(copy.connect_done.button).toBe(`${NAMES.album}으로`);
  });

  test('C0 BackLink 목적지: 로그인 고르기·이메일 주소 화면 이름과 같다', () => {
    expect(copy.login.choose_title.startsWith(copy.login.back_choose.replace(/으?로$/, ''))).toBe(true);
    expect(copy.login.back_email).toBe(`${copy.login.email_label}로`);
  });

  test("'처음으로'는 첫 화면으로 가는 버튼에만(목적지 하나)", () => {
    const ALLOWED = ['delete.child.back', 'delete.parent.back', 'errors.not_parent_device.button', 'login.back', 'login.blocked_parent_device.button', 'nav.to.DeleteDone', 'nav.to.Gate'];
    const firstKeys = all.filter(([, s]) => s === NAMES.firstScreen).map(([p]) => p);
    expect(firstKeys.filter(p => !ALLOWED.includes(p))).toEqual([]);
    expect(firstKeys).toEqual(expect.arrayContaining(['delete.child.back', 'delete.parent.back', 'errors.not_parent_device.button', 'login.back']));
  });
});

describe('이름 사전: 쓰지 않는 말', () => {
  const BANNED = [/오늘의 코스/, /자판으로 쓰기/, /한 단어 쓰기/, /따라 쓰기/, /코드/, /팻말|장날|좌판/];
  test('전 문구에 없다', () => {
    const hits = all.filter(([, s]) => BANNED.some(re => re.test(s)));
    expect(hits).toEqual([]);
  });
});
