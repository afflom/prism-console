// Install the same navigation model for hash changes, dock links and flows.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {protocolSeed} from '../verifier/protocol.mjs';
const {source,controller,finish}=await installation('protocol','surfaces',protocolSeed,[]);
const ui=source.models['/artifacts/console-ui-model.json'];
const surfaces=[
 ['home','prism-home-panel','dock-home-btn',['home']],
 ['onboarding','prism-viewport-onboarding','subnav-onboarding',['onboarding','agents']],
 ['browser','prism-viewport-browser','fav-btn-browser',['browser']],
 ['explorer','prism-viewport-explorer','fav-btn-explorer',['explorer']],
 ['profile','prism-viewport-profile','subnav-profile',['profile']],
 ['account','prism-viewport-account','subnav-account',['account','agents']],
 ['settings','prism-viewport-settings','subnav-settings',['settings']],
 ['compiler','prism-viewport-compiler',null,[]],
 ['studio','prism-viewport-studio',null,['studio']],
 ['testnet','prism-viewport-testnet',null,[]],
 ['scm','prism-viewport-scm',null,['scm','platform']]
];
ui.configuration.navigation={
 defaultRoute:'home', group:{id:'personal-subnav',routes:['onboarding','profile','account','settings']},
 surfaces:Object.fromEntries(surfaces.map(([name,panel,link,actions])=>[name,{panel,link,actions}]))
};
function replace(index,old,value){
 assert.equal(controller[index].split(old).length,2);
 controller[index]=controller[index].replace(old,()=>value);
}
const template=controller[2];
replace(2,template.split('\n').find(line=>line.startsWith('const routeFromHash=')),`const routeFromHash=()=>{
 const name=location.hash.slice(1),navigation=config.navigation;
 return Object.hasOwn(navigation.surfaces,name)?name:navigation.defaultRoute;
};`);
replace(2,template.slice(template.indexOf('function applyRoute('),template.indexOf('function ensureScmInstalled(')),`function applyRoute(name){
 const {surfaces,group,defaultRoute}=config.navigation;
 const route=Object.hasOwn(surfaces,name)?name:defaultRoute;
 state.route=route;
 document.body.setAttribute('data-prism-surface',route);
 for(const [key,{panel,link}] of Object.entries(surfaces)){
   const view=el(panel),control=link&&el(link);
   if(view)view.hidden=key!==route;
   if(control){
     if(key===route)control.setAttribute('aria-current','page');
     else control.removeAttribute('aria-current');
   }
 }
 const subnav=el(group.id);
 if(subnav)subnav.hidden=!group.routes.includes(route);
 renderDockPinned();
 const actions={home:renderHome,onboarding:renderOnboardingWizard,agents:()=>loadConnectedAgents().catch(()=>{}),
   browser:()=>{if(!state.browser.uri)renderBrowserSurface()},explorer:renderExplorer,profile:renderProfileFields,
   account:renderAccountView,settings:renderSettingsFavorites,scm:ensureScmInstalled,
   platform:()=>loadPlatformData().catch(()=>{}),studio:()=>loadSchemaStudio().catch(()=>{})};
 for(const action of surfaces[route].actions){
   if(!Object.hasOwn(actions,action))throw Error('Unknown navigation action');
   actions[action]();
 }
}
`);
replace(8,controller[8].split('\n').find(line=>line.includes('const allowedRoutes=')), '');
replace(12,'allowedRoutes.includes(destination)','Object.hasOwn(config.navigation.surfaces,destination)');
await finish('Object.hasOwn(config.navigation.surfaces,destination)');
