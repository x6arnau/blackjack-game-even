// TABLE (one hand) and SPLIT (2–4 hands), with text-only fallbacks (TABLE_TEXT / SPLIT_TEXT).
// One layout per round shape: phases (betting, insurance, player turn, dealer pacing, result,
// broke) only change texts, so a bet swipe or a phase change never rebuilds the page.
//
//   hdr  '[TABLE] STATS  PERKS  HELP  RULES          ┃ CAPS 1,250'
//   imgD dealer cascade │ dlr 'DEALER\nSHOWS 10'  │ imgA player cascade │ plr 'YOU · SOFT 18\nBET 50'
//                       │ imgBot DEALTRON         │                     │ bar 'STREAK ▃▅ ×3\nLVL 4 ██▒▒▒'
//   msg  '> YOUR MOVE, DRIFTER_'
//   act  '[ HIT ]   STAND   DOUBLE'         line 1 ALWAYS shows in [ ] what a tap does (4)
//   hint '▲▼ CHOOSE · TAP OK · 2×TAP MENU'  overlay on act line 2: hints / rules / hands (2)
//   SPLIT: imgD (dealer total drawn above it) │ imgA hands 1–2 │ imgB hands 3–4, no plr / dlr / bar.
//
// Brightness: each cascade sits right next to its DEALER / YOU text column. While
// the player decides, the message and the tap target are bright and the hand box is at 3; once
// the round settles the outcome (plr, 'WIN +10') is bright and the dealer's quip drops to 3 after
// its flash, so the result is the only bright thing besides the tap target. Banners (level, perk)
// stay bright.
import { cardPoints, isAce } from '../../domain/cards';
import { effectiveRules, isBroke, type GameState } from '../../domain/game';
import { evaluate } from '../../domain/hand';
import { insuranceStake, type Outcome } from '../../domain/payout';
import { isNatural, legalActions, roundReturns, roundStakes, type HandState, type RoundState } from '../../domain/round';
import { perkText, quipText, t, type Lang } from '../../i18n';
import { formatRatio, formatSigned } from '../../i18n/format';
import { LAYOUT_SPLIT, LAYOUT_SPLIT_TEXT, LAYOUT_TABLE, LAYOUT_TABLE_TEXT, textBox } from '../layouts';
import type { Expression } from '../raster/dealtron';
import { botPng, cascadePng, splitColumnsPng, type SplitCell, type TableCard } from '../sprites';
import type { HudRenderState, LayoutDescriptor, TextColor } from '../types';
import { fitLine, wrapText } from '../utils';
import { actionChoices, rulesSummary, selectorLine } from './action-bar';
import { boxPx, contextMenu, finalize, firstFit, fits, getTextWidth, joinFit, tabHeader } from './common';
import { rulesInForce } from './info';
import { statusBar } from './status-bar';
import { cardsColumn, cardsText } from './text-cards';
import type { MsgFx, ViewInput, ViewUi } from './types';

export type TablePhase = 'betting' | 'broke' | 'insurance' | 'player' | 'dealer' | 'result';

/** prompt: blinking '_' cursor · question / status: plain · result: brightness flash. */
export type MessageKind = 'prompt' | 'question' | 'status' | 'result';

export interface TableMessage {
  text: string;
  kind: MessageKind;
  /** Brightness once the micro-animation is over (default 4). */
  steady?: TextColor;
}

export function tablePhase(game: GameState, ui: Pick<ViewUi, 'pacingShown'>): TablePhase {
  const r = game.round;
  if (!r) return isBroke(game) ? 'broke' : 'betting';
  if (r.phase === 'insurance') return 'insurance';
  if (r.phase === 'player') return 'player';
  if (ui.pacingShown !== null) return 'dealer';
  return isBroke(game) ? 'broke' : 'result';
}

export function isSplitRound(game: GameState): boolean {
  return !!game.round && game.round.hands.length > 1;
}

export function tableLayout(game: GameState, textOnly: boolean): LayoutDescriptor {
  const hands = game.round?.hands.length ?? 1;
  if (hands > 1) return textOnly ? LAYOUT_SPLIT_TEXT : LAYOUT_SPLIT;
  return textOnly ? LAYOUT_TABLE_TEXT : LAYOUT_TABLE;
}

/** The layout has a message line (every table layout): the controller animates it. */
export function hasMessageLine(layout: LayoutDescriptor): boolean {
  return layout.text.some((d) => d.containerName === 'msg');
}

// ─────────────────────────── cards and totals ───────────────────────────

/** Dealer cards as shown: hole face down until the reveal, pacing shows a growing prefix. */
export function dealerVisible(round: RoundState, pacingShown: number | null): TableCard[] {
  if (round.phase !== 'settled') return [round.dealer[0], null];
  if (pacingShown === null) return [...round.dealer];
  if (pacingShown < 2) return [round.dealer[0], null];
  return round.dealer.slice(0, Math.min(pacingShown, round.dealer.length));
}

function totalText(lang: Lang, cards: readonly number[]): string {
  const v = evaluate(cards);
  return v.soft && v.total < 21 ? t(lang, 'hand.soft', { n: String(v.total) }) : String(v.total);
}

/**
 * Player hand description: 'SOFT 18', '20', 'BLACKJACK', 'BUST · 24', '21 · 5 CARDS'. A settled
 * natural shows '21': the result line below already says 'BLACKJACK 3:2 +15'.
 */
export function handText(lang: Lang, hand: HandState, settled: boolean): string {
  const v = evaluate(hand.cards);
  if (hand.surrendered) return t(lang, 'hand.surrender');
  if (isNatural(hand)) return settled ? String(v.total) : t(lang, 'hand.blackjack');
  if (v.bust) return t(lang, 'hand.bust', { n: String(v.total) });
  if (settled && hand.cards.length >= 5) return t(lang, 'hand.cards', { n: String(v.total), cards: String(hand.cards.length) });
  return totalText(lang, hand.cards);
}

function dealerLine2(lang: Lang, round: RoundState | null, pacingShown: number | null): string {
  if (!round) return t(lang, 'dlr.none');
  const up = round.dealer[0];
  if (round.phase !== 'settled' || (pacingShown !== null && pacingShown < 2)) {
    return t(lang, 'dlr.shows', { card: isAce(up) ? 'A' : String(cardPoints(up)) });
  }
  const cards = dealerVisible(round, pacingShown) as number[];
  const v = evaluate(cards);
  if (pacingShown === null && round.dealerBlackjack) return t(lang, 'hand.blackjack');
  if (v.bust) return t(lang, 'dlr.bust', { n: String(v.total) });
  return totalText(lang, cards);
}

const LOST: readonly Outcome[] = ['lose', 'bust', 'surrender'];

function roundNet(round: RoundState): number {
  return roundReturns(round) - roundStakes(round);
}

/** 'WIN +10', 'LOSE -10', 'BLACKJACK 3:2 +15', 'PUSH · BET BACK' (signed nets). */
function resultLine(lang: Lang, round: RoundState): string {
  const net = roundNet(round);
  const main = round.hands[0];
  const n = formatSigned(net, lang);
  if (net > 0) {
    if (main.outcome === 'blackjack') return t(lang, 'res.blackjack', { ratio: formatRatio(round.rulesSnapshot.blackjackPayout), n });
    return t(lang, 'res.win', { n });
  }
  if (net < 0) return t(lang, 'res.lose', { n });
  return t(lang, main.outcome === 'push' ? 'res.push' : 'res.even');
}

// ─────────────────────────── message line ───────────────────────────

function quipOf(input: ViewInput): { category: string; text: string } | null {
  const q = input.ui.banner?.quip ?? input.game.lastQuip;
  if (!q) return null;
  return { category: q.category, text: quipText(input.lang, q.category, q.index) };
}

/** '★ PERK UNLOCKED · PACK MULE ★' / '★ LEVEL 5 REACHED ★' for the last round's banner, else null. */
function bannerMessage(input: ViewInput): string | null {
  const { lang, ui } = input;
  if (ui.banner?.perk) return t(lang, 'msg.perk', { name: perkText(lang, ui.banner.perk, 'name') });
  if (ui.banner?.levelUp) return t(lang, 'msg.levelUp', { n: String(ui.banner.levelUp) });
  return null;
}

/** The message for the current phase (without micro-animation), `> ` prompt included. */
export function tableMessage(input: ViewInput): TableMessage {
  const { game, lang, ui } = input;
  const phase = tablePhase(game, ui);
  const round = game.round;
  const say = (text: string, kind: MessageKind): TableMessage => ({ text: `> ${text}`, kind });
  switch (phase) {
    case 'betting': {
      // A perk earned by a refill (no round on the table) is announced like a round's.
      const banner = ui.banner?.perk ? bannerMessage(input) : null;
      return banner ? say(banner, 'result') : say(t(lang, 'msg.bet'), 'prompt');
    }
    case 'insurance': {
      const r = round as RoundState;
      if (isNatural(r.hands[0])) return say(t(lang, 'msg.evenMoney'), 'question');
      return say(t(lang, 'msg.insurance', { n: insuranceStake(r.hands[0].bet) }), 'question');
    }
    case 'player': {
      const r = round as RoundState;
      if (r.hands.length > 1) return say(t(lang, 'msg.handTurn', { n: String(r.active + 1) }), 'prompt');
      const q = quipOf(input);
      return say(q && q.category === 'deal' ? q.text : quipText(lang, 'deal', 0), 'prompt');
    }
    case 'dealer': {
      const r = round as RoundState;
      const shown = Math.max(2, ui.pacingShown ?? 2);
      const now = evaluate(r.dealer.slice(0, shown)).total;
      if (shown <= 2) return say(t(lang, 'msg.reveal', { n: String(now) }), 'status');
      const before = evaluate(r.dealer.slice(0, shown - 1)).total;
      return say(t(lang, 'msg.draws', { from: String(before), to: String(now) }), 'status');
    }
    case 'broke': {
      const q = quipOf(input);
      return say(q && q.category === 'broke' ? q.text : t(lang, 'msg.broke'), 'result');
    }
    case 'result': {
      // Perk first (the rarer event), then the level; the level also shows in the bar.
      const banner = bannerMessage(input);
      if (banner) return say(banner, 'result');
      const q = quipOf(input);
      // A refill leaves the old 'broke' quip behind: back to the bet prompt.
      if (!q || q.category === 'deal' || q.category === 'broke') return say(t(lang, 'msg.bet'), 'prompt');
      // The outcome (plr) is the headline: the quip settles at 3 after its flash.
      return { ...say(q.text, 'result'), steady: 3 };
    }
  }
}

/** Applies the typing / cursor animation to a message. */
export function messageWithFx(msg: TableMessage, fx: MsgFx | null): string {
  const cursorWanted = msg.kind === 'prompt';
  if (!fx) return cursorWanted ? `${msg.text}_` : msg.text;
  const chars = Array.from(msg.text);
  const chunks = Math.max(1, fx.chunks);
  const chunk = Math.max(1, Math.min(chunks, fx.chunk));
  let shown = msg.text;
  if (chunk < chunks) {
    let cut = Math.ceil((chars.length * chunk) / chunks);
    // Prefer to stop after a word.
    const space = chars.lastIndexOf(' ', cut);
    if (space > 2) cut = space;
    shown = chars.slice(0, Math.max(2, cut)).join('').trimEnd();
  }
  return cursorWanted && fx.cursor ? `${shown}_` : shown;
}

// ─────────────────────────── action bar: line 1 (what a tap does) ───────────────────────────

/** '[ DEAL 30 ]   ▲▼ BET': the tap target and the swipe that changes it (the limits are in plr). */
function dealLine(input: ViewInput, px: number): string {
  const { game, lang } = input;
  return joinFit([`[ ${t(lang, 'act.deal', { bet: game.bet })} ]`, t(lang, 'act.betHint')], '   ', px);
}

function insuranceLine(input: ViewInput, round: RoundState, px: number): string {
  const { lang, ui } = input;
  const even = isNatural(round.hands[0]);
  const stake = insuranceStake(round.hands[0].bet);
  const yes = even
    ? { full: t(lang, 'act.evenMoney'), short: t(lang, 'act.evenMoney.short') }
    : { full: t(lang, 'act.insure', { n: stake }), short: t(lang, 'act.insure.short', { n: stake }) };
  return selectorLine([{ full: t(lang, 'act.no'), short: t(lang, 'act.no') }, yes], ui.insuranceYes ? 1 : 0, px);
}

export function selectedAction(game: GameState, actionIndex: number) {
  const round = game.round;
  if (!round || round.phase !== 'player') return null;
  const legal = legalActions(round, game.caps);
  if (legal.length === 0) return null;
  const i = ((actionIndex % legal.length) + legal.length) % legal.length;
  return { legal, index: i, action: legal[i] };
}

function actionsLine(input: ViewInput, px: number): string {
  const sel = selectedAction(input.game, input.ui.actionIndex);
  if (!sel) return '';
  return selectorLine(actionChoices(input.lang, sel.legal), sel.index, px);
}

function refillLine(input: ViewInput): string {
  return `[ ${t(input.lang, 'act.refill', { n: effectiveRules(input.game).refillCaps })} ]`;
}

/** Line 1 of the action bar: always the tap target in [ ] (deal, action, insurance, skip, scavenge). */
function actLine(input: ViewInput, phase: TablePhase, px: number): string {
  const { lang, game } = input;
  switch (phase) {
    case 'insurance':
      return insuranceLine(input, game.round as RoundState, px);
    case 'player':
      return actionsLine(input, px);
    case 'dealer':
      return firstFit([`[ ${t(lang, 'act.skip')} ]   ${t(lang, 'act.dealer')}`, `[ ${t(lang, 'act.skip')} ]`], px);
    case 'broke':
      return refillLine(input);
    default:
      return dealLine(input, px);
  }
}

// ─────────────────────────── action bar: hint line (dim) ───────────────────────────

/** Gesture hints of a phase. */
function gestureHint(lang: Lang, phase: TablePhase): string {
  switch (phase) {
    case 'insurance':
      return t(lang, 'hint.insurance');
    case 'player':
      return t(lang, 'hint.turn');
    case 'dealer':
      return t(lang, 'hint.dealer');
    case 'broke':
      return t(lang, 'hint.broke');
    default:
      return t(lang, 'hint.bet');
  }
}

/** '> MINIMUM BET: 10 CAPS' after a bet swipe at the table limit, else null. */
function limitLine(input: ViewInput, px: number): string | null {
  const note = input.ui.limitNote;
  if (!note) return null;
  const rules = effectiveRules(input.game);
  return note === 'min'
    ? firstFit([t(input.lang, 'hint.minBet', { n: rules.minBet })], px)
    : firstFit([t(input.lang, 'hint.maxBet', { n: rules.maxBet })], px);
}

/**
 * A fresh perk: 'LEVEL 5 REACHED · HAULED IT ALL HOME · TAP DEAL'. The name is on the message line;
 * the hint gives the perk's punchline (its condition reads like a new objective right after the
 * unlock), without the final period so it joins the ' · ' list cleanly.
 */
function perkHint(input: ViewInput, px: number): string | null {
  const { lang, ui } = input;
  const perk = ui.banner?.perk;
  if (!perk || !ui.resultFocus) return null;
  const parts = [perkText(lang, perk, 'desc').replace(/\.$/, ''), t(lang, 'hint.tapDeal')];
  if (ui.banner?.levelUp) parts.unshift(t(lang, 'hint.level', { n: String(ui.banner.levelUp) }));
  return joinFit(parts, ' · ', px);
}

function hintLine(input: ViewInput, phase: TablePhase, px: number): string {
  const { lang, ui, game } = input;
  const limit = limitLine(input, px);
  if (limit) return limit;
  if (ui.showRules && phase !== 'dealer') return rulesSummary(lang, rulesInForce(game), px);
  if (phase === 'result' || phase === 'betting') {
    const perk = perkHint(input, px);
    if (perk) return perk;
    const levelQuip = phase === 'result' && ui.resultFocus && ui.banner?.levelUp && ui.banner.quip?.category === 'levelUp';
    if (levelQuip) return fitLine(`> ${quipText(lang, 'levelUp', ui.banner!.quip!.index)}`, px);
  }
  return firstFit([gestureHint(lang, phase)], px);
}

// ─────────────────────────── split ───────────────────────────

function lostHand(h: HandState, settledVisible: boolean): boolean {
  if (h.surrendered || evaluate(h.cards).bust) return true;
  return settledVisible && h.outcome !== undefined && LOST.includes(h.outcome);
}

/** Card brightness of a split hand: active 1, waiting 0.3, lost 0.25 (clear on hardware too). */
export const SPLIT_DIM_IDLE = 0.3;
export const SPLIT_DIM_LOST = 0.25;

function handDim(round: RoundState, i: number, phase: TablePhase): number {
  const h = round.hands[i];
  if (phase === 'player') return i === round.active ? 1 : lostHand(h, false) ? SPLIT_DIM_LOST : SPLIT_DIM_IDLE;
  return lostHand(h, phase !== 'dealer') ? SPLIT_DIM_LOST : 1;
}

/** Per hand: its total while playing, its signed net once settled. */
function splitValues(input: ViewInput, round: RoundState, phase: TablePhase): string[] {
  const settled = phase === 'result' || phase === 'broke';
  return round.hands.map((h) => (settled ? formatSigned((h.returned ?? 0) - h.bet, input.lang) : String(evaluate(h.cards).total)));
}

/** '▶ HAND 1: 18 │ HAND 2: 8' (or the compact 'HANDS ▶ 1: 18 · 2: 8' when 4 hands do not fit). */
export function splitSummary(input: ViewInput, round: RoundState, phase: TablePhase, px: number): { full: string; compact: string } {
  const { lang } = input;
  const values = splitValues(input, round, phase);
  const marker = (i: number) => (phase === 'player' && i === round.active ? '▶ ' : '');
  const full = values.map((v, i) => `${marker(i)}${t(lang, 'split.hand', { n: String(i + 1), total: v })}`).join(' │ ');
  const compact = `${t(lang, 'split.hands')} ${values.map((v, i) => `${marker(i)}${i + 1}: ${v}`).join(' · ')}`;
  return { full: fits(full, px) ? full : compact, compact };
}

/** The gesture hint that says what a tap does ('TAP OK', 'TOCA SALTAR'): kept on every split hint. */
function tapGesture(lang: Lang, gestures: readonly string[]): string | undefined {
  const tap = `${t(lang, 'gesture.tap')} `;
  return gestures.find((g) => g.startsWith(tap));
}

/**
 * Split hint line: the hands summary, then as many gesture hints as fit. On SPLIT (3–4 hands, no
 * message line) a fresh perk / level takes the line while the result has the focus.
 */
function splitHint(input: ViewInput, round: RoundState, phase: TablePhase, px: number, withMsg: boolean): string {
  const { lang, ui, game } = input;
  const limit = limitLine(input, px);
  if (limit) return limit;
  if (ui.showRules && phase !== 'dealer') return rulesSummary(lang, rulesInForce(game), px);
  if (!withMsg && ui.resultFocus && (phase === 'result' || phase === 'broke')) {
    const banner = bannerMessage(input);
    if (banner) return fitLine(banner, px);
  }
  const { full, compact } = splitSummary(input, round, phase, px);
  const gestures = gestureHint(lang, phase).split(' · ');
  const tap = tapGesture(lang, gestures);
  // Every candidate keeps the tap gesture: gestures are dropped from the end, the tap one stays;
  // with no room left, the compact summary, and last the tap gesture alone (the cells show each
  // hand's total anyway).
  const sets: string[] = [];
  for (let n = gestures.length; n >= 0; n--) {
    const parts = gestures.slice(0, n);
    if (tap && !parts.includes(tap)) parts.push(tap);
    const joined = parts.join(' · ');
    if (joined && !sets.includes(joined)) sets.push(joined);
  }
  const candidates: string[] = [];
  for (const summary of [full, compact]) for (const g of sets) candidates.push(`${summary}   ${g}`);
  candidates.push(tap ?? gestures.join(' · '));
  return firstFit(candidates, px);
}

function splitCell(round: RoundState, i: number, phase: TablePhase): SplitCell {
  const h = round.hands[i];
  const settled = phase === 'result' || phase === 'broke';
  return {
    cards: h.cards,
    label: String(i + 1),
    active: phase === 'player' && i === round.active,
    dim: handDim(round, i, phase),
    // Language-free numbers: '18' while playing, '+10' / '-10' once settled ('.' / ',' grouping off).
    value: settled ? formatSigned((h.returned ?? 0) - h.bet, 'en').replace(/,/g, '') : String(evaluate(h.cards).total),
    bet: h.bet,
    doubled: h.doubled,
  };
}

/** Split columns: hands 1–2 in imgA (group 0), hands 3–4 in imgB (group 1). */
export function splitGroup(handIndex: number): 0 | 1 {
  return handIndex < 2 ? 0 : 1;
}

function splitCells(round: RoundState, phase: TablePhase, group: 0 | 1): (SplitCell | null)[] {
  return [0, 1].map((k) => {
    const i = group * 2 + k;
    return i < round.hands.length ? splitCell(round, i, phase) : null;
  });
}

/**
 * One line per hand ('▶1 10♠ 2♥ A♣'). A hand too long for the box drops its oldest cards behind a
 * leading '…', so the newest cards (the ones that matter) stay visible.
 */
export function splitHandLine(hand: HandState, index: number, active: boolean, px: number): string {
  const head = `${active ? '▶' : ' '}${index + 1} `;
  let cards: number[] = [...hand.cards];
  let line = `${head}${cardsText(cards)}`;
  while (getTextWidth(line) > px && cards.length > 1) {
    cards = cards.slice(1);
    line = `${head}…${cardsText(cards)}`;
  }
  return fitLine(line, px);
}

function splitTextBlock(round: RoundState, phase: TablePhase, group: 0 | 1, px: number): string {
  const lines: string[] = [];
  round.hands.forEach((h, i) => {
    if (splitGroup(i) !== group) return;
    lines.push(splitHandLine(h, i, phase === 'player' && i === round.active, px));
  });
  return lines.join('\n') || ' ';
}

/** The dealer's visible total for the split-mode header ('' before the deal). */
function dealerHeaderValue(cards: readonly TableCard[]): string {
  const shown = cards.filter((c): c is number => c !== null);
  return shown.length ? String(evaluate(shown).total) : '';
}

// ─────────────────────────── compose ───────────────────────────

/** The game whose caps / streak / XP the header and bar show (pre-settlement while pacing). */
function bankOf(input: ViewInput, phase: TablePhase): GameState {
  return phase === 'dealer' && input.pacingBase ? input.pacingBase : input.game;
}

/** DEALTRON: smug while the player is broke (asleep stays asleep). */
function botExpression(input: ViewInput, phase: TablePhase): Expression {
  if (phase === 'broke' && input.ui.expression !== 'sleep') return 'smug';
  return input.ui.expression;
}

export function composeTable(input: ViewInput): HudRenderState {
  const { game, lang, ui, textOnly } = input;
  const round = game.round;
  const phase = tablePhase(game, ui);
  const split = isSplitRound(game);
  const layout = tableLayout(game, textOnly);
  const has = (name: string) => layout.text.some((d) => d.containerName === name);
  const px = (name: string) => boxPx(layout, name);
  const pacing = phase === 'dealer' ? ui.pacingShown : null;
  const settledView = phase === 'result' || phase === 'broke';

  const contents: Record<string, string> = {};
  const colors: Record<string, TextColor> = {};
  const images: Record<string, number[] | null> = {};

  contents.hdr = tabHeader(lang, 'table', t(lang, 'hdr.caps', { n: bankOf(input, phase).caps }), px('hdr'));
  contents.dlr = `${t(lang, 'dlr.title')}\n${dealerLine2(lang, round, pacing)}`;
  const dealerCards = round ? dealerVisible(round, pacing) : [];

  if (has('msg')) {
    // Message line with its micro-animation.
    const msg = tableMessage(input);
    contents.msg = messageWithFx(msg, ui.msgFx);
    colors.msg = ui.msgFx?.flash ?? msg.steady ?? 4;
  }
  // The hand box: bright while it is the thing to act on (bet stepper) or the outcome; 3 while
  // the player decides (the message and the tap target lead).
  if (has('plr')) colors.plr = phase === 'betting' || phase === 'result' ? 4 : 3;

  // Action bar: line 1 bright (tap target), hints on the dim overlay (or act line 2 when the
  // layout has no room for the overlay: TABLE_TEXT).
  const actPx = px('act');
  const line1 = actLine(input, phase, actPx);
  const hint = split ? splitHint(input, round as RoundState, phase, actPx, has('msg')) : hintLine(input, phase, actPx);
  if (has('hint')) {
    contents.act = line1;
    contents.hint = hint;
  } else {
    contents.act = `${line1}\n${hint}`;
  }

  if (!split) {
    const hand = round?.hands[0];
    if (!round || !hand) {
      // Betting: the title carries the table limits, line 2 the stepper. Broke: no stepper.
      const rules = effectiveRules(game);
      // Narrow column (3 lines): title, stepper, table limits.
      const limits = firstFit([t(lang, 'act.limits', { min: rules.minBet, max: rules.maxBet })], px('plr'));
      contents.plr =
        phase === 'broke'
          ? `${t(lang, 'plr.betTitle')}\n${t(lang, 'plr.betNone')}`
          : `${t(lang, 'plr.betTitle')}\n${t(lang, 'plr.betPick', { bet: game.bet })}\n${limits}`;
    } else {
      // Line 1: who and the hand; lines 2–3: the stake or the outcome (wrapped, never cut).
      const top = t(lang, 'plr.you', { hand: handText(lang, hand, settledView) });
      const bottom = settledView ? resultLine(lang, round) : t(lang, hand.doubled ? 'plr.betDoubled' : 'plr.bet', { bet: hand.bet });
      const plrPx = px('plr');
      const head = fits(top, plrPx) ? [top] : wrapText(top, plrPx, 2);
      const tail = wrapText(bottom, plrPx, 3 - head.length);
      contents.plr = [...head, ...tail].join('\n');
    }
    if (textOnly) {
      const a = textBox(layout, 'cardsA');
      contents.cardsA = round && hand ? cardsColumn(hand.cards, a.px, a.lines) : ' ';
    } else {
      images.imgA = cascadePng(hand ? hand.cards : [], { scanlines: input.scanlines });
    }
  } else {
    const r = round as RoundState;
    if (textOnly) {
      contents.cardsA = splitTextBlock(r, phase, 0, px('cardsA'));
      contents.cardsB = splitTextBlock(r, phase, 1, px('cardsB'));
    } else {
      images.imgA = splitColumnsPng(splitCells(r, phase, 0), input.scanlines);
      images.imgB = splitColumnsPng(splitCells(r, phase, 1), input.scanlines);
    }
  }

  if (textOnly) {
    const d = textBox(layout, 'cardsD');
    contents.cardsD = round ? cardsColumn(dealerCards, d.px, d.lines) : ' ';
  } else {
    // In SPLIT the dealer column has no text beside it: its total is drawn above the cascade.
    const dealerValue = split ? dealerHeaderValue(dealerCards) : undefined;
    images.imgD = cascadePng(dealerCards, { scanlines: input.scanlines, dealerValue });
    if (layout.image.some((i) => i.containerName === 'imgBot')) images.imgBot = botPng(botExpression(input, phase), input.scanlines);
  }
  if (has('bar')) {
    contents.bar = statusBar(bankOf(input, phase), lang, px('bar'), settledView && ui.resultFocus ? ui.banner?.xp : undefined);
  }

  let imagePriority: string[];
  if (phase === 'dealer') imagePriority = ['imgD'];
  else if (split && round) imagePriority = splitGroup(round.active) === 0 ? ['imgA', 'imgB', 'imgD'] : ['imgB', 'imgA', 'imgD'];
  else imagePriority = ['imgA', 'imgD', 'imgBot'];

  return {
    screen: 'table',
    variant: phase,
    layout,
    textContents: finalize(layout, contents),
    textColors: colors,
    images,
    menu: contextMenu(lang),
    imagePriority,
  };
}
