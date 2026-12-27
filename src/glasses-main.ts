import { DeviceModel, DeviceConnectType, waitForEvenAppBridge } from '@evenrealities/even_hub_sdk';
import { gameStore } from './app-store';
import { GameController } from './runtime/controller';
import { wlog, wwarn } from './glasses/log';

async function main() {
  const bridge = await waitForEvenAppBridge();
  const controller = new GameController(bridge, gameStore);
  let sn: string | undefined;
  let request = 0;
  let retry: ReturnType<typeof setTimeout>;
  const update = (connected: boolean) => {
    clearTimeout(retry);
    controller.connection(connected);
    if (!connected) retry = setTimeout(check, 3000);
  };
  async function check() {
    const id = ++request;
    try {
      const device = await bridge.getDeviceInfo();
      if (id !== request) return;
      sn = device?.model === DeviceModel.G2 ? device.sn : undefined;
      update(device?.model === DeviceModel.G2 && device.status.connectType === DeviceConnectType.Connected);
    } catch (e) {
      if (id === request) update(false);
      wwarn('Device unavailable', e);
    }
  }
  bridge.onDeviceStatusChanged((status) => {
    if (!sn || sn !== status.sn) {
      void check();
      return;
    }
    request++;
    update(status.connectType === DeviceConnectType.Connected);
  });
  bridge.onEvenHubEvent((event) => controller.input(event, check));
  await check();
  wlog('ready');
}
void main().catch((e) => wwarn('Bridge unavailable', e));
