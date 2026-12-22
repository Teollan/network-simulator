export { cn } from 'cn';

export const pluralize = (count: number, noun: string) => (
  count === 1 ? `${count} ${noun}` : `${count} ${noun}s`
);
