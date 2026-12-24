// Size pass. The kernel still carries the constant data of the program that it
// replaced: file names, assembly text and tables that no function reads. Every
// function is derived from the model now, and the texts that they use are
// written by the compiler to other addresses. Keep the four parts that are
// read and drop the rest. Addresses and code don't move.
import assert from 'node:assert/strict';
import {keptData,oldData} from '../verifier/unused-data.mjs';
export function installUnusedData(source,lib){
 const {data,functions}=lib.kernel;
 assert.ok(functions.every(f=>f.derive&&!f.body),'A function is not derived from the model');
 oldData(data);
 lib.kernel.data=keptData(data);
}
