// WarHeatMap Beam bridge: actions shared with OTHER agentic sites that call Beam's network.
// Milestone 1 shares nothing: Beam's own page is the only place its tools run.
// Milestone 4 adds the mesh_bulletin peer on its own origin (mesh.warheatmap.com), which needs no tools.
class BridgeActions {
  static registerActions(_actions) { /* intentionally empty: no cross-site reads or writes */ }
}
export const registerActions = BridgeActions.registerActions;
