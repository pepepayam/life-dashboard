/* Isolated local-only trial. Node >= 20. Never serves data, repo metadata or credentials. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const MIME = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const STATIC = new Set(['index.html','styles.css','sw.js','manifest.webmanifest','apple-touch-icon.png','icon.svg','icon-192.png','icon-512.png','icon-maskable.png',
  ...fs.readdirSync(path.join(ROOT,'js')).filter(x=>/^[a-z-]+\.js$/.test(x)).map(x=>'js/'+x)]);
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; worker-src 'self'; manifest-src 'self'";
function createPreview({assistantHandler=null,assetTransform=null}={}){
  return http.createServer((req,res)=>{
    const host=req.headers.host||'';
    if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)){res.writeHead(403);return res.end('Local preview only');}
    const headers={'Content-Security-Policy':CSP,'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cache-Control':'no-store','X-Frame-Options':'DENY','Permissions-Policy':'microphone=(), camera=(), geolocation=()'};
    if(assistantHandler && req.url==='/api/assistant')return assistantHandler(req,res);
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,headers);return res.end();}
    let u;try{u=new URL(req.url,'http://localhost');}catch{res.writeHead(400,headers);return res.end();}
    const name=u.pathname==='/'?'index.html':u.pathname.slice(1);
    if(!STATIC.has(name)){res.writeHead(404,headers);return res.end('Not found');}
    const file=path.join(ROOT,name);
    try{
      let body=fs.readFileSync(file);
      if(name==='index.html'){
        // Trial never loads third-party fonts; unmistakable indicator inside the document.
        body=Buffer.from(body.toString('utf8').replace(/<link[^>]+https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>\n?/g,'').replace('<body>',assistantHandler?'<body data-trial="local" data-assistant-cloud="enabled">':'<body data-trial="local">'));
      }
      if(assetTransform)body=Buffer.from(assetTransform(name,body));
      res.writeHead(200,{...headers,'Content-Type':MIME[path.extname(file)],'Content-Length':body.length});
      return res.end(req.method==='HEAD'?undefined:body);
    }catch{res.writeHead(404,headers);return res.end();}
  });
}
if(require.main===module){
  const server=createPreview();server.listen(0,'127.0.0.1',()=>{
    console.log('TEST ONLY — use a fresh browser profile, synthetic data, no real credentials.');
    console.log('Open http://127.0.0.1:'+server.address().port+'/ (Ctrl+C to stop)');
  });
}
module.exports={createPreview,STATIC,CSP};
