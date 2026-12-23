/** Undo and redo for the map document: { features, metersPerUnit, nav }. */
const MAX_STEPS = 100;

export const startHistory = (document) => ({ past: [], present: document, future: [], mergeKey: null });

export const historyReducer = (state, action) => {
  switch (action.type) {
    case "reset":
      return startHistory(action.document);
    case "commit": {
      if (action.document === state.present) return state;
      // Typing a name or dragging a slider is one step, not one per keystroke.
      const merge = action.mergeKey && action.mergeKey === state.mergeKey;
      return {
        past: merge ? state.past : [...state.past, state.present].slice(-MAX_STEPS),
        present: action.document,
        future: [],
        mergeKey: action.mergeKey || null,
      };
    }
    case "undo":
      if (!state.past.length) return state;
      return {
        past: state.past.slice(0, -1),
        present: state.past[state.past.length - 1],
        future: [state.present, ...state.future],
        mergeKey: null,
      };
    case "redo":
      if (!state.future.length) return state;
      return {
        past: [...state.past, state.present],
        present: state.future[0],
        future: state.future.slice(1),
        mergeKey: null,
      };
    default:
      return state;
  }
};
