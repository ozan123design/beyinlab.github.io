(()=>{"use strict";
const $=id=>document.getElementById(id),socket=io({reconnection:true,timeout:15000});
let room=null,game=null,token=localStorage.getItem("ptuno-token")||crypto.randomUUID(),pending=false,pendingWild=null,sound=true;
localStorage.setItem("ptuno-token",token);
const colors={red:"Kırmızı",blue:"Mavi",green:"Yeşil",yellow:"Sarı"};
const show=(id,t)=>$(id).textContent=t||"";
function msg(t){show("notice",t);clearTimeout(msg.timer);msg.timer=setTimeout(()=>show("notice",""),2600)}
function request(event,payload={}){return new Promise(resolve=>{if(!socket.connected)return resolve({ok:false,error:"Sunucuya bağlanılıyor."});socket.timeout(10000).emit(event,payload,(err,res)=>resolve(err?{ok:false,error:"Sunucudan yanıt alınamadı."}:res||{ok:false,error:"Yanıt alınamadı."}))})}
function showScreen(which){$("entry").hidden=which!=="entry";$("lobby").hidden=which!=="lobby";$("game").hidden=which!=="game"}
function name(){return $("name").value.trim().slice(0,16)||"Oyuncu"}
function enterLobby(r){room=r;localStorage.setItem("ptuno-room",r.code);localStorage.setItem("ptuno-name",name());showScreen("lobby");renderRoom(r)}
function renderRoom(r){room=r;show("roomCode",r.code);$("players").innerHTML="";r.players.forEach(p=>{const li=document.createElement("li");li.textContent=p.name+(p.isHost?" · Kurucu":"")+(p.isBot?" · BOT":"");$("players").append(li)});show("lobbyMsg",r.players.length===1?"Tek başına başlatırsan Bot Ada rakibin olacak. Arkadaşların katılırsa onlarla oynarsın.":r.players.length+"/4 oyuncu odada.");$("start").hidden=r.hostId!==socket.id}
function cardValue(v){return ({skip:"⊘",reverse:"⇄","+2":"+2","+4":"+4",wild:"★"})[v]||v}
function makeCard(c,small=false){const b=document.createElement("button");b.type="button";b.className="card "+c.color+(small?" small":"");b.dataset.cardId=c.id;b.setAttribute("aria-label",colors[c.color]||"Joker"+" "+c.value);const corner=document.createElement("span");corner.className="corner";corner.textContent=cardValue(c.value);const value=document.createElement("span");value.className="value";value.textContent=cardValue(c.value);b.append(corner,value);return b}
function canPlay(c){return c.color==="wild"||c.color===game.currentColor||c.value===game.discard.value}
function render(){if(!game)return;showScreen("game");show("gameCode",game.code);const me=game.players.find(p=>p.id===socket.id);show("myName",me?.name||game.myName||"Sen");show("myAvatar",(me?.name||"S").charAt(0).toUpperCase());show("myCount",game.hand.length);show("activeColor",colors[game.currentColor]||"—");show("deckCount",game.deckCount+" kart");$("discard").innerHTML="";$("discard").append(makeCard(game.discard,true));
const hand=$("hand");hand.innerHTML="";game.hand.forEach(c=>{const b=makeCard(c);const ok=game.isMyTurn&&!pending&&!game.pending4&&(!game.drawn||game.drawnCardId===c.id)&&canPlay(c);b.disabled=false;b.classList.toggle("playable",ok);b.classList.toggle("unplayable",!ok);hand.append(b)});
const opponents=game.players.filter(p=>p.id!==socket.id);$("opponents").innerHTML="";opponents.forEach(p=>{const box=document.createElement("div");box.className="opponent"+(p.isCurrent?" active":"");const av=document.createElement("div");av.className="opavatar";av.textContent=p.name[0].toUpperCase();const meta=document.createElement("div");meta.className="opmeta";const n=document.createElement("b");n.textContent=p.name+(p.isBot?" 🤖":"");const c=document.createElement("small");c.textContent=p.cardCount+" kart"+(p.isCurrent?" · SIRA ONDA":"");meta.append(n,c);box.append(av,meta);$("opponents").append(box)});
$("myTurn").textContent=game.winnerId?"EL BİTTİ":game.isMyTurn?"SIRA SENDE":"BEKLE";$("myheader")?.classList.toggle("active",game.isMyTurn);
const turn=game.players.find(p=>p.isCurrent);show("turnText",game.winnerId?(game.winnerId===socket.id?"🏆 Eli sen kazandın!":game.winnerName+" kazandı!"):game.pending4?(game.pending4.from+" +4 oynadı. İtiraz et veya kabul et."):game.isMyTurn?(game.drawn?"Çektiğin kartı oyna veya sıranı geçir.":"Sıra sende. Uygun karta dokun veya kart çek."):(turn?.name||"Rakip")+" oynuyor.");
$("drawPile").disabled=!game.canDraw;
const actions=$("actions");actions.innerHTML="";
function action(label,fn,alt=false){const b=document.createElement("button");b.type="button";b.textContent=label;if(alt)b.className="alt";b.addEventListener("click",fn);actions.append(b)}
if(game.canPass)action("SIRAYI GEÇ",()=>act("passTurn"),true);
if(game.pending4){action("+4 CEZASINI KABUL ET",()=>act("acceptWild4"));action("İTİRAZ ET",()=>act("challengeWild4"),true)}
if(game.winnerId&&game.canRestart)action("YENİ EL",()=>act("restartGame"));
show("handTip",game.isMyTurn?"Parlayan karta dokun. Uygun olmayan kartlar kilitli.":"Rakibin hamlesi bekleniyor.");}
async function act(event,payload={}){if(pending)return;pending=true;const r=await request(event,payload);pending=false;if(!r.ok)msg(r.error);if(r.state){game=r.state;render()}}
async function tapCard(id){if(!game)return;if(pending)return msg("Hamle işleniyor, bir saniye bekle.");if(!game.isMyTurn)return msg("Şu anda sıra sende değil.");const c=game.hand.find(x=>x.id===id);if(!c)return;if(game.drawn&&game.drawnCardId!==id)return msg("Kart çektikten sonra yalnızca çektiğin kartı oynayabilirsin.");if(!canPlay(c))return msg("Bu kart masadaki renge veya sembole uymuyor.");if(c.color==="wild"||c.value==="+4"){pendingWild=id;$("colorModal").hidden=false;return}await play(id,null)}
async function play(id,color){if(pending)return;pending=true;$("colorModal").hidden=true;const r=await request("playCard",{cardId:id,chosenColor:color});pending=false;if(!r.ok){msg(r.error);if(r.state){game=r.state;render()}return}if(r.state){game=r.state;render()}}
$("hand").addEventListener("click",e=>{const b=e.target.closest("button[data-card-id]");if(!b||b.disabled)return;tapCard(b.dataset.cardId)});
$("drawPile").addEventListener("click",()=>act("drawCard"));
document.querySelectorAll("[data-color]").forEach(b=>b.addEventListener("click",()=>{if(!pendingWild)return;const id=pendingWild,color=b.dataset.color;pendingWild=null;play(id,color)}));
$("cancelColor").addEventListener("click",()=>{pendingWild=null;$("colorModal").hidden=true});
async function enterAction(event,payload){const r=await request(event,payload);if(!r.ok){show("entryMsg",r.error);return}show("entryMsg","");enterLobby(r.room)}
$("create").addEventListener("click",()=>enterAction("createRoom",{name:name(),resumeToken:token}));
$("join").addEventListener("click",()=>enterAction("joinRoom",{name:name(),code:$("code").value.trim(),resumeToken:token}));
$("code").addEventListener("input",e=>e.target.value=e.target.value.replace(/\D/g,"").slice(0,4));
$("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(room.code);msg("Oda kodu kopyalandı.")}catch{msg("Oda kodu: "+room.code)}});
$("start").addEventListener("click",()=>act("startGame"));
$("leave").addEventListener("click",()=>{socket.emit("leaveRoom");localStorage.removeItem("ptuno-room");room=null;game=null;showScreen("entry")});
$("exit").addEventListener("click",()=>{socket.emit("leaveRoom");localStorage.removeItem("ptuno-room");room=null;game=null;showScreen("entry")});
$("chatForm").addEventListener("submit",async e=>{e.preventDefault();const input=$("chatInput"),text=input.value.trim();if(!text)return;const r=await request("chatMessage",{text});if(!r.ok)msg(r.error);else input.value=""});
document.querySelectorAll("[data-emoji]").forEach(b=>b.addEventListener("click",()=>socket.emit("sendReaction",{emoji:b.dataset.emoji})));
function addMessage(m){const li=document.createElement("li"),b=document.createElement("b"),s=document.createElement("span");b.textContent=m.name+": ";s.textContent=m.text;li.append(b,s);$("messages").append(li);while($("messages").children.length>40)$("messages").firstChild.remove();$("messages").scrollTop=$("messages").scrollHeight}
socket.on("roomUpdate",r=>{if(room&&r.code===room.code&&!game)renderRoom(r)});
socket.on("gameStarted",()=>showScreen("game"));
socket.on("gameState",s=>{game=s;render()});
socket.on("chatMessage",addMessage);
socket.on("playerReaction",r=>msg(r.emoji+" "+r.name));
socket.on("gameEffect",e=>msg(e.text));
socket.on("connect",async()=>{const code=localStorage.getItem("ptuno-room");if(code){const r=await request("resumeRoom",{code,resumeToken:token});if(r.ok){room=r.room;enterLobby(room);if(room.started)showScreen("game")}else{localStorage.removeItem("ptuno-room")}}});
socket.on("connect_error",()=>msg("Sunucuya bağlanılamıyor. Yeniden deneniyor."));
$("sound").addEventListener("click",()=>{sound=!sound;$("sound").textContent=sound?"♫ Ses Açık":"♪ Ses Kapalı"});
const saved=localStorage.getItem("ptuno-name");if(saved)$("name").value=saved;
$("name").addEventListener("change",()=>localStorage.setItem("ptuno-name",name()));
})();