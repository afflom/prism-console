import {projectController} from './adapters.mjs';
import {parse} from 'acorn';

// Keep source locations and predicates, including decisions inside closures.
export function inventory(bundle){
  const js=bundle.assets['/manager-app.js'].bodyText;
  const read=name=>JSON.parse(bundle.assets['/artifacts/'+name+'.json'].bodyText);
  const parts=projectController(read('prism-workspace-source'),read('prism-runtime-library').drivers,read('console-ui-model'));
  let offset=0;
  const ranges=parts.map(([origin,text],part)=>({origin,part,end:offset+=text.length}));
  if(parts.map(([,text])=>text).join('')!==js)throw Error('Unexpected controller');
  const tree=parse(js,{sourceType:'module',ecmaVersion:'latest',locations:true});
  const decisions=[];
  function visit(node,scope=[],parent){
    if(!node?.type)return;
    if(/^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type)){
      const name=node.id?.name??parent.id?.name??parent.key?.name??parent.key?.value??'callback';
      scope=[...scope,name];
    }
    const predicate={
      IfStatement:node.test,ConditionalExpression:node.test,LogicalExpression:node.left,
      SwitchStatement:node.discriminant,SwitchCase:node.test,WhileStatement:node.test,
      DoWhileStatement:node.test,ForStatement:node.test,AssignmentPattern:node.right,
      ChainExpression:node.expression
    }[node.type];
    if(predicate){
      const {origin,part}=ranges.find(r=>r.end>predicate.start);
      decisions.push({origin,part,scope:scope.join('.')||'module',line:node.loc.start.line,column:node.loc.start.column,
      kind:node.type,condition:js.slice(predicate.start,predicate.end)});
    }
    for(const value of Object.values(node)){
      if(Array.isArray(value))value.forEach(child=>visit(child,scope,node));
      else if(value?.type)visit(value,scope,node);
    }
  }
  visit(tree);
  return decisions;
}
