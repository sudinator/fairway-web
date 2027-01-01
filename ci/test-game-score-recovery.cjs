// Execute shipped helpers and actual GameRoom load with fault-injected reads.
const fs=require('fs'),path=require('path'),Module=require('module'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..'),req=Module.createRequire(path.join(repo,'package.json')),ts=req('typescript');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,f);
const {JSDOM}=req('jsdom'),dom=new JSDOM('',{url:'https://game-test.invalid'});global.window=dom.window;
Object.defineProperty(globalThis,'navigator',{value:{onLine:true},configurable:true});
const draft=require(path.join(repo,'lib/draft.ts')),{mergeBackupRow}=require(path.join(repo,'lib/golf.ts')),{createGameScoreWriter}=require(path.join(repo,'lib/game-score-sync.ts'));
const bundle=(scores=[],putts=[],fairways=[],penalties=[],sand=[])=>({scores,putts,fairways,penalties,sand}),copy=x=>structuredClone(x);
const base=bundle([5,6],[2,2],['hit','miss'],[0,0],[false,false]);
const local={...copy(base),scores:[4,null],putts:[1,2],fairways:[null,'miss'],penalties:[1,0],sand:[true,false]};
const pending=draft.rowPendingHoles;
let r=mergeBackupRow({...copy(base),putts:[2,3]},local,2,base);
assert.deepEqual(r.merged,{...local,putts:[1,3]});assert.equal(r.changed,true);assert.equal(pending(local,base),2);
for(const col of Object.keys(base)){const b=copy(base);b[col][0]=null;assert.equal(pending(b,base),1,col+' deletion');assert.equal(mergeBackupRow(base,b,2,base).merged[col][0],null);}
assert.equal(pending(bundle(),base),2,'truncated arrays');assert.equal(pending(bundle([null],[1]),bundle([null],[null])),1,'stats-only');
assert.equal(mergeBackupRow(bundle([5]),bundle([4]),1).merged.scores[0],5,'legacy conservative');assert.equal(mergeBackupRow(bundle([null]),bundle([4]),1).merged.scores[0],4,'legacy gap');assert.equal(mergeBackupRow(bundle([5],[null]),bundle([5],[1]),1).changed,true,'stats recovered');
const source=fs.readFileSync(path.join(repo,'components/tournaments.tsx'),'utf8'),parsed=ts.createSourceFile('tournaments.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let callback,sendCallback,lockCallback;
function walk(n){
 if(ts.isVariableDeclaration(n)&&n.initializer&&ts.isCallExpression(n.initializer)){
  const name=n.name.getText(parsed),t=n.initializer.arguments[0]?.getText(parsed);
  if(name==='load'&&t?.includes('bootFromSnapshot'))callback=t;
  if(name==='scoreLockedForRow')lockCallback=t;
 }
 if(ts.isPropertyAssignment(n)&&n.name.getText(parsed)==='send'&&n.initializer.getText(parsed).includes('save_game_score_bundle'))sendCallback=n.initializer.getText(parsed);
 ts.forEachChild(n,walk);
}
walk(parsed);assert.ok(callback);assert.ok(sendCallback);assert.ok(lockCallback);
// 212.50: the real late-score decisions (lib/late-scores), loaded — not a stand-in
const lateScores=(()=>{const src=fs.readFileSync(path.join(__dirname,'../lib/late-scores.ts'),'utf8');const m={exports:{}};
 Function('exports','module',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(m.exports,m);return m.exports;})();
function compileArrow(text,env){env={trace:()=>{},...env};   /* 212.25: the staging save trace is a no-op here */
 const js=ts.transpileModule('const fn='+text+'; return fn;',{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;return Function(...Object.keys(env),js)(...Object.values(env));}
function adapter(mode='ok'){
 let stats=0, sent, version, resetEvents=0; const events=[];
 const client={async rpc(name,args){assert.equal(name,'save_game_score_bundle');stats++;sent=copy(args.p_patch);version=args.p_version;
  if(mode==='throw')throw Error('network');
  return{data:mode==='zero'?null:{id:'p',...base,...sent},error:['error','rpc-error','reset','late'].includes(mode)?{message:'denied',code:mode==='reset'?'BN163':mode==='late'?'BN164':'42501'}:null};
 }};
 const env={supabase:client,isDeviceRejection:()=>false,markScoringDeviceRevoked:()=>{},loadGameScores:()=>({scoringVersion:7}),gameIdRef:{current:'g'},gameRef:{current:{scoring_version:8}},recoveryReadyRef:{current:true},endedRejectedRef:{current:false},isLateScoreRefusal:lateScores.isLateScoreRefusal,window:{dispatchEvent(e){resetEvents++;events.push(e&&e.type)}},Event:window.Event};
 return{send:compileArrow(sendCallback,env),get stats(){return stats},get version(){return version},get resetEvents(){return resetEvents},events,env};
}
const code=ts.transpileModule('const load='+callback+'; return load;',{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
function room(server,opts={}){
 const state={players:[]},scoreRevisionRef={current:0},gameRef={current:null};
 const client={from(table){const q={select(){return q},eq(){return q},single(){return q},is(){return q},then(resolve,reject){
  if(opts.throwRead)return Promise.reject(Error('Injected network failure')).then(resolve,reject);
  if(opts.duringRead){const fn=opts.duringRead;opts.duringRead=null;fn(scoreRevisionRef);}
  const response=table==='games'?{data:{id:'g',holes_meta:[{n:1,par:4},{n:2,par:4}],status:opts.status,scores_reset_at:opts.resetAt,scoring_version:opts.version??0}}:table==='game_players'?{data:copy(server),error:opts.failRead?{message:'denied'}:null}:table==='rounds'?{count:0}:{data:[]};return Promise.resolve(response).then(resolve,reject);
 },update(){throw Error('load must not upload')}};return q;}};
 const env={claimingRef:{current:!!opts.claiming},scoreKeptElsewhere:require(path.join(repo,'lib/score-owner.ts')).scoreKeptElsewhere,archiveScoringBackups:()=>{if(opts.full)throw Error('full');state.archived=(state.archived||0)+1;state.kept=copy(draft.loadGameScores('g','p').scores)},noteStorageWriteFailure:()=>{},notifyInfo:m=>{state.said=m},saveAltShotDraft:()=>{},pkey:p=>p.user_id,trace:()=>{},setLoadFailed:()=>{},memBackupRef:{current:opts.mem||new Map()},teamWriterRef:{current:null},endedRejectedRef:{current:false},canSendScore:()=>true,correctingRef:{current:false},isPrimaryScoringDevice:()=>opts.viewer!==true,deviceState:opts.viewer?"viewer":"primary",...draft,...require(path.join(repo,'lib/alt-shot-side-scores.ts')),hasCourseHandicap:require(path.join(repo,'lib/game-shape.ts')).hasCourseHandicap,mergeBackupRow,supabase:client,gameId:'g',user:{id:'u'},scoreRevisionRef,recoveryReadyRef:{current:false},loadRequestRef:{current:0},scoreWriterRef:{current:null},resettingRef:{current:false},gameRef,playersRef:{current:[]},navigator,setGame:v=>state.game=v,setPlayers:v=>state.players=v,setMe:()=>{},setAltShotScores:()=>{},setCourseTees:()=>{},setNeedsSetup:()=>{},setLoading:()=>{},setPostedRoundCount:()=>{},setSyncState:v=>state.sync=v};
 return{load:Function(...Object.keys(env),code)(...Object.values(env)),state};
}
function seed(b=local,w=base){window.localStorage.clear();draft.saveGameScores('g','p',b,true,100);if(w)draft.saveSyncedWatermark('g','p',w);}
function writer(env={}){let backup=copy(local),wm=copy(base),locked=false,paused=false,sends=[],fail=false,hold=null;
 const deps={backup:()=>backup,watermark:()=>wm,confirm:(_,x)=>wm=copy(x),locked:()=>locked,paused:()=>paused,revision:()=>{},send:async(id,body,l)=>{sends.push({id,body:copy(body),locked:l});if(hold)await hold;return !fail},...env};
 return{w:createGameScoreWriter(deps),sends,get wm(){return wm},set backup(x){backup=copy(x)},set fail(x){fail=x},set locked(x){locked=x},set paused(x){paused=x},set hold(x){hold=x}};
}
(async()=>{
seed();let a=room([{id:'p',user_id:'u',...base}]);await a.load();assert.deepEqual(a.state.players[0].scores,[4,null]);assert.deepEqual(draft.loadSyncedWatermark('g','p').scores,[5,6]);assert.equal(pending(draft.loadGameScores('g','p'),draft.loadSyncedWatermark('g','p')),2,'read is not upload acknowledgement');assert.equal(draft.loadGameScores('g','p').at,100);
for(const opts of [{failRead:true},{throwRead:true}]){seed();a=room([{id:'p',user_id:'u',...base}],opts);await a.load();assert.deepEqual(draft.loadGameScores('g','p').scores,[4,null]);assert.deepEqual(draft.loadSyncedWatermark('g','p'),base);assert.equal(a.state.sync,'error');}
seed();a=room([{id:'p',user_id:'u',...base}],{duringRead:ref=>ref.current++});await a.load();assert.deepEqual(a.state.players,[],'stale read rejected');assert.deepEqual(draft.loadSyncedWatermark('g','p'),base);
seed();a=room([{id:'p',user_id:'u',...bundle([null,null])}],{resetAt:new Date(200).toISOString()});await a.load();assert.deepEqual(a.state.players[0].scores,[null,null]);assert.equal(pending(draft.loadGameScores('g','p'),draft.loadSyncedWatermark('g','p')),0);
seed();draft.saveGameScores('g','p',local,true,999999,0);a=room([{id:'p',user_id:'u',...bundle([null,null])}],{version:1});await a.load();assert.deepEqual(a.state.players[0].scores,[null,null],'version beats fast device clock');assert.equal(draft.loadGameScores('g','p').scoringVersion,1);
seed(base,null);a=room([{id:'p',user_id:'u',...base}]);await a.load();assert.equal(pending(draft.loadGameScores('g','p'),draft.loadSyncedWatermark('g','p')),0,'baseline seeded');
seed();draft.saveGameSnapshot('g',{game:{id:'g',holes_meta:[{},{}]},players:[{id:'p',user_id:'u',...base}]});navigator.onLine=false;a=room([]);await a.load();assert.deepEqual(a.state.players[0].scores,[4,null]);assert.equal(draft.loadGameScores('g','p').at,100);assert.deepEqual(draft.loadSyncedWatermark('g','p'),base);navigator.onLine=true;
// Exercise the actual adapter: Supabase errors and silent zero rows are failures.
for(const mode of ['error','zero','throw']){const adapterTest=adapter(mode);const w=writer({send:adapterTest.send});assert.equal(await w.w.write('p'),false,mode);assert.deepEqual(w.wm,base);}
let adapterTest=adapter();assert.equal(await adapterTest.send('p',{scores:[4,null]},false),true);
adapterTest=adapter('rpc-error');assert.equal(await adapterTest.send('p',{putts:[1,2]},true),false);assert.equal(adapterTest.stats,1);
adapterTest=adapter('zero');assert.equal(await adapterTest.send('p',{putts:[1,2]},true),false,'void stats RPC must confirm a visible row');
const playersRef={current:[{id:'p',user_id:'u',tee_group:1},{id:'marker',user_id:'other',tee_group:1,is_marker:true}]},gameRef={current:{marker_user_id:null}};
const correctingRef={current:false};   // 212.54: the organizer correcting an ended game
const locked=compileArrow(lockCallback,{scoreKeptElsewhere:require(path.join(repo,'lib/score-owner.ts')).scoreKeptElsewhere,playersRef,gameRef,user:{id:'u'},correctingRef});
assert.equal(locked('p'),true);assert.equal(locked('missing'),true);
// 212.54: while the organizer corrects an ENDED game, no row is locked to another scorer; switched off, the lock is back
correctingRef.current=true;assert.equal(locked('p'),false,'the correcting organizer may save a row another scorer owns');correctingRef.current=false;assert.equal(locked('p'),true,'correcting off: the scorer owns the row again');
// 212.55: a group the ORGANIZER has taken over — the organizer owns its scores; anyone else (its old scorer too) doesn't
gameRef.current.organizer_scoring_groups=[1];gameRef.current.created_by='u';assert.equal(locked('p'),false,'the organizer holding the group may save its rows');
gameRef.current.created_by='someone-else';assert.equal(locked('p'),true,'while the organizer holds the group, its own players may not save its scores');
gameRef.current.organizer_scoring_groups=[];delete gameRef.current.created_by;
playersRef.current[1].user_id='u';assert.equal(locked('p'),false);playersRef.current.pop();gameRef.current.marker_user_id='other';assert.equal(locked('p'),true,'whole-game marker fallback');
let t=writer();t.fail=true;assert.equal(await t.w.write('p'),false);assert.deepEqual(t.wm,base);t.fail=false;assert.equal(await t.w.write('p'),true);assert.deepEqual(t.wm,local);
t=writer({send:async()=>{throw Error('offline')}});assert.equal(await t.w.write('p'),false);assert.deepEqual(t.wm,base);
t=writer();t.locked=true;assert.equal(await t.w.write('p'),false);assert.ok(t.sends[0].locked);assert.ok(!('scores' in t.sends[0].body));assert.deepEqual(t.wm.scores,base.scores);assert.deepEqual(t.wm.putts,local.putts);
t=writer();let release;t.hold=new Promise(r=>release=r);const first=t.w.write('p');await Promise.resolve();await Promise.resolve();assert.equal(t.sends.length,1);t.backup={...local,scores:[3,null]};const second=t.w.write('p');await Promise.resolve();assert.equal(t.sends.length,1);release();assert.equal(await first,false);assert.equal(await second,true);assert.deepEqual(t.wm.scores,[3,null]);assert.deepEqual(t.sends[1].body.scores,[3,null]);await t.w.idle();assert.equal(t.w.busy,false);
t=writer();t.paused=true;assert.equal(await t.w.write('p'),false);assert.equal(t.sends.length,0);
assert.ok(source.includes('p_stats_only: locked'));assert.ok(source.includes('p_version: backup?.scoringVersion'));assert.ok(source.includes('void pushRowColsRef.current(m.id, bundle)'));assert.ok(source.includes('await Promise.all([scoreWriterRef.current?.idle(), teamWriterRef.current?.idle()])'));
seed();r=room([{id:'p',user_id:'u',...base}],{viewer:true});await r.load();assert.deepEqual(r.state.players[0].scores,base.scores,'viewer shows server, not stale local backup');assert.deepEqual(draft.loadGameScores('g','p').scores,local.scores,'viewer preserves pending recovery');assert.deepEqual(draft.loadSyncedWatermark('g','p').scores,base.scores,'viewer never acknowledges pending work');
// 212.217: somebody in the group took the card over. The server's card stands, nothing waits, my own stats still go; the copy is made first
{const team=(row)=>[{id:'p',user_id:'u',tee_group:1,...row},{id:'m',user_id:'raj',display_name:'Raj',tee_group:1,is_marker:true,...copy(base)}],waits=()=>pending(draft.loadGameScores('g','p'),draft.loadSyncedWatermark('g','p')),now={...copy(base),scores:[5,7]};
 seed();let a=room(team(now));await a.load();assert.deepEqual(a.state.players[0].scores,[5,7],'the new scorer\'s card');assert.deepEqual(a.state.players[0].putts,[1,2],'my own putts are still mine');assert.equal(a.state.archived,1);assert.deepEqual(a.state.kept,[4,null],'the copy holds what was entered here');assert.match(a.state.said,/^Raj keeps this card now\. 2 scores your phone hadn't sent weren't added\.$/);
 a=room(team(now));await a.load();assert.equal(a.state.said,undefined,'said once');
 for(const [why,opts] of [['a full phone: no copy, so nothing is dropped',{full:true}],['while this phone is taking it over',{claiming:true}],['an ended game: a correction is no takeover',{status:'ended'}]]){seed();a=room(team(now),opts);await a.load();assert.deepEqual(draft.loadGameScores('g','p').scores,[4,null],why);assert.ok(waits()>0,why);assert.equal(a.state.said,undefined,why);}
 seed();a=room([{id:'p',user_id:'u',tee_group:1,...now}]);await a.load();assert.deepEqual(draft.loadGameScores('g','p').scores,[4,null],'nobody keeps the card: my entries still go');}
// 212.50: the game ENDED before this phone's score arrived (BN164): not saved, the queue holds, the player is told —
// and recovery is NOT dropped (unlike a reset, the scores are kept)
adapterTest=adapter('late');assert.equal(await adapterTest.send('p',{scores:[4]},false),false,'a late score is not reported as saved');
assert.equal(adapterTest.env.endedRejectedRef.current,true,'the queue holds for this game');
assert.deepEqual(adapterTest.events,['bnn-game-ended-rejected'],'the player is told (and no reset is signalled)');
assert.equal(adapterTest.env.recoveryReadyRef.current,true,'unlike a reset, the kept scores stay recoverable');
adapterTest=adapter('reset');assert.equal(await adapterTest.send('p',{scores:[4]},false),false);assert.equal(adapterTest.version,7,'original durable version, not new game version');assert.equal(adapterTest.resetEvents,1);assert.equal(adapterTest.env.recoveryReadyRef.current,false);
// 212.29 (owner, Oct 23, production): Reset scores must not be undone by the in-memory copy of an unsent entry
{
  window.localStorage.clear();
  // an entry held in memory from BEFORE the reset (version 0); the reset bumped the game to version 1 and cleared the server
  const before=new Map([['p',{...copy(local),scores:[7,7],at:50,scoringVersion:0}]]);
  let a=room([{id:'p',user_id:'u',...bundle([null,null],[null,null],[null,null],[0,0],[false,false])}],{version:1,resetAt:new Date(100).toISOString(),mem:before});
  await a.load();
  assert.deepEqual(a.state.players[0].scores,[null,null],'a pre-reset entry held in memory must NOT come back after Reset scores');
  assert.equal(before.size,0,'the pre-reset memory copy is discarded');
  // an unsent entry made AFTER the reset (current version, later time) survives a refresh
  window.localStorage.clear();
  const after=new Map([['p',{...copy(local),scores:[4,null],at:Date.now(),scoringVersion:1}]]);
  a=room([{id:'p',user_id:'u',...bundle([null,null],[null,null],[null,null],[0,0],[false,false])}],{version:1,resetAt:new Date(100).toISOString(),mem:after});
  await a.load();
  assert.deepEqual(a.state.players[0].scores,[4,null],'an unsent entry made after the reset survives a refresh');
  
}
console.log('PASS: actual load + sync helpers: reset not undone by the memory copy (212.29), corrections/deletions/all stats, remote edits, legacy, cold launch, denied/thrown/late reads, reset, rejected writes, marker permissions, concurrent writes and queue freshness');dom.window.close();
})().catch(e=>{console.error(e);dom.window.close();process.exitCode=1});
