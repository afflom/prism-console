// Same executable contract in the graphical preview and the MCP host.
// The instance has no host capabilities. Check missing edges as well as declared ones.
async function executeMachine(machines,request,instantiate) {
  const {prism,state,event}=request;
  const target=machines.find(m=>m.prism===prism);
  if(!target)return {error:'UNKNOWN_PRISM'};
  const uml=target.facets.uml;
  if(!uml.states.includes(state))return {error:'UNKNOWN_STATE'};
  if(!uml.transitions.some(t=>t.event===event))return {error:'UNKNOWN_EVENT'};
  const deny=()=>{throw Error('Transition requested host access.')};
  const host=new Proxy(Object.create(null),{get:()=>deny});
  const {workspace_transition}= (await instantiate({uor_host:host})).exports;
  let checked=0,nextState;
  for(const [i,machine] of machines.entries()){
    const {states,transitions}=machine.facets.uml,offset=256*i;
    const events=[...new Set(transitions.map(e=>e.event))];
    for(const [s,from] of states.entries())for(const [j,action] of events.entries()){
      const edge=transitions.find(e=>e.from===from&&e.event===action);
      const expected=edge?offset+states.indexOf(edge.to):-1;
      const actual=workspace_transition(offset+s,j);
      if(actual!==expected)throw Error('Transition mismatch in '+machine.prism);
      if(machine===target&&state===from&&action===event&&actual!==-1)nextState=states[actual-offset];
      checked++;
    }
  }
  if(nextState===undefined)return {error:'TRANSITION_UNAVAILABLE'};
  return {prism,from:state,event,nextState,checked};
}
