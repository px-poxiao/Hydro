export const DIFFICULTY_LABELS = [
  '暂无评定',
  '入门',
  '普及−',
  '普及',
  '普及+/提高−',
  '提高',
  '提高+/省选−',
  '省选/NOI−',
  'NOI/NOI+/CTS',
];

export const DIFFICULTY_COLORS = [
  '#bfbfbf',
  '#fe4c61',
  '#f39c11',
  '#ffc116',
  '#52c41a',
  '#11ade0',
  '#3498db',
  '#9d3dcf',
  '#0e1d69',
];

export const DIFFICULTY_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8];

function normalizeDifficulty(value: number | string | null | undefined): number {
  const level = Number(value);
  return Number.isFinite(level) ? Math.trunc(level) : 0;
}

export function difficultyLabel(value: number | string | null | undefined): string {
  const level = normalizeDifficulty(value);
  return DIFFICULTY_LABELS[level] ?? String(level);
}

export function difficultyColor(value: number | string | null | undefined): string {
  const level = normalizeDifficulty(value);
  return DIFFICULTY_COLORS[level] ?? '#bfbfbf';
}
