import { dice, restSheet, roll } from '@dungeon-manager/host';
import { describe, expect, it } from 'vitest';
import { drawSteelSystem } from './system';
import {
  drawSteelData,
  newDrawSteelSheet,
  powerRollBonus,
  powerRollOutcome,
  powerTier,
  recoveryValue,
  skillId,
  spendRecovery,
  staminaState,
  withDrawSteel,
} from './rules';

const hero = () => newDrawSteelSheet('Hero');

describe('Draw Steel rules', () => {
  it('finds the power roll tier, a natural 19 or 20 always tier 3', () => {
    expect([powerTier(11), powerTier(12), powerTier(16), powerTier(17)]).toEqual([1, 2, 2, 3]);
    expect(powerTier(14, 19)).toBe(3);
  });

  it('names the tier of 2d10 rolls only', () => {
    const result = { ...roll(dice(2, 10, 3)), groups: [{ rolls: [5, 6], kept: [true, true] }], total: 14 };
    expect(powerRollOutcome(result)).toBe('Tier 2');
    expect(powerRollOutcome({ ...result, groups: [{ rolls: [10, 9], kept: [true, true] }], total: 22 })).toBe(
      'Tier 3 · critical',
    );
    expect(powerRollOutcome(roll(dice(1, 20, 3)))).toBeNull();
  });

  it('uses the highest characteristic an ability names', () => {
    const sheet = { ...hero(), attributes: { might: 1, agility: 3 } };
    expect(powerRollBonus(sheet, { name: 'X', characteristics: ['might', 'agility'] })).toBe(3);
    expect(powerRollBonus(sheet, { name: 'X' })).toBeNull();
  });

  it('marks winded, dying and dead', () => {
    const sheet = hero(); // stamina 20, winded at 10
    const at = (current: number, kind: 'character' | 'creature' = 'character') =>
      staminaState({ ...sheet, kind, hitPoints: { ...sheet.hitPoints, current } });
    expect([at(11), at(10), at(0), at(-10), at(0, 'creature')]).toEqual([null, 'Winded', 'Dying', 'Dead', 'Dead']);
  });

  it('spends a recovery for a third of the stamina, from 0 when dying', () => {
    const sheet = { ...hero(), hitPoints: { current: -3, max: 21, temp: 0 } };
    expect(recoveryValue(21)).toBe(7);
    const next = spendRecovery(sheet)!;
    expect(next.hitPoints.current).toBe(7);
    expect(drawSteelData(next).recoveries).toEqual({ max: 8, used: 1 });
    const empty = { ...sheet, ...withDrawSteel(sheet, { recoveries: { max: 1, used: 1 } }) };
    expect(spendRecovery(empty)).toBeNull();
  });

  it('restores stamina and recoveries and turns victories into XP at a respite', () => {
    let sheet = { ...hero(), hitPoints: { current: 4, max: 20, temp: 0 } };
    sheet = { ...sheet, ...withDrawSteel(sheet, { recoveries: { max: 8, used: 3 }, victories: 2 }) };
    const result = restSheet(sheet, 'long', drawSteelSystem);
    expect(result.sheet.hitPoints.current).toBe(20);
    expect(drawSteelData(result.sheet).recoveries?.used).toBe(0);
    expect(drawSteelData(result.sheet).victories).toBe(0);
    expect(result.sheet.xp).toBe(2);
    expect(result.restored).toEqual(['Hit points', 'Recoveries', 'Victories as 2 XP']);
  });

  it('keys skills in camel case', () => {
    expect(skillId('Handle Animals')).toBe('handleAnimals');
    expect(skillId('Sneak')).toBe('sneak');
  });
});
