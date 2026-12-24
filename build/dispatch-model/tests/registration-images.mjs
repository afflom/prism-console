import assert from 'node:assert/strict';

const combined=process.argv[2]==='--issuer-registration';
assert.equal(process.argv.length,combined?3:2,'Expected optional --issuer-registration');
export const priorImage=combined?
 ['issuer-profile','ac6c127ea4507c9ebe36d180b63dba1d30d341dd33698fcf3c9fa35050c06224']:
 ['transaction-editor','263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e'];
export const registrationImage=combined?
 ['issuer-registration','d119b88375a4621b1b078d1a2154fb44acb9e9c80c495f823471eed1d3c90f56']:
 ['assistant-registration','fa54bf64519aa05e8b8da02f3f96afeeff6dd18fb6952ad5df5052d95fe7c0dc'];
