import {readFileSync} from 'node:fs';

// The installation removes these literals from the immutable contributor driver.
// All subsequent projections read the same serialized UI configuration as the views.
export function installDisplay(configuration,controller,change){
  configuration.display=JSON.parse(readFileSync(new URL('../models/browser-display.json',import.meta.url)));
  function section(start,end,replacement){
    const part=controller.find(p=>typeof p==='string'&&p.includes(start));
    const begin=part.indexOf(start),stop=part.indexOf(end,begin+start.length);
    if(stop<0)throw Error('Missing display boundary '+end);
    change(part.slice(begin,stop),replacement);
  }
  change("route:'home',","route:config.navigation.defaultRoute,");
  section('installedPrisms:[','personalPins:',"installedPrisms:structuredClone(config.display.installed),\n");
  change("selectedDrawerId:'prism-explorer'","selectedDrawerId:config.display.selected");
  change("tab:'reader',history:","tab:config.display.reader.tabs.default,history:");
  change("hr < 12?'Good morning':hr < 18?'Good afternoon':'Good evening'",
    'config.display.greeting.find(row=>hr<row.until).text');
  change("!['prism-profile','prism-account','prism-settings'].includes(p.id)",'!config.display.homeExclude.includes(p.id)');
  section('const fixed=new Set(',');','const fixed=new Set(config.display.dockExclude');
  section('const APP_STREAM_TYPES=', 'function normalizeTypedItem',`const streamTypes=config.display.streams;
const APP_STREAM_TYPES=new Set(streamTypes.applications);
const MEDIA_STREAM_TYPES=new Set([...streamTypes.audio,...streamTypes.video,...streamTypes.image]);
const AUDIO_STREAM_TYPES=new Set(streamTypes.audio);
`);
  change("raw?.type || 'Article'","raw?.type || streamTypes.defaultType");
  change("let cat='Reading';","let cat=streamTypes.defaultCategory;");
  change("raw?.kind==='prism')cat='Apps'","raw?.kind===streamTypes.appKind)cat=streamTypes.appCategory");
  change("MEDIA_STREAM_TYPES.has(t))cat='Media'","MEDIA_STREAM_TYPES.has(t))cat=streamTypes.mediaCategory");
  change("item.category==='Apps'","item.category===streamTypes.appCategory");
  change("item.type==='VideoObject'","streamTypes.video.includes(item.type)");
  change("item.type==='ImageObject'","streamTypes.image.includes(item.type)");
  for(const tab of ['app','source','links'])change("b.tab==='"+tab+"'","b.tab===config.display.reader.tabs."+tab);
  change("doc.kind==='Prism' || doc.facets","doc.kind===config.display.reader.applicationKind || doc.facets");
  section('const coll=Array.isArray(doc.items)', ';',
    'const coll=config.display.reader.collections.map(key=>doc[key]).find(Array.isArray)');
  section('const skip=new Set(',');','const skip=new Set(config.display.reader.skip');
  for(const list of ['coll','listItems'])change(list+'.slice(0,24)',list+'.slice(0,config.display.reader.limit)');
  change("p.status==='ready_to_sign' || p.status==='approved_ready_to_promote'","config.display.proposals.visible.includes(p.status)");
  change("const needsRebase=p.status==='ready_to_sign'","const needsRebase=p.status===config.display.proposals.rebase");
  section('const OP_TEMPLATES={','async function loadSchemaStudio',
    'const OP_TEMPLATES=config.display.studio.templates;\n');
  change("sel.value=vocab[0]?.op || 'upsert_concern';","sel.value=vocab[0].op;");
  section('OP_TEMPLATES[cur?.op]||','],null,2)',
    "Object.hasOwn(OP_TEMPLATES,cur.op)?OP_TEMPLATES[cur.op]:{op:cur.op,...config.display.studio.defaults}");
  section("arr=[{op:'upsert_concern'",';','arr=[structuredClone(config.display.studio.empty)]');
}
