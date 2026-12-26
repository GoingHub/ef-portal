/**
 * 执行功能（EF）测评门户 - 任务配置文件
 *
 * 使用说明：
 * 1. 如需永久更换游戏链接，请直接修改下方各任务的 url 字段。
 * 2. 如在现场测试时需要临时应急修改，可点击网页右上角的「主试设置」图标，
 *    临时覆盖链接会保存在当前浏览器的 localStorage 中。
 * 3. 请保持本文件为普通 JS 脚本（不使用 ES Module），以确保双击 index.html 也能正常打开。
 */

window.EF_PORTAL_META = {
  portalTitle: '小小脑力探险岛',
  portalSubtitle: '儿童执行功能（EF）测评门户',
  version: '1.0.0',
  storageKeys: {
    current: 'ef_portal_current_v1',
    history: 'ef_portal_history_v1',
    urlOverrides: 'ef_portal_url_overrides_v1',
  },
};

window.EF_TASKS_CONFIG = [
  {
    id: 'flanker',
    order: 1,
    childTitle: '小鱼方向大挑战',
    enName: 'Flanker',
    shortEn: 'Flanker',
    domain: '侧抑制任务',
    stepsHint: '包含练习 + 正式挑战 · 看清中间小鱼游向哪边',
    url: 'https://www.psyexp.online/exp?username=EFexam&name=flanker-PAD',
    theme: 'ocean',
  },
  {
    id: 'corsi',
    order: 2,
    childTitle: '魔法积木记忆',
    enName: 'Corsi_Block_Tapping',
    shortEn: 'Corsi',
    domain: '空间工作记忆任务',
    stepsHint: '包含练习 + 正式挑战 · 记住发光积木的顺序',
    url: 'https://www.psyexp.online/exp?username=EFexam&name=Corsi_Block_Tapping_Task-PAD',
    theme: 'lavender',
  },
  {
    id: 'wcst',
    order: 3,
    childTitle: '奇妙卡片分类',
    enName: 'Wisconsin_Card_Sorting',
    shortEn: 'WCST',
    domain: '认知灵活性任务',
    stepsHint: '包含练习 + 正式挑战 · 找出神奇卡片的配对规律',
    url: 'https://www.psyexp.online/exp?username=EFexam&name=Wisconsin_Card_Sorting_Test-PAD',
    theme: 'peach',
  },
  {
    id: 'gonogo',
    order: 4,
    childTitle: '快手小反应',
    enName: 'Go/No-Go',
    shortEn: 'Go/No-Go',
    domain: '反应抑制任务',
    stepsHint: '包含练习 + 正式挑战 · 看到目标快点击，遇到禁区停一停',
    url: 'https://www.psyexp.online/exp?username=EFexam&name=GoNoGo-PAD',
    theme: 'mint',
  },
];
