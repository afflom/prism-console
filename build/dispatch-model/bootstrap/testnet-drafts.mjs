import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {bootstrap as parent} from '../tests/testnet-instances-inputs.mjs';

const {rules,finish}=await installation('testnet-instances','testnet-drafts',parent,[642]);
const handler=rules['mcp.draft'];
// Use the same credential lookup as the other authenticated MCP tools.
// Keep authenticated identity, draft visibility and the existing key precedence.
const lookup=handler.output.$let.at(-1).$branch[2].$branch[2].$transition[0].draft.$branch[2].$project;
assert.deepEqual(lookup,['draft.readKey',{$input:'request'},{$absent:true},{$absent:true}]);
lookup[2]={$input:'args'};
await finish('Testnet instance could not be verified.');
