// 공용 구현은 src/shared/ReadAloud.tsx 에 두고, 기존 features/course/*·테스트 import 경로를 유지한다.
export {ReadAloud, ReadAloudNotice, ttsText, useReadAloudAction, type Notice} from '../../shared/ReadAloud';
