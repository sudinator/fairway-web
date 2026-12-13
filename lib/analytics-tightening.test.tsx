import {buildRoundEmail} from './round-email';
import {renderScreen,ok,report} from './screen-harness';
import React from 'react';
import {bestPartnerRecord,rankPartnerRecords,type PartnerRow} from './match-outcomes';
import {badgesForRound} from './badges';
import {completePenaltyRound,penaltyHoles,penaltyRate,penaltyLabel} from './round-penalties';
import {analyticsCoverage} from './analytics-quality';
import {ShotSynthesis} from '../components/compare-stats';
import {holeStatsRecorded,holePenalties,type Round} from './golf';
const partner=(id:string,played:number,points:number):PartnerRow=>({userId:id,name:id,played,points,won:Math.floor(points),halved:points%1?1:0,formats:['fourball'],matches:[]});
ok(bestPartnerRecord([partner('Frequent',12,6),partner('Unbeaten',3,3)])?.userId==='Unbeaten','partnership rate beats accumulated volume');
ok(bestPartnerRecord([partner('Small',3,3),partner('Larger',6,6)])?.userId==='Larger','equal rate favours larger sample');
ok(bestPartnerRecord([partner('Two',2,2),partner('Qualified',4,2)])?.userId==='Qualified','three-match minimum retained');
ok(bestPartnerRecord([partner('Halves',4,2.5),partner('Wins',4,2)])?.userId==='Halves','halved matches earn half a point');
ok(bestPartnerRecord([partner('Invalid',3,4),partner('Nan',4,NaN)])===null,'invalid record cannot win');
const rows=[partner('Frequent',12,6),partner('Unbeaten',3,3),partner('Unqualified',1,1)];
ok(rankPartnerRecords(rows).map(p=>p.userId).join(',')==='Unbeaten,Frequent,Unqualified','table and best verdict share the same qualified rate order');
ok(rows[0].userId==='Frequent'&&rows[0].points===6,'ranking preserves source order and results');
const r:Round={id:'r',course:'Course',tee_name:'Blue',played_at:'2026-11-01',status:'final',rating:72,slope:113,course_par:72,handicap_index:12,course_handicap:12,holes:Array.from({length:18},(_,i)=>({hole_number:i+1,par:4,stroke_index:i+1,strokes:5,putts:2,fairway:'hit',penalties:0}))};
// 212.148 — the hole-stats rule replaces the per-round confirmation.
const u:Round={...r,id:'u',holes:r.holes.map(h=>({...h,putts:null,fairway:null,penalties:0,sand:false}))}; // score only: legacy default zeros
const n:Round={...r,id:'n',holes:r.holes.map(h=>({...h,penalties:null,sand:null}))}; // stats recorded, Sand/Pen untouched
ok(completePenaltyRound(r,18),'stats on every hole: untouched penalties count as zero');
ok(completePenaltyRound(n,18),'null penalties on holes with stats count as none');
ok(!completePenaltyRound(u,18),'score-only holes leave penalties unknown, even with stored default zeros');
ok(!completePenaltyRound({...r,holes:r.holes.map((h,i)=>i===17?{...h,putts:null,fairway:null,penalties:null}:h)},18),'one hole without stats leaves the round unknown');
ok(completePenaltyRound({...u,holes:u.holes.map(h=>({...h,penalties:1}))},18),'a recorded penalty is itself a stat');
ok(!completePenaltyRound({...r,holes:r.holes.slice(0,17)},18),'incomplete card not eligible');
ok(!completePenaltyRound({...r,holes:r.holes.map(h=>({...h,penalties:-1}))},18),'invalid penalties excluded');
ok(!completePenaltyRound(r,9),'9 and 18 bases stay separate');
ok(!completePenaltyRound({...r,status:'in_progress'},18),'in-progress card cannot count');
ok(!completePenaltyRound({...r,deleted_at:'now'} as any,18),'deleted card cannot count');
ok(holeStatsRecorded({putts:null,fairway:null,penalties:0,sand:true})&&!holeStatsRecorded({putts:null,fairway:null,penalties:0,sand:false}),'a bunker is a stat; a bare zero is not');
ok(holePenalties({putts:2,fairway:null,penalties:null,sand:null})===0&&holePenalties({putts:null,fairway:null,penalties:0,sand:null})===null,'holePenalties: none vs unknown');
// Par-3 rule: fairway-only tracker — par 3s have no fairway and no putts.
const f:Round={...r,id:'f',holes:r.holes.map((h,i)=>i%6===0?{...h,par:3,putts:null,fairway:null,penalties:null,sand:null}:{...h,putts:null,fairway:'hit',penalties:i===1?2:null,sand:null})};
ok(completePenaltyRound(f,18),'par 3s count as none when every other hole has stats');
ok(penaltyHoles(f).length===18&&penaltyRate([f]).pens===2,'fairway-only card: 18 counted holes, 2 penalties');
const f2:Round={...f,id:'f2',holes:f.holes.map((h,i)=>i===1?{...h,fairway:null,penalties:null}:h)};
ok(!completePenaltyRound(f2,18)&&penaltyHoles(f2).length===14,'one non-par-3 without stats: par 3s stay unknown, the 14 recorded holes still count');
// Per-hole rate across all recorded holes, shown per 18.
const half:Round={...r,id:'h',holes:r.holes.map((h,i)=>i<9?{...h,penalties:i===0?1:0}:{...h,putts:null,fairway:null,penalties:null,sand:null})};
const rate=penaltyRate([half,r,u]);
ok(rate.holes===27&&rate.pens===1&&Math.abs((rate.per18 as number)-18/27)<1e-9,'rate uses recorded holes of partial cards, skips score-only holes');
ok(penaltyRate([u]).per18===null,'no recorded holes: no rate');
ok(penaltyRate([{...r,status:'in_progress'}]).holes===0&&penaltyRate([{...r,deleted_at:'x'} as any]).holes===0,'in-progress and deleted rounds excluded from the rate');
ok(!badgesForRound([u],u.id).some(b=>b.key==='no_penalties'),'unknown defaults do not earn penalty-free badge');
ok(badgesForRound([r],r.id).some(b=>b.key==='no_penalties'),'complete zero card with stats earns penalty-free badge');
const email={round:r,holes:r.holes,appUrl:'https://example.invalid',recapUrl:'https://example.invalid/round',unsubscribeUrl:'https://example.invalid/off'};
ok(!buildRoundEmail({...email,round:u,holes:u.holes}).html.includes('PENALTIES'),'email does not claim an unknown zero');
ok(buildRoundEmail(email).html.includes('PENALTIES'),'email shows a recorded zero');
{const nul={...u,holes:u.holes.map(h=>({...h,penalties:null,sand:null}))};ok(buildRoundEmail({...email,round:u,holes:u.holes}).fingerprint===buildRoundEmail({...email,round:nul,holes:nul.holes}).fingerprint,'0246 nulling default 0/false does not change the email fingerprint (no Updated: resend)');}
ok(penaltyLabel(half)==='1+ pen'&&penaltyLabel(r)==='0 pen'&&penaltyLabel(r,false)===null&&penaltyLabel(u)===null&&penaltyLabel({...half,holes:half.holes.map(h=>({...h,penalties:h.penalties==null?null:0}))})===null,'one penalty label: count, N+, nothing for a partial zero or no stats');
const base={fir:{hit:3,total:5},gir:{hit:3,total:5},puttsPerRound:null,scramble:{hit:0,total:0},index:12,goalHcp:8,setGoalHcp:()=>{},detailRounds:5};
const coverage=analyticsCoverage(Array.from({length:5},()=>r));
let t=renderScreen(<ShotSynthesis {...base} coverage={coverage}/>);ok(!t.text.includes('YOUR GAME VS HANDICAP PEERS')&&t.text.includes('50 opportunities'),'five one-hole observations do not produce verdict');t.unmount();
t=renderScreen(<ShotSynthesis {...base} fir={{hit:25,total:49}} gir={{hit:25,total:49}} coverage={coverage}/>);ok(!t.text.includes('YOUR GAME VS HANDICAP PEERS'),'49 opportunities below floor');t.unmount();
t=renderScreen(<ShotSynthesis {...base} fir={{hit:25,total:50}} gir={{hit:25,total:50}} coverage={coverage}/>);ok(t.text.includes('YOUR GAME VS HANDICAP PEERS'),'50 opportunities and five rounds qualify');t.unmount();
t=renderScreen(<ShotSynthesis {...base} fir={{hit:25,total:100}} gir={{hit:25,total:100}} coverage={{...coverage,fairwayRounds:4,girRounds:4}}/>);ok(!t.text.includes('YOUR GAME VS HANDICAP PEERS'),'many holes do not replace five separate rounds');t.unmount();
report('analytics tightening');
