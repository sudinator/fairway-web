// 212.175: the Admin tab — actual AdminHome component, MODELLED read-only RPCs. Four job groups, one coloured emoji per
// tile (no duplicates), the Needs-attention strip (a chip per kind, each opening its panel; gone when nothing waits),
// and notifMark (one mark per kind of notification).
const fs=require('fs'),path=require('path'),Module=require('module'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),req=Module.createRequire(path.join(root,'package.json')),ts=req('typescript');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React}}).outputText,f);
const orig=Module._load;Module._load=function(id,parent,main){return orig.call(this,id.startsWith('@/')?path.join(root,id.slice(2)):id,parent,main)};
require('../lib/test-dom.ts');const React=req('react'),{act,useState,useEffect}=React,{createRoot}=req('react-dom/client'),{C}=require('../lib/golf.ts');
const source=fs.readFileSync(path.join(root,'components/manage.tsx'),'utf8'),p=ts.createSourceFile('manage.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const fn=(name)=>{const n=p.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);assert.ok(n,name);return n.getText(p).replace('export function','function');};
const stubs=['ActivityTab','AdminAnalytics','AdminClubReport','AdminClubRequests','AdminCourseData','AdminDailyReport','AdminEngagement','AdminExtraStats','AdminFeedbackTab','AdminFrictionReview','AdminGamesOversight','AdminGroupsTab','AdminPanel','AdminPowerUsers','AdminSandbaggers','AdminStandoutWatch','AdminUsersTab','OpsMetrics','PhoneDiagnosticsPanel','RoundSaveDiag','SaveTraceToggle','StorageMeter','SystemTools'];
const Eyebrow=({children})=>React.createElement('div',null,children);
const btn=()=>({});
let count=0;const ok=(c,m)=>{assert.ok(c,m);count++;};
(async()=>{
 for(const todos of [{stale_ready:3,friction_open:2,pending_clubs:0,new_feedback:1,requests:0},{stale_ready:0,friction_open:0,pending_clubs:0,new_feedback:0,requests:0},{stale_ready:0,friction_open:1,pending_clubs:1,new_feedback:0,requests:2}]){
  const supabase={rpc:(name)=>({then:(res)=>{ if(name==='get_admin_todos')res({data:{stale_ready:todos.stale_ready,pending_clubs:todos.pending_clubs,new_feedback:todos.new_feedback}}); else res({data:Array.from({length:todos.requests||0},(_,i)=>({id:i}))}); return Promise.resolve(); }})};
  const rpcAll=()=>Promise.resolve({data:Array.from({length:todos.friction_open},(_,i)=>({id:i}))});
  const js=ts.transpileModule(fn('AdminHome'),{compilerOptions:{target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React}}).outputText;
  const Home=Function('React','useState','useEffect','supabase','rpcAll','readOr','C','btn','Eyebrow',...stubs,js+'\nreturn AdminHome;')(React,useState,useEffect,supabase,rpcAll,async(q,_w,f)=>{const r=await q;return r.error?f:(r.data??f)},C,btn,Eyebrow,...stubs.map(()=>()=>null));
  const el=document.createElement('div');document.body.append(el);const r=createRoot(el);
  const views=[];
  await act(async()=>{r.render(React.createElement(Home,{user:{id:'u'},profile:{is_admin:true},activeGroupName:'LEMG',activeGroupRole:'admin',onGoto:()=>{},onOpenGame:()=>{},onEnterGroup:async()=>{},onExitGroup:async()=>{},onGroupsChanged:()=>{}}));await new Promise(x=>setTimeout(x,0));});
  const groups=[...el.querySelectorAll('[data-admin-group]')].map(e=>e.getAttribute('data-admin-group'));
  ok(JSON.stringify(groups)==='["PEOPLE & CLUBS","GAMES & COURSES","REPORTS & INSIGHT","OPERATIONS"]','four job groups in order');
  const tiles=[...el.querySelectorAll('[data-admin-tile]')];
  const icons=tiles.map(b=>b.querySelector('span[aria-hidden]').textContent);
  ok(icons.length===17,`17 tiles (${icons.length})`);
  ok(new Set(icons).size===icons.length,`one emoji per tile, no duplicates (${icons.join(' ')})`);
  ok(!icons.includes('🏳️')&&!icons.includes('🧑‍🤝‍🧑')&&icons.filter(i=>i==='⛳').length===0,'no white flag, no joined-people sequence, ⛳ left to Rounds');
  const strip=el.querySelector('[data-admin-attention]');
  const waiting=todos.stale_ready+todos.friction_open+todos.pending_clubs+todos.new_feedback+(todos.requests||0);
  ok(!!strip===(waiting>0),`attention strip ${waiting?'shown':'hidden'} with ${waiting} waiting`);
  if(strip){
   ok(strip.textContent.includes(`NEEDS ATTENTION · ${waiting}`),'strip counts everything waiting');
   const chips=[...strip.querySelectorAll('[data-admin-attention-chip]')].map(c=>c.textContent);
   if(todos.stale_ready===3)ok(chips.length===3&&chips[0].includes('3 stale rounds')&&chips[1].includes('2 flags')&&chips[2].includes('1 feedback'),`a chip per kind (${chips.join(' | ')})`);
   else ok(chips.length===3&&chips[0].includes('1 flag')&&!chips[0].includes('flags')&&chips[1].includes('1 club to approve')&&chips[2].includes('2 club requests'),`singular / plural chips (${chips.join(' | ')})`);
   ok(!!el.querySelector('[data-admin-tile="Club requests"]'),'the Club requests tile keeps a fixed key whatever its count');
   await act(async()=>{strip.querySelector('[data-admin-attention-chip="friction"]').click();});
   ok(el.textContent.includes('Friction review')&&el.textContent.includes('‹ Admin'),'a chip opens its panel');
  }
  await act(async()=>r.unmount());el.remove();
 }
 const nm=Function('return '+ts.transpileModule(fn('notifMark'),{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText.replace(/^function/,'function'))();
 const mark=(type,link,message)=>nm({type,link,message});
 ok(mark('season_wrapped','/?wrapped=2026','Your 2026 season summary is ready')==='📖'&&mark(null,'/?clubstory=2026&club=x','Your club\'s 2026 story is ready')==='📖'&&mark('club_report',null,'Your club report is ready')==='📖','story / report mark');
 ok(mark('tee_reminder','/?tt=12','RSVP closes soon: Bowling Green, Sat Jan 10')==='⏰'&&mark(null,'/?tt=12','Sat 7:10 at Bowling Green')==='⏰','tee-time mark by type and by the real tt= link');
 ok(mark('money_owed','/?tab=money','You owe $12 to Vik')==='💵'&&mark(null,'/?tab=money','You owe $12 to Vik')==='💵','money mark');
 ok(mark('ops_alert',null,'A nightly job FAILED — backup')==='⚠️'&&mark('friction',null,'Two rounds on one day')==='⚠️','warning mark');
 ok(mark('game_added','/?tab=games','Vik added you to "Friday Skins"')==='🏆'&&mark(null,'/?tab=games','Owen added you to a game')==='🏆','game mark by type and by the real tab=games link');
 ok(mark('game_added','/?tab=games','Owen added you to "Skins"')==='🏆'&&mark(null,null,'Owen joined your club')===''&&mark(null,null,'Buttercup is ready')==='','no 💵 for Owen / Bowen, no 🏆 for Buttercup');
 ok(mark('signup_pending',null,'New sign-up waiting')==='📨'&&mark('course_change',null,'Course data changed')==='🗺️','sign-up and course marks');
 ok(mark(null,null,'Welcome to Birdie Num Num')==='','no mark when the kind isn\'t clear');
 console.log(`admin home: PASS (${count} rendered assertions; actual AdminHome, MODELLED RPC; notifMark)`);
})().catch(e=>{console.error(e);process.exit(1)});
