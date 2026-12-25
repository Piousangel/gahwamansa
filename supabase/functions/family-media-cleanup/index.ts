// Edge Function family-media-cleanup: pg_cron 15분(0074 family_media_cleanup_kick — 대기 중인 삭제 항목이 있을 때만)
// → 여기 → family_media_delete_claim(50) → Storage REST DELETE /storage/v1/object/family-media → family_media_delete_record.
// x-cron-secret 헤더로만 연다(config.toml verify_jwt=false). secrets: PUSH_CRON_SECRET(공용 cron 비밀).
// 로그에 경로·UUID·토큰·키를 찍지 않는다(요약 숫자만).
import { safeEqual } from '../_shared/push.mts';
import { makeRpc, pickServiceKey, serviceKeyLog } from '../_shared/service.mts';
import { runFamilyMediaCleanup } from '../_shared/familyMediaCleanup.mts';

const env = (k: string) => Deno.env.get(k) ?? '';

// 서버 키: 새 secret 키(SUPABASE_SECRET_KEYS, 이름 edge→default) 우선, 없으면 옛 서비스 키 폴백(보안 회의 D9·E2). 키 값은 로그에 남기지 않는다.
const serviceKey = pickServiceKey((k) => Deno.env.get(k) ?? undefined);
console.log(serviceKeyLog((k) => Deno.env.get(k) ?? undefined, serviceKey)); // 값 없이 종류·키 이름만
const supabaseUrl = env('SUPABASE_URL');
const rpc = serviceKey
  ? makeRpc(supabaseUrl, serviceKey)
  : async (): Promise<unknown> => {
      throw new Error('service_key_missing');
    };

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method_not_allowed', { status: 405 });
  if (!(await safeEqual(req.headers.get('x-cron-secret') ?? '', env('PUSH_CRON_SECRET')))) {
    return new Response('forbidden', { status: 403 });
  }
  try {
    if (!serviceKey) throw new Error('service_key_missing');
    const summary = await runFamilyMediaCleanup({
      rpc,
      supabaseUrl,
      serviceHeaders: serviceKey.headers,
      fetchFn: fetch,
    });
    console.log(JSON.stringify({ fn: 'family-media-cleanup', ...summary }));
    return Response.json(summary);
  } catch (e) {
    console.error(
      JSON.stringify({
        fn: 'family-media-cleanup',
        error: String((e as Error).message ?? e).slice(0, 80).replace(/[^a-z0-9_:.-]/gi, '_'),
      }),
    );
    return new Response('error', { status: 500 });
  }
});
