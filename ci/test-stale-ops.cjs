// Actual Operations component; read-only RPC responses are MODELLED.
const fs=require('fs'),path=require('path'),Module=require('module'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),req=Module.createRequire(path.join(root,'package.json')),ts=req('typescript');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const orig=Module._load;Module._load=function(id,parent,main){return orig.call(this,id.startsWith('@/')?path.join(root,id.slice(2)):id,parent,main)};
require('../lib/test-dom.ts');const React=req('react'),{act,useState,useEffect}=React,{createRoot}=req('react-dom/client'),{C}=require('../lib/golf.ts');
const source=fs.readFileSync(path.join(root,'components/manage.tsx'),'utf8'),p=ts.createSourceFile('manage.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const node=p.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='OpsMetrics');assert.ok(node);
// 212.164: the System health block is its own component inside Operations; rendered here with a MODELLED get_system_health answer
const healthNode=p.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='SystemHealth');assert.ok(healthNode);
const js=ts.transpileModule(healthNode.getText(p)+'\n'+node.getText(p).replace("export function", "function"),{compilerOptions:{target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React}}).outputText;
const hourAgo=new Date(Date.now()-60000).toISOString(), twoDaysAgo=new Date(Date.now()-50*36e5).toISOString(), thirtyHoursAgo=new Date(Date.now()-30*36e5).toISOString();
const healthCases=[
  {name:'none yet',h:{backup:null,backup_last_ok:null,mirror:null,mirror_last_ok:null,cron_failed_24h:null,cron_failures:[],cron_as_of:null,cron_note:'no scheduled-job figures recorded yet',db_bytes:null,db_bytes_as_of:null,db_bytes_30d_ago:null},expect:['none recorded yet','no scheduled-job figures recorded yet','measured by each nightly backup','free plan allows 500 MB']},
  {name:'all good',h:{backup:{ran_at:hourAgo,ok:true,detail:'dump 1.5M; 0 FAIL',db_bytes:36e6},backup_last_ok:hourAgo,mirror:{ran_at:hourAgo,ok:true,detail:'61 profiles'},mirror_last_ok:hourAgo,cron_failed_24h:0,cron_failures:[],cron_as_of:hourAgo,cron_note:null,db_bytes:36e6,db_bytes_as_of:hourAgo,db_bytes_30d_ago:35e6},expect:['ok ·','dump 1.5M; 0 FAIL','61 profiles','0 failed · the 24 h before','36 MB','+1.0 MB in 30 days · as of']},
  {name:'failed + overdue + cron',h:{backup:{ran_at:hourAgo,ok:false,detail:'run failure — restore 3 error(s)',db_bytes:null},backup_last_ok:twoDaysAgo,mirror:{ran_at:hourAgo,ok:false,detail:'GitHub run failure'},mirror_last_ok:twoDaysAgo,cron_failed_24h:1,cron_failures:[{job:'tee-reminders',at:hourAgo,message:'boom'}],cron_as_of:hourAgo,cron_note:null,db_bytes:420e6,db_bytes_as_of:hourAgo,db_bytes_30d_ago:36e6},expect:['FAILED ·','last good one','1 failed · the 24 h before','tee-reminders','boom','420 MB · nearly full']},
  {name:'amber: backup overdue, mirror overdue, cron log unreadable, database getting large',h:{backup:{ran_at:thirtyHoursAgo,ok:true,detail:'dump 1.5M',db_bytes:300e6},backup_last_ok:thirtyHoursAgo,mirror:{ran_at:twoDaysAgo,ok:true,detail:'61 profiles'},mirror_last_ok:twoDaysAgo,cron_failed_24h:null,cron_failures:[],cron_as_of:null,cron_note:'no scheduled-job figures recorded yet',db_bytes:300e6,db_bytes_as_of:thirtyHoursAgo,db_bytes_30d_ago:null},expect:['overdue — nothing since','overdue — no mirror for two nights','no scheduled-job figures recorded yet','300 MB · getting large']},
];
(async()=>{let count=0;let hi=0;for(const job of [{scheduled:true,last_run:null},{scheduled:true,last_run:{finished_at:'2026-11-14T09:00:00Z',completed_games:3,deleted_games:2,reviewed_games:1,completed_rounds:4,failures:0}},{scheduled:false,last_run:{failures:2}},{scheduled:true,last_run:{failures:0}}]){
 const hc=healthCases[hi++%healthCases.length];
 const el=document.createElement('div');document.body.append(el);const r=createRoot(el);const Ops=Function('React','useState','useEffect','supabase','rpcAll','failureMessage','C','useAnalyticsRpc','AnalyticsReadStatus',js+'return OpsMetrics;')(React,useState,useEffect,{rpc:(name)=>Promise.resolve({data:name==='get_system_health'?hc.h:{stale_job:job},error:null})},()=>Promise.resolve({data:[]}),()=>'',C,require('../components/analytics-read.tsx').useAnalyticsRpc,require('../components/analytics-read.tsx').AnalyticsReadStatus);
 await act(async()=>{r.render(React.createElement(Ops));await new Promise(x=>setTimeout(x,0))});assert.ok(el.textContent.includes('Daily cleanup · 4 a.m. Eastern'));count++;
 assert.ok(el.textContent.includes(job.scheduled?'Scheduled':'Not scheduled'));count++;
 if(!job.last_run)assert.ok(el.textContent.includes('No daily cleanup run recorded yet.'));else assert.ok(el.textContent.includes(`${job.last_run.failures} failures`));count++;
 assert.ok(el.textContent.includes('System health'),'health block rendered');count++;
 for(const t of hc.expect){assert.ok(el.textContent.includes(t),`health "${hc.name}" shows "${t}" — got: ${el.textContent.slice(el.textContent.indexOf('System health'),el.textContent.indexOf('System health')+400)}`);count++;}
 await act(async()=>r.unmount());el.remove();
 }console.log(`stale Operations: PASS (${count} rendered assertions incl. the System health block in four states (none, good, failed, amber); actual component, MODELLED read-only RPC)`);
})().catch(e=>{console.error(e);process.exit(1)});
