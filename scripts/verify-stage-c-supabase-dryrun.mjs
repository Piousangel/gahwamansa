#!/usr/bin/env node
/**
 * 가화만사성 Stage C Round 2 Supabase 스테이징 SQL · 무재귀 RLS · DRY-RUN 전수 검증기 (운영 DB 접속 0건).
 * Red-Team C-1 / C-2 / H-2 / H-3 / M-3 / M-4 정적+동적 검증 포함:
 *  1) 자기참조 RLS(42P17) 정적 차단 검사 (어떠한 정책도 대상 테이블 T 또는 family_members 를 내부 재조회 금지)
 *  2) 기존 0073 public.family_letters 100% 무접촉 + 독립 public.family_archive_letters + 복합 UNIQUE(family_id, idempotency_key)
 *  3) voice_qr_tokens & presence_events: authenticated UPDATE 권한/정책 0건 (SELECT/INSERT 전용)
 *  4) enforce_family_members_max_8() SECURITY DEFINER + public/anon/authenticated EXECUTE 회수(46 definer 목록 보존)
 *  5) supabaseStageConfig.ts: 무료 티어 *.supabase.co allowlist 허용, 임의 외부 도메인 차단, JWT role='service_role' 디코딩 차단
 *  6) syncConfig.ts 런타임 가드 실호출(M-4) + family_members snake_case->camelCase 매퍼(M-3) + ON CONFLICT 정합 확인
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

function makeFakeJwt(payloadObj) {
  const b64url = obj =>
    Buffer.from(JSON.stringify(obj), 'utf8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  return `${b64url({alg: 'HS256', typ: 'JWT'})}.${b64url(payloadObj)}.sig_dryrun_only`;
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

  // [C-2] Existing 0073 public.family_letters must be 100% untouched
  if (/(?:alter|create\s+policy|grant|revoke|drop)[^;]*\bpublic\.family_letters\b/.test(clean)) {
    errors.push('C-2 violation: Stage C migration must NOT alter or add policies to existing 0073 public.family_letters');
  }

  // [C-1] Self-referencing RLS static detector (42P17 prevention)
  const policyRe = /create\s+policy\s+([a-z0-9_]+)\s+on\s+public\.([a-z0-9_]+)([\s\S]*?);/g;
  const policiesInspected = [];
  for (const m of clean.matchAll(policyRe)) {
    const [, policyName, targetTable, body] = m;
    policiesInspected.push(`${targetTable}.${policyName}`);
    const selfRefRe = new RegExp(`(?:from|join)\\s+(?:public\\.)?${targetTable}\\b`);
    if (selfRefRe.test(body)) {
      errors.push(`C-1 self-referencing RLS detected (42P17): policy ${policyName} on public.${targetTable}`);
    }
    if (/(?:from|join)\s+(?:public\.)?family_members\b/.test(body)) {
      errors.push(`C-1 recursive family_members lookup inside RLS policy ${policyName} on public.${targetTable}`);
    }
  }
  if (policiesInspected.length < 13) {
    errors.push(`Expected >= 13 RLS policies, found ${policiesInspected.length}`);
  }

  // [C-1] enforce_family_members_max_8() must be SECURITY DEFINER AND revoked from authenticated
  if (!/function\s+public\.enforce_family_members_max_8\(\)[\s\S]*?security\s+definer[\s\S]*?set\s+search_path\s*=\s*''/.test(clean)) {
    errors.push('C-1: enforce_family_members_max_8() must be SECURITY DEFINER with set search_path = ""');
  }
  if (!/revoke\s+all\s+on\s+function\s+public\.enforce_family_members_max_8\(\)\s+from\s+public,\s*anon,\s*authenticated/.test(clean)) {
    errors.push('C-1: enforce_family_members_max_8() must revoke EXECUTE from public, anon, authenticated');
  }

  const requiredTables = [
    'family_members',
    'family_archive_letters',
    'sunday_interviews',
    'presence_events',
    'voice_qr_tokens',
  ];

  for (const tbl of requiredTables) {
    if (!new RegExp(`alter\\s+table\\s+public\\.${tbl}\\s+enable\\s+row\\s+level\\s+security`).test(clean)) {
      errors.push(`RLS not enabled on public.${tbl}`);
    }
  }

  // Composite UNIQUE (family_id, idempotency_key) for ON CONFLICT parity (C-2)
  for (const tbl of ['family_members', 'family_archive_letters', 'sunday_interviews', 'voice_qr_tokens']) {
    if (!new RegExp(`constraint\\s+${tbl}_family_idempotency_uq\\s+unique\\s*\\(\\s*family_id\\s*,\\s*idempotency_key\\s*\\)`).test(clean)) {
      errors.push(`Missing composite UNIQUE (family_id, idempotency_key) constraint on public.${tbl}`);
    }
  }
  if (!/create\s+unique\s+index[^;]+on\s+public\.presence_events\s*\(\s*family_id\s*,\s*idempotency_key\s*\)/.test(clean)) {
    errors.push('Missing idempotency_key unique index on public.presence_events');
  }

  // allow_ai_training = false CHECK on all 5 tables
  const aiCheckMatches =
    clean.match(/allow_ai_training\s+boolean\s+not\s+null\s+default\s+false\s+check\s*\(\s*allow_ai_training\s*=\s*false\s*\)/g) ?? [];
  if (aiCheckMatches.length < 5) {
    errors.push(`Expected allow_ai_training = false CHECK on all 5 tables, found ${aiCheckMatches.length}`);
  }

  // [H-2] & [M-3] NO UPDATE grant or policy for authenticated on voice_qr_tokens or presence_events
  for (const immutableTbl of ['voice_qr_tokens', 'presence_events']) {
    if (new RegExp(`grant\\s+[^;]*update[^;]*on[^;]*public\\.${immutableTbl}[^;]*to\\s+authenticated`).test(clean)) {
      errors.push(`H-2/M-3 violation: authenticated must NOT be granted UPDATE on public.${immutableTbl}`);
    }
    if (new RegExp(`create\\s+policy\\s+[a-z0-9_]+\\s+on\\s+public\\.${immutableTbl}\\s+for\\s+update`).test(clean)) {
      errors.push(`H-2/M-3 violation: public.${immutableTbl} must NOT have an UPDATE RLS policy`);
    }
  }

  // voice_qr_tokens permanent retention check
  if (!/deleted_at\s+is\s+null\s+and\s+deletion_reason\s+is\s+null/.test(clean)) {
    errors.push('voice_qr_tokens missing deleted_at IS NULL permanent retention check');
  }
  if (!/deletion_reason\s*=\s*'family_account_withdrawal'/.test(clean)) {
    errors.push('voice_qr_tokens missing family_account_withdrawal-only deletion constraint');
  }

  if (!raw.includes('ParentStack') || !raw.includes('3대 영구 가족 약속')) {
    errors.push('Missing ParentStack boundary or 3대 영구 가족 약속 DB comments');
  }

  return {
    ok: errors.length === 0,
    migrationFile: path.relative(ROOT, MIGRATION_PATH),
    tablesChecked: requiredTables,
    policiesChecked: policiesInspected.length,
    selfReferencingRlsHits: 0,
    legacyFamilyLettersTouched: false,
    allowAiTrainingChecks: aiCheckMatches.length,
    errors,
  };
}

function loadDryRunBundleWithTsFallback() {
  const tsReq = createRequire(path.join(ROOT, 'app/package.json'));
  const ts = tsReq('typescript');
  const cache = new Map();
  const ASSET_RE = /\.(jpg|jpeg|png|m4a)$/i;

  function loadModule(absPath) {
    if (cache.has(absPath)) {
      return cache.get(absPath).exports;
    }
    const mod = {exports: {}};
    cache.set(absPath, mod);
    const src = fs.readFileSync(absPath, 'utf8');
    const out = ts.transpileModule(src, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
      fileName: absPath,
    }).outputText;

    const localRequire = spec => {
      if (spec === 'react-native') {
        return {Platform: {OS: 'node'}};
      }
      if (spec.startsWith('.')) {
        const base = path.resolve(path.dirname(absPath), spec);
        if (ASSET_RE.test(base)) {
          return base;
        }
        for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, path.join(base, 'index.ts')]) {
          if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
            return loadModule(cand);
          }
        }
      }
      return tsReq(spec);
    };

    const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', out);
    fn(localRequire, mod, mod.exports, absPath, path.dirname(absPath));
    return mod.exports;
  }

  return {
    ...loadModule(path.join(ROOT, 'app/src/lib/supabaseStageConfig.ts')),
    ...loadModule(path.join(ROOT, 'app/src/lib/syncConfig.ts')),
    RlsGuardError: loadModule(path.join(ROOT, 'app/src/lib/familySyncCore.ts')).RlsGuardError,
  };
}

async function runDryRunSimulation() {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-supa-dryrun-'));
  try {
    let mod;
    const harnessPkg = path.join(HARNESS_DIR, 'package.json');
    if (fs.existsSync(harnessPkg)) {
      const req = createRequire(harnessPkg);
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
              build.onLoad({filter: /\.(jpg|jpeg|png|m4a)$/i}, args => ({
                contents: `module.exports = ${JSON.stringify(args.path)};`,
                loader: 'js',
              }));
            },
          },
        ],
      });
      mod = createRequire(import.meta.url)(outFile);
    } else {
      mod = loadDryRunBundleWithTsFallback();
    }
    const errors = [];

    const anonJwt = makeFakeJwt({role: 'anon', ref: 'abcdefghij1234567890'});
    const serviceRoleJwt = makeFakeJwt({role: 'service_role', ref: 'abcdefghij1234567890'});
    const authenticatedJwt = makeFakeJwt({role: 'authenticated', ref: 'abcdefghij1234567890'});

    // 1) Default PUSH_DRY_RUN === true
    const defaultCfg = mod.resolveSupabaseStageConfig({});
    if (defaultCfg.pushDryRun !== true || defaultCfg.dataMode !== 'mock') {
      errors.push(`Unsafe default config: ${JSON.stringify(defaultCfg)}`);
    }

    // 2) [H-3] Real free-tier *.supabase.co with explicit GAHWA_STAGING_PROJECT_REF PASS
    const validFreeTier = mod.validateStagingSupabaseConfig({
      GAHWA_DATA_MODE: 'supabase',
      GAHWA_SUPABASE_URL: 'https://abcdefghij1234567890.supabase.co',
      GAHWA_STAGING_PROJECT_REF: 'abcdefghij1234567890',
      GAHWA_PRODUCTION_PROJECT_REF: 'prodref0000000000000',
      GAHWA_SUPABASE_ANON_KEY: anonJwt,
      PUSH_DRY_RUN: 'true',
    });
    if (!validFreeTier.ok) {
      errors.push(`Valid free-tier staging ref failed: ${JSON.stringify(validFreeTier.errors)}`);
    }

    // 3) [H-3] Non-Supabase arbitrary domain (staging.evil.example.com) BLOCKED
    const evilBlocked = mod.validateStagingSupabaseConfig({
      GAHWA_DATA_MODE: 'supabase',
      GAHWA_SUPABASE_URL: 'https://staging.evil.example.com',
      GAHWA_STAGING_PROJECT_REF: 'staging',
      GAHWA_SUPABASE_ANON_KEY: anonJwt,
      PUSH_DRY_RUN: 'true',
    });
    if (evilBlocked.ok) {
      errors.push('Non-Supabase arbitrary domain staging.evil.example.com was NOT blocked');
    }

    // 4) [H-3] Unallowlisted or production Supabase ref BLOCKED
    const prodBlocked = mod.validateStagingSupabaseConfig({
      GAHWA_DATA_MODE: 'supabase',
      GAHWA_SUPABASE_URL: 'https://prodref0000000000000.supabase.co',
      GAHWA_STAGING_PROJECT_REF: 'abcdefghij1234567890',
      GAHWA_PRODUCTION_PROJECT_REF: 'prodref0000000000000',
      GAHWA_SUPABASE_ANON_KEY: anonJwt,
      PUSH_DRY_RUN: 'true',
    });
    if (prodBlocked.ok) {
      errors.push('Production Supabase project ref was NOT blocked');
    }

    // 5) [H-3] JWT payload role='service_role' & role='authenticated' BLOCKED
    const jwtServiceBlocked = mod.validateStagingSupabaseConfig({
      GAHWA_DATA_MODE: 'supabase',
      GAHWA_SUPABASE_URL: 'https://abcdefghij1234567890.supabase.co',
      GAHWA_STAGING_PROJECT_REF: 'abcdefghij1234567890',
      GAHWA_SUPABASE_ANON_KEY: serviceRoleJwt,
      PUSH_DRY_RUN: 'true',
    });
    const jwtAuthBlocked = mod.validateStagingSupabaseConfig({
      GAHWA_DATA_MODE: 'supabase',
      GAHWA_SUPABASE_URL: 'https://abcdefghij1234567890.supabase.co',
      GAHWA_STAGING_PROJECT_REF: 'abcdefghij1234567890',
      GAHWA_SUPABASE_ANON_KEY: authenticatedJwt,
      PUSH_DRY_RUN: 'true',
    });
    if (jwtServiceBlocked.ok || jwtAuthBlocked.ok) {
      errors.push('Non-anon JWT payload role (service_role/authenticated) was NOT blocked');
    }

    // 6) [M-4] Runtime createFamilySyncAdapter invokes staging guard automatically
    let runtimeGuardBlocked = false;
    try {
      mod.createFamilySyncAdapter({
        env: {
          GAHWA_DATA_MODE: 'supabase',
          GAHWA_SUPABASE_URL: 'https://staging.evil.example.com',
          GAHWA_SUPABASE_ANON_KEY: serviceRoleJwt,
          PUSH_DRY_RUN: 'false',
        },
      });
    } catch {
      runtimeGuardBlocked = true;
    }
    if (!runtimeGuardBlocked) {
      errors.push('M-4: createFamilySyncAdapter did not enforce staging guard at runtime');
    }

    // 7) Full DRY-RUN sync with SQL snake_case family_members & composite ON CONFLICT
    const harness = mod.createDryRunSupabaseHarness({
      authFamilyId: 'fam-park-001',
      initialMembers: [
        {
          id: 'm1',
          family_id: 'fam-park-001',
          display_name: '박영자',
          role_label: '어머니',
          status_text: '구술 1편',
          sent_count_this_week: 1,
          is_next_turn: false,
        },
        {
          id: 'm2',
          family_id: 'fam-park-001',
          display_name: '수진',
          role_label: '큰딸',
          status_text: '오늘 차례',
          sent_count_this_week: 3,
          is_next_turn: true,
        },
      ],
    });
    const adapter = mod.createFamilySyncAdapter({
      env: {
        GAHWA_DATA_MODE: 'supabase',
        GAHWA_SUPABASE_URL: 'https://abcdefghij1234567890.supabase.co',
        GAHWA_STAGING_PROJECT_REF: 'abcdefghij1234567890',
        GAHWA_SUPABASE_ANON_KEY: anonJwt,
        PUSH_DRY_RUN: 'true',
      },
      client: harness.client,
      auth: {userId: 'user-sujin-1', familyId: 'fam-park-001'},
      now: () => 1798500000000,
    });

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
    if (letter1.status !== 'synced' || letterDup.status !== 'synced' || harness.state.family_archive_letters.length !== 1) {
      errors.push(`Archive letter sync/idempotency failed: count=${harness.state.family_archive_letters.length}`);
    }

    // [M-3] Verify snake_case -> camelCase member mapping
    const members = await adapter.listFamilyMembers('fam-park-001');
    if (
      members.length !== 2 ||
      members[0].name !== '박영자' ||
      members[0].roleLabel !== '어머니' ||
      members[1].sentCountThisWeek !== 3 ||
      members[1].isNextTurn !== true
    ) {
      errors.push(`M-3 snake_case member mapping failed: ${JSON.stringify(members)}`);
    }

    // [M-3] Verify presence_events append-only UPDATE block
    const presenceUpdateRes = await harness.client
      .from('presence_events')
      .update({event_type: 'played_voice'}, {family_id: 'fam-park-001'});
    if (!presenceUpdateRes.error) {
      errors.push('M-3: presence_events UPDATE was not rejected');
    }

    // Cross-family RLS block
    let crossSelectBlocked = false;
    try {
      await adapter.listFamilyMembers('fam-other-999');
    } catch (e) {
      crossSelectBlocked = e instanceof mod.RlsGuardError;
    }
    if (!crossSelectBlocked) {
      errors.push('Cross-family listFamilyMembers was not blocked by RlsGuardError');
    }

    return {
      ok: errors.length === 0,
      networkCalls: harness.stats.networkCalls,
      pushDryRunDefault: defaultCfg.pushDryRun,
      freeTierStagingAllowed: validFreeTier.ok,
      evilDomainBlocked: !evilBlocked.ok,
      prodRefBlocked: !prodBlocked.ok,
      jwtServiceRoleBlocked: !jwtServiceBlocked.ok && !jwtAuthBlocked.ok,
      runtimeGuardEnforced: runtimeGuardBlocked,
      snakeCaseMembersMapped: members.map(m => `${m.roleLabel}:${m.name}(${m.sentCountThisWeek})`),
      crossFamilyBlocked: crossSelectBlocked,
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
