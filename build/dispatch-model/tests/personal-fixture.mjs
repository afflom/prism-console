export function personalFixture(subject){
 return {
  prism: "hyperdimensional-observation",
  title: "Hyperdimensional Observation",
  uri: subject+'/prisms/hyperdimensional-observation',
  operator: subject+'/prisms/hyperdimensional-observation/operator',
  version: "0.2.0",
  visibility: "private",
  facets: {
    humanStakeholder: { goal: "Observe high-dimensional concept spaces" },
    machineStakeholder: { goal: "Deterministic portable WASM state machine" },
    concerns: [{ id: "hdc-fidelity", title: "Maintain superposition fidelity" }],
    threats: [{ id: "cross-ns", control: "Private E2EE namespace isolation" }],
    opl: { objects: ["Vector"], processes: ["Bind"], links: [{ from: "Bind", to: "Vector", label: "produces" }] },
    uml: { initialState: "Unbound", states: ["Unbound", "Bound"], transitions: [{ from: "Unbound", to: "Bound", event: "bind" }] },
    authorization: { policy: "Private owner custody + E2EE draft key" },
    aesthetics: { tokenSet: "w3c.dtcg-1.0", lightCanvas: "oklch(0.972 0.007 84)", darkCanvas: "oklch(0.135 0.010 258)" },
    desiredState: { version: "0.2.0", inSpec: true },
    health: { invariant: "orphans == 0" },
    api: { transport: "https://prism.uor.foundation/mcp", uri: subject+'/prisms/hyperdimensional-observation' },
    standardsProfile: { implementationLevel: "full", conformanceStatus: "verified", catalogArtifact: "/artifacts/standards-catalog.json", standards: ["iso.19450", "omg.uml-2.5", "w3c.wasm-core-1.0"], referencedStandards: ["iso.19450", "omg.uml-2.5", "w3c.wasm-core-1.0"] },
  },
};
}
