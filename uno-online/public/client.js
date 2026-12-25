(()=>{"use strict";
const $=id=>document.getElementById(id);
const socket=io({reconnection:true,timeout:15000});
let room=null,game=null,pending=false,pendingWild=null,sound=true;
const token=localStorage.getItem("ptuno-token")||crypto.randomUUID();
localStorage.setItem("ptuno-token",token);
const names={red:"Kırmızı",blue:"Mavi",green:"Yeşil",yellow:"Sarı"};
const symbol=v=>({skip:"⊘",reverse:"⇄","+2":"+2","+4":"+4",wild:"★"})[v]||v;
function text(id,value){const el=$(id);if(el)el.textContent=value??""}
function notice(value){text("notice",value);clearTimeout(notice.timer);notice.timer=setTimeout(()=>text("notice",""),3200)}
function screen(which){$("entry").hidden=which!=="entry";$("lobby").hidden=which!=="lobby";$("game").hidden=which!=="game"}
function playerName(){return $("name").value.trim().slice(0,16)||"Oyuncu"}
function request(event,payload={}){return new Promise(resolve=>{if(!socket.connected){resolve({ok:false,error:"Sunucuya bağlanıyor. Biraz bekle."});return}socket.timeout(12000).emit(event,payload,(err,result)=>resolve(err?{ok:false,error:"Sunucu yanıt vermedi. Bağlantını kontrol et."}:result||{ok:false,error:"Boş sunucu yanıtı."}))})}
function setRoom(r){room=r;localStorage.setItem("ptuno-room",r.code);localStorage.setItem("ptuno-name",playerName());renderRoom()}
function renderRoom(){if(!room)return;screen("lobby");text("roomCode",room.code);const list=$("players");list.replaceChildren();room.players.forEach(p=>{const li=document.createElement("li");li.textContent=p.name+(p.isHost?" · Kurucu":"")+(p.isBot?" · BOT":"");list.append(li)});text("lobbyMsg",room.players.length===1?"Tek başına başlat: Bot Ada rakibin olacak.":"Odada "+room.players.length+"/4 oyuncu var.");$("start").hidden=room.hostId!==socket.id}
function makeCard(card,small=false){const b=document.createElement("button");b.type="button";b.className="card "+card.color+(small?" small":"");b.setAttribute("aria-label",(names[card.color]||"Joker")+" "+symbol(card.value));const corner=document.createElement("span");corner.className="corner";corner.textContent=symbol(card.value);const value=document.createElement("span");value.className="value";value.textContent=symbol(card.value);b.append(corner,value);return b}
function playable(card){return !!game&&!!card&&(card.color==="wild"||card.color===game.currentColor||card.value===game.discard.value)}
function render(){if(!game)return;screen("game");text("gameCode",game.code);const me=game.players.find(p=>p.id===socket.id);text("myName",me?.name||game.myName||"Sen");text("myAvatar",(me?.name||"S").charAt(0).toUpperCase());text("myCount",game.hand.length);text("activeColor",names[game.currentColor]||"—");text("deckCount",game.deckCount+" kart");
const discard=$("discard");discard.replaceChildren(makeCard(game.discard,true));
const hand=$("hand");hand.replaceChildren();game.hand.forEach(card=>{const b=makeCard(card);const isPlayable=game.isMyTurn&&!pending&&!game.pending4&&(!game.drawn||game.drawnCardId===card.id)&&playable(card);b.classList.toggle("playable",isPlayable);b.classList.toggle("locked",!isPlayable);b.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();tapCard(card.id)});hand.append(b)});
const opponents=$("opponents");opponents.replaceChildren();game.players.filter(p=>p.id!==socket.id).forEach(p=>{const box=document.createElement("div");box.className="opponent"+(p.isCurrent?" active":"");const av=document.createElement("div");av.className="opavatar";av.textContent=(p.name||"?")[0].toUpperCase();const meta=document.createElement("div");meta.className="opmeta";const n=document.createElement("b");n.textContent=p.name+(p.isBot?" 🤖":"");const count=document.createElement("small");count.textContent=p.cardCount+" kart"+(p.isCurrent?" · SIRA ONDA":"");meta.append(n,count);box.append(av,meta);opponents.append(box)});
const turn=game.players.find(p=>p.isCurrent);$("myheader").classList.toggle("active",game.isMyTurn);text("myTurn",game.winnerId?"EL BİTTİ":game.isMyTurn?"SIRA SENDE":"RAKİPTE");
text("turnText",game.winnerId?(game.winnerId===socket.id?"🏆 Eli sen kazandın!":game.winnerName+" kazandı!"):game.pending4?(game.pending4.from+" +4 oynadı. Cezayı kabul et veya itiraz et."):game.isMyTurn?(game.drawn?"Çektiğin kartı oyna veya sıranı geçir.":"Sıra sende. Uygun karta dokun veya desteden çek."):(turn?.name||"Rakip")+" oynuyor.");
$("drawPile").disabled=!game.canDraw||pending;
const actions=$("actions");actions.replaceChildren();
function action(label,event,alt=false){const b=document.createElement("button");b.type="button";b.textContent=label;if(alt)b.className="alt";b.addEventListener("click",()=>act(event));actions.append(b)}
if(game.canPass)action("SIRAYI GEÇ","passTurn",true);\nif(game.canCallUno)action("UNO!","sayUno");\nif(game.canCatchUno)action("UNO DEMEDİ! +2","callUno",true);
if(game.pending4){action("+4 CEZASINI KABUL ET","acceptWild4");action("İTİRAZ ET","challengeWild4",true)}
if(game.winnerId&&game.canRestart)action("YENİ EL","restartGame");
text("handTip",game.isMyTurn?(game.drawn?"Yalnızca yeni çektiğin kartı oynayabilirsin.":"Renk veya sembol eşleşen karta dokun."):"Rakibin hamlesi bekleniyor.");
}
async function syncResult(r){pending=false;if(r?.state){game=r.state;render()}if(!r?.ok)notice(r?.error||"Hamle gerçekleşmedi.");}
async function act(event){if(pending)return;pending=true;const r=await request(event);await syncResult(r)}
async function tapCard(id){if(!game||pending)return;if(!game.isMyTurn){notice("Sıra sende değil.");return}const card=game.hand.find(c=>c.id===id);if(!card){notice("Kart artık elinde değil. Oyun güncelleniyor.");return}if(game.drawn&&game.drawnCardId!==id){notice("Kart çektikten sonra yalnızca çektiğin kartı oynayabilirsin.");return}if(!playable(card)){notice("Bu kart masadaki renge veya sembole uymuyor.");return}if(card.color==="wild"||card.value==="+4"){pendingWild=id;$("colorModal").hidden=false;return}await submitCard(id,null)}
async function submitCard(id,color){if(pending)return;pending=true;$("colorModal").hidden=true;render();const r=await request("playCard",{cardId:id,chosenColor:color});await syncResult(r)}
$("drawPile").addEventListener("click",()=>act("drawCard"));
document.querySelectorAll("[data-color]").forEach(b=>b.addEventListener("click",()=>{if(!pendingWild)return;const id=pendingWild;pendingWild=null;submitCard(id,b.dataset.color)}));
$("cancelColor").addEventListener("click",()=>{pendingWild=null;$("colorModal").hidden=true});
async function enter(event,payload){const r=await request(event,payload);if(!r.ok){text("entryMsg",r.error);return}text("entryMsg","");setRoom(r.room)}
$("create").addEventListener("click",()=>enter("createRoom",{name:playerName(),resumeToken:token}));
$("join").addEventListener("click",()=>enter("joinRoom",{name:playerName(),code:$("code").value.trim(),resumeToken:token}));
$("code").addEventListener("input",e=>e.target.value=e.target.value.replace(/\D/g,"").slice(0,4));
$("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(room.code);notice("Oda kodu kopyalandı.")}catch{notice("Oda kodu: "+room.code)}});
$("start").addEventListener("click",()=>act("startGame"));
function exitRoom(){socket.emit("leaveRoom");localStorage.removeItem("ptuno-room");room=null;game=null;pending=false;screen("entry")}
$("leave").addEventListener("click",exitRoom);$("exit").addEventListener("click",exitRoom);
$("chatForm").addEventListener("submit",async e=>{e.preventDefault();const input=$("chatInput"),value=input.value.trim();if(!value)return;const r=await request("chatMessage",{text:value});if(r.ok)input.value="";else notice(r.error)});
document.querySelectorAll("[data-emoji]").forEach(b=>b.addEventListener("click",()=>socket.emit("sendReaction",{emoji:b.dataset.emoji})));
function addMessage(m){const li=document.createElement("li"),bold=document.createElement("b"),span=document.createElement("span");bold.textContent=m.name+": ";span.textContent=m.text;li.append(bold,span);$("messages").append(li);while($("messages").children.length>40)$("messages").firstChild.remove();$("messages").scrollTop=$("messages").scrollHeight}
socket.on("roomUpdate",r=>{if(room&&r.code===room.code&&!game){room=r;renderRoom()}});
socket.on("gameStarted",()=>screen("game"));
socket.on("gameState",s=>{game=s;pending=false;render()});
socket.on("chatMessage",addMessage);socket.on("connect",()=>{if(room)socket.emit("getChatHistory",{},r=>{if(r?.ok){$("messages").replaceChildren();r.messages.forEach(addMessage)}})});socket.on("playerReaction",r=>notice(r.emoji+" "+r.name));socket.on("gameEffect",e=>notice(e.text));
socket.on("connect",async()=>{const code=localStorage.getItem("ptuno-room");if(!code)return;const r=await request("resumeRoom",{code,resumeToken:token});if(r.ok){room=r.room;if(room.started){screen("game")}else renderRoom()}else{localStorage.removeItem("ptuno-room");screen("entry")}});
socket.on("connect_error",()=>notice("Sunucuya bağlanılamıyor. Yeniden deneniyor."));
$("sound").addEventListener("click",()=>{sound=!sound;$("sound").textContent=sound?"♫ Ses Açık":"♪ Ses Kapalı"});
const saved=localStorage.getItem("ptuno-name");if(saved)$("name").value=saved;$("name").addEventListener("change",()=>localStorage.setItem("ptuno-name",playerName()));
screen("entry");
})();