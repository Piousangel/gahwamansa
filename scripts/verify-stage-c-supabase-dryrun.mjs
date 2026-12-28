#!/usr/bin/env node
/**
 * 가화만사성 Stage C 실 Supabase 스테이징 SQL · RLS · DRY-RUN 전수 검증기 (운영 DB 접속 0건).
 * 검증 항목:
 *  1) 마이그레이션 정본(supabase/migrations/20261229000001_stage_c_family_archive.sql) 문법·구조·시크릿 0건 검증
 *  2) 5대 테이블(family_letters, sunday_interviews, family_members, presence_events, voice_qr_tokens)
 *     RLS 활성화, anon 차단, idempotency_key 유니크 인덱스, allow_ai_training = false CHECK 영구 강제 확인
 *  3) voice_qr_tokens 영구 보존(deleted_at IS NULL 기본, 오직 family_account_withdrawal만 허용) 및
 *     family_members 최대 8명 무료 한도 트리거 확인
 *  4) GAHWA_DATA_MODE=supabase DRY-RUN 동기화 시뮬레이션 + PUSH_DRY_RUN=true 안전 가드 + 운영 URL 차단 확인
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATION_PATH = path.join(ROOT, 'supabase/migrations/20261229000001_stage_c_family_archive.sql');
const DOWN_PATH = path.join(ROOT, 'supabase/down/20261229000001_stage_c_family_archive.down.sql');
const HARNESS_DIR = process.env.GAHWA_HARNESS_DIR || '/tmp/gahwa-stageb-harness';

function stripSqlComments(sql) {
  return sql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
}

function checkBalancedSyntax(sql) {
  const clean = stripSqlComments(sql);
  const dollarMatches = clean.match(/\$\$/g) ?? [];
  if (dollarMatches.length % 2 !== 0) {
    return 'Unbalanced $$ dollar-quote delimiters in SQL';
  }
  let depth = 0;
  let inSingle = false;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch === "'" && !inSingle) {
      inSingle = true;
    } else if (ch === "'" && inSingle) {
      if (clean[i + 1] === "'") {
        i += 1;
      } else {
        inSingle = false;
      }
    } else if (!inSingle) {
      if (ch === '(') depth += 1;
      else if (ch === ')') depth -= 1;
      if (depth < 0) return 'Unmatched closing parenthesis in SQL';
    }
  }
  if (inSingle) return 'Unclosed single-quoted string literal in SQL';
  if (depth !== 0) return `Unbalanced parentheses in SQL (depth=${depth})`;
  return null;
}

function verifyMigrationSql() {
  const errors = [];
  if (!fs.existsSync(MIGRATION_PATH)) {
    return {ok: false, errors: [`Missing migration file: ${MIGRATION_PATH}`]};
  }
  if (!fs.existsSync(DOWN_PATH)) {
    errors.push(`Missing rollback file: ${DOWN_PATH}`);
  }
  const raw = fs.readFileSync(MIGRATION_PATH, 'utf8');
  const clean = stripSqlComments(raw).toLowerCase();

  const syntaxErr = checkBalancedSyntax(raw);
  if (syntaxErr) errors.push(syntaxErr);

  // Zero hardcoded secrets/keys
  if (/eyJ[a-zA-Z0-9_-]{20,}|sb_secret_|sk_live_/i.test(raw)) {
    errors.push('Potential hardcoded key/secret detected in SQL migration');
  }

  // Zero new authenticated SECURITY DEFINER functions (preserve 0073 definer allowlist)
  if (/security\s+definer/i.test(clean)) {
    errors.push('Stage C migration should not introduce new SECURITY DEFINER functions');
  }

  const requiredTables = [
    'family_members',
    'family_letters',
    'sunday_interviews',
    'presence_events',
    'voice_qr_tokens',
  ];

  for (const tbl of requiredTables) {
    if (!new RegExp(`alter\\s+table\\s+public\\.${tbl}\\s+enable\\s+row\\s+level\\s+security`).test(clean)) {
      errors.push(`RLS not enabled on public.${tbl}`);
    }
    if (!new RegExp(`create\\s+unique\\s+index[^;]+on\\s+public\\.${tbl}[^;]+idempotency_key`).test(clean)) {
      errors.push(`Missing idempotency_key unique index on public.${tbl}`);
    }
  }

  // allow_ai_training boolean not null default false check (allow_ai_training = false) on all 5 tables
  const aiCheckMatches =
    clean.match(/allow_ai_training\s+boolean\s+not\s+null\s+default\s+false\s+check\s*\(\s*allow_ai_training\s*=\s*false\s*\)/g) ?? [];
  if (aiCheckMatches.length < 5) {
    errors.push(`Expected allow_ai_training = false CHECK on all 5 tables, found ${aiCheckMatches.length}`);
  }

  // voice_qr_tokens permanent retention & family_account_withdrawal-only deletion
  if (!/deleted_at\s+is\s+null\s+and\s+deletion_reason\s+is\s+null/.test(clean)) {
    errors.push('voice_qr_tokens missing deleted_at IS NULL permanent retention check');
  }
  if (!/deletion_reason\s*=\s*'family_account_withdrawal'/.test(clean)) {
    errors.push('voice_qr_tokens missing family_account_withdrawal-only deletion constraint');
  }

  // Max 8 free family members guard
  if (!/enforce_family_members_max_8/.test(clean) || !/>=\s*8/.test(clean)) {
    errors.push('family_members missing max 8 free members enforcement trigger');
  }

  // Strict RLS policies per table (SELECT/INSERT/UPDATE)
  for (const tbl of ['family_members', 'sunday_interviews', 'presence_events', 'voice_qr_tokens']) {
    for (const op of ['select', 'insert', 'update']) {
      if (!new RegExp(`create\\s+policy\\s+${tbl}_[a-z0-9_]+\\s+on\\s+public\\.${tbl}\\s+for\\s+${op}\\s+to\\s+authenticated`).test(clean)) {
        errors.push(`Missing ${op.toUpperCase()} RLS policy on public.${tbl}`);
      }
    }
  }

  // DB comments documenting ParentStack boundary & 3 permanent family promises
  if (!raw.includes('ParentStack') || !raw.includes('3대 영구 가족 약속')) {
    errors.push('Missing ParentStack boundary or 3대 영구 가족 약속 DB comments');
  }

  return {
    ok: errors.length === 0,
    migrationFile: path.relative(ROOT, MIGRATION_PATH),
    tablesChecked: requiredTables,
    allowAiTrainingChecks: aiCheckMatches.length,
    errors,
  };
}

async function runDryRunSimulation() {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-supa-dryrun-'));
  try {
    const req = createRequire(path.join(HARNESS_DIR, 'package.json'));
    const esbuild = req('esbuild');
    const entryFile = path.join(workDir, 'entry.ts');
    const outFile = path.join(workDir, 'bundle.cjs');
    fs.writeFileSync(
      entryFile,
      `export * from ${JSON.stringify(path.join(ROOT, 'app/src/lib/supabaseStageConfig.ts'))};
export * from ${JSON.stringify(path.join(ROOT, 'app/src/lib/syncConfig.ts'))};
export {RlsGuardError} from ${JSON.stringify(path.join(ROOT, 'app/src/lib/familySyncCore.ts'))};
`,
      'utf8',
    );
    await esbuild.build({
      entryPoints: [entryFile],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      outfile: outFile,
      plugins: [
        {
          name: 'rn-and-assets',
          setup(build) {
            build.onResolve({filter: /^react-native$/}, () => ({path: 'rn', namespace: 'rn'}));
            build.onLoad({filter: /.*/, namespace: 'rn'}, () => ({
              contents: 'module.exports = { Platform: { OS: "node" } };',
              loader: 'js',
            }));
            build.onLoad({filter: /\.(jpg|jpeg|png)$/i}, args => ({
              contents: `module.exports = ${JSON.stringify(args.path)};`,
              loader: 'js',
            }));
          },
        },
      ],
    });

    const mod = createRequire(import.meta.url)(outFile);
    const errors = [];

    // 1) Default PUSH_DRY_RUN === true
    const defaultCfg = mod.resolveSupabaseStageConfig({});
    if (defaultCfg.pushDryRun !== true || defaultCfg.dataMode !== 'mock') {
      errors.push(`Unsafe default config: ${JSON.stringify(defaultCfg)}`);
    }

    // 2) Production URL guard blocks prod URLs
    const prodBlocked = mod.validateStagingSupabaseConfig({
      GAHWA_DATA_MODE: 'supabase',
      GAHWA_SUPABASE_URL: 'https://prod-gahwa.supabase.co',
      GAHWA_SUPABASE_ANON_KEY: 'anon-staging-placeholder',
      PUSH_DRY_RUN: 'true',
    });
    if (prodBlocked.ok) {
      errors.push('Production Supabase URL was NOT blocked');
    }

    // 3) PUSH_DRY_RUN=false blocked in staging guard
    const pushUnsafe = mod.validateStagingSupabaseConfig({
      GAHWA_DATA_MODE: 'supabase',
      GAHWA_SUPABASE_URL: 'https://gahwa-staging.supabase.co',
      GAHWA_SUPABASE_ANON_KEY: 'anon-staging-placeholder',
      PUSH_DRY_RUN: 'false',
    });
    if (pushUnsafe.ok) {
      errors.push('PUSH_DRY_RUN=false was NOT blocked by staging guard');
    }

    // 4) service_role key blocked
    const secretBlocked = mod.validateStagingSupabaseConfig({
      GAHWA_DATA_MODE: 'supabase',
      GAHWA_SUPABASE_URL: 'https://gahwa-staging.supabase.co',
      GAHWA_SUPABASE_ANON_KEY: 'sb_secret_not_allowed',
      PUSH_DRY_RUN: 'true',
    });
    if (secretBlocked.ok) {
      errors.push('service_role/secret key was NOT blocked');
    }

    // 5) Valid staging config passes
    const validStaging = mod.validateStagingSupabaseConfig({
      GAHWA_DATA_MODE: 'supabase',
      GAHWA_SUPABASE_URL: 'https://gahwa-staging.supabase.co',
      GAHWA_SUPABASE_ANON_KEY: 'staging-public-anon-token',
      PUSH_DRY_RUN: 'true',
    });
    if (!validStaging.ok) {
      errors.push(`Valid staging config failed: ${JSON.stringify(validStaging.errors)}`);
    }

    // 6) Full GAHWA_DATA_MODE=supabase DRY-RUN sync simulation (0 network calls)
    const harness = mod.createDryRunSupabaseHarness({
      authFamilyId: 'fam-park-001',
      initialMembers: [
        {id: 'm1', family_id: 'fam-park-001', name: '박영자', roleLabel: '어머니', statusText: '구술 1편', sentCountThisWeek: 1},
        {id: 'm2', family_id: 'fam-park-001', name: '수진', roleLabel: '큰딸', statusText: '사진 3장', sentCountThisWeek: 3},
      ],
    });
    const adapter = mod.createFamilySyncAdapter({
      env: {GAHWA_DATA_MODE: 'supabase'},
      client: harness.client,
      auth: {userId: 'user-sujin-1', familyId: 'fam-park-001'},
      now: () => 1798500000000,
    });

    if (adapter.mode !== 'supabase') {
      errors.push(`Expected adapter.mode=supabase, got ${adapter.mode}`);
    }

    // Same-family CRUD + idempotency
    const letter1 = await adapter.sendFamilyLetter({
      idempotencyKey: 'stagec-letter-001',
      familyId: 'fam-park-001',
      senderName: '수진',
      senderRoleLabel: '큰딸',
      caption: '겨울 귤을 한 상자 보내 드렸어요',
      hasVoice: true,
      voiceDurationSec: 15,
    });
    const letterDup = await adapter.sendFamilyLetter({
      idempotencyKey: 'stagec-letter-001',
      familyId: 'fam-park-001',
      senderName: '수진',
      senderRoleLabel: '큰딸',
      caption: '겨울 귤을 한 상자 보내 드렸어요',
      hasVoice: true,
      voiceDurationSec: 15,
    });
    if (letter1.status !== 'synced' || letterDup.status !== 'synced' || harness.state.family_letters.length !== 1) {
      errors.push(`Letter sync/idempotency failed: count=${harness.state.family_letters.length}`);
    }

    const sunday1 = await adapter.saveSundayInterview({
      idempotencyKey: 'stagec-sunday-w02',
      familyId: 'fam-park-001',
      week: 2,
      chapterTitle: '젊은 시절',
      question: '스무 살 무렵 가장 기억에 남는 친구는 누구였나요',
      recordedDate: '2026-12-29',
      durationSec: 68,
      rawTranscript: '영천장 날 친구랑 국수 한 그릇 먹던 날이 생각나요',
    });
    const polish1 = await adapter.savePolishedTranscript({
      idempotencyKey: `stagec-polish-w02-${mod.fnv1a32Hex('영천 장날 친구랑 국수 한 그릇 먹던 날이 생각나요')}`,
      familyId: 'fam-park-001',
      week: 2,
      editedTranscript: '영천 장날 친구랑 국수 한 그릇 먹던 날이 생각나요',
    });
    if (sunday1.status !== 'synced' || polish1.status !== 'synced') {
      errors.push('Sunday interview or polish sync failed in DRY-RUN');
    }

    const members = await adapter.listFamilyMembers('fam-park-001');
    if (members.length !== 2) {
      errors.push(`Expected 2 family members, got ${members.length}`);
    }

    await adapter.recordPresenceEvent({
      familyId: 'fam-park-001',
      actorRole: 'parent',
      eventType: 'played_voice',
      targetId: 'stagec-letter-001',
    });

    // Cross-family RLS block (0% leak)
    const crossLetter = await adapter.sendFamilyLetter({
      idempotencyKey: 'stagec-cross-001',
      familyId: 'fam-other-999',
      senderName: '외부인',
      senderRoleLabel: '타가족',
      caption: '타 가족 접근 시도',
      hasVoice: false,
    });
    if (crossLetter.status !== 'failed') {
      errors.push(`Cross-family write was not denied: ${JSON.stringify(crossLetter)}`);
    }

    let crossSelectBlocked = false;
    try {
      await adapter.listFamilyMembers('fam-other-999');
    } catch (e) {
      crossSelectBlocked = e instanceof mod.RlsGuardError;
    }
    if (!crossSelectBlocked) {
      errors.push('Cross-family listFamilyMembers was not blocked by RlsGuardError');
    }

    // Offline outbox -> flush recovery
    adapter.setOffline(true);
    const offlineQueued = await adapter.sendFamilyLetter({
      idempotencyKey: 'stagec-offline-001',
      familyId: 'fam-park-001',
      senderName: '민수',
      senderRoleLabel: '아들',
      caption: '내일 저녁에 전화드릴게요',
      hasVoice: false,
    });
    adapter.setOffline(false);
    const flushed = await adapter.flushOutbox(1798500000000 + 60_000);
    if (offlineQueued.status !== 'queued' || flushed.synced !== 1 || flushed.remaining !== 0) {
      errors.push(`Offline outbox flush failed: queued=${offlineQueued.status}, flushed=${JSON.stringify(flushed)}`);
    }

    // Verify allow_ai_training = false enforced on every persisted row
    const allRows = [
      ...harness.state.family_letters,
      ...harness.state.sunday_interviews,
      ...harness.state.presence_events,
    ];
    if (allRows.some(r => r.allow_ai_training !== false)) {
      errors.push('Row persisted without allow_ai_training === false');
    }

    return {
      ok: errors.length === 0,
      networkCalls: harness.stats.networkCalls,
      pushDryRunDefault: defaultCfg.pushDryRun,
      prodUrlBlocked: !prodBlocked.ok,
      secretKeyBlocked: !secretBlocked.ok,
      crossFamilyBlocked: crossLetter.status === 'failed' && crossSelectBlocked,
      syncedCounts: {
        familyLetters: harness.state.family_letters.length,
        sundayInterviews: harness.state.sunday_interviews.length,
        familyMembers: members.length,
        presenceEvents: harness.state.presence_events.length,
      },
      offlineFlushed: flushed,
      errors,
    };
  } finally {
    fs.rmSync(workDir, {recursive: true, force: true});
  }
}

async function main() {
  const sqlResult = verifyMigrationSql();
  const dryRunResult = await runDryRunSimulation();
  const ok = sqlResult.ok && dryRunResult.ok;

  console.log(
    JSON.stringify(
      {
        ok,
        productionDbTouched: false,
        sqlAudit: sqlResult,
        dryRunAudit: dryRunResult,
      },
      null,
      2,
    ),
  );
  if (!ok) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('[VERIFY-SUPABASE-DRYRUN FAIL]', err);
  process.exit(1);
});
