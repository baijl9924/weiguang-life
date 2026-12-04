import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const tmpBundle = path.join(os.tmpdir(), `weiguang-engine-test-${process.pid}.mjs`);

// Bundle real TypeScript engine functions via esbuild so tests execute actual runtime behavior (zero source-grep theater)
await esbuild.build({
  stdin: {
    contents: `
      export { escapeCsvField, buildCleanMergedCsv } from './src/engine/cleanCsvExport.ts';
      export { parseBillRows, mergeBillSources } from './src/engine/csvParser.ts';
      export { parseNaturalQuickInput } from './src/engine/aiCompanion.ts';
      export { scrubSensitivePii, buildLedgerSummaryForAi, runLifeAgentQuery } from './src/engine/lifeAgent.ts';
      export { buildUnsubscribeGuide, buildDuplicateDisputeScript } from './src/engine/actionGuides.ts';
      export { parsePastedBillText, SAMPLE_PASTE_BILL_TEXT } from './src/engine/textBillParser.ts';
      export { ABAO_AGENT_SKILL_MANIFEST } from './src/engine/abaoSkillManifest.ts';
      export { analyzeLifeLedger } from './src/engine/lifeAnalyzer.ts';
      export { curateMemoriesLocally } from './src/engine/memoryCurator.ts';
      export { buildLocalDirectorBrief, parseAiDirectorBrief, buildSceneDeepDivePrompt } from './src/engine/aiDirector.ts';
      export { SAMPLE_PERSONAS, getSampleLedgerByPersona, getSamplePersonaPreviewStats } from './src/data/sampleLedger.ts';
    `,
    resolveDir: rootDir,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: tmpBundle,
});

const engine = await import(pathToFileURL(tmpBundle).href);

test.after(() => {
  try {
    fs.unlinkSync(tmpBundle);
  } catch {
    // ignore
  }
});

test('cleanCsvExport.escapeCsvField neutralizes Excel/WPS formula injection while preserving numbers', () => {
  assert.equal(engine.escapeCsvField('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(engine.escapeCsvField('+cmd|calc'), "'+cmd|calc");
  assert.equal(engine.escapeCsvField('-1+1'), "'-1+1");
  assert.equal(engine.escapeCsvField('@HYPERLINK("http://evil")'), `"'@HYPERLINK(""http://evil"")"`);
  assert.equal(engine.escapeCsvField('-12.50'), '-12.50');
  assert.equal(engine.escapeCsvField('瑞幸咖啡'), '瑞幸咖啡');
});

test('csvParser.parseBillRows: full refund companion row NEVER double-kills an innocent normal order', () => {
  const rows = [
    ['交易时间', '交易类型', '交易对方', '商品', '收/支', '金额(元)', '当前状态', '交易单号'],
    ['2026-05-01 12:00:00', '餐饮', '美团外卖', '正常午餐', '支出', '50.00', '支付成功', 'ORD-1001'],
    ['2026-05-02 12:00:00', '餐饮', '美团外卖', '取消的订单', '支出', '50.00', '已全额退款', 'ORD-1002'],
    ['2026-05-02 12:05:00', '退款', '美团外卖', '退款成功', '收入', '50.00', '退款成功', 'ORD-1002'],
  ];
  const res = engine.parseBillRows(rows);
  assert.equal(res.records.length, 1);
  assert.equal(res.records[0].amount, 50);
  assert.equal(res.records[0].item, '正常午餐');
});

test('csvParser.parseBillRows: WeChat partial refund status 已退款(￥50.00) computes accurate net spend', () => {
  const rows = [
    ['交易时间', '交易类型', '交易对方', '商品', '收/支', '金额(元)', '当前状态', '交易单号'],
    ['2026-06-10 14:00:00', '购物', '山姆会员店', '水果与牛奶', '支出', '200.00', '已退款(￥50.00)', 'WX-2001'],
    ['2026-06-11 09:00:00', '退款', '山姆会员店', '部分退款', '收入', '50.00', '退款成功', 'WX-2001'],
  ];
  const res = engine.parseBillRows(rows);
  assert.equal(res.records.length, 1);
  assert.equal(res.records[0].amount, 150);
});

test('csvParser.mergeBillSources preserves same-minute double charges from the same bill source', () => {
  const rows = [
    ['交易时间', '交易类型', '交易对方', '商品', '收/支', '金额(元)', '当前状态', '交易单号'],
    ['2026-07-08 09:10:05', '餐饮', '瑞幸咖啡', '生椰拿铁', '支出', '19.90', '支付成功', 'WX-3001'],
    ['2026-07-08 09:10:42', '餐饮', '瑞幸咖啡', '生椰拿铁', '支出', '19.90', '支付成功', 'WX-3002'],
  ];
  const parsed = engine.parseBillRows(rows);
  const merged = engine.mergeBillSources([parsed.records]);
  assert.equal(merged.records.length, 2);
  assert.equal(merged.dedupedCount, 0);
});

test('aiCompanion.parseNaturalQuickInput handles mixed refund+spend and AA splits accurately', () => {
  const mixed = engine.parseNaturalQuickInput('退了 50 块押金，顺便买了杯 20 元咖啡');
  assert.equal(mixed.kind, 'spend');
  assert.equal(mixed.amount, 20);
  assert.equal(mixed.merchant, '咖啡');

  const aa1 = engine.parseNaturalQuickInput('和朋友吃火锅花了 200，AA 制每人 100');
  assert.equal(aa1.kind, 'spend');
  assert.equal(aa1.amount, 100);

  const aa2 = engine.parseNaturalQuickInput('3 个人吃了 120 块，我付了 40');
  assert.equal(aa2.kind, 'spend');
  assert.equal(aa2.amount, 40);
  assert.notEqual(aa2.merchant, '个人吃了');
});

test('piiScrubber.scrubSensitivePii blocks phones, bank cards, ID cards, emails & long order IDs while preserving merchants, amounts & dates', () => {
  const raw =
    '2026-10-18 23:24 在瑞幸花了 ￥19.90，卡号 6222 0210 0112 3456 789，手机 138-1234-5678，身份证 32050119950818231X，邮箱 test.user@example.com，订单号 4200002198202610189988';
  const { text, redactedCount } = engine.scrubSensitivePii(raw);

  // Sensitive PII MUST be stripped
  assert.equal(text.includes('6222'), false);
  assert.equal(text.includes('138-1234-5678'), false);
  assert.equal(text.includes('32050119950818231X'), false);
  assert.equal(text.includes('test.user@example.com'), false);
  assert.equal(text.includes('4200002198202610189988'), false);
  assert.ok(redactedCount >= 5);

  // Real consumption context MUST stay readable so Cloud AI can actually summarize!
  assert.equal(text.includes('瑞幸'), true);
  assert.equal(text.includes('￥19.90'), true);
  assert.equal(text.includes('2026-10-18'), true);
  assert.equal(text.includes('23:24'), true);

  // buildLedgerSummaryForAi includes real merchants/spend and strips embedded phone/bank numbers
  const recs = [
    {
      id: '1',
      date: '2026-10-18',
      time: '23:24',
      merchant: '巷口手工吐司房',
      merchantNormalized: '巷口手工吐司房',
      item: '厚乳吐司 13812345678',
      category: '餐饮吃喝',
      amount: 28,
      source: 'wechat',
    },
  ];
  const analysis = engine.analyzeLifeLedger(recs, [], {}, { sourceLabel: 'test', isSample: false });
  const digest = engine.buildLedgerSummaryForAi(analysis, recs, {});
  assert.equal(digest.text.includes('全年总支出：'), true);
  assert.equal(digest.text.includes('巷口手工吐司房'), true);
  assert.equal(digest.text.includes('13812345678'), false);
});

test('lifeAgent.runLifeAgentQuery respects clause-level negation & custom film titles', async () => {
  const recs = [
    { id: 's1', date: '2026-01-15', time: '09:00', merchant: '云端相册自动续费', merchantNormalized: '云端相册自动续费', item: '包月', category: '订阅', amount: 18, source: 'alipay' },
    { id: 's2', date: '2026-02-15', time: '09:00', merchant: '云端相册自动续费', merchantNormalized: '云端相册自动续费', item: '包月', category: '订阅', amount: 18, source: 'alipay' },
    { id: 's3', date: '2026-03-15', time: '09:00', merchant: '云端相册自动续费', merchantNormalized: '云端相册自动续费', item: '包月', category: '订阅', amount: 18, source: 'alipay' },
  ];
  const analysis = engine.analyzeLifeLedger(recs, [], {}, { sourceLabel: 'test', isSample: false });

  let markedCalled = false;
  let posterSet = null;
  let csvCalled = false;
  let titleSet = null;

  const mutations = {
    onJumpScene: () => {},
    onBatchMarkSubs: () => { markedCalled = true; },
    onSaveQuietNote: () => {},
    onSetPosterFinish: (f) => { posterSet = f; },
    onSelectFilmTitle: (t) => { titleSet = t; },
    onRevealFinale: () => {},
    onQuickAddSentence: () => {},
    onDownloadCleanCsv: () => { csvCalled = true; },
  };

  await engine.runLifeAgentQuery('不要全选续费，但把海报换成暗夜黑金', recs, analysis, {}, 'local-only', mutations);
  assert.equal(markedCalled, false);
  assert.equal(posterSet, 'midnight');

  await engine.runLifeAgentQuery('千万别导出 CSV', recs, analysis, {}, 'local-only', mutations);
  assert.equal(csvCalled, false);

  await engine.runLifeAgentQuery('把片名换成《我的自由之年》', recs, analysis, {}, 'local-only', mutations);
  assert.equal(titleSet, '《我的自由之年》');
});

test('localInsightEngine extracts Z-score / seasonal lift / archetype candidates and composes offline whisper', () => {
  const recs = [
    { id: '1', date: '2026-01-10', time: '12:00', merchant: '暖汤馆', merchantNormalized: '暖汤馆', item: '热汤', category: '餐饮', amount: 30, source: 'alipay' },
    { id: '2', date: '2026-01-18', time: '12:00', merchant: '暖汤馆', merchantNormalized: '暖汤馆', item: '热汤', category: '餐饮', amount: 30, source: 'alipay' },
    { id: '3', date: '2026-01-25', time: '12:00', merchant: '暖汤馆', merchantNormalized: '暖汤馆', item: '热汤', category: '餐饮', amount: 30, source: 'alipay' },
    { id: '4', date: '2026-02-05', time: '12:00', merchant: '暖汤馆', merchantNormalized: '暖汤馆', item: '热汤', category: '餐饮', amount: 30, source: 'alipay' },
    { id: '5', date: '2026-02-12', time: '12:00', merchant: '暖汤馆', merchantNormalized: '暖汤馆', item: '热汤', category: '餐饮', amount: 30, source: 'alipay' },
    { id: '6', date: '2026-02-19', time: '12:00', merchant: '暖汤馆', merchantNormalized: '暖汤馆', item: '热汤', category: '餐饮', amount: 30, source: 'alipay' },
    { id: '7', date: '2026-07-15', time: '23:10', merchant: '夏日冰室', merchantNormalized: '夏日冰室', item: '刨冰', category: '餐饮', amount: 400, source: 'alipay' },
  ];
  const analysis = engine.analyzeLifeLedger(recs, [], {}, { sourceLabel: 'test', isSample: false });
  assert.ok(Array.isArray(analysis.localInsights) && analysis.localInsights.length >= 2);
  assert.equal(analysis.localInsights.some((c) => c.fact.includes('暖汤馆')), false);
  assert.ok(analysis.defaultWhisper.length >= 30);
});

test('lifeAgent.runLifeAgentQuery produces interactive actionCards for spoken everyday Chinese queries', async () => {
  const recs = [
    { id: 's1', date: '2026-01-15', time: '09:00', merchant: '云端相册自动续费', merchantNormalized: '云端相册自动续费', item: '包月', category: '数字订阅', amount: 18, source: 'alipay' },
    { id: 's2', date: '2026-02-15', time: '09:00', merchant: '云端相册自动续费', merchantNormalized: '云端相册自动续费', item: '包月', category: '数字订阅', amount: 18, source: 'alipay' },
    { id: 's3', date: '2026-03-15', time: '09:00', merchant: '云端相册自动续费', merchantNormalized: '云端相册自动续费', item: '包月', category: '数字订阅', amount: 18, source: 'alipay' },
    { id: 'd1', date: '2026-08-19', time: '12:14', merchant: '街角炭烤拌饭屋', merchantNormalized: '街角炭烤拌饭屋', item: '照烧鸡腿饭', category: '餐饮美食', amount: 36, source: 'wechat' },
    { id: 'd2', date: '2026-08-19', time: '12:18', merchant: '街角炭烤拌饭屋', merchantNormalized: '街角炭烤拌饭屋', item: '照烧鸡腿饭', category: '餐饮美食', amount: 36, source: 'wechat' },
  ];
  const analysis = engine.analyzeLifeLedger(recs, [], {}, { sourceLabel: 'test', isSample: false });
  const noopMutations = {
    onJumpScene: () => {},
    onBatchMarkSubs: () => {},
    onSaveQuietNote: () => {},
    onSetPosterFinish: () => {},
    onSelectFilmTitle: () => {},
    onRevealFinale: () => {},
    onQuickAddSentence: () => {},
  };

  const r1 = await engine.runLifeAgentQuery(
    '钱都花哪了？顺便看看有没有悄悄扣费和扣重的',
    recs,
    analysis,
    {},
    'local-only',
    noopMutations
  );
  assert.ok(r1.actionCards?.subscriptions && r1.actionCards.subscriptions.items.length === 1);
  assert.ok(r1.actionCards?.duplicates && r1.actionCards.duplicates.items.length === 1);
  assert.equal(r1.toolTrace.some((t) => /\(\)/.test(t)), false);

  const r2 = await engine.runLifeAgentQuery(
    '下个月想轻轻松松少花点，每周给自己留多少合适？',
    recs,
    analysis,
    {},
    'local-only',
    noopMutations
  );
  assert.ok(r2.actionCards?.budget && r2.actionCards.budget.suggestedWeeklyCap > 0);
  assert.ok(r2.actionCards.budget.flexibleMonthly >= 0);
});

test('thickened 5 sample personas carry dual-source WeChat+Alipay data and aiDirector builds & parses full brief safely', () => {
  assert.equal(engine.SAMPLE_PERSONAS.length, 5);
  for (const persona of engine.SAMPLE_PERSONAS) {
    const records = engine.getSampleLedgerByPersona(persona.id);
    const stats = engine.getSamplePersonaPreviewStats(persona.id);
    assert.ok(records.length >= 250, `${persona.id} should be richly populated (${records.length})`);
    assert.ok(stats.wechatCount > 0 && stats.alipayCount > 0, `${persona.id} must simulate WeChat + Alipay dual sources`);
    assert.ok(persona.storyHook.length >= 20 && persona.featuredQuestions.length === 3);

    const analysis = engine.analyzeLifeLedger(records, [], {}, { sourceLabel: persona.label, isSample: true });
    assert.ok(analysis.subscriptions.length >= 2, `${persona.id} should have realistic subscriptions`);

    const localBrief = engine.buildLocalDirectorBrief(analysis, records, persona.id);
    assert.equal(localBrief.source, 'local');
    assert.ok(localBrief.openingHook.length >= 12);
    assert.ok(localBrief.sceneNotes.seasons.length >= 10);
    assert.ok(localBrief.sceneNotes.midnight.length >= 10);
    assert.ok(localBrief.optimizeDiagnosis.actions.length >= 2);
    assert.equal(localBrief.proactiveQuestions.length, 3);

    // Malformed JSON safely falls back to localBrief without throwing
    const bad = engine.parseAiDirectorBrief('not valid json', localBrief);
    assert.equal(bad.source, 'local');

    // Valid Cloud AI JSON upgrades cleanly to source: 'cloud'
    const good = engine.parseAiDirectorBrief(
      JSON.stringify({
        openingHook: '你在这一年把日常烟火和远方拿捏得很稳。',
        filmTitle: '微风与热汤',
        sceneNotes: { favorite: '常去那家老店已经成了你的每日锚点。' },
        proactiveQuestions: ['帮我复盘今年吃喝开销', '哪些续费最该先砍？', '下月每周预算怎么定？'],
      }),
      localBrief
    );
    assert.equal(good.source, 'cloud');
    assert.equal(good.filmTitle, '《微风与热汤》');
    assert.equal(good.sceneNotes.favorite, '常去那家老店已经成了你的每日锚点。');
    assert.ok(engine.buildSceneDeepDivePrompt(2, analysis).length >= 12);
  }
});

test('lifeAnalyzer.categoryBreakdown strictly reconciles sum(total) === totalSpend and sum(pct) === 100 across all 5 personas', () => {
  for (const persona of engine.SAMPLE_PERSONAS) {
    const records = engine.getSampleLedgerByPersona(persona.id);
    const analysis = engine.analyzeLifeLedger(records, [], {}, { sourceLabel: persona.label, isSample: true });
    const cats = analysis.practical.categoryBreakdown;
    const sumTotal = cats.reduce((s, c) => s + c.total, 0);
    const sumPct = cats.reduce((s, c) => s + c.pct, 0);
    assert.equal(sumTotal, analysis.practical.totalSpend, `${persona.id} category total mismatch`);
    assert.equal(sumPct, 100, `${persona.id} category pct sum must equal 100`);
  }
});

test('actionGuides produces exact WeChat/Alipay unsubscribe paths and copyable duplicate dispute scripts', () => {
  const records = engine.getSampleLedgerByPersona('worker');
  const analysis = engine.analyzeLifeLedger(records, [], {}, { sourceLabel: '独居打工人', isSample: true });
  assert.ok(analysis.subscriptions.length >= 2);
  for (const sub of analysis.subscriptions) {
    const guide = engine.buildUnsubscribeGuide(sub);
    assert.ok(guide.steps.length === 3);
    assert.ok(guide.copyText.includes(sub.name));
    if (sub.source === 'wechat') {
      assert.equal(guide.platformLabel, '微信支付');
      assert.ok(guide.shortPath.includes('自动续费'));
    } else if (sub.source === 'alipay') {
      assert.equal(guide.platformLabel, '支付宝');
      assert.ok(guide.shortPath.includes('免密支付'));
    }
  }
  const dup = analysis.practical.duplicateCharges[0];
  assert.ok(dup, 'worker persona should include a same-day duplicate charge alert');
  const script = engine.buildDuplicateDisputeScript(dup);
  assert.ok(script.includes(dup.merchant));
  assert.ok(script.includes(dup.date));
  assert.ok(script.includes(dup.amount.toFixed(2)));
  assert.ok(script.includes('重复扣款'));
});

test('lifeAgent.runLifeAgentQuery executes one-sentence weekly budget writeback, respects negation, and calculates honest gap for stretch target', async () => {
  const records = engine.getSampleLedgerByPersona('worker');
  const analysis = engine.analyzeLifeLedger(records, [], {}, { sourceLabel: '独居打工人', isSample: true });
  let updatedCap = null;
  const mutations = {
    onJumpScene: () => {},
    onBatchMarkSubs: () => {},
    onSaveQuietNote: () => {},
    onSetPosterFinish: () => {},
    onSelectFilmTitle: () => {},
    onRevealFinale: () => {},
    onQuickAddSentence: () => {},
    onSetWeeklyBudgetCap: (cap) => { updatedCap = cap; },
  };

  // 1. Negation MUST block writeback
  const rNeg = await engine.runLifeAgentQuery(
    '先别把每周预算设为 190',
    records,
    analysis,
    {},
    'local-only',
    mutations
  );
  assert.equal(updatedCap, null);
  assert.ok(rNeg.answer.includes('跳过被否定'));

  // 2. Affirmative one-sentence writeback MUST execute immediately
  const rWrite = await engine.runLifeAgentQuery(
    '把每周预算设为 190',
    records,
    analysis,
    {},
    'local-only',
    mutations
  );
  assert.equal(updatedCap, 190);
  assert.ok(rWrite.executedMutations?.some((m) => m.includes('190')));

  // 3. Stretch savings goal (¥500 > ¥241 painless monthly) MUST report exact gap and adjusted weekly cap honestly
  const rStretch = await engine.runLifeAgentQuery(
    '下个月想轻轻松松省出500块，每周自由预算留多少合适？',
    records,
    analysis,
    {},
    'local-only',
    mutations
  );
  assert.ok(rStretch.answer.includes('差 ¥'), 'Must disclose exact gap instead of over-promising');
  assert.ok(rStretch.actionCards?.budget && rStretch.actionCards.budget.suggestedWeeklyCap < analysis.practical.budgetPlan.suggestedWeeklyCap);
});

test('textBillParser.parsePastedBillText parses pasted Alipay/WeChat text & SMS while skipping refunds/income', () => {
  const sampleRes = engine.parsePastedBillText(engine.SAMPLE_PASTE_BILL_TEXT);
  assert.equal(sampleRes.records.length, 6);
  assert.equal(sampleRes.records.filter((r) => r.source === 'wechat').length, 3);
  assert.equal(sampleRes.records.filter((r) => r.source === 'alipay').length, 3);

  const mixedText = [
    '2026-08-19 12:14 街角炭烤拌饭屋 -36.00 微信',
    '2026-08-19 12:20 街角炭烤拌饭屋 +36.00 退款成功',
    '11-02 09:15 瑞幸咖啡 19.9元 支付宝',
  ].join('\n');
  const mixed = engine.parsePastedBillText(mixedText);
  assert.equal(mixed.records.length, 2);
  assert.equal(mixed.ignoredLines, 1);
  assert.equal(mixed.records[1].amount, 19.9);
  assert.equal(mixed.records[1].source, 'alipay');
});

test('lifeAgent executes cross-module commands (single-sub unsubscribe deeplink, direct .ics export, monthly filtered CSV) & obeys negation', async () => {
  const records = engine.getSampleLedgerByPersona('worker');
  const analysis = engine.analyzeLifeLedger(records, [], {}, { sourceLabel: '独居打工人', isSample: true });
  let markedIds = [];
  let icsCalled = false;
  let csvRecords = null;
  const mutations = {
    onJumpScene: () => {},
    onBatchMarkSubs: (ids) => { markedIds = ids; },
    onSaveQuietNote: () => {},
    onSetPosterFinish: () => {},
    onSelectFilmTitle: () => {},
    onRevealFinale: () => {},
    onQuickAddSentence: () => {},
    onDownloadSubsIcs: () => { icsCalled = true; },
    onDownloadCleanCsv: (recs) => { csvRecords = recs ?? records; },
  };

  // Negation must block unsubscribe and ICS export
  await engine.runLifeAgentQuery('先别退订轻影视频，也不要导出提醒日历', records, analysis, {}, 'local-only', mutations);
  assert.equal(markedIds.length, 0);
  assert.equal(icsCalled, false);

  // Direct single-subscription unsubscribe command
  const rUnsub = await engine.runLifeAgentQuery('帮我退订轻影视频', records, analysis, {}, 'local-only', mutations);
  assert.equal(markedIds.length, 1);
  assert.ok(markedIds[0].includes('轻影'));
  assert.ok(rUnsub.actionCards?.subscriptions && rUnsub.actionCards.subscriptions.items.length === 1);

  // Direct .ics calendar export command
  await engine.runLifeAgentQuery('把续费提醒加到日历', records, analysis, {}, 'local-only', mutations);
  assert.equal(icsCalled, true);

  // Month-filtered CSV export command
  await engine.runLifeAgentQuery('帮我导出 7 月 csv', records, analysis, {}, 'local-only', mutations);
  assert.ok(Array.isArray(csvRecords) && csvRecords.length > 0);
  assert.ok(csvRecords.every((r) => r.date.startsWith('2026-07')));
});

test('duplicate charge detector flags same-30min double charges without false-positiving morning + evening visits', () => {
  const recs = [
    { id: 'd1', date: '2026-08-19', time: '12:14', merchant: '街角拌饭', merchantNormalized: '街角拌饭', item: '拌饭', category: '餐饮美食', amount: 36, source: 'wechat' },
    { id: 'd2', date: '2026-08-19', time: '12:18', merchant: '街角拌饭', merchantNormalized: '街角拌饭', item: '拌饭', category: '餐饮美食', amount: 36, source: 'wechat' },
    // Same day, same merchant, same amount, but 6 hours apart -> intentional 2nd coffee, NOT duplicate!
    { id: 'ok1', date: '2026-08-20', time: '08:30', merchant: '楼下冰咖', merchantNormalized: '楼下冰咖', item: '冰美式', category: '餐饮美食', amount: 19, source: 'wechat' },
    { id: 'ok2', date: '2026-08-20', time: '14:30', merchant: '楼下冰咖', merchantNormalized: '楼下冰咖', item: '冰美式', category: '餐饮美食', amount: 19, source: 'wechat' },
  ];
  const analysis = engine.analyzeLifeLedger(recs, [], {}, { sourceLabel: 'test', isSample: false });
  assert.equal(analysis.practical.duplicateCharges.length, 1);
  assert.equal(analysis.practical.duplicateCharges[0].merchant, '街角拌饭');
});

test('worker persona favoritePlace has an unambiguous #1 shop (zero visit-count tie) & abaoSkillManifest declares core contract', () => {
  const records = engine.getSampleLedgerByPersona('worker');
  const analysis = engine.analyzeLifeLedger(records, [], {}, { sourceLabel: '独居打工人', isSample: true });
  assert.equal(analysis.favoritePlace?.name, '楼下手作冰咖铺');
  assert.ok((analysis.favoritePlace?.visitCount ?? 0) >= 46);
  const bfanCount = records.filter((r) => r.merchantNormalized === '街角炭烤拌饭屋').length;
  assert.ok((analysis.favoritePlace?.visitCount ?? 0) > bfanCount, 'Favorite shop must strictly lead #2');

  assert.equal(engine.ABAO_AGENT_SKILL_MANIFEST.privacyContract.serverPersistence, false);
  assert.ok(engine.ABAO_AGENT_SKILL_MANIFEST.tools.length >= 6);
});
