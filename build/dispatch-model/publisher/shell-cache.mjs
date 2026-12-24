// Only anonymous requests for the installed service worker's static shell
// may populate Cache Storage. Require HTTP revalidation on every network hit.
const shellPaths=new Set(['/','/index.html','/manager-app.js','/brand-theme.css',
 '/manifest.webmanifest','/favicon.ico','/catalog/uor-foundation.json']);
export function shellRequest(req,url){
 return req.method==='GET'&&!url.search&&shellPaths.has(url.pathname)&&
   !['authorization','cookie','range','x-uor-draft-key'].some(k=>req.headers.has(k));
}
