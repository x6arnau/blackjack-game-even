import { parseCards } from '../../../src/domain/cards';

export function cards(text: string) {
  const parsed = parseCards(text);
  if (!parsed) throw new Error('Invalid test cards: ' + text);
  return parsed;
}
