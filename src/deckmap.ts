/**
Mapping between board sounds and the Stream Deck's physical keys.

Sounds with an emoji are assigned to the 15 main keys in visual reading
order (top-left to bottom-right); sounds without an emoji are not mapped.
The physical layout is the driver's KEY_LAYOUT, whose rows read
[13 10 7 4 1] / [14 11 8 5 2] / [15 12 9 6 3] on the device.
*/

import { KEY_LAYOUT } from '@h-arnold/streonor-s15-webhid';
import { getSounds } from './config';

export interface DeckMapping {
  readonly wireKey: number;
  /**
  Zero-based visual row (top to bottom) of the key on the deck.
  */
  readonly row: number;
  /**
  Zero-based visual column (left to right) of the key on the deck.
  */
  readonly col: number;
  readonly soundId: string;
}

const COLUMNS = KEY_LAYOUT[0]?.length ?? 5;

/**
Main keys in visual reading order, top-left to bottom-right.
*/
const DECK_KEY_ORDER: readonly number[] = KEY_LAYOUT.flat();

export const getDeckMappings = (): DeckMapping[] => {
  const mappings: DeckMapping[] = [];
  const mapped = getSounds().filter((sound) => sound.emoji !== undefined && sound.emoji !== '');

  let index = 0;
  for (const sound of mapped) {
    const wireKey = DECK_KEY_ORDER[index];
    if (wireKey === undefined) {
      break;
    }
    mappings.push({
      wireKey,
      row: Math.floor(index / COLUMNS),
      col: index % COLUMNS,
      soundId: sound.id,
    });
    index += 1;
  }
  return mappings;
};
