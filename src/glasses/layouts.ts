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
      text(2, 'actions', 8, 244, 560, 38),
      ...(split
        ? [text(3, 'bet', 16, 92, 266, 32), text(4, 'bet2', 294, 92, 266, 32)]
        : [text(3, 'bet', 16, 92, 544, 32)]),
      text(5, 'balance', 10, 6, 128, 30),
      text(6, 'note', 438, 6, 128, 82),
      text(7, 'badge', 10, 36, 128, 54),
    ],
    image: [
      tile(8, 'dealer', 144, 2, 288, 86),
      ...(split
        ? [tile(9, 'first', 16, 126, 266, 110), tile(10, 'second', 294, 126, 266, 110)]
        : [tile(9, 'first', 144, 126, 288, 110)]),
    ],
  };
}
