// what a person does, in taps
const k=require('./kit.cjs');const {press,idle,has,btn,text,sql,uid,NAMES}=k;
const A={};
A.home=async(i,o)=>{const p=await k.phone(i,o);await k.go(p);return p};
A.confirm=async(p,yes=true)=>{const b=p.locator(yes?'[data-confirm-ok]':'[data-confirm-cancel]').first();if(await b.isVisible().catch(()=>false)){await b.click();await idle(p);return true}return false};
A.tab=(p,n)=>press(p,new RegExp(`(⌂|⛳|🏆|🗺|⋯) ${n}$`));
A.games=async(p)=>{await A.tab(p,'Games');if(!await has(p,/Start a game/)&&await has(p,/‹ Games/))await press(p,/‹ Games/)};
A.manage=async(p,sec)=>{await press(p,/Manage game/);if(sec)await press(p,sec)};
A.create=async(p,{fmt=[],setup,players=[],teams,review,save=true,name}={})=>{await A.games(p);await press(p,/Start a game/);await press(p,/Oak Hollow/);await press(p,/^Continue$/);
 if(name)await p.locator('input').first().fill(name);for(const f of fmt){if(await has(p,f))await press(p,f);else{await p.getByText(f).first().click();await idle(p)}}if(setup)await setup(p);
 await press(p,/^Continue$/);for(const i of players)await p.locator('label',{hasText:NAMES[i-1]}).filter({has:p.locator('input[type=checkbox]')}).first().click();await idle(p);
 if(teams)await teams(p);await press(p,/5 Review/);const rv=await text(p);if(review)await review(rv,p);if(!save)return null;await press(p,/^Create game$/);await A.confirm(p);await idle(p,800);return sql("select id from games order by created_at desc limit 1")};
A.steps=async(p,...n)=>{for(const x of n)await press(p,x)};
A.room=async(i,gid,o)=>{const p=await k.phone(i,o),code=sql(`select code from games where id='${gid}'`);await k.go(p,'/?game='+code);return p};
A.card=async(p)=>{if(await has(p,/Scorecard$/))await press(p,/Scorecard$/);if(await has(p,/Group Card/))await press(p,/Group Card/);if(await has(p,"I'll keep score"))await press(p,"I'll keep score")};
A.cell=(p,h,n=0,sel='[data-scramble-cell],[data-hole-cell]')=>p.locator(`#grphole-${h-1}`).locator(sel).nth(n);
A.pad=(p)=>p.locator('[data-hole-editor]');
A.enter=async(p,h,v,n=0,{done=true,wait=true}={})=>{if(!await A.pad(p).isVisible().catch(()=>false)){await A.cell(p,h,n).click();await A.pad(p).waitFor()}await A.pad(p).getByRole('button',{name:String(v),exact:true}).first().click();if(done)await A.pad(p).getByRole('button',{name:'Done',exact:true}).click();await p.waitForTimeout(wait?150:10)};
A.team=(gid,m=0,s='a')=>sql(`select coalesce(string_agg(hole_index+1||':'||strokes,',' order by hole_index),'') from game_alt_shot_scores where game_id='${gid}' and strokes is not null and side='${s}' and foursome_id=(select foursomes->${m}->>'id' from games where id='${gid}')`);
A.tees=(gid)=>sql(`select string_agg(split_part(display_name,' ',1)||':'||coalesce(tee_group::text,'-'),' ' order by display_name) from game_players where game_id='${gid}'`);
A.matches=(gid)=>sql(`select string_agg((select string_agg(split_part(p.display_name,' ',1),'+' order by o) from jsonb_array_elements_text(f->'a') with ordinality x(u,o) join profiles p on p.id::text=u)||' v '||coalesce((select string_agg(split_part(p.display_name,' ',1),'+' order by o) from jsonb_array_elements_text(f->'b') with ordinality x(u,o) join profiles p on p.id::text=u),'-'),' | ') from games g, jsonb_array_elements(g.foursomes) f where g.id='${gid}'`);
module.exports=A;
A.near=(p,name,sel)=>p.locator(`xpath=(//*[text()[contains(.,"${name}")]]/ancestor::*[.//${sel}][1]//${sel})[1]`);
A.clubs=async(p)=>{await A.tab(p,'More');await press(p,/^.?.?\s*Clubs/)};
A.toast=async(p)=>{const t=await p.locator('[data-toast],[role=status],[role=alert],div:has(> span:has-text("tap to dismiss"))').allInnerTexts().catch(()=>[]);return t.join(' ¦ ').replace(/\s+/g,' ')};
A.seedGame=(o)=>sql(`insert into games(id,code,name,course,created_by,group_id,status,game_type,course_par,holes_meta,played_at,created_at,ended_at,allowance_pct,foursomes,teams,pairings) select '${o.id}','${o.code}','${o.name}','Oak Hollow','${uid(o.by||1)}','${k.CLUB}','${o.status||'ended'}','${o.type||'stableford'}',72,(select jsonb_agg(jsonb_build_object('n',i,'par',4,'si',i)) from generate_series(1,18) i),'${o.date}','${o.date}T12:00:00Z',${o.status==='active'?'null':`'${o.date}T17:00:00Z'`},100,null,null,'[]';insert into game_players(game_id,user_id,display_name,course_handicap,scores,tee_group) values ${o.players.map(i=>`('${o.id}','${uid(i)}','${NAMES[i-1]}',0,'${JSON.stringify(Array(o.holes??18).fill(o.score||5))}',1)`).join(',')}`);
A.more=async(p,...n)=>{await A.tab(p,'More');for(const x of n)await press(p,x)};
// what the screen says under the header, its buttons and its fields: for writing a new path
A.look=async(p,n,l=1000)=>{const t=await text(p);const i=Math.max(0,t.search(/New round /)+9);console.log('\n##',n,'\n',t.slice(i,i+l),'\nBTN',(await p.getByRole('button').filter({visible:true}).allInnerTexts()).map(x=>x.replace(/\s+/g,' ').slice(0,50)).filter(x=>!/^(🔔|＋ New round|⌂|⛳ Rounds|🏆|🗺|⋯)/.test(x)).join(' | ').slice(0,1100),'\nIN',(await p.locator('input,select,textarea').evaluateAll(a=>a.filter(x=>x.offsetWidth).map(x=>x.tagName[0]+':'+(x.type||'')+':'+(x.placeholder||x.getAttribute('aria-label')||x.selectedOptions?.[0]?.textContent||x.value||'')))).join(' | ').slice(0,700))};
