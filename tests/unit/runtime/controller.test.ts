import { afterEach, expect, it, vi } from 'vitest';
import { GameController } from '../../../src/runtime/controller';
import { GameStore } from '../../../src/store/game-store';
import { memoryBackend } from '../../../src/store/storage';
import { seededRng } from '../../../src/domain/rng';
import { cards } from '../domain/helpers';
import {
  type EvenAppBridge,
  type EvenHubEvent,
  OsEventTypeList as E,
  ImageRawDataUpdateResult,
} from '@evenrealities/even_hub_sdk';

afterEach(() => vi.useRealTimers());
it('uses one startup, cycles focus via native text without image sends, and opens system exit from play', async () => {
  vi.useFakeTimers();
  const g = new GameStore(memoryBackend(), seededRng(1), 'en', { stack: cards('8S TH 6C 8D 5C') });
  const bridge = {
    createStartUpPageContainer: vi.fn(async () => 0),
    rebuildPageContainer: vi.fn(async () => true),
    textContainerUpgrade: vi.fn(async () => true),
    updateImageRawData: vi.fn(async () => ImageRawDataUpdateResult.success),
    shutDownPageContainer: vi.fn(async () => true),
  };
  const ctl = new GameController(bridge as unknown as EvenAppBridge, g);
  const input = (eventType: E) => ctl.input({ sysEvent: { eventType } } as EvenHubEvent, async () => {});
  ctl.connection(true);
  await vi.advanceTimersByTimeAsync(250);
  input(E.CLICK_EVENT);
  await vi.advanceTimersByTimeAsync(250);
  const imagesBeforeScroll = bridge.updateImageRawData.mock.calls.length;
  const textsBeforeScroll = bridge.textContainerUpgrade.mock.calls.length;
  for (let i = 0; i < 36; i++) {
    input(E.SCROLL_BOTTOM_EVENT);
    await vi.advanceTimersByTimeAsync(200);
  }
  expect(bridge.textContainerUpgrade.mock.calls.length - textsBeforeScroll).toBe(36);
  expect(bridge.updateImageRawData.mock.calls.length).toBe(imagesBeforeScroll);
  expect(bridge.createStartUpPageContainer).toHaveBeenCalledTimes(1);
  expect(g.getSnapshot().game.balance).toBe(990);
  input(E.DOUBLE_CLICK_EVENT);
  expect(bridge.shutDownPageContainer).toHaveBeenCalledWith(1);
  await vi.advanceTimersByTimeAsync(250);
  const sends = bridge.updateImageRawData.mock.calls.length;
  g.act('hit', g.getSnapshot().revision, 'phone');
  await vi.advanceTimersByTimeAsync(250);
  expect(bridge.updateImageRawData.mock.calls.length).toBeGreaterThan(sends);
  input(E.DOUBLE_CLICK_EVENT);
  input(E.SYSTEM_EXIT_EVENT);
  await vi.advanceTimersByTimeAsync(250);
  ctl.connection(true);
  expect(g.getSnapshot().connected).toBe(false);
});
