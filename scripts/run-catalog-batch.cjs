const { spawnSync } = require('node:child_process');
const { resolve } = require('node:path');
const root=resolve(__dirname,'..');
const env={...process.env,VITE_API_BASE_URL:'https://audit-fixture.invalid',VITE_API_WITH_CREDENTIALS:'false',VITE_SENTRY_DSN:''};
for(const key of ['SENTRY_AUTH_TOKEN','SENTRY_ORG','SENTRY_PROJECT','SENTRY_RELEASE']) delete env[key];
function run(args) {
  const started=Date.now();
  const result=spawnSync('npm',args,{cwd:root,env,stdio:'inherit',shell:process.platform==='win32'});
  console.log(`${args.join(' ')}: ${((Date.now()-started)/1000).toFixed(1)}s`);
  if(result.error) throw result.error;
  if(result.status!==0) process.exit(result.status??1);
}
// Fail fast on contracts; the existing authoritative CI checks remain intact.
run(['run','test:catalog:preflight']);
run(['run','build']);
run(['run','test:catalog:browser']);
