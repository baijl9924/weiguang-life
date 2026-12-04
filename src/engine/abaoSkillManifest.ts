/**
 * Official Alipay "Abao" (阿宝) Open-Agent Skill & Tool Protocol Manifest.
 * Declares all verifiable capabilities, input schemas, privacy boundaries,
 * and proactive retention triggers so Weiguang can plug directly into Alipay Abao.
 */
export const ABAO_AGENT_SKILL_MANIFEST = {
  schemaVersion: '1.0.0',
  agentId: 'weiguang-slowreel-life-agent',
  name: '微光慢账 · 个人生活与财务轻护航智能体',
  track: '支付宝智能体涌现奖 · 生活好帮手赛道',
  privacyContract: {
    rawLedgerStorage: 'local-only-volatile',
    serverPersistence: false,
    piiScrubbing: ['china_id_18', 'bank_card_16_19', 'mobile_cn_11', 'email', 'order_id_14plus'],
    offlineModeSupported: true,
    transparentPayloadPreview: true,
  },
  billIngestionModes: [
    { id: 'dual-file', label: '微信 .xlsx + 支付宝 .csv 双源合并去重' },
    { id: 'paste-text', label: '账单截屏文字 / 短信一键粘贴零门槛解析' },
    { id: 'abao-auth-ready', label: '预留支付宝账单授权直连协议接口（标准字段对齐）' },
  ],
  proactiveTriggers: [
    {
      id: 'weekly-budget-80pct',
      event: 'budget.weekly_threshold_reached',
      threshold: 0.8,
      action: '推送温柔减速提醒，并展示本周剩余弹性额度与高频小店拆解',
    },
    {
      id: 'renewal-t-minus-2d',
      event: 'subscription.renewal_upcoming',
      leadDays: 2,
      action: '扣款前 2 天触发续费复查卡片，附支付宝免密/自动扣款直达 deeplink',
    },
    {
      id: 'monthly-light-recap',
      event: 'calendar.month_end_recap',
      action: '生成 30 秒月度轻复盘卡片与下月每周自由预算建议',
    },
  ],
  tools: [
    {
      name: 'set_weekly_budget_cap',
      description: '一句话设定或调整用户的每周自由预算上限，并实时同步阿宝周护航进度条',
      parameters: {
        type: 'object',
        required: ['weeklyCapYuan'],
        properties: {
          weeklyCapYuan: { type: 'number', minimum: 80, maximum: 5000 },
        },
      },
      writeOperation: true,
      negationGuard: 'clause-level',
    },
    {
      name: 'log_quick_expense_or_glimmer',
      description: '一句话自然语言记账（自动拆 AA 与退款）或记录 ¥0.00 生活微光，并实时扣减本周自由预算',
      parameters: {
        type: 'object',
        required: ['sentence'],
        properties: {
          sentence: { type: 'string', maxLength: 120 },
        },
      },
      writeOperation: true,
      negationGuard: 'clause-level',
    },
    {
      name: 'audit_subscriptions_and_unsubscribe',
      description: '检出连续多月自动续费并生成支付宝/微信直达退订 deeplink、步骤清单与 .ics 提前提醒',
      parameters: {
        type: 'object',
        properties: {
          merchantKeyword: { type: 'string' },
          markForStopLoss: { type: 'boolean' },
        },
      },
      writeOperation: true,
      negationGuard: 'clause-level',
    },
    {
      name: 'audit_duplicate_charges',
      description: '逐笔扫描同日同商户近距同额疑似重复扣款，生成带精确分钟时间戳的一键申诉话术并支持状态回填',
      parameters: { type: 'object', properties: {} },
      writeOperation: false,
    },
    {
      name: 'export_renewal_ics',
      description: '导出 RFC-5545 标准提前 2 天早 9 点续费提醒日历 .ics',
      parameters: { type: 'object', properties: {} },
      writeOperation: true,
    },
    {
      name: 'export_clean_csv',
      description: '导出带 UTF-8 BOM 防公式注入的清洗合并账单 .csv（支持按月筛选）',
      parameters: {
        type: 'object',
        properties: {
          month: { type: 'string', pattern: '^\\d{4}-\\d{2}$' },
        },
      },
      writeOperation: true,
    },
  ],
} as const;
