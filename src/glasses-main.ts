// Glasses HUD bootstrap: waits for the bridge, then wires HudSession + InputMapper + the game
// controller to the shared GameStore. The first render is the typed BOOT text (never a black
// screen). Without a bridge (plain browser) the app runs web-only: the phone UI still works.
import { waitForEvenAppBridge } from '@evenrealities/even_hub_sdk';
import { devParams, gameStore } from './app-store';
import { ImageHealth } from './glasses/image-health';
import { InputMapper } from './glasses/input';
import { wlog, wwarn } from './glasses/log';
import { HudSession } from './glasses/session';
import { GameController } from './runtime/controller';

async function main(): Promise<void> {
  let bridge: Awaited<ReturnType<typeof waitForEvenAppBridge>>;
  try {
    bridge = await waitForEvenAppBridge();
  } catch (error) {
    wwarn('bridge unavailable, running in web-only mode', error);
    return;
  }

  let controller: GameController | null = null;
  const health = new ImageHealth({
    log: wlog,
    onChange: (healthy) => {
      wlog(`image health changed healthy=${healthy ? 1 : 0}`);
      controller?.refresh();
    },
  });
  const session = new HudSession(bridge, { health });
  const input = new InputMapper();
  controller = new GameController({
    store: gameStore,
    session,
    bridge,
    health,
    boot: devParams.boot,
    navigatorLanguage: typeof navigator !== 'undefined' ? navigator.language : undefined,
    log: wlog,
  });

  bridge.onEvenHubEvent((event) => {
    try {
      controller?.handle(input.map(event));
    } catch (error) {
      wwarn('event handling failed', error);
    }
  });

  controller.start();
  wlog('ready');
}

void main();
