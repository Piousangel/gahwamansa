/**
 * 가화만사성 v5.0 Pod Bus 통합 진입점 (`app/src/v5/index.ts`).
 * - G-S3(motion) · G-S4(content + hanjiWatercolorRegistry) · G-S5(ui) · G-S6(family-loop)
 *   4개 전문 Pod의 공개 계약을 한 곳에서 참조할 수 있도록 통합 내보낸다.
 *
 * [ParentStack 경계 엄수 규칙]
 * - ParentStack(어르신 화면)은 이 배럴 대신 반드시 `./motion`, `./content`,
 *   `./ui/senior`, `./family-loop` 등 어르신 안전 경로만 직접 import하여
 *   `v5/ui/child` 및 `v5/child` 유입을 0%로 유지한다.
 */

export * from './motion';
export * from './content';
export * from './ui';
export * from './family-loop';
