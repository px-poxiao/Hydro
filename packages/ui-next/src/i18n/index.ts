/**
 * Minimal i18n helper.
 *
 * `window.HydroLocale` is injected by the server before the React bundle
 * (see `index.ts` -> `buildI18n`).  The keys are the same source strings used
 * by the legacy Nunjucks templates, e.g. `t('Problem List')`.
 *
 * For ui-next specific labels we keep a small Chinese fallback dictionary so
 * the new interface looks complete even before the label is added to the
 * translation files.
 */

declare global {
  interface Window {
    HydroLocale?: Record<string, string>;
  }
}

const FALLBACK: Record<string, string> = {
  Contest: '比赛',
  Contests: '比赛',
  'All Contests': '全部比赛',
  'Problem List': '题目列表',
  Scoreboard: '排行榜',
  Description: '比赛说明',
  'Contest Description': '比赛说明',
  'Contest Clarifications': '比赛公告',
  Submissions: '提交记录',
  Problem: '题目',
  Status: '状态',
  Score: '得分',
  Time: '用时',
  Memory: '内存',
  Language: '语言',
  'Submit At': '提交时间',
  Submit: '提交',
  Submitted: '已提交',
  'No Submissions': '暂无提交',
  'Attend Contest': '报名比赛',
  Attended: '已报名',
  'Not Attended': '未报名',
  'Sign Up': '报名',
  Register: '注册',
  Login: '登录',
  Logout: '登出',
  'Register/Login': '登录 / 注册',
  Host: '举办者',
  'Start at': '开始时间',
  'End at': '结束时间',
  Duration: '比赛时长',
  Rule: '赛制',
  'Partic.': '报名人数',
  Participants: '报名人数',
  Rank: '排名',
  User: '选手',
  Total: '总分',
  Search: '搜索',
  'Search contests...': '搜索比赛...',
  'Search contests': '搜索比赛',
  'Search users...': '搜索用户...',
  All: '全部',
  'Create Contest': '添加比赛',
  'Create a contest': '创建比赛',
  'Edit Contest': '修改比赛',
  'Contest Management': '比赛管理',
  'My Submissions': '我的提交',
  'All Submissions': '全部提交',
  Discussion: '讨论',
  Print: '打印',
  Export: '导出',
  Files: '附件',
  Materials: '资料',
  Home: '首页',
  Problems: '题库',
  Records: '评测',
  Discussions: '讨论',
  'General Issue': '一般问题',
  'Technical Issue': '技术问题',
  'Send Clarification Request': '发送比赛公告',
  Subject: '主题',
  Content: '内容',
  'Load More': '加载更多',
  'Loading...': '加载中...',
  'There are no contests...': '暂无比赛',
  'No data': '暂无数据',
  'Contest has ended': '比赛已结束',
  'Contest is running': '比赛进行中',
  'Contest has not started': '比赛未开始',
  'Not started yet': '未开始',
  Ended: '已结束',
  Live: '进行中',
  Ready: '即将开始',
  Done: '已结束',
  'Scoreboard (Hidden)': '排行榜（隐藏）',
  'Starred Users': '收藏选手',
  'All Users': '全部选手',
  'Ranked Users': '正式选手',
  Frozen: '已封榜',
  'Contest host': '举办者',
  'Invitation code': '邀请码',
  'Personal Participation': '个人参赛',
  'Team Participation': '团队参赛',
  Team: '团队',
  'Confirm end contest early? You will not be able to submit after this.': '确认提前结束比赛？结束之后将无法继续提交。',
  'End Contest Early': '提前结束比赛',
  'Please wait until contest host unfreeze the scoreboard.': '请等待比赛管理员解封排行榜。',
  Messages: '消息',
  'My Profile': '个人主页',
  'Not available': '不可用',
  'Participation mode': '参赛方式',
  'No permission to attend': '暂无报名权限',
  'Contest ID': '比赛编号',
  participants: '人参加',
  problems: '题',
  results: '条结果',
  'Competition category': '比赛分类',
  Group: '分组',
  'No description': '暂无比赛说明',
  'Oh, there is no clarification!': '暂无比赛公告。',
  Jury: '评测组',
  Star: '收藏',
  Unstar: '取消收藏',
  users: '名选手',
  'Scoreboard updated at': '排行榜更新于',
  'The scoreboard was frozen.': '排行榜已封榜。',
  'hour(s)': '小时',
  'No.': '题号',
  Action: '操作',
  'We will check code similarity after this contest.': '比赛结束后将进行代码相似度检查。',
  'The contest is a flexible time contest. You need to complete the contest within a specified time after you attended.':
    '本场比赛为灵活时间赛，报名后需在指定时间内完成比赛。',
  'According to the contest rules, you cannot view your submission details at current.': '根据比赛规则，当前无法查看提交详情。',
  'Oh, there is no submission!': '暂无提交记录。',
  'Login to Attend Contest': '登录后报名',
  'Open classic UI': '打开经典界面',
  Welcome: '欢迎',
  'Start solving problems and join the contests.': '开始刷题，参加比赛。',
  More: '更多',
  Comments: '评论',
  sections: '章节',
  Enrolled: '已报名',
  Bulletin: '公告',
  Homework: '作业',
  Training: '训练',
  Ranking: '排行榜',
  'Recent Problems': '最近题目',
  'Starred Problems': '收藏题目',
  Hitokoto: '一言',
  'Search problems...': '搜索题目...',
  'sort::default': '默认排序',
  'sort::recent': '最近更新',
  Categories: '分类',
  'Create a problem': '创建题目',
  'Create Problem': '创建题目',
  'Search tips': '搜索提示',
  'Use keywords to filter the problem set.': '使用关键词筛选题目。',
  'Over {0} problems': '超过 {0} 道题目',
  '{0} problems': '{0} 道题目',
  Difficulty: '难度',
  AC: '通过',
  Tried: '尝试',
  ID: '编号',
  'Sorry, there are no problems in the problem set.': '题库中暂时没有题目。',
  Ledo: '乐多',
  'My Teams': '我的团队',
  'Total results': '共 {0} 条结果',
  XCPC: 'XCPC',
};

function applyArgs(text: string, args: (string | number)[]): string {
  return text.replace(/\{(\d+)\}/g, (match, index) => {
    const value = args[Number(index)];
    return value === undefined ? match : String(value);
  });
}

export function t(key: string, ...args: (string | number)[]): string {
  const locale = typeof window !== 'undefined' ? window.HydroLocale : undefined;
  const value = locale?.[key] || FALLBACK[key] || key;
  return applyArgs(value, args);
}

export function useT(): typeof t {
  return t;
}
