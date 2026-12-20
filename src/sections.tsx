import {
  ABILITY_DRAG_TYPE,
  AddButton,
  Card,
  Icon,
  InlineMarkdown,
  KindSelect,
  MarkdownField,
  NumberField,
  ProficiencyMark,
  RemoveButton,
  Rollable,
  type SheetContext,
  type SheetSection,
  Stat,
  TextField,
  dice,
  formatModifier,
  readAbilityDrag,
} from '@dungeon-manager/host';
import { Fragment, useRef, useState, type DragEvent } from 'react';
import {
  CHARACTERISTICS,
  SKILL_BONUS,
  SKILL_GROUPS,
  drawSteelData,
  powerRollBonus,
  powerTier,
  recoveryValue,
  skillId,
  spendRecovery,
  withDrawSteel,
  type DrawSteelAbility,
  type DrawSteelData,
  type Tier,
} from './rules';

/** The sheet sections of the Draw Steel extension. See docs/concepts/Draw Steel.md#Stat sheet */

const ORGANIZATIONS = ['Minion', 'Horde', 'Platoon', 'Elite', 'Leader', 'Solo'];
const ROLES = ['Ambusher', 'Artillery', 'Brute', 'Controller', 'Defender', 'Harrier', 'Hexer', 'Mount', 'Support'];

/** Heroes: ancestry, class and level. Creatures: level, organization and role, keywords and encounter value. */
function IdentitySection({ sheet, edit, set }: SheetContext) {
  const data = drawSteelData(sheet);
  const change = (patch: Partial<DrawSteelData>) => set(withDrawSteel(sheet, patch));
  const hero = sheet.kind === 'character';
  const cls = sheet.classes?.[0];
  if (!edit) {
    const parts = hero
      ? [sheet.race, cls ? `${cls.name} ${cls.level}` : '']
      : [
          [data.level !== undefined ? `Level ${data.level}` : '', data.organization, data.role]
            .filter(Boolean)
            .join(' '),
          data.keywords,
          data.ev !== undefined ? `EV ${data.ev}` : '',
        ];
    return (
      <p className="sheet__subtitle text-muted">{parts.filter(Boolean).join(' · ') || (hero ? 'Hero' : 'Creature')}</p>
    );
  }
  return (
    <div className="sheet__identity-edit">
      <KindSelect sheet={sheet} set={set} />
      {hero ? (
        <>
          <TextField
            label="Ancestry"
            placeholder="Ancestry"
            value={sheet.race ?? ''}
            editable
            onChange={(race) => set({ race: race || undefined })}
            className="sheet__short-input"
          />
          <TextField
            label="Class"
            placeholder="Class"
            value={cls?.name ?? ''}
            editable
            onChange={(name) => set({ classes: name ? [{ name, level: cls?.level ?? 1 }] : undefined })}
            className="sheet__short-input"
          />
          <span className="sheet__inline">
            <span className="text-muted">Level</span>
            <NumberField
              label="Level"
              value={cls?.level ?? 1}
              min={1}
              max={10}
              editable
              onChange={(level) => set({ classes: [{ name: cls?.name ?? 'Class', level }] })}
            />
          </span>
        </>
      ) : (
        <>
          <span className="sheet__inline">
            <span className="text-muted">Level</span>
            <NumberField
              label="Level"
              value={data.level ?? 1}
              min={0}
              max={20}
              editable
              onChange={(level) => change({ level })}
            />
          </span>
          <ListField
            label="Organization"
            value={data.organization}
            options={ORGANIZATIONS}
            onChange={(organization) => change({ organization })}
          />
          <ListField label="Role" value={data.role} options={ROLES} onChange={(role) => change({ role })} />
          <TextField
            label="Keywords"
            placeholder="Keywords, e.g. Goblin, Humanoid"
            value={data.keywords ?? ''}
            editable
            onChange={(keywords) => change({ keywords: keywords || undefined })}
            className="sheet__short-input"
          />
          <span className="sheet__inline">
            <span className="text-muted">EV</span>
            <NumberField
              label="Encounter value"
              value={data.ev ?? 0}
              blank={data.ev === undefined}
              onClear={() => change({ ev: undefined })}
              min={0}
              max={999}
              editable
              onChange={(ev) => change({ ev })}
            />
          </span>
        </>
      )}
    </div>
  );
}

function ListField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | undefined;
  options: string[];
  onChange: (value: string | undefined) => void;
}) {
  return (
    <label className="sheet__inline">
      <span className="text-muted">{label}</span>
      <select className="text-input" value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">—</option>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
        {value && !options.includes(value) && <option>{value}</option>}
      </select>
    </label>
  );
}

/** Recoveries left of the maximum, and the button that spends one (heals the recovery value). */
function RecoveriesSection({ sheet, edit, live, set, onChange }: SheetContext) {
  const recoveries = drawSteelData(sheet).recoveries ?? { max: 0, used: 0 };
  const left = recoveries.max - recoveries.used;
  const value = recoveryValue(sheet.hitPoints.max);
  return (
    <Stat label="Recoveries" wide>
      <span className="ds-recoveries">
        <NumberField
          label="Recoveries left"
          value={left}
          min={0}
          max={recoveries.max}
          editable={live}
          onChange={(n) => set(withDrawSteel(sheet, { recoveries: { ...recoveries, used: recoveries.max - n } }))}
        />
        <span className="text-muted">/</span>
        <NumberField
          label="Maximum recoveries"
          value={recoveries.max}
          min={0}
          max={99}
          editable={edit}
          onChange={(max) => set(withDrawSteel(sheet, { recoveries: { max, used: Math.min(recoveries.used, max) } }))}
        />
        {live && (
          <button
            type="button"
            className="text-button ds-recoveries__spend"
            disabled={left <= 0 || sheet.hitPoints.current >= sheet.hitPoints.max}
            title={`Spend a recovery: regain ${value} stamina`}
            onClick={() => {
              const next = spendRecovery(sheet);
              if (next) onChange(next);
            }}
          >
            <Icon name="heal" size={14} />
            Spend (+{value})
          </button>
        )}
      </span>
    </Stat>
  );
}

/** A number of the Draw Steel data as a vital, e.g. stability or free strike. */
function numberSection(
  key: 'stability' | 'freeStrike' | 'victories' | 'surges',
  label: string,
  { liveValue = false, status = false } = {},
) {
  return function NumberSection({ sheet, edit, live, set }: SheetContext) {
    const value = drawSteelData(sheet)[key] ?? 0;
    const field = (
      <NumberField
        label={label}
        value={value}
        min={0}
        max={999}
        editable={liveValue ? live : edit}
        className={status ? 'ds-status-number' : undefined}
        onChange={(n) => set(withDrawSteel(sheet, { [key]: n }))}
      />
    );
    return status ? (
      <div className="sheet__status-item">
        <h3>{label}</h3>
        {field}
      </div>
    ) : (
      <Stat label={label}>{field}</Stat>
    );
  };
}

function SizeSection({ sheet, edit, set }: SheetContext) {
  const size = drawSteelData(sheet).size ?? '';
  return (
    <Stat label="Size">
      {edit ? (
        <TextField
          label="Size"
          placeholder="1M"
          value={size}
          editable
          onChange={(s) => set(withDrawSteel(sheet, { size: s || undefined }))}
          className="ds-size-input"
        />
      ) : (
        <span className="num-value">{size || '—'}</span>
      )}
    </Stat>
  );
}

/** A hero's heroic resource and surges, side by side in one cell of the status row. */
function HeroicSection(ctx: SheetContext) {
  return (
    <div className="ds-counters">
      <HeroicResourceSection {...ctx} />
      <SurgesSection {...ctx} />
    </div>
  );
}

const SurgesSection = numberSection('surges', 'Surges', { liveValue: true, status: true });

/** A hero's heroic resource (Wrath, Focus, Piety…): its name in edit mode, its amount during play. */
function HeroicResourceSection({ sheet, edit, live, set }: SheetContext) {
  const resource = drawSteelData(sheet).heroicResource ?? { name: 'Heroic resource', value: 0 };
  const change = (patch: Partial<typeof resource>) =>
    set(withDrawSteel(sheet, { heroicResource: { ...resource, ...patch } }));
  return (
    <div className="sheet__status-item ds-heroic">
      {edit ? (
        <TextField
          label="Heroic resource name"
          placeholder="e.g. Wrath"
          value={resource.name}
          editable
          onChange={(name) => change({ name })}
          className="sheet__short-input"
        />
      ) : (
        <h3>{resource.name || 'Heroic resource'}</h3>
      )}
      <NumberField
        label={resource.name || 'Heroic resource'}
        value={resource.value}
        min={-99}
        max={999}
        editable={live}
        className="ds-status-number"
        onChange={(value) => change({ value })}
      />
    </div>
  );
}

/** Immunities and weaknesses, e.g. `Fire 5`, `Holy 3`. */
function DefensesSection({ sheet, edit, set }: SheetContext) {
  const data = drawSteelData(sheet);
  const field = (key: 'immunities' | 'weaknesses', label: string) =>
    edit ? (
      <TextField
        label={label}
        placeholder={label === 'Immunity' ? 'e.g. Fire 5' : 'e.g. Holy 3'}
        value={data[key] ?? ''}
        editable
        onChange={(v) => set(withDrawSteel(sheet, { [key]: v || undefined }))}
      />
    ) : (
      <span className={data[key] ? '' : 'text-muted'}>{data[key] || 'None'}</span>
    );
  return (
    <>
      <div className="sheet__status-item">
        <h3>Immunity</h3>
        {field('immunities', 'Immunity')}
      </div>
      <div className="sheet__status-item">
        <h3>Weakness</h3>
        {field('weaknesses', 'Weakness')}
      </div>
    </>
  );
}

/** The skills by skill group; a skill a hero has adds +2 to a test it applies to (the player picks the characteristic). */
function SkillsSection({ sheet, edit, showUnset, set }: SheetContext) {
  const has = (name: string) => sheet.skills[skillId(name)] !== undefined;
  const groups = SKILL_GROUPS.map((g) => ({ ...g, skills: g.skills.filter((s) => showUnset || has(s)) })).filter(
    (g) => g.skills.length,
  );
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const toggleGroup = (group: string) =>
    setClosed((s) => {
      const next = new Set(s);
      if (!next.delete(group)) next.add(group);
      return next;
    });
  return (
    <Card title="Skills">
      {!groups.length && <p className="text-muted sheet__empty">No skills</p>}
      <p className="text-muted sheet__hint">A skill adds {formatModifier(SKILL_BONUS)} to a test it applies to.</p>
      {groups.map((g) => (
        <section key={g.group} className="ds-skills__group" aria-label={g.group}>
          <h4 className="ds-skills__title text-muted">
            <button
              type="button"
              className="ds-category__toggle"
              aria-expanded={!closed.has(g.group)}
              onClick={() => toggleGroup(g.group)}
            >
              <Icon name={closed.has(g.group) ? 'chevron-right' : 'chevron-down'} size={14} />
              {g.group}
            </button>
          </h4>
          <ul className="checks" hidden={closed.has(g.group)}>
            {g.skills.map((name) => (
              <li key={name} className="check">
                <ProficiencyMark
                  level={has(name) ? 1 : 0}
                  editable={edit}
                  label={`${name} skill`}
                  onChange={(level) => {
                    const skills = { ...sheet.skills };
                    if (level) skills[skillId(name)] = 1;
                    else delete skills[skillId(name)];
                    set({ skills });
                  }}
                />
                <span className="check__name">{name}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Card>
  );
}

/** Drag type of an ability of the section being moved within it. */
const ABILITY_MOVE_TYPE = 'application/x-drawsteel-ability-move';

/** The category an ability is listed under: its action. */
const categoryOf = (ability: DrawSteelAbility): string => ability.action?.trim() || 'Other';

const TIER_LABELS = ['≤11', '12–16', '17+'];

/**
 * Abilities: power rolls with three tiers (the button rolls 2d10 plus the highest characteristic the ability names and
 * marks the tier reached), or abilities without a roll. Edited in edit mode.
 */
function AbilitiesSection({ path, sheet, edit, live, who, set }: SheetContext) {
  const abilities = drawSteelData(sheet).abilities ?? [];
  const resource = drawSteelData(sheet).heroicResource?.name;
  const costName = sheet.kind === 'creature' ? 'Malice' : resource || 'Heroic resource';
  const [rolled, setRolled] = useState<{ index: number; tier: Tier } | null>(null);
  const setAbilities = (next: DrawSteelAbility[]) => set(withDrawSteel(sheet, { abilities: next }));
  const change = (i: number, patch: Partial<DrawSteelAbility>) =>
    setAbilities(abilities.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  // Cards start collapsed (the ones opened are remembered by name); categories start open.
  const [openCards, setOpenCards] = useState<ReadonlySet<string>>(new Set());
  const [closedCategories, setClosedCategories] = useState<ReadonlySet<string>>(new Set());
  const toggle = (setter: (f: (s: ReadonlySet<string>) => ReadonlySet<string>) => void, key: string) =>
    setter((s) => {
      const next = new Set(s);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  /**
   * Outside edit mode the abilities are listed by category (their action: main action, maneuver, …), each collapsible.
   * The categories keep the order of their first ability; a card's index is still its place in the stored list.
   */
  const grouped = !edit && abilities.length > 0;
  const order = abilities.map((_, i) => i);
  if (grouped) {
    const rank = [...new Set(abilities.map(categoryOf))];
    order.sort((a, b) => rank.indexOf(categoryOf(abilities[a])) - rank.indexOf(categoryOf(abilities[b])) || a - b);
  }
  // The ability being dragged to a new place, and where it would land (before or after the card under the pointer).
  const moving = useRef<number | null>(null);
  const [over, setOver] = useState<{ index: number; after: boolean } | null>(null);
  const isOwn = (e: DragEvent) => moving.current !== null && e.dataTransfer.types.includes(ABILITY_MOVE_TYPE);
  /** Abilities dragged from the library (Steel Compendium) are added; the section's own cards are moved. */
  const dropAbility = (e: DragEvent, at: number = abilities.length) => {
    const own = isOwn(e);
    if (!own && !e.dataTransfer.types.includes(ABILITY_DRAG_TYPE)) return;
    e.preventDefault();
    e.stopPropagation();
    setOver(null);
    if (own) {
      const from = moving.current!;
      moving.current = null;
      const rest = abilities.filter((_, j) => j !== from);
      setRolled(null);
      return setAbilities([
        ...rest.slice(0, at - (from < at ? 1 : 0)),
        abilities[from],
        ...rest.slice(at - (from < at ? 1 : 0)),
      ]);
    }
    const dragged = readAbilityDrag(e.dataTransfer.getData(ABILITY_DRAG_TYPE));
    if (!dragged) return;
    // `description` is only the library's preview.
    const { description: _preview, ...ability } = dragged.ability as DrawSteelAbility & { description?: string };
    void _preview;
    setRolled(null);
    setAbilities([...abilities.slice(0, at), ability, ...abilities.slice(at)]);
  };
  return (
    <div
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(ABILITY_DRAG_TYPE) && !isOwn(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(e) => dropAbility(e)}
    >
      <Card title="Abilities">
        {abilities.length === 0 && !edit && <p className="text-muted sheet__empty">No abilities</p>}
        <ul className="ds-abilities">
          {order.map((i, position) => {
            const ability = abilities[i];
            const category = categoryOf(ability);
            const firstOfCategory =
              !grouped || position === 0 || categoryOf(abilities[order[position - 1]]) !== category;
            const hidden = grouped && closedCategories.has(category);
            const folded = !edit && !openCards.has(ability.name);
            const bonus = powerRollBonus(sheet, ability);
            const movable = abilities.length > 1;
            const startMove = (e: DragEvent) => {
              moving.current = i;
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData(ABILITY_MOVE_TYPE, String(i));
              const card = (e.currentTarget as HTMLElement).closest('li');
              if (card) e.dataTransfer.setDragImage(card, 16, 16);
            };
            const endMove = () => {
              moving.current = null;
              setOver(null);
            };
            // Out of edit mode the whole card is dragged; in edit mode only the handle, so that text can be selected.
            const handle = movable ? (
              <span
                className={`ds-ability__handle${edit ? ' ds-ability__handle--edit' : ''}`}
                role="img"
                aria-label={`Drag ${ability.name || 'ability'} to reorder`}
                title="Drag to reorder"
                draggable={edit}
                onDragStart={edit ? startMove : undefined}
                onDragEnd={edit ? endMove : undefined}
              >
                ⠿
              </span>
            ) : null;
            const heading = grouped && firstOfCategory && (
              <li key={`category-${category}`} className="ds-category">
                <button
                  type="button"
                  className="ds-category__toggle"
                  aria-expanded={!hidden}
                  onClick={() => toggle(setClosedCategories, category)}
                >
                  <Icon name={hidden ? 'chevron-right' : 'chevron-down'} size={14} />
                  {category}
                  <span className="text-muted"> ({abilities.filter((a) => categoryOf(a) === category).length})</span>
                </button>
              </li>
            );
            if (hidden) return heading || null;
            return (
              <Fragment key={i}>
                {heading}
                <li
                  className="ds-ability"
                  draggable={movable && !edit}
                  onDragStart={movable && !edit ? startMove : undefined}
                  onDragEnd={movable && !edit ? endMove : undefined}
                  data-over={over?.index === i ? (over.after ? 'after' : 'before') : undefined}
                  onDragOver={(e) => {
                    if (!isOwn(e) && !e.dataTransfer.types.includes(ABILITY_DRAG_TYPE)) return;
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = isOwn(e) ? 'move' : 'copy';
                    const box = e.currentTarget.getBoundingClientRect();
                    const after = e.clientY > box.top + box.height / 2;
                    setOver((cur) => (cur?.index === i && cur.after === after ? cur : { index: i, after }));
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                      setOver((cur) => (cur?.index === i ? null : cur));
                  }}
                  onDrop={(e) => dropAbility(e, i + (over?.index === i && over.after ? 1 : 0))}
                >
                  {edit && handle}
                  {edit ? (
                    <AbilityEdit
                      path={path}
                      ability={ability}
                      onChange={(patch) => change(i, patch)}
                      onRemove={() => setAbilities(abilities.filter((_, j) => j !== i))}
                    />
                  ) : (
                    <>
                      <div className="ds-ability__head">
                        <button
                          type="button"
                          className="ds-ability__fold"
                          aria-expanded={!folded}
                          aria-label={`${folded ? 'Expand' : 'Collapse'} ${ability.name || 'ability'}`}
                          onClick={() => toggle(setOpenCards, ability.name)}
                        >
                          <Icon name={folded ? 'chevron-right' : 'chevron-down'} size={14} />
                        </button>
                        <strong className="ds-ability__name">
                          <InlineMarkdown path={path} text={ability.name || 'Unnamed ability'} />
                        </strong>
                        {!!ability.cost && (
                          <span className="ds-ability__cost">
                            {ability.cost} {costName}
                          </span>
                        )}
                        {bonus !== null && (
                          <Rollable
                            dice={dice(2, 10, bonus)}
                            label={`${who} · ${ability.name}`}
                            name={`${ability.name} power roll`}
                            className="ds-ability__roll"
                            onRolled={live ? (total) => setRolled({ index: i, tier: powerTier(total) }) : undefined}
                            target={live ? 'Tier marked on the ability' : undefined}
                          >
                            2d10 {formatModifier(bonus)}
                          </Rollable>
                        )}
                        {handle}
                      </div>
                      {!folded && ability.keywords && (
                        <p className="ds-ability__keywords text-muted">{ability.keywords}</p>
                      )}
                      {!folded && (ability.action || ability.distance || ability.target) && (
                        <p className="ds-ability__line">
                          {[ability.action, ability.distance, ability.target].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {!folded && ability.tiers && (
                        <ol className="ds-ability__tiers">
                          {ability.tiers.map((text, t) => (
                            <li
                              key={t}
                              className={`ds-tier${rolled?.index === i && rolled.tier === t + 1 ? ' ds-tier--hit' : ''}`}
                            >
                              <span className="ds-tier__range">{TIER_LABELS[t]}</span>
                              <InlineMarkdown path={path} text={text} />
                            </li>
                          ))}
                        </ol>
                      )}
                      {!folded && ability.effect && (
                        <MarkdownField
                          path={path}
                          label={`${ability.name} effect`}
                          value={ability.effect}
                          editable={false}
                          compact
                        />
                      )}
                    </>
                  )}
                </li>
              </Fragment>
            );
          })}
        </ul>
        {edit && (
          <AddButton
            onClick={() =>
              setAbilities([
                ...abilities,
                { name: '', action: 'Main action', characteristics: ['might'], tiers: ['', '', ''] },
              ])
            }
          >
            Add ability
          </AddButton>
        )}
      </Card>
    </div>
  );
}

function AbilityEdit({
  path,
  ability,
  onChange,
  onRemove,
}: {
  path: string;
  ability: DrawSteelAbility;
  onChange: (patch: Partial<DrawSteelAbility>) => void;
  onRemove: () => void;
}) {
  const text = (key: 'name' | 'keywords' | 'action' | 'distance' | 'target', label: string, placeholder: string) => (
    <TextField
      label={`Ability ${label.toLowerCase()}`}
      placeholder={placeholder}
      value={ability[key] ?? ''}
      editable
      onChange={(v) => onChange({ [key]: key === 'name' ? v : v || undefined })}
    />
  );
  const chars = ability.characteristics ?? [];
  const tiers = ability.tiers ?? ['', '', ''];
  return (
    <div className="ds-ability-edit">
      <div className="ds-ability-edit__row">
        {text('name', 'Name', 'Name')}
        <span className="sheet__inline">
          <span className="text-muted">Cost</span>
          <NumberField
            label="Ability cost"
            value={ability.cost ?? 0}
            min={0}
            max={99}
            editable
            onChange={(cost) => onChange({ cost: cost || undefined })}
          />
        </span>
        <RemoveButton label={`Remove ${ability.name || 'ability'}`} onClick={onRemove} />
      </div>
      <div className="ds-ability-edit__row">
        {text('keywords', 'Keywords', 'Keywords, e.g. Melee, Strike, Weapon')}
        {text('action', 'Action', 'Main action')}
      </div>
      <div className="ds-ability-edit__row">
        {text('distance', 'Distance', 'Distance, e.g. Melee 1')}
        {text('target', 'Target', 'Target, e.g. One creature')}
      </div>
      <div className="ds-ability-edit__row" role="group" aria-label="Power roll characteristics">
        <span className="text-muted">Power roll +</span>
        {CHARACTERISTICS.map((c) => (
          <label key={c.id} className="check-label">
            <input
              type="checkbox"
              checked={chars.includes(c.id)}
              onChange={(e) =>
                onChange({
                  characteristics: e.target.checked
                    ? CHARACTERISTICS.map((x) => x.id).filter((id) => id === c.id || chars.includes(id))
                    : chars.filter((id) => id !== c.id),
                })
              }
            />
            {c.name}
          </label>
        ))}
      </div>
      {chars.length > 0 &&
        tiers.map((t, i) => (
          <TextField
            key={i}
            label={`Tier ${i + 1} (${TIER_LABELS[i]})`}
            placeholder={`Tier ${i + 1} (${TIER_LABELS[i]})`}
            value={t}
            editable
            onChange={(v) => onChange({ tiers: tiers.map((x, j) => (j === i ? v : x)) as DrawSteelAbility['tiers'] })}
          />
        ))}
      <MarkdownField
        path={path}
        label={`${ability.name || 'Ability'} effect`}
        placeholder="Effect (markdown)"
        value={ability.effect ?? ''}
        editable
        compact
        onChange={(effect) => onChange({ effect: effect || undefined })}
      />
    </div>
  );
}

const hero = ({ character }: SheetContext) => character;
const creature = ({ character }: SheetContext) => !character;

export const DRAW_STEEL_SECTIONS: Record<string, SheetSection> = {
  'drawsteel.identity': { Component: IdentitySection },
  'drawsteel.recoveries': {
    Component: RecoveriesSection,
    visible: (ctx) => ctx.character || !!drawSteelData(ctx.sheet).recoveries,
  },
  'drawsteel.size': { Component: SizeSection },
  'drawsteel.stability': { Component: numberSection('stability', 'Stability') },
  'drawsteel.freeStrike': { Component: numberSection('freeStrike', 'Free strike'), visible: creature },
  'drawsteel.victories': {
    Component: numberSection('victories', 'Victories', { liveValue: true }),
    visible: hero,
  },
  /** Heroic resource and surges together (the default layout). */
  'drawsteel.heroic': { Component: HeroicSection, visible: hero },
  'drawsteel.heroicResource': { Component: HeroicResourceSection, visible: hero },
  'drawsteel.surges': { Component: SurgesSection, visible: hero },
  'drawsteel.defenses': {
    Component: DefensesSection,
    visible: ({ edit, sheet }) => edit || !!(drawSteelData(sheet).immunities || drawSteelData(sheet).weaknesses),
  },
  'drawsteel.skills': { Component: SkillsSection },
  'drawsteel.abilities': { Component: AbilitiesSection },
};
