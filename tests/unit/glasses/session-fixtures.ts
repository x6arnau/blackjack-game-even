// Synthetic layouts exercise the generic serial queue independently of game design.
import type { LayoutDescriptor } from '../../../src/glasses/types';
function fixture(key: string, images: string[] = []): LayoutDescriptor {
  return {
    key,
    list: [],
    text: ['hdr', 'body', 'msg', 'act', 'foot'].map((containerName, i) => ({
      containerID: i + 1,
      containerName,
      xPosition: 0,
      yPosition: i * 32,
      width: 576,
      height: 32,
      borderWidth: 0,
      borderColor: 0,
      borderRadius: 0,
      paddingLength: 0,
      isEventCapture: i === 0 ? 1 : 0,
      textColor: 4,
    })),
    image: images.map((containerName, i) => ({
      containerName,
      containerID: i + 6,
      xPosition: i * 80,
      yPosition: 160,
      width: 80,
      height: 80,
    })),
  };
}
export const LAYOUT_BOOT = fixture('boot'),
  LAYOUT_INFO = fixture('info'),
  LAYOUT_PERKS = fixture('perks', ['imgPerk']);
export const LAYOUT_TABLE = fixture('table', ['imgD', 'imgBot', 'imgA']),
  LAYOUT_SPLIT = fixture('split', ['imgD', 'imgA', 'imgB']);
export const LAYOUT_TABLE_TEXT = fixture('text');
