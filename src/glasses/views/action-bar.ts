// Action bar helpers: selector rows ('[ HIT ]   STAND   DOUBLE') that always fit the measured
// width (wide spacing → tight spacing → short labels → a scrolling window around the selection),
// and the one-line rules summary shown on a long press.
import type { Action } from '../../domain/round';
import type { RulesConfig } from '../../domain/rules';
import { t, type Lang, type MessageKey } from '../../i18n';
import { formatRatio } from '../../i18n/format';
import { fits, joinFit } from './common';
import { fitLine } from '../utils';

export interface Choice {
  full: string;
  /** Used when the row does not fit with full labels. */
  short: string;
}

function row(labels: readonly string[], selected: number, gap: string): string {
  return labels.map((l, i) => (i === selected ? `[ ${l} ]` : l)).join(gap);
}

/** One selector row with `selected` bracketed, fitted to `px`. */
export function selectorLine(choices: readonly Choice[], selected: number, px: number): string {
  if (choices.length === 0) return '';
  const sel = Math.max(0, Math.min(choices.length - 1, selected));
  const full = choices.map((c) => c.full);
  const short = choices.map((c) => c.short);
  for (const labels of [full, short]) {
    for (const gap of ['   ', '  ']) {
      const line = row(labels, sel, gap);
      if (fits(line, px)) return line;
    }
  }
  // Window around the selection with scroll markers.
  let lo = sel;
  let hi = sel;
  const windowed = (a: number, b: number) =>
    `${a > 0 ? '◀ ' : ''}${row(short.slice(a, b + 1), sel - a, '  ')}${b < short.length - 1 ? ' ▶' : ''}`;
  for (;;) {
    let grew = false;
    if (hi + 1 < short.length && fits(windowed(lo, hi + 1), px)) {
      hi += 1;
      grew = true;
    }
    if (lo > 0 && fits(windowed(lo - 1, hi), px)) {
      lo -= 1;
      grew = true;
    }
    if (!grew) break;
  }
  return fitLine(windowed(lo, hi), px);
}

const ACTION_KEYS: Readonly<Record<Action, [MessageKey, MessageKey]>> = {
  hit: ['act.hit', 'act.hit.short'],
  stand: ['act.stand', 'act.stand.short'],
  double: ['act.double', 'act.double.short'],
  split: ['act.split', 'act.split.short'],
  surrender: ['act.surrender', 'act.surrender.short'],
};

export function actionChoices(lang: Lang, actions: readonly Action[]): Choice[] {
  return actions.map((a) => ({ full: t(lang, ACTION_KEYS[a][0]), short: t(lang, ACTION_KEYS[a][1]) }));
}

/** '6 DECKS · S17 · BJ 3:2 · DAS · SURRENDER · INS 2:1 · BET 10-500', cut from the end to fit. */
export function rulesSummary(lang: Lang, rules: RulesConfig, px: number): string {
  const parts = [
    t(lang, 'sum.decks', { n: String(rules.decks) }),
    t(lang, rules.hitSoft17 ? 'sum.h17' : 'sum.s17'),
    t(lang, 'sum.bj', { ratio: formatRatio(rules.blackjackPayout) }),
  ];
  if (rules.das && rules.maxHands > 1) parts.push(t(lang, 'sum.das'));
  if (rules.lateSurrender) parts.push(t(lang, 'sum.surrender'));
  if (rules.insurance) parts.push(t(lang, 'sum.insurance'));
  parts.push(t(lang, 'sum.bets', { min: rules.minBet, max: rules.maxBet }));
  return joinFit(parts, ' · ', px);
}
