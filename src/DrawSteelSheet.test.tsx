import { parseDataFile, type StatSheet } from '@dungeon-manager/host';
import { StatSheetView } from '@host/features/stat-sheet/StatSheetView';
import { DiceRoller } from '@host/features/dice/DiceRoller';
import { useRoller } from '@host/features/dice/rollerStore';
import { defaultSettings, useSettings } from '@host/features/settings/settingsStore';
import { DEFAULT_CAMPAIGN_CONFIG } from '@host/systems/campaignConfig';
import { useCampaignSystem } from '@host/systems/campaignSystem';
import { drawSteelExampleFiles } from './test/exampleFiles';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { drawSteelData } from './rules';

function sheetOf(path: string): StatSheet {
  const parsed = parseDataFile(drawSteelExampleFiles[path]);
  if (parsed.status !== 'valid') throw new Error(`${path} is invalid`);
  return parsed.data as StatSheet;
}
const dunnock = sheetOf('characters/dunnock-ironhide.json');

function renderSheet(sheet: StatSheet, mode: 'edit' | 'view' = 'view') {
  const onChange = vi.fn();
  render(
    <>
      <StatSheetView path="characters/dunnock-ironhide.json" sheet={sheet} mode={mode} writable onChange={onChange} />
      <DiceRoller />
    </>,
  );
  return onChange;
}

beforeEach(() => {
  useSettings.setState({ ...defaultSettings, diceAnimation: false });
  useCampaignSystem.setState({ config: { version: 1, system: 'drawsteel' } });
});
afterEach(() => {
  act(() => useRoller.getState().close());
  useCampaignSystem.setState({ config: DEFAULT_CAMPAIGN_CONFIG });
});

describe('a Draw Steel stat sheet', () => {
  it('shows characteristics, stamina and recoveries, and nothing of D&D', () => {
    renderSheet(dunnock);
    expect(screen.getByRole('list', { name: 'Characteristics' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Roll Might test: 2d10 + 2' })).toHaveTextContent('+2');
    expect(screen.getByText('Stamina')).toBeInTheDocument();
    expect(screen.getByText('Recoveries')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Focus' })).toBeInTheDocument();
    expect(screen.getByText('Dwarf · Tactician 1')).toBeInTheDocument();
    for (const dnd of ['Armor Class', 'Saving Throws', 'Concentration', 'Death saves', 'Passive Perception'])
      expect(screen.queryByText(dnd)).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Currency' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Respite/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Short rest/ })).not.toBeInTheDocument();
  });

  it('lists the skills a hero has by skill group', () => {
    useSettings.setState({ showUnsetForCharacters: false });
    renderSheet(dunnock);
    const skills = screen.getByRole('region', { name: 'Skills' });
    expect(within(skills).getByRole('region', { name: 'Interpersonal' })).toHaveTextContent('Lead');
    expect(within(skills).queryByText('Climb')).not.toBeInTheDocument();
  });

  it('rolls a power roll on 2d10 and names the tier', () => {
    renderSheet(dunnock);
    fireEvent.click(screen.getByRole('button', { name: 'Roll Shield and Hammer power roll: 2d10 + 2' }));
    const { result } = useRoller.getState();
    expect(result?.dice.groups).toEqual([{ count: 2, sides: 10 }]);
    expect(screen.getByRole('status', { name: '' })).toBeInTheDocument();
    expect(screen.getAllByText(/^Tier [123]/).length).toBeGreaterThan(0);
  });

  it('is winded at half stamina and spends a recovery', () => {
    const hurt = { ...dunnock, hitPoints: { current: 8, max: 21, temp: 0 } };
    const onChange = renderSheet(hurt);
    expect(screen.getByText('Winded')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Spend \(\+7\)/ }));
    const next = onChange.mock.calls[0][0] as StatSheet;
    expect(next.hitPoints.current).toBe(15);
    expect(drawSteelData(next).recoveries?.used).toBe(1);
  });

  it('shows a creature with level, organization and role', () => {
    renderSheet(sheetOf('creatures/goblin-boss.json'));
    expect(screen.getByText('Level 2 Leader Support · Goblin, Humanoid · EV 24')).toBeInTheDocument();
    expect(screen.getByText('Free strike')).toBeInTheDocument();
  });
});
