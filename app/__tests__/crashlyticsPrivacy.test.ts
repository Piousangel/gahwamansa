// O-13(Crashlytics): 크래시 보고에 개인정보가 실리지 않게 + 수집은 기본 끔.
// - firebase.json: 자동 수집·디버그 수집 false(켜는 조건은 PR 결정 — 방침·데이터 보안 양식·설치 ID 생성 시점 정리 뒤)
// - src/ 에서 crashlytics 를 쓰는 파일은 setUserId·setAttribute(s)·log 를 부르지 않는다(사용자 id·이메일·호칭·답·accountTag 모두 금지)
export {};
declare const __dirname: string;
type Dirent = {name: string; isDirectory(): boolean};
const fs: {readFileSync(f: string, e: 'utf8'): string; readdirSync(d: string, o: {withFileTypes: true}): Dirent[]} = require('fs');
const path: {join(...p: string[]): string; relative(a: string, b: string): string} = require('path');

const APP = path.join(__dirname, '..');

function walk(dir: string): string[] {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : /\.(ts|tsx|js)$/.test(e.name) ? [p] : [];
  });
}

test('firebase.json: Crashlytics 수집 기본 끔(디버그 포함)', () => {
  const rn = JSON.parse(fs.readFileSync(path.join(APP, 'firebase.json'), 'utf8'))['react-native'];
  expect(rn.crashlytics_auto_collection_enabled).toBe(false);
  expect(rn.crashlytics_debug_enabled).toBe(false);
  expect(rn.app_data_collection_default_enabled).toBe(false);
});

test('crashlytics 를 쓰는 파일은 사용자 식별·자유 기록 API 를 부르지 않는다', () => {
  const files = [...walk(path.join(APP, 'src')), path.join(APP, 'index.js'), path.join(APP, 'App.tsx')];
  const bad = files.flatMap(f => {
    const src = fs.readFileSync(f, 'utf8');
    if (!src.includes('@react-native-firebase/crashlytics')) {
      return [];
    }
    return /\b(setUserId|setAttributes?|log)\s*\(/.test(src.replace(/console\.log\s*\(/g, '')) ? [path.relative(APP, f)] : [];
  });
  expect(bad).toEqual([]);
});
