// Independent inputs for the projected browser consumer checks.
export const successorImages={
 'authority-parts':'91c8d15c1083d7d51454d4a52e81992be7278a6c820269e55419d6dbeabbe4d2',
 'authority-text':'d96a42f5adce09312cc5270389e938c03bc409909e652c2dd8a6a31c022d3548'
};
const option=process.argv[2]?.slice(2);
export const successor=Object.hasOwn(successorImages,option)&&process.argv[2]==='--'+option?option:null;
