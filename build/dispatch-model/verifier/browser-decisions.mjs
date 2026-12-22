import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {parse} from 'parse5';
import {verifyViews} from './views.mjs';
import {reviewAdapters} from './adapters.mjs';
import {verifyInteractions} from './interactions.mjs';

export function verifyBrowser(bundle){
  const body=path=>bundle.assets[path].bodyText;
  const lib=JSON.parse(body('/artifacts/prism-runtime-library.json'));
  // Anchor the fixed adapter outside the candidate. Replacing both its source and
  // output must not turn a callback substitution into a valid projection.
  const hash=createHash('sha256').update(JSON.stringify(lib.drivers.controller)).digest('hex');
  assert.equal(hash,'977da800abe378dd9b1299ff6525e46697ee7154ede88f32cf0b9779c7c098fa','Unexpected controller implementation');
  const ui=JSON.parse(body('/artifacts/console-ui-model.json'));
  const views=verifyViews(bundle);
  const nodes=new Map();
  function visit(node){
    const id=node.attrs?.find(a=>a.name==='id')?.value;
    if(id){
      assert.ok(!nodes.has(id),'Duplicate ID '+id);
      nodes.set(id,node);
    }
    node.childNodes?.forEach(visit);
  }
  visit(parse(body('/index.html')));
  const {openRoutes,navigation,onboarding,authoring}=ui.configuration;
  const display=ui.configuration.display;
  assert.ok(display.installed.some(p=>p.id===display.selected));
  for(const app of display.installed)assert.ok(Object.hasOwn(navigation.surfaces,app.route.slice(1)));
  assert.ok(Object.hasOwn(display.studio.templates,display.studio.empty.op));
  for(const route of Object.values(openRoutes))assert.ok(Object.hasOwn(navigation.surfaces,route));
  for(const [index,[tab,panel]] of onboarding.tabs.entries()){
    assert.ok(nodes.has(tab)&&nodes.has(panel));
    assert.equal(ui.interactions.find(e=>e.target===tab&&e.operation==='onboardingStep')?.parameters.step,index+1);
  }
  assert.ok(onboarding.tabs[onboarding.enrolled-1]);
  assert.deepEqual(onboarding.issuers,ui.interactions.filter(e=>e.operation==='enrollmentIssuer')
    .map(e=>[e.target,e.parameters.issuer]));
  const workspace=ui.interactions.filter(e=>e.operation==='workspace');
  assert.deepEqual(workspace.map(e=>e.parameters.action).sort(),Object.keys(authoring.actions).sort());
  const bindings=verifyInteractions(body('/manager-app.js'),ui,nodes,lib);
  const controller=reviewAdapters(bundle).scripts['/manager-app.js'];
  return {views,bindings,controller:controller.sha256};
}
