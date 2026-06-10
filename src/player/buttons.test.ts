import { describe, expect, it } from 'vitest';
import type { APIButtonComponentWithCustomId } from 'discord.js';
import { ButtonIds, buildPlayerButtons, buildQueueNavRow, isPlayerButton } from './buttons.js';

function buttonsOf(row: { toJSON(): { components: unknown[] } }): APIButtonComponentWithCustomId[] {
  return row.toJSON().components as APIButtonComponentWithCustomId[];
}

describe('buildPlayerButtons', () => {
  it('builds two rows: transport controls and queue', () => {
    const [row1, row2] = buildPlayerButtons(false);
    expect(buttonsOf(row1).map((b) => b.custom_id)).toEqual([
      ButtonIds.pauseResume,
      ButtonIds.skip,
      ButtonIds.stop,
      ButtonIds.shuffle,
      ButtonIds.loop,
    ]);
    expect(buttonsOf(row2).map((b) => b.custom_id)).toEqual([ButtonIds.queue]);
  });

  it('labels the first button Pause while playing and Resume while paused', () => {
    expect(buttonsOf(buildPlayerButtons(false)[0])[0].label).toBe('Pause');
    expect(buttonsOf(buildPlayerButtons(true)[0])[0].label).toBe('Resume');
  });

  it('can disable every button', () => {
    for (const row of buildPlayerButtons(false, true)) {
      for (const button of buttonsOf(row)) expect(button.disabled).toBe(true);
    }
  });
});

describe('buildQueueNavRow', () => {
  it('disables prev on the first page only', () => {
    const buttons = buttonsOf(buildQueueNavRow(1, 3));
    expect(buttons[0].disabled).toBe(true);
    expect(buttons[1].disabled).toBe(false);
  });

  it('disables next on the last page only', () => {
    const buttons = buttonsOf(buildQueueNavRow(3, 3));
    expect(buttons[0].disabled).toBe(false);
    expect(buttons[1].disabled).toBe(true);
  });

  it('encodes target pages in the custom ids', () => {
    const buttons = buttonsOf(buildQueueNavRow(2, 3));
    expect(buttons[0].custom_id).toBe(`${ButtonIds.queuePagePrefix}1`);
    expect(buttons[1].custom_id).toBe(`${ButtonIds.queuePagePrefix}3`);
  });
});

describe('isPlayerButton', () => {
  it('matches only this bot\'s player buttons', () => {
    expect(isPlayerButton(ButtonIds.skip)).toBe(true);
    expect(isPlayerButton(`${ButtonIds.queuePagePrefix}2`)).toBe(true);
    expect(isPlayerButton('something:else')).toBe(false);
  });
});
