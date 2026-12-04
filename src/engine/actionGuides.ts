import type { DuplicateChargeAlert, RecurringSubscription } from '../types';

export interface UnsubscribeGuide {
  platformLabel: '微信支付' | '支付宝' | '微信 / 支付宝';
  shortPath: string;
  deeplinkUrl: string;
  deeplinkLabel: string;
  steps: string[];
  copyText: string;
}

/**
 * Generates an exact, platform-specific cancellation guide for any detected
 * recurring subscription so users can immediately act on stop-loss decisions
 * instead of hunting through payment settings menus.
 */
export function buildUnsubscribeGuide(sub: RecurringSubscription): UnsubscribeGuide {
  const cleanName = sub.name.replace(/(自动续费|连续包月)$/, '').trim() || sub.name;

  if (sub.source === 'wechat') {
    const shortPath = '微信：我 → 服务 → 钱包 → 支付设置 → 自动续费';
    const steps = [
      '打开微信 App，依次点击「我」→「服务」→「钱包」',
      '点击底部「支付设置」→「自动续费 / 扣费服务」',
      `在列表中找到「${cleanName}」，点击进入后选择「关闭扣费服务」`,
    ];
    return {
      platformLabel: '微信支付',
      shortPath,
      deeplinkUrl: 'weixin://',
      deeplinkLabel: '唤起微信退订',
      steps,
      copyText: `【微光止损退订步骤 · ${sub.name}】\n渠道：微信支付（¥${sub.avgAmount.toFixed(2)}/月，年计约 ¥${sub.annualEstimate}）\n路径：${shortPath}\n步骤：\n1. ${steps[0]}\n2. ${steps[1]}\n3. ${steps[2]}\n预计下次扣款：${sub.nextEstimatedDate}`,
    };
  }

  if (sub.source === 'alipay') {
    const shortPath = '支付宝：我的 → 右上角设置 → 支付设置 → 免密支付/自动扣款';
    const steps = [
      '打开支付宝 App，点击右下角「我的」→ 右上角齿轮「设置」',
      '进入「支付设置」→「免密支付 / 自动扣款」',
      `找到「${cleanName}」，点击「关闭服务」即可停止下周期续费`,
    ];
    return {
      platformLabel: '支付宝',
      shortPath,
      deeplinkUrl: 'alipays://platformapi/startapp?appId=20000168',
      deeplinkLabel: '直达支付宝退订',
      steps,
      copyText: `【微光止损退订步骤 · ${sub.name}】\n渠道：支付宝（¥${sub.avgAmount.toFixed(2)}/月，年计约 ¥${sub.annualEstimate}）\n路径：${shortPath}\n步骤：\n1. ${steps[0]}\n2. ${steps[1]}\n3. ${steps[2]}\n预计下次扣款：${sub.nextEstimatedDate}`,
    };
  }

  const shortPath = '支付宝「支付设置-免密/自动扣款」或微信「钱包-支付设置-自动续费」';
  const steps = [
    '支付宝：我的 → 设置 → 支付设置 → 免密支付/自动扣款',
    '微信：我 → 服务 → 钱包 → 支付设置 → 自动续费',
    `找到「${cleanName}」并关闭自动扣费服务`,
  ];
  return {
    platformLabel: '微信 / 支付宝',
    shortPath,
    deeplinkUrl: 'alipays://platformapi/startapp?appId=20000168',
    deeplinkLabel: '唤起支付宝设置',
    steps,
    copyText: `【微光止损退订步骤 · ${sub.name}】\n金额：¥${sub.avgAmount.toFixed(2)}/月（年计约 ¥${sub.annualEstimate}）\n1. ${steps[0]}\n2. ${steps[1]}\n3. ${steps[2]}`,
  };
}

/**
 * Generates a ready-to-paste polite merchant/platform dispute message with exact
 * date, exact minute timestamps, merchant name, and amount for suspected duplicate charges.
 */
export function buildDuplicateDisputeScript(dup: DuplicateChargeAlert): string {
  const extraAmt = Math.max(0, dup.amount * (dup.count - 1));
  return `您好，我在 ${dup.date} 核对账单时发现「${dup.merchant}」在 ${dup.times.join(' 与 ')}（间隔约 ${dup.gapMinutes} 分钟）连续扣款 ${dup.count} 笔相同金额 ¥${dup.amount.toFixed(2)}。烦请帮忙核实其中是否有一笔为重复扣款（多扣 ¥${extraAmt.toFixed(2)}），若未自动原路退回请协助办理退款，感谢！`;
}
