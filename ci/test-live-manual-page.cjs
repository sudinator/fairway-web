// The public page's player cards at every handicap source, length and allowance.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const golf=require('../.testout-screens/lib/golf.js'),shape=require('../.testout-screens/lib/game-shape.js');
const {liveCard}=require('../.testout-screens/lib/live-results.js'),{appGame}=require('../.testout-screens/lib/live-game.js');
// the page itself works nothing out (212.205): its cards are liveCard's
assert.ok(fs.readFileSync(path.join(root,'app/live/[token]/page.tsx'),'utf8').includes('stat={cards[p.id]}'));
for(const holes of [9,18]) for(const source of ['manual','derived',null]) for(const allowance of [100,85,50]) {
 const meta=Array.from({length:holes},(_,i)=>({n:i+1,par:4,si:i+1}));
 const p={id:'p',display_name:'Player',course_handicap:12,course_handicap_source:source,ch:12,scores:Array(holes).fill(5),putts:[],fairways:[],penalties:[],sand:[]};
 const a=appGame({game:{game_type:'stableford',course_par:holes*4,allowance_pct:allowance,team_score_mode:null,teams:[],holes_meta:meta},players:[p],pairings:[],foursomes:[]});
 const result=liveCard(a.players[0],a.game),basis=shape.chBasis(p,holes*4,holes);
 const alloc=golf.allocateStrokes(meta.map(m=>({hole_number:m.n,stroke_index:m.si})),golf.applyAllowance(basis,allowance));
 assert.equal(result.net,holes*5-Object.values(alloc).reduce((a,b)=>a+b,0));
 if(holes===9&&source==='manual'&&allowance===100) assert.equal(result.net,33);
}
console.log('PASS actual public player card: 18 manual/derived/legacy, length and allowance cases');
