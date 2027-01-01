// Execute the actual device controller with two independent tab runtimes and shared browser storage.
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),Module=require('module');
const repo=path.resolve(__dirname,'..'),req=Module.createRequire(path.join(repo,'package.json')),ts=req('typescript');
const source=ts.transpileModule(fs.readFileSync(path.join(repo,'lib/scoring-device.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
// 212.176: scoring-device imports the device identity (212.135); each tab gets its own copy, reading the shared localStorage
const identitySource=ts.transpileModule(fs.readFileSync(path.join(repo,'lib/device-identity.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
function identity(){const im=new Module('device-identity',module);im._compile(identitySource,'device-identity.js');return im.exports;}
function storage(){const map=new Map();return{get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),clear:()=>map.clear()};}
const shared=storage(),leases=new Map(),labels=new Map();let online=true,fail=false,holderIdle=false;
Object.defineProperty(globalThis,'navigator',{value:{get onLine(){return online}},configurable:true});
function tab(session=storage()){
 const m=new Module('device-controller',module);m.require=id=>id==='./device-identity'?identity():require(id);m._compile(source,'device-controller.js');
 const window={localStorage:shared,sessionStorage:session,location:{reload(){window.reloads++}},reloads:0};
 return{api:m.exports,window,async check(takeover=false,uid='u1'){global.window=window;await m.exports.checkScoringDevice(client,uid,takeover)},use(){global.window=window;return m.exports}};
}
const client={async rpc(name,args){assert.equal(name,'claim_scoring_device');if(fail)return{data:null,error:{message:'offline'}};const current=leases.get('u1');let active=!current||current===args.p_token||current===args.p_previous||args.p_takeover;let superseded=false;
 // 0166: a holder silent for the idle window is superseded without asking.
 if(!active&&holderIdle){active=true;superseded=true;}
 if(active)leases.set('u1',args.p_token);if(current!==args.p_token&&active)holderIdle=false;if(args.p_label)labels.set(active?args.p_token:'-',args.p_label);return{data:{active,resumed:!!current&&current===args.p_previous,...(superseded?{superseded:true}:{}),...(active?{}:{holder:{label:labels.get(current)||null,last_seen_at:new Date(Date.now()-120000).toISOString(),claimed_at:null}})},error:null};}};
(async()=>{
 const phone=tab();await phone.check();assert.equal(phone.api.scoringDeviceState(),'primary');
 const phoneToken=phone.api.scoringDeviceToken();phone.use().scoringStorage().setItem('bnn_round_draft_v1','phone offline score 4');
 const desktop=tab();await desktop.check();assert.equal(desktop.api.scoringDeviceState(),'viewer');assert.equal(leases.get('u1'),phoneToken,'opening desktop never transfers');
 assert.equal(desktop.use().scoringStorage().getItem('bnn_round_draft_v1'),null,'viewer cannot consume phone outbox');
 online=false;await phone.check();assert.equal(phone.api.scoringDeviceState(),'primary','primary stays usable offline');
 online=true;await desktop.check(true);assert.equal(desktop.api.scoringDeviceState(),'primary');assert.equal(desktop.window.reloads,1);
 const desktopToken=desktop.api.scoringDeviceToken();assert.notEqual(desktopToken,phoneToken);
 phone.use().scoringStorage().setItem('bnn_game_scores_g_p','late phone offline work');phone.use().scoringStorage().setItem('bnn_round_draft_v1','stale phone score 9');
 assert.equal(desktop.use().scoringStorage().getItem('bnn_game_scores_g_p'),null,'old tab cannot poison new primary outbox');
 await phone.check();assert.equal(phone.api.scoringDeviceState(),'viewer');assert.equal(phone.use().scoringStorage().getItem('bnn_round_draft_v1'),'stale phone score 9','revocation retains offline work');
 await phone.check();assert.equal(leases.get('u1'),desktopToken,'old phone never automatically takes control back');
 desktop.use().scoringStorage().setItem('bnn_game_scores_g_p','desktop saved 6');
 const reload=tab(desktop.window.sessionStorage);await reload.check();assert.equal(reload.api.scoringDeviceState(),'primary');assert.notEqual(reload.api.scoringDeviceToken(),desktopToken,'reload fences previous runtime');assert.equal(reload.use().scoringStorage().getItem('bnn_game_scores_g_p'),'desktop saved 6','normal reload recovers prior tab work');
 await desktop.check();assert.equal(desktop.api.scoringDeviceState(),'viewer','duplicate tab token rotation fences original');
 fail=true;await reload.check();assert.equal(reload.api.scoringDeviceState(),'primary','failed read is not revocation');fail=false;
 await phone.check(true);assert.equal(phone.api.scoringDeviceState(),'primary');assert.equal(phone.use().scoringStorage().getItem('bnn_round_draft_v1'),'phone offline score 4','same-browser explicit resume uses current primary backup, never stale 9');
 const archives=JSON.parse(shared.getItem('bnn_scoring_recovery_v1'));assert.ok(archives.some(a=>Object.values(a.data).includes('stale phone score 9')),'archived work remains recoverable');
 const offlineReload=tab(phone.window.sessionStorage);online=false;await offlineReload.check();assert.equal(offlineReload.api.scoringDeviceState(),'primary','known primary resumes offline');
 phone.api.releaseScoringDeviceRuntime();offlineReload.api.releaseScoringDeviceRuntime(); /* app fully closed: no runtime left to answer */ const closedMobile=tab();await closedMobile.check();assert.equal(closedMobile.api.scoringDeviceState(),'primary','known mobile resumes offline even when sessionStorage was lost');
 const freshOffline=tab();freshOffline.window.localStorage=storage();await freshOffline.check();assert.equal(freshOffline.api.scoringDeviceState(),'checking','unknown device cannot claim offline');online=true;
 leases.clear();online=true;
 const mobile=tab();mobile.window.localStorage=storage();const computer=tab();computer.window.localStorage=storage();await mobile.check();mobile.use().scoringStorage().setItem('bnn_round_draft_v1','offline mobile 8');await computer.check();assert.equal(computer.api.scoringDeviceState(),'viewer');await computer.check(true);computer.use().scoringStorage().setItem('bnn_round_draft_v1','desktop 3');await mobile.check();assert.equal(mobile.api.scoringDeviceState(),'viewer');assert.equal(mobile.use().scoringStorage().getItem('bnn_round_draft_v1'),'offline mobile 8');await mobile.check(true);assert.equal(mobile.use().scoringStorage().getItem('bnn_round_draft_v1'),null,'physical-device transfer back never replays stale offline 8');assert.ok(mobile.window.localStorage.getItem('bnn_scoring_recovery_v1').includes('offline mobile 8'));
 mobile.use().scoringStorage().setItem('bnn_round_draft_v1','same mobile pending 7');const mobileToken=mobile.api.scoringDeviceToken();
 const dupTab=tab();dupTab.window.localStorage=mobile.window.localStorage;await dupTab.check();assert.equal(dupTab.api.scoringDeviceState(),'viewer','a second tab while the first is still open is a duplicate, not a relaunch');assert.equal(leases.get('u1'),mobileToken,'the open tab keeps the lease');dupTab.api.releaseScoringDeviceRuntime();
 mobile.api.releaseScoringDeviceRuntime(); /* the app is killed: its runtime can no longer answer */ const closedOnline=tab();closedOnline.window.localStorage=mobile.window.localStorage;await closedOnline.check();assert.equal(closedOnline.api.scoringDeviceState(),'primary','193.3: the same installation relaunched online (sessionStorage lost) resumes silently, no prompt');assert.equal(closedOnline.window.reloads,0,'a silent resume does not reload');assert.notEqual(closedOnline.api.scoringDeviceToken(),mobileToken,'resume rotates the token so the dead runtime is fenced');assert.equal(closedOnline.use().scoringStorage().getItem('bnn_round_draft_v1'),'same mobile pending 7','known installation resume retains its still-current pending work');assert.equal(leases.get('u1'),closedOnline.api.scoringDeviceToken());
 const otherDevice=tab();otherDevice.window.localStorage=storage();await otherDevice.check();assert.equal(otherDevice.api.scoringDeviceState(),'viewer','a different device still gets the prompt');assert.equal(leases.get('u1'),closedOnline.api.scoringDeviceToken(),'a different device opening never takes the lease');
 const strangerInstall=tab();strangerInstall.window.localStorage=storage();strangerInstall.window.localStorage.setItem('bnn_primary_scoring_owner_v1',JSON.stringify({user:'u1',token:'stale-token-from-last-month'}));await strangerInstall.check();assert.equal(strangerInstall.api.scoringDeviceState(),'viewer','an installation whose remembered token is no longer the lease stays a viewer');
 // 0166: the holder (closedOnline) goes silent; a different device opened later takes over without a prompt
 // and starts clean (its old outbox archived, not replayed); the old holder is fenced when it returns.
 closedOnline.use().scoringStorage().setItem('bnn_round_draft_v1','holder work before going silent');
 const idleLaptop=tab();idleLaptop.window.localStorage=storage();idleLaptop.window.localStorage.setItem('bnn_primary_scoring_owner_v1',JSON.stringify({user:'u1',token:'laptop-old-token'}));
 idleLaptop.window.localStorage.setItem('bnn_device_scores:u1:laptop-old-token:bnn_round_draft_v1','laptop stale outbox from last month');
 holderIdle=true;await idleLaptop.check();assert.equal(idleLaptop.api.scoringDeviceState(),'primary','idle holder is superseded silently');assert.equal(idleLaptop.window.reloads,0);
 assert.equal(idleLaptop.use().scoringStorage().getItem('bnn_round_draft_v1'),null,'superseding device never replays its own stale outbox');
 assert.ok(idleLaptop.window.localStorage.getItem('bnn_scoring_recovery_v1').includes('laptop stale outbox from last month'),'stale outbox archived for download');
 await closedOnline.check();assert.equal(closedOnline.api.scoringDeviceState(),'viewer','silent holder is fenced when it returns');
 assert.equal(closedOnline.use().scoringStorage().getItem('bnn_round_draft_v1'),'holder work before going silent','fenced holder keeps its unsynced work');
 holderIdle=false;const liveLaptop2=tab();liveLaptop2.window.localStorage=storage();await liveLaptop2.check();assert.equal(liveLaptop2.api.scoringDeviceState(),'viewer','a live holder still fences every other device');
 await closedOnline.check(true);assert.equal(closedOnline.api.scoringDeviceState(),'primary','explicit takeover still works');
 // Execute the shipped Supabase fetch adapter: capture a token at request time,
 // preserve auth headers, retain the response, and surface database fencing.
 const numbers=new Module('save-numbers',module);numbers._compile(ts.transpileModule(fs.readFileSync(path.join(repo,'lib/save-numbers.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,'save-numbers.js');
 const httpModule=new Module('device-http',module);httpModule.require=id=>id==='./save-numbers'?{...numbers.exports,SAVE_WAIT_MS:30}:id==='./scoring-device'?closedOnline.api:id==='./device-identity'?{deviceIdentity:()=>({id:'24200000-0000-0000-0000-0000000000ee',name:'iPhone - home-screen app'})}:id==='@supabase/ssr'?{createBrowserClient:(_url,_key,options)=>({send:options.global.fetch})}:require(id);
 httpModule._compile(ts.transpileModule(fs.readFileSync(path.join(repo,'lib/supabase.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,'device-http.js');
 const realFetch=global.fetch;let sentHeaders;global.fetch=async(_input,init)=>{sentHeaders=init.headers;return new Response(JSON.stringify({message:'Scoring is active on another device. Make this device primary to continue; your local scores are preserved.'}),{status:400,headers:{'content-type':'application/json'}})};
 const response=await httpModule.exports.createClient().send(new Request('https://api.invalid/score',{headers:{Authorization:'Bearer test-token'}}));assert.equal(sentHeaders.get('authorization'),'Bearer test-token');assert.equal(sentHeaders.get('x-bnn-scoring-device'),closedOnline.api.scoringDeviceToken());assert.equal(sentHeaders.get('x-bnn-device-id'),'24200000-0000-0000-0000-0000000000ee');assert.equal(sentHeaders.get('x-bnn-device-name'),'iPhone - home-screen app');assert.equal(closedOnline.api.scoringDeviceState(),'viewer','database rejection reaches UI controller');assert.equal(response.status,400);assert.match((await response.json()).message,/Scoring is active/);
 // 212.209: every score save carries a number that goes up; nothing else does; one that isn't answered is given up, so the next can go
 const http=httpModule.exports.createClient(),nums=[];global.fetch=async(_i,init)=>{nums.push(init.headers.get('x-bnn-save-seq'));assert.equal(init.headers.get('authorization'),'Bearer t');return new Response('null',{status:200})};
 for(const fn of numbers.exports.SCORE_SAVES)await http.send('https://api.invalid/rest/v1/rpc/'+fn,{headers:{Authorization:'Bearer t'}});assert.equal(nums.length,4);assert.ok(nums.every((n,i)=>/^\d+$/.test(n)&&(!i||Number(n)>Number(nums[i-1]))),nums.join());
 nums.length=0;await http.send('https://api.invalid/rest/v1/rpc/reset_game_scores',{headers:{Authorization:'Bearer t'}});await http.send('https://api.invalid/rest/v1/game_players',{headers:{Authorization:'Bearer t'}});assert.deepEqual(nums,[null,null]);
 global.fetch=(_i,init)=>new Promise((_,no)=>init.signal?.addEventListener('abort',()=>no(new DOMException('Aborted','AbortError'))));await assert.rejects(http.send('https://api.invalid/rest/v1/rpc/save_personal_round',{headers:{Authorization:'Bearer t'}}),/Aborted/,'an unanswered save is given up');global.fetch=realFetch;
 // 212.176: the viewer is told which device holds scoring; the device describes itself with 212.135's identity + a 4-char code
 { const api=tab().use(); global.crypto=global.crypto||require('node:crypto').webcrypto;
   assert.equal(api.holderPhrase({label:'iPhone - home-screen app · 4F2A',lastSeenAt:null,claimedAt:null}),'your iPhone (home-screen app), code 4F2A');
   assert.equal(api.holderPhrase({label:'Windows PC - Chrome',lastSeenAt:null,claimedAt:null}),'your Windows PC (Chrome)'); assert.equal(api.holderPhrase(null),'your primary device');
   assert.equal(api.lastSeenPhrase({label:null,lastSeenAt:new Date(Date.now()-3*60000).toISOString(),claimedAt:null}),'last active 3 min ago'); assert.equal(api.lastSeenPhrase(null),'');
   const c1=api.installCode(), c2=api.installCode(); assert.ok(/^[0-9A-F]{4}$/.test(c1)&&c1===c2,'the code is the installation id\'s first four characters, stable');
   assert.ok(api.deviceLabel().endsWith(' · '+c1),'the label carries the code');
   const seen=[];for(const [,v] of labels)seen.push(v);assert.ok(seen.length>0&&seen.every(v=>typeof v==='string'&&v.includes(' · ')),'every claim sends a device label');
   const viewer=[...leases.keys()].length?tab():null; if(viewer){ await viewer.check(); const h=viewer.use().scoringDeviceHolder(); assert.ok(h&&h.lastSeenAt,'a passive device learns who holds scoring and when it was last seen'); } }
 console.log('PASS: actual controller phone-first, silent same-installation relaunch, passive desktop, offline primary, explicit transfer, tab fencing, isolated outboxes, retained/archived work, normal and offline reload, failed-read retention');
})().catch(e=>{console.error(e);process.exitCode=1});
