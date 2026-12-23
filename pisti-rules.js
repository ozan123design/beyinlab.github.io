/* Deterministic, platform-neutral Pişti rules engine */
(function(root){'use strict';
const SUITS=[{s:'♠',red:false},{s:'♥',red:true},{s:'♦',red:true},{s:'♣',red:false}],RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
function rng(seed){let a=seed>>>0;return function(){a+=0x6D2B79F5;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
function createDeck(seed){const random=rng(seed),cards=[];SUITS.forEach((s,si)=>RANKS.forEach((r,ri)=>cards.push({r,s:s.s,red:s.red,id:si*13+ri})));for(let i=cards.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]]}return cards}
function cardPoints(cards){return cards.reduce((n,c)=>n+(c.r==='A'||c.r==='J'?1:c.r==='2'&&c.s==='♣'?2:c.r==='10'&&c.s==='♦'?3:0),0)}
function deal(state){if(!state.deck.length)return false;state.hand.push(...state.deck.splice(0,Math.min(4,state.deck.length)));state.cpu.push(...state.deck.splice(0,Math.min(4,state.deck.length)));return true}
function createGame(seed){const deck=createDeck(seed),state={deck,hand:[],cpu:[],pile:deck.splice(0,4),taken:{human:[],cpu:[]},points:{human:0,cpu:0},pisti:{human:0,cpu:0},lastCapturer:'human',finished:false,seed:seed>>>0};deal(state);return state}
function take(state,who,bonus){const cards=state.pile.splice(0);state.taken[who].push(...cards);state.points[who]+=cardPoints(cards)+bonus;if(bonus)state.pisti[who]++;state.lastCapturer=who;return cards}
function play(state,who,index){if(state.finished)throw Error('Oyun tamamlandı.');const hand=who==='human'?state.hand:state.cpu;if(index<0||index>=hand.length)throw Error('Geçersiz kart.');const card=hand.splice(index,1)[0],top=state.pile[state.pile.length-1],single=state.pile.length===1;state.pile.push(card);let captured=[],bonus=0;if(card.r==='J'||(top&&card.r===top.r)){if(single&&top&&card.r===top.r)bonus=card.r==='J'?20:10;captured=take(state,who,bonus)}return{card,captured,bonus}}
function finish(state){if(state.finished)return{roundPoints:{...state.points},leftover:[]};let leftover=[];if(state.pile.length){leftover=state.pile.splice(0);state.taken[state.lastCapturer].push(...leftover);state.points[state.lastCapturer]+=cardPoints(leftover)}const h=state.taken.human.length,c=state.taken.cpu.length,majority=h===c?'tie':h>c?'human':'cpu';if(h>c)state.points.human+=3;else if(c>h)state.points.cpu+=3;state.finished=true;return{roundPoints:{...state.points},leftover,majority}}
function isRoundReady(state){return state.hand.length===0&&state.cpu.length===0}
function rankCounts(cards){const out={};RANKS.forEach(r=>out[r]=0);cards.forEach(c=>out[c.r]++);return out}
root.PistiRules=Object.freeze({createGame,createDeck,deal,play,finish,isRoundReady,cardPoints,rankCounts});
})(typeof globalThis!=='undefined'?globalThis:window);
