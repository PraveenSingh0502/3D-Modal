import type { ProductConfiguration } from '../types/configurator';
import type { SectionDefinition } from '../types/product';

interface SectionPanelNavigatorProps {
  sections: SectionDefinition[];
  activeSectionId: string;
  config: ProductConfiguration;
  onSelectSection: (sectionId: string) => void;
}

export function SectionPanelNavigator({
  sections,
  activeSectionId,
  config,
  onSelectSection,
}: SectionPanelNavigatorProps) {
  const groups = sections.reduce<Record<string, SectionDefinition[]>>((acc, sec) => {
    const list = acc[sec.group] ?? [];
    list.push(sec);
    acc[sec.group] = list;
    return acc;
  }, {});

  return (
    <div className="panel-navigator">
      <div className="panel-navigator-header">
        <span className="eyebrow-label">Customizable Sections</span>
        <span className="panel-count">{sections.length} active</span>
      </div>

      <div className="panel-groups">
        {Object.entries(groups).map(([groupName, groupSections]) => (
          <div key={groupName} className="panel-group">
            <div className="panel-group-title">{groupName}</div>
            <div className="panel-chip-grid">
              {groupSections.map((sec) => {
                const design = config.sections[sec.id];
                const bg = design?.backgroundColor ?? sec.defaultBackground;
                const layerCount = design?.layers.filter((l) => l.visible).length ?? 0;
                const isActive = sec.id === activeSectionId;

                return (
                  <button
                    key={sec.id}
                    type="button"
                    className={`panel-chip ${isActive ? 'is-active' : ''}`}
                    onClick={() => onSelectSection(sec.id)}
                  >
                    <span
                      className={`panel-swatch ${sec.shape === 'triangle' ? 'is-triangle' : ''}`}
                      style={{ backgroundColor: bg }}
                    />
                    <span className="panel-chip-label">{sec.shortLabel}</span>
                    {layerCount > 0 && (
                      <span className="panel-layer-badge">{layerCount}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
