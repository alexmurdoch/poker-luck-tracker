const number = (n: number, digits: number) => {
  const [whole, decimals] = Math.abs(n).toFixed(digits).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ',');
  const trimmed = decimals?.replace(/0+$/, '');
  return trimmed ? `${grouped}.${trimmed}` : grouped;
};

const sign = (text: string, n: number, plus: string) =>
  text === '0' ? text : (n < 0 ? '−' : plus) + text;

export const amount = (n: number, digits = 2) => sign(number(n, digits), n, '');
export const signed = (n: number, digits = 1) => sign(number(n, digits), n, '+');
export const percent = (p: number, digits = 1) => `${(p * 100).toFixed(digits)}%`;
