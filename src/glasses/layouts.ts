import type { LayoutDescriptor, TextDescriptor } from './types';

function text(id: number, name: string, x: number, y: number, width: number, height = 30): TextDescriptor {
  return {
    containerID: id,
    containerName: name,
    xPosition: x,
    yPosition: y,
    width,
    height,
    zOrderIndex: id,
    isEventCapture: id === 1 ? 1 : 0,
    borderColor: 0,
    borderRadius: 0,
    borderWidth: 0,
    paddingLength: 0,
  };
}
function tile(id: number, name: string, x: number, y: number, width: number, height: number) {
  return { containerID: id, containerName: name, xPosition: x, yPosition: y, width, height, zOrderIndex: id };
}
const capture = text(1, 'input', 0, 0, 576, 288);
export const fallback: LayoutDescriptor = {
  key: 'text',
  list: [],
  image: [],
  text: [capture, text(2, 'body', 12, 10, 552, 270)],
};
export function tableLayout(split: boolean): LayoutDescriptor {
  return {
    key: split ? 'split' : 'table',
    list: [],
    text: [
      capture,
      text(2, 'balance', 8, 6, 136, 68),
      text(3, 'note', 435, 6, 138, 122),
      text(4, 'badge', 8, 90, 132, 48),
    ],
    image: [
      tile(5, 'dealer', 144, 0, 288, 94),
      ...(split
        ? [tile(6, 'first', 38, 94, 246, 144), tile(7, 'second', 292, 94, 246, 144)]
        : [tile(6, 'first', 144, 94, 288, 144)]),
      tile(8, 'buttons', 144, 240, 288, 46),
    ],
  };
}
