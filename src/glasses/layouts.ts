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
      text(2, 'balance', 10, 8, 128, 66),
      text(3, 'note', 438, 8, 128, 96),
      text(4, 'badge', 10, 82, 128, 56),
    ],
    image: [
      tile(5, 'dealer', 144, 2, 288, 90),
      ...(split
        ? [
            tile(6, 'first', 16, 92, 266, 140),
            tile(7, 'second', 294, 92, 266, 140),
            tile(8, 'buttons', 144, 234, 288, 52),
          ]
        : [
            tile(6, 'first', 144, 92, 288, 140),
            tile(7, 'buttons', 16, 234, 272, 52),
            tile(8, 'buttons2', 288, 234, 272, 52),
          ]),
    ],
  };
}
