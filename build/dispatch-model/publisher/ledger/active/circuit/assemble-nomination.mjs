import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';

const EXPECTED_TRANSLATOR_SHA256 = '5f166a5beeca7cc55fbbbd81e64052d236209b1797ab53f1f9df40907eeca02e';
const EXPECTED_SUFFIX = 'export default{fetch:serveEntry};';

const [buildDirArg, outFileArg, mode] = process.argv.slice(2);
if (!buildDirArg || !outFileArg || !(process.argv.length === 4 || (process.argv.length === 5 && mode === '--participation'))) {
  throw new Error('Usage: node assemble-nomination.mjs BUILD NEWFILE [--participation]');
}

const cwd = process.cwd();
const translatorPath = path.resolve(cwd, buildDirArg, 'translator.mjs');
const outPath = path.resolve(cwd, outFileArg);


const translatorBytes = await readFile(translatorPath);
const actualSha256 = createHash('sha256').update(translatorBytes).digest('hex');
if (actualSha256 !== EXPECTED_TRANSLATOR_SHA256) {
  throw new Error(`translator.mjs sha256 mismatch: expected ${EXPECTED_TRANSLATOR_SHA256}, got ${actualSha256}`);
}

const translatorSource = translatorBytes.toString('utf8');
if (!translatorSource.endsWith(EXPECTED_SUFFIX)) {
  throw new Error(`translator.mjs does not end with expected suffix: ${EXPECTED_SUFFIX}`);
}

const styleText = [
  '*,*::before,*::after{box-sizing:border-box}',
  'html{color-scheme:light;font-size:16px;-webkit-text-size-adjust:100%}',
  'body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px 16px;background:#f7f8fa;color:#111827;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;line-height:1.55}',
  '.card{width:100%;max-width:560px;background:#ffffff;border:1px solid #d1d5db;border-radius:12px;padding:28px 24px;box-shadow:0 1px 3px rgba(17,24,39,0.06)}',
  '.brand{font-size:0.75rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#374151;margin:0 0 8px}',
  'h1{margin:0 0 14px;font-size:1.5rem;line-height:1.25;font-weight:700;color:#111827}',
  'h2{margin:0 0 8px;font-size:1rem;line-height:1.35;font-weight:700;color:#111827}',
  'p{margin:0 0 12px;font-size:0.95rem;color:#111827}',
  '.muted{color:#374151;font-size:0.9rem}',
  '.status{margin:16px 0 0;padding:10px 12px;border-radius:8px;background:#f3f4f6;border:1px solid #d1d5db;color:#111827;font-size:0.9rem;font-weight:500}',
  '.status:empty{display:none}',
  '.error{margin:16px 0 0;padding:10px 12px;border-radius:8px;background:#fef2f2;border:1px solid #b91c1c;color:#7f1d1d;font-size:0.9rem;font-weight:600}',
  '.actions{margin-top:18px;display:flex;flex-direction:column;gap:14px}',
  'label.muted{display:flex;align-items:flex-start;gap:10px;cursor:pointer;color:#111827;font-size:0.92rem;line-height:1.45}',
  'input[type="checkbox"]{margin-top:3px;width:18px;height:18px;flex:0 0 auto;accent-color:#111827}',
  'button.primary{appearance:none;border:1px solid #111827;background:#111827;color:#ffffff;font:inherit;font-size:0.95rem;font-weight:600;padding:10px 16px;border-radius:8px;cursor:pointer;align-self:flex-start}',
  'button.primary:hover:not(:disabled){background:#1f2937;border-color:#1f2937}',
  'button.primary:focus-visible,input[type="checkbox"]:focus-visible{outline:2px solid #1d4ed8;outline-offset:2px}',
  'button.primary:disabled{background:#9ca3af;border-color:#9ca3af;color:#111827;cursor:not-allowed;opacity:0.85}',
  'section.meta{margin-top:18px;padding-top:16px;border-top:1px solid #e5e7eb}',
  'p.meta{margin:0 0 12px;padding:10px 12px;border-radius:8px;background:#f9fafb;border:1px solid #d1d5db;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:0.85rem;color:#111827;word-break:break-all}',
  '[hidden]{display:none!important}',
  '@media (max-width:480px){.card{padding:22px 16px}button.primary{width:100%}}',
].join('');

async function page(publicCheck) {
  const entryPath = path.resolve(cwd, 'ingress', publicCheck ? 'participation-page.mjs' : 'nomination-page.mjs');
  const bundleResult = await build({
    entryPoints: [entryPath],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    minify: true,
    legalComments: 'none',
    write: false,
  });

  if (!bundleResult.outputFiles || bundleResult.outputFiles.length !== 1) {
    throw new Error('Expected exactly one bundled output file from esbuild');
  }

  const scriptText = bundleResult.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

  const sha256Base64 = (value) => createHash('sha256').update(value, 'utf8').digest('base64');
  const scriptHash = `sha256-${sha256Base64(scriptText)}`;
  const styleHash = `sha256-${sha256Base64(styleText)}`;

  const csp = [
    "default-src 'none'",
    `script-src '${scriptHash}'`,
    `style-src '${styleHash}'`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    publicCheck ? "connect-src 'self'" : "connect-src 'none'",
    "img-src 'none'",
    "font-src 'none'",
    "object-src 'none'",
  ].join('; ');

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${publicCheck ? 'Participate in Prism' : 'Propose this browser'}</title><style>${styleText}</style></head><body>${publicCheck ? '<main class="card"></main>' : ''}<script>${scriptText}</script></body></html>`;

  const prefix = publicCheck || !mode ? 'export default' : 'const nominationHandler=';
  const action = publicCheck ? 'participation' : 'issuer-request';
  const fallback = publicCheck ? 'nominationHandler.fetch' : 'serveEntry';
  return `${prefix}{async fetch(request,env,ctx){const url=new URL(request.url);if(url.pathname+url.search!=='/?bootstrap=1&action=${action}'){return ${fallback}(request,env,ctx);}const baseHeaders={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY'};if(request.method!=='GET'){return new Response('Method Not Allowed',{status:405,headers:{...baseHeaders,'allow':'GET','content-type':'text/plain; charset=utf-8'}});}const hostHeader=request.headers.get('host');if(url.protocol!=='https:'||url.host!=='prism.uor.foundation'||(hostHeader!==null&&hostHeader.trim().toLowerCase()!=='prism.uor.foundation')){return new Response('Forbidden',{status:403,headers:{...baseHeaders,'content-type':'text/plain; charset=utf-8'}});}let verified=false;try{const verifyRes=await serveEntry(new Request('https://prism.uor.foundation/?bootstrap=1&release=1.52.1&verify=1'),env,ctx);if(verifyRes&&verifyRes.status===200){const data=await verifyRes.json();verified=data!==null&&typeof data==='object'&&data.signed===true&&data.active===true;}}catch{verified=false;}if(!verified){return new Response('Conflict',{status:409,headers:{...baseHeaders,'content-type':'text/plain; charset=utf-8'}});}return new Response(${JSON.stringify(html)},{status:200,headers:{...baseHeaders,'content-type':'text/html; charset=utf-8','content-security-policy':${JSON.stringify(csp)}}});}};`;
}

const replacement = await page(false) + (mode ? await page(true) : '');
const assembled = translatorSource.slice(0, translatorSource.length - EXPECTED_SUFFIX.length) + replacement;

await writeFile(outPath, assembled, { encoding: 'utf8', flag: 'wx' });
