// 가족 사진·음성 스토리지 정리 워커 공용 로직(0073·0074 B3-3).
// 진입점 family-media-cleanup/index.ts, 테스트 familyMediaCleanup.test.mts(node --test).
// 흐름: family_media_delete_claim(50) → object_path 형식 검증 → Storage REST DELETE /storage/v1/object/family-media ({ prefixes: [path] })
//       → 200/204/404(이미 삭제됨, 멱등)면 family_media_delete_record(id, true, null),
//         비정상 경로·5xx·네트워크 오류면 family_media_delete_record(id, false, shortErr).
// 로그·오류 문자열에 토큰·비밀값·원시 경로를 남기지 않는다.

export const FAMILY_MEDIA_BUCKET = 'family-media';

// 0073 테이블 CHECK 제약과 동일한 <family_uuid>/<profile_uuid>/<object_uuid>.(m4a|jpg) 정규식
const FAMILY_MEDIA_PATH_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(m4a|jpg)$/;

export type DeleteQueueItem = {
  id: number;
  bucket_id?: string;
  object_path: string;
  reason?: string;
  attempts?: number;
};

export type CleanupSummary = {
  claimed: number;
  deleted: number;
  failed: number;
};

export type CleanupDeps = {
  rpc: (name: string, args: Record<string, unknown>) => Promise<unknown>;
  supabaseUrl: string;
  serviceHeaders: Record<string, string>;
  fetchFn: typeof fetch;
  limit?: number;
};

/** 0073 스토리지 경로 규칙 검증(상위 디렉터리 탈출 '..', 비정상 문자, 타 확장자 거부) */
export function isValidFamilyMediaPath(path: unknown): path is string {
  if (typeof path !== 'string' || path.length === 0) return false;
  if (path.includes('..') || path.includes('\\') || path.startsWith('/')) return false;
  return FAMILY_MEDIA_PATH_RE.test(path);
}

function isBucketNotFound(body: unknown): boolean {
  if (body === null || typeof body !== 'object') return false;
  const obj = body as { error?: unknown; message?: unknown };
  for (const val of [obj.error, obj.message]) {
    if (typeof val === 'string' && /bucket\s+not\s+found/i.test(val)) return true;
  }
  return false;
}

/** Storage REST DELETE 응답을 deleted(성공·이미 삭제됨 멱등) / retry(일시 실패·버킷 미존재)로 분류한다. */
export function classifyStorageDelete(status: number, body?: unknown): 'deleted' | 'retry' {
  if (isBucketNotFound(body)) return 'retry';
  if (status === 200 || status === 204 || status === 404) return 'deleted';
  if (status === 400 && body !== null && typeof body === 'object') {
    const obj = body as { statusCode?: string | number; error?: string };
    if (obj.statusCode === '404' || obj.statusCode === 404 || obj.error === 'not_found') return 'deleted';
  }
  return 'retry';
}

function shortError(code: string): string {
  return code.slice(0, 80).replace(/[^a-z0-9_:.-]/gi, '_');
}

/** 큐 선점 → 항목별 경로 검증 및 Storage 물리 삭제 → 결과 기록 → 건수 요약 반환 */
export async function runFamilyMediaCleanup(deps: CleanupDeps): Promise<CleanupSummary> {
  const baseUrl = deps.supabaseUrl.replace(/\/+$/, '');
  if (!baseUrl) throw new Error('supabase_url_missing');

  const raw = await deps.rpc('family_media_delete_claim', { p_limit: deps.limit ?? 50 });
  const items = Array.isArray(raw) ? (raw as DeleteQueueItem[]) : [];
  if (items.length === 0) return { claimed: 0, deleted: 0, failed: 0 };

  const endpoint = `${baseUrl}/storage/v1/object/${FAMILY_MEDIA_BUCKET}`;
  let deleted = 0;
  let failed = 0;

  for (const item of items) {
    if (
      (item.bucket_id !== undefined && item.bucket_id !== FAMILY_MEDIA_BUCKET) ||
      !isValidFamilyMediaPath(item.object_path)
    ) {
      try {
        await deps.rpc('family_media_delete_record', {
          p_id: item.id,
          p_ok: false,
          p_err: 'invalid_path',
        });
      } catch {
        // 단건 기록 RPC 실패 시에도 나머지 배치 항목 처리를 계속한다
      }
      failed++;
      continue;
    }

    let ok = false;
    let err: string | null = null;
    try {
      const res = await deps.fetchFn(endpoint, {
        method: 'DELETE',
        headers: { ...deps.serviceHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefixes: [item.object_path] }),
      });
      const body = res.status === 204 ? null : await res.json().catch(() => null);
      if (classifyStorageDelete(res.status, body) === 'deleted') {
        ok = true;
      } else {
        err = shortError(`http_${res.status}`);
      }
    } catch {
      err = 'network_error';
    }

    try {
      await deps.rpc('family_media_delete_record', {
        p_id: item.id,
        p_ok: ok,
        p_err: ok ? null : err,
      });
      if (ok) {
        deleted++;
      } else {
        failed++;
      }
    } catch {
      // 삭제 성공 건을 network_error로 재기록하지 않고 실패 카운트만 반영한 뒤 나머지 항목 계속 처리
      failed++;
    }
  }

  return { claimed: items.length, deleted, failed };
}
