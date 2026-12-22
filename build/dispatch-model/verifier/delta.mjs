// Compute expectations from plain graph traversal and the declared facet bits.
// No instruction stream, compiled rule, or saved verdict is an input here.
export function deltaExamples(){
 const examples=[];
 const add=(name,args,want)=>examples.push({name,args,want});
 const snapshot={revision:'a',prismSummaries:[{prism:'example',facetBitmask:3}]};
 const operation={op:'upsert_concern',prism:'example'};
 const touched={touch:true,enabled:false};
 const decision={issues:[],hits:0,loss:false,signal:false,prism:'example',target:touched};
 const code='INVALID_ROLE_BINDING_SPEC';
 add('delta.target',[snapshot,operation,null],touched);
 add('delta.target',[snapshot,{...operation,op:'upsert_role_binding'},null],{issue:{code,message:code,prism:'access-control'},loss:false});
 add('delta.target',[snapshot,{...operation,op:'upsert_policy',id:'policy',prefix:'uor://uor/prisms',effect:'permit'},null],{});
 add('delta.operation',[snapshot,operation],decision);
 const violation='BRITTLE_ADMISSION_PATTERN_FORBIDDEN';
 add('delta.operation',[snapshot,{...operation,regex:'[x]'}],{...decision,target:{},hits:1,loss:true,issues:[{code:violation,message:violation,prism:'admission'}]});
 const problem='UNVALIDATED_PATTERN_FORBIDDEN';
 const patterns={registered:20,induced:0,hits:0,loss:false,issues:[]};
 add('delta.patterns',[snapshot,[decision]],patterns);
 add('delta.patterns',[snapshot,[{...decision,reference:'pat.unregistered'}]],{...patterns,hits:1,issues:[{code:problem,message:problem,prism:'patterns'}]});
 add('delta.patterns',[snapshot,[{...decision,reference:'pat.new'},{target:{induced:'pat.new',documented:'pat.new'}}]],{...patterns,induced:1});
 const bits={humanStakeholder:1,machineStakeholder:2,uml:4};
 for(const n of [1,2,3,4,5,8,9,16,17,30,31]){
  const names=Array.from({length:n},(_,i)=>i?'peer-'+i:'example');
  const required=7;
  for(const linked of [false,true]){
   // The final vertex has two missing facets. A cycle must terminate and a
   // disconnected vertex must not block a change to another component.
   const prismSummaries=names.map((prism,i)=>({prism,facetBitmask:i===n-1?1:required}));
   const graph={...snapshot,prismSummaries,simdLoweringContract:{requiredFacetMask:required,facetBits:bits}};
   const adjacency=names.map((_,i)=>linked?1<<((i+1)%n):0);
   const reached=new Set([0]);
   for(const i of reached)for(let j=0;j<n;j++)if(adjacency[i]&(1<<j))reached.add(j);
   const closure=names.filter((_,i)=>reached.has(i));
   const missing=[],issues=[];
   for(const {prism,facetBitmask} of prismSummaries){
     const absent=required&~facetBitmask;
     if(!closure.includes(prism)||!absent)continue;
     const missingFacets=Object.keys(bits).filter(key=>bits[key]&absent);
     missing.push({prism,missingFacets,missingBitmask:absent});
     issues.push({code:'INCOMPLETE_TRANSITIVE_PRISM_MUTATION',prism,message:'Incomplete Prism '+prism+': '+missingFacets.join(', '),missingFacets});
   }
   const complete=issues.length===0;
   add('delta.graph',[graph,[decision],adjacency],{unknown:[],complete,missing,closure,issues});
   const state={adjacencyRows:adjacency,sha256:'sample'},request={expectedRevision:'a',operations:[operation]};
   const verdict={type:'uor.graph.delta-verdict.v1',admissible:complete,simdVerified:true,kernelSha256:state.sha256,targetVectorLanes:4,
    expectedRevision:'a',headRevision:'a',transitiveClosure:closure,missingFacetsGraph:missing,contradictions:issues,
    patternVerdict:{scaleInvariant:true,monotonicImprovement:true,admissionOperator:'uor://uor/prisms/admission/operator',antiPatternHits:0,registeredPatterns:20,inducedInDelta:0}};
   add('admission.delta',[graph,state,request],verdict);
   add('admission.delta',[graph,state,{...request,expectedRevision:'stale'}],{...verdict,expectedRevision:'stale',admissible:false,
    contradictions:[...issues,{code:'BASE_REVISION_MISMATCH',message:'BASE_REVISION_MISMATCH',prism:'uor-containers'}]});
  }
 }
 return examples;
}
