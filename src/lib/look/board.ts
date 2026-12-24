/**
 * Try-on board: one selfie can have hairstyle-only, makeup-only and combined (hairstyle + makeup) results.
 * Each kind keeps its own slot, so trying a hairstyle never hides the makeup result and vice versa.
 * Design: docs/try-on-board-design.md
 */
export type BoardKind = "hair" | "makeup" | "combo";

export type BoardItem = {
  generationId: string;
  kind: BoardKind;
  url: string;
  /** English name; hairstyle names are translated with the i18n dictionary. */
  name: string;
  nameZh?: string;
  /** Hairstyle catalog slug (hairstyles and combinations). */
  styleSlug?: string;
  /** Makeup look slug (makeup looks and combinations). */
  makeupSlug?: string;
  /** For combinations: the hairstyle generation the makeup was applied to. */
  baseGenerationId?: string;
};

/** `null` in `selected` means the user took that kind off the board; its results stay in the list. */
export type BoardState = { items: BoardItem[]; selected: Partial<Record<BoardKind, string | null>> };

export const emptyBoard: BoardState = { items: [], selected: {} };

/** Items newest first; each slot starts with the newest result of its kind. When the newest is a combination, its own pair is shown with it. */
export function boardFrom(items: BoardItem[]): BoardState {
  const selected: BoardState["selected"] = {};
  for (const item of items) selected[item.kind] ??= item.generationId;
  const state = { items, selected };
  return items[0]?.kind === "combo" ? selectOnBoard(state, items[0].generationId) : state;
}

/** Adds a new result to the front of the board and shows it in its slot. */
export function addToBoard(state: BoardState, item: BoardItem): BoardState {
  return { items: [item, ...state.items.filter((existing) => existing.generationId !== item.generationId)], selected: { ...state.selected, [item.kind]: item.generationId } };
}

/**
 * Shows an earlier result in its slot without generating again.
 * Choosing a combination also brings back the hairstyle and makeup it was made from, when they are on the board.
 */
export function selectOnBoard(state: BoardState, generationId: string): BoardState {
  const item = state.items.find((candidate) => candidate.generationId === generationId);
  if (!item) return state;
  const selected = { ...state.selected, [item.kind]: item.generationId };
  if (item.kind === "combo") {
    if (item.baseGenerationId && state.items.some((candidate) => candidate.generationId === item.baseGenerationId)) selected.hair = item.baseGenerationId;
    const makeup = state.items.find((candidate) => candidate.kind === "makeup" && candidate.makeupSlug === item.makeupSlug);
    if (makeup) selected.makeup = makeup.generationId;
  }
  return { ...state, selected };
}

/** Takes the hairstyle or the makeup off the board, leaving the other one as a result of its own. */
export function removeFromBoard(state: BoardState, kind: "hair" | "makeup"): BoardState {
  return { ...state, selected: { ...state.selected, [kind]: null } };
}

export type BoardView = {
  hair?: BoardItem;
  makeup?: BoardItem;
  /** The combination for the current pair, else the last one chosen or made. */
  combo?: BoardItem;
  /** True when the combination shown was made from a different hairstyle or makeup than the ones shown now. */
  comboStale: boolean;
  /** True when both a hairstyle and a makeup look are shown and no combination of exactly that pair exists. */
  canCombine: boolean;
};

export function boardView(state: BoardState): BoardView {
  const find = (kind: BoardKind) => {
    const id = state.selected[kind];
    if (id === null) return undefined;
    return state.items.find((item) => item.kind === kind && item.generationId === id) ?? state.items.find((item) => item.kind === kind);
  };
  const hair = find("hair");
  const makeup = find("makeup");
  const matching = hair && makeup ? state.items.find((item) => item.kind === "combo" && item.baseGenerationId === hair.generationId && item.makeupSlug === makeup.makeupSlug) : undefined;
  const combo = matching ?? find("combo");
  return { hair, makeup, combo, comboStale: Boolean(combo && !matching), canCombine: Boolean(hair && makeup?.makeupSlug && !matching) };
}
