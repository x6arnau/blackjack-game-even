// INFO: STATS, HELP (controls, table, progression) and RULES (from the round's rules), paged by
// the body's line capacity (7). Swipe pages; tap or 2×tap goes back.
import { effectiveRules, type GameState } from '../../domain/game';
import { levelProgress, PERK_IDS } from '../../domain/progression';
import type { RulesConfig } from '../../domain/rules';
import { t, type Lang, type MessageKey } from '../../i18n';
import { formatCaps, formatPct, formatRatio } from '../../i18n/format';
import { LAYOUT_INFO, textBox } from '../layouts';
import type { HudRenderState } from '../types';
import { boxPx, columns, contextMenu, finalize, firstFit, getTextWidth, leader, tabHeader } from './common';
import type { InfoKind, ViewInput } from './types';

export const INFO_PAGE_LINES = textBox(LAYOUT_INFO, 'body').lines;

function statsLines(game: GameState, lang: Lang, px: number): string[] {
  const s = game.stats;
  const n = (v: number) => formatCaps(v, lang);
  const lp = levelProgress(game.progression.xp);
  return [
    leader(t(lang, 'stats.rounds'), n(s.roundsPlayed), px),
    leader(t(lang, 'stats.winRate'), formatPct(s.handsPlayed > 0 ? s.wins / s.handsPlayed : 0), px),
    leader(t(lang, 'stats.blackjacks'), n(s.blackjacks), px),
    leader(t(lang, 'stats.biggestWin'), n(s.biggestWin), px),
    leader(t(lang, 'stats.bestStreak'), n(s.bestStreak), px),
    leader(t(lang, 'stats.peakCaps'), n(s.peakCaps), px),
    leader(t(lang, 'stats.refills'), n(s.refills), px),
    leader(t(lang, 'stats.level'), n(lp.level), px),
    leader(t(lang, 'stats.xp'), `${n(lp.into)}/${n(lp.needed)}`, px),
    leader(t(lang, 'stats.perks'), `${game.progression.perks.length}/${PERK_IDS.length}`, px),
    leader(t(lang, 'stats.wlp'), `${n(s.wins)} · ${n(s.losses)} · ${n(s.pushes)}`, px),
    leader(t(lang, 'stats.busts'), n(s.busts), px),
    leader(t(lang, 'stats.dealerBusts'), n(s.dealerBusts), px),
    leader(t(lang, 'stats.doublesWon'), n(s.doublesWon), px),
  ];
}

const HELP_PAGES = 3;

function helpLines(game: GameState, lang: Lang, px: number): string[] {
  const out: string[] = [];
  const refill = effectiveRules(game).refillCaps;
  for (let p = 1; p <= HELP_PAGES; p++) {
    const page: string[] = [];
    for (let i = 0; i < INFO_PAGE_LINES; i++) page.push(t(lang, `help.${p}.${i}` as MessageKey, { n: refill }));
    // Column start: widest left part on the page + a gap.
    const lefts = page.filter((l) => l.includes('\t')).map((l) => getTextWidth(l.slice(0, l.indexOf('\t'))));
    const col = (lefts.length ? Math.max(...lefts) : 0) + 24;
    out.push(...page.map((l) => columns(l, col, px)));
  }
  return out;
}

function rulesLines(rules: RulesConfig, lang: Lang): string[] {
  const lines = [
    t(lang, 'rules.title'),
    t(lang, 'rules.decks', { n: String(rules.decks), pct: String(Math.round(rules.penetration * 100)) }),
    t(lang, rules.hitSoft17 ? 'rules.h17' : 'rules.s17'),
    t(lang, 'rules.peek'),
    t(lang, 'rules.bj', { ratio: formatRatio(rules.blackjackPayout) }),
    t(lang, rules.insurance ? 'rules.insurance.on' : 'rules.insurance.off'),
    t(lang, rules.lateSurrender ? 'rules.surrender.on' : 'rules.surrender.off'),
  ];
  if (rules.maxHands > 1) {
    lines.push(t(lang, 'rules.split', { n: String(rules.maxHands) }));
    lines.push(t(lang, rules.das ? 'rules.das.on' : 'rules.das.off'));
    lines.push(t(lang, rules.hitSplitAces ? 'rules.aces.hit' : 'rules.aces.one'));
  } else {
    lines.push(t(lang, 'rules.split.off'));
  }
  lines.push(t(lang, 'rules.bets', { min: rules.minBet, max: rules.maxBet }));
  lines.push(t(lang, 'rules.refill', { n: rules.refillCaps }));
  return lines;
}

/** The rules shown: the running round's, else the ones the next round will use. */
export function rulesInForce(game: GameState): RulesConfig {
  return game.round && game.round.phase !== 'settled' ? game.round.rulesSnapshot : effectiveRules(game);
}

export function infoLines(input: ViewInput, kind: InfoKind): string[] {
  const px = boxPx(LAYOUT_INFO, 'body');
  switch (kind) {
    case 'stats':
      return statsLines(input.game, input.lang, px);
    case 'help':
      return helpLines(input.game, input.lang, px);
    case 'rules':
      return rulesLines(rulesInForce(input.game), input.lang);
  }
}

export function infoPageCount(input: ViewInput, kind: InfoKind): number {
  return Math.max(1, Math.ceil(infoLines(input, kind).length / INFO_PAGE_LINES));
}

export function composeInfo(input: ViewInput): HudRenderState {
  const { lang, ui } = input;
  const kind = ui.infoKind;
  const lines = infoLines(input, kind);
  const pages = Math.max(1, Math.ceil(lines.length / INFO_PAGE_LINES));
  const page = Math.max(0, Math.min(pages - 1, ui.infoPage));
  const body = lines.slice(page * INFO_PAGE_LINES, (page + 1) * INFO_PAGE_LINES).join('\n');
  const hdr = tabHeader(lang, kind, t(lang, 'hdr.page', { n: String(page + 1), total: String(pages) }), boxPx(LAYOUT_INFO, 'hdr'));
  const foot = firstFit([t(lang, 'info.foot')], boxPx(LAYOUT_INFO, 'foot'));
  return {
    screen: 'info',
    variant: `${kind}${page + 1}`,
    layout: LAYOUT_INFO,
    textContents: finalize(LAYOUT_INFO, { hdr, body, foot }),
    images: {},
    menu: contextMenu(lang),
  };
}
