import type {
  DesignLayer,
  ProductConfiguration,
  SectionDesign,
} from '../types/configurator';
import type { ProductDefinition } from '../types/product';

function generateId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createInitialConfiguration(
  product: ProductDefinition,
): ProductConfiguration {
  const sections: Record<string, SectionDesign> = {};

  for (const sec of product.sections) {
    const layers: DesignLayer[] = [];

    // Seed realistic starter artwork on primary front-facing panels
    if (product.id === 'canopy-tent-10x10' && sec.id === 'peak-front') {
      layers.push({
        id: generateId('txt'),
        type: 'text',
        name: 'Primary Brand Headline',
        text: 'YOUR BRAND',
        x: 0.5,
        y: 0.68,
        width: 0.62,
        height: 0.24,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fontFamily: 'Montserrat, sans-serif',
        fontSize: 0.16,
        fontWeight: 800,
        fontStyle: 'normal',
        color: '#FFFFFF',
        textAlign: 'center',
        letterSpacing: 2,
      });
    } else if (product.id === 'canopy-tent-10x10' && sec.id === 'valance-front') {
      layers.push({
        id: generateId('txt'),
        type: 'text',
        name: 'Valance Tagline',
        text: 'CUSTOM DYE-SUBLIMATED CANOPY',
        x: 0.5,
        y: 0.5,
        width: 0.84,
        height: 0.55,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fontFamily: 'Oswald, sans-serif',
        fontSize: 0.42,
        fontWeight: 600,
        fontStyle: 'normal',
        color: '#FFFFFF',
        textAlign: 'center',
        letterSpacing: 3,
      });
    } else if (product.id === 'table-throw-6ft' && sec.id === 'table-front') {
      layers.push({
        id: generateId('txt'),
        type: 'text',
        name: 'Table Front Headline',
        text: 'YOUR COMPANY',
        x: 0.5,
        y: 0.5,
        width: 0.72,
        height: 0.34,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fontFamily: 'Montserrat, sans-serif',
        fontSize: 0.22,
        fontWeight: 800,
        fontStyle: 'normal',
        color: '#FFFFFF',
        textAlign: 'center',
        letterSpacing: 2,
      });
    }

    sections[sec.id] = {
      sectionId: sec.id,
      backgroundColor: sec.defaultBackground,
      layers,
    };
  }

  return {
    schemaVersion: '1.0',
    configId: `CFG-${Date.now().toString(36).toUpperCase()}`,
    productId: product.id,
    selectedOptions: { ...product.defaultOptions },
    selectedAddons: [],
    quantity: 1,
    sections,
    updatedAt: new Date().toISOString(),
  };
}

export interface HistoryState {
  past: ProductConfiguration[];
  present: ProductConfiguration;
  future: ProductConfiguration[];
}

export type ConfiguratorAction =
  | { type: 'SELECT_OPTION'; groupId: string; choiceId: string }
  | { type: 'SET_OPTIONS_BATCH'; selectedOptions: Record<string, string> }
  | { type: 'TOGGLE_ADDON'; addonId: string }
  | { type: 'SET_QUANTITY'; quantity: number }
  | { type: 'SET_SECTION_BG'; sectionId: string; color: string }
  | {
      type: 'APPLY_BG_TO_GROUP';
      product: ProductDefinition;
      syncGroup: string;
      color: string;
    }
  | {
      type: 'SYNC_SECTION_TO_GROUP';
      product: ProductDefinition;
      sourceSectionId: string;
      syncGroup: string;
    }
  | { type: 'ADD_LAYER'; sectionId: string; layer: DesignLayer }
  | {
      type: 'UPDATE_LAYER';
      sectionId: string;
      layerId: string;
      patch: Partial<DesignLayer>;
      /** When dragging smoothly, skip pushing an undo frame until drag ends. */
      recordHistory?: boolean;
    }
  | { type: 'PUSH_HISTORY_SNAPSHOT'; snapshot: ProductConfiguration }
  | { type: 'REMOVE_LAYER'; sectionId: string; layerId: string }
  | { type: 'DUPLICATE_LAYER'; sectionId: string; layerId: string }
  | {
      type: 'REORDER_LAYER';
      sectionId: string;
      layerId: string;
      direction: 'up' | 'down';
    }
  | { type: 'CLEAR_SECTION'; sectionId: string; defaultBg: string }
  | { type: 'LOAD_CONFIG'; config: ProductConfiguration }
  | { type: 'RESET_PRODUCT'; product: ProductDefinition }
  | { type: 'UNDO' }
  | { type: 'REDO' };

const MAX_HISTORY = 40;

function withUpdatedTimestamp(config: ProductConfiguration): ProductConfiguration {
  return {
    ...config,
    updatedAt: new Date().toISOString(),
  };
}

function commit(state: HistoryState, next: ProductConfiguration): HistoryState {
  const stamped = withUpdatedTimestamp(next);
  const past = [...state.past, state.present].slice(-MAX_HISTORY);
  return {
    past,
    present: stamped,
    future: [],
  };
}

export function createInitialHistory(product: ProductDefinition): HistoryState {
  return {
    past: [],
    present: createInitialConfiguration(product),
    future: [],
  };
}

export function configuratorReducer(
  state: HistoryState,
  action: ConfiguratorAction,
): HistoryState {
  const curr = state.present;

  switch (action.type) {
    case 'UNDO': {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [curr, ...state.future].slice(0, MAX_HISTORY),
      };
    }

    case 'REDO': {
      const next = state.future[0];
      if (!next) return state;
      return {
        past: [...state.past, curr].slice(-MAX_HISTORY),
        present: next,
        future: state.future.slice(1),
      };
    }

    case 'SELECT_OPTION': {
      return commit(state, {
        ...curr,
        selectedOptions: {
          ...curr.selectedOptions,
          [action.groupId]: action.choiceId,
        },
      });
    }

    case 'SET_OPTIONS_BATCH': {
      return commit(state, {
        ...curr,
        selectedOptions: {
          ...curr.selectedOptions,
          ...action.selectedOptions,
        },
      });
    }

    case 'TOGGLE_ADDON': {
      const exists = curr.selectedAddons.includes(action.addonId);
      const selectedAddons = exists
        ? curr.selectedAddons.filter((id) => id !== action.addonId)
        : [...curr.selectedAddons, action.addonId];
      return commit(state, { ...curr, selectedAddons });
    }

    case 'SET_QUANTITY': {
      const quantity = Math.max(1, Math.min(250, Math.floor(action.quantity || 1)));
      return commit(state, { ...curr, quantity });
    }

    case 'SET_SECTION_BG': {
      const existing = curr.sections[action.sectionId];
      if (!existing) return state;
      return commit(state, {
        ...curr,
        sections: {
          ...curr.sections,
          [action.sectionId]: {
            ...existing,
            backgroundColor: action.color,
          },
        },
      });
    }

    case 'APPLY_BG_TO_GROUP': {
      const nextSections = { ...curr.sections };
      for (const sec of action.product.sections) {
        if (sec.syncGroup === action.syncGroup && nextSections[sec.id]) {
          nextSections[sec.id] = {
            ...nextSections[sec.id]!,
            backgroundColor: action.color,
          };
        }
      }
      return commit(state, { ...curr, sections: nextSections });
    }

    case 'SYNC_SECTION_TO_GROUP': {
      const source = curr.sections[action.sourceSectionId];
      if (!source) return state;
      const nextSections = { ...curr.sections };
      for (const sec of action.product.sections) {
        if (sec.syncGroup === action.syncGroup && sec.id !== action.sourceSectionId) {
          nextSections[sec.id] = {
            sectionId: sec.id,
            backgroundColor: source.backgroundColor,
            layers: source.layers.map((layer) => ({
              ...layer,
              id: generateId(layer.type === 'text' ? 'txt' : 'img'),
            })),
          };
        }
      }
      return commit(state, { ...curr, sections: nextSections });
    }

    case 'ADD_LAYER': {
      const sec = curr.sections[action.sectionId];
      if (!sec) return state;
      return commit(state, {
        ...curr,
        sections: {
          ...curr.sections,
          [action.sectionId]: {
            ...sec,
            layers: [...sec.layers, action.layer],
          },
        },
      });
    }

    case 'UPDATE_LAYER': {
      const sec = curr.sections[action.sectionId];
      if (!sec) return state;
      const nextLayers = sec.layers.map((layer) =>
        layer.id === action.layerId
          ? ({ ...layer, ...action.patch } as DesignLayer)
          : layer,
      );
      const nextConfig: ProductConfiguration = {
        ...curr,
        sections: {
          ...curr.sections,
          [action.sectionId]: {
            ...sec,
            layers: nextLayers,
          },
        },
      };

      if (action.recordHistory === false) {
        return {
          ...state,
          present: withUpdatedTimestamp(nextConfig),
        };
      }
      return commit(state, nextConfig);
    }

    case 'PUSH_HISTORY_SNAPSHOT': {
      return {
        past: [...state.past, action.snapshot].slice(-MAX_HISTORY),
        present: state.present,
        future: [],
      };
    }

    case 'REMOVE_LAYER': {
      const sec = curr.sections[action.sectionId];
      if (!sec) return state;
      return commit(state, {
        ...curr,
        sections: {
          ...curr.sections,
          [action.sectionId]: {
            ...sec,
            layers: sec.layers.filter((l) => l.id !== action.layerId),
          },
        },
      });
    }

    case 'DUPLICATE_LAYER': {
      const sec = curr.sections[action.sectionId];
      if (!sec) return state;
      const target = sec.layers.find((l) => l.id === action.layerId);
      if (!target) return state;
      const clone: DesignLayer = {
        ...target,
        id: generateId(target.type === 'text' ? 'txt' : 'img'),
        name: `${target.name} Copy`,
        x: Math.min(0.88, target.x + 0.04),
        y: Math.min(0.88, target.y + 0.04),
      };
      return commit(state, {
        ...curr,
        sections: {
          ...curr.sections,
          [action.sectionId]: {
            ...sec,
            layers: [...sec.layers, clone],
          },
        },
      });
    }

    case 'REORDER_LAYER': {
      const sec = curr.sections[action.sectionId];
      if (!sec) return state;
      const idx = sec.layers.findIndex((l) => l.id === action.layerId);
      if (idx === -1) return state;
      const swapIdx = action.direction === 'up' ? idx + 1 : idx - 1;
      if (swapIdx < 0 || swapIdx >= sec.layers.length) return state;

      const copy = [...sec.layers];
      const temp = copy[idx]!;
      copy[idx] = copy[swapIdx]!;
      copy[swapIdx] = temp;

      return commit(state, {
        ...curr,
        sections: {
          ...curr.sections,
          [action.sectionId]: {
            ...sec,
            layers: copy,
          },
        },
      });
    }

    case 'CLEAR_SECTION': {
      const sec = curr.sections[action.sectionId];
      if (!sec) return state;
      return commit(state, {
        ...curr,
        sections: {
          ...curr.sections,
          [action.sectionId]: {
            ...sec,
            backgroundColor: action.defaultBg,
            layers: [],
          },
        },
      });
    }

    case 'LOAD_CONFIG': {
      return commit(state, action.config);
    }

    case 'RESET_PRODUCT': {
      return {
        past: [],
        present: createInitialConfiguration(action.product),
        future: [],
      };
    }

    default:
      return state;
  }
}
