import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = id => document.getElementById(id);
let room = null, channel = null, clock = null, user = null, lastMoveNo=0, readyRoomId=null, lastSeenRoundNo=0, deadlineNotice=null;
const status = (message, error=false) => { const el=$('onlineStatus'); if(el){el.textContent=message;el.classList.toggle('is-error',error);} };
const code = () => Math.random().toString(36).slice(2,8).toUpperCase();
async function session(){const {data,error}=await supabase.auth.getSession();if(error)throw error;user=data.session?.user;if(!user)throw new Error('Online oynamak için önce PlayTroop hesabına giriş yap.');return user;}
function stopChannel(){if(channel){supabase.removeChannel(channel);channel=null;}if(clock){clearInterval(clock);clock=null;}}
function showRoom(r){
 const previousRound=lastSeenRoundNo,firstReady=r.status==='playing'&&readyRoomId!==r.id;
 room=r;localStorage.setItem('pt-pisti-room',r.id);
 $('roomCodeDisplay').textContent=r.room_code;$('onlineRoom').classList.remove('hidden');$('onlineLobby').classList.add('hidden');
 status(r.status==='playing'?'Rakip bağlandı. Oda hazır.':'Arkadaşını bekliyorsun…');
 const roundNo=Number(r.round_no)||1;
 if(firstReady){
  readyRoomId=r.id;lastSeenRoundNo=roundNo;lastMoveNo=0;
  window.dispatchEvent(new CustomEvent('pisti:online-ready',{detail:{side:r.host_id===user?.id?'human':'cpu',seed:r.seed,round:roundNo}}));
  (r.moves||[]).forEach((m,i)=>{
   lastMoveNo=Math.max(lastMoveNo,Number(m.n)||0);
   setTimeout(()=>window.dispatchEvent(new CustomEvent('pisti:remote-move',{detail:{side:m.player===r.host_id?'human':'cpu',card_id:m.card_id}})),250+i*180);
  });
 }else if(r.status==='playing'&&readyRoomId===r.id&&roundNo>previousRound){
  lastSeenRoundNo=roundNo;lastMoveNo=0;
  window.dispatchEvent(new CustomEvent('pisti:online-next-round',{detail:{seed:r.seed,round:roundNo}}));
 }
}
async function watchRoom(r){
 stopChannel();readyRoomId=null;lastSeenRoundNo=0;lastMoveNo=0;showRoom(r);
 channel=supabase.channel('pisti-room-'+r.id)
  .on('postgres_changes',{event:'*',schema:'public',table:'pisti_rooms',filter:'id=eq.'+r.id},payload=>{
   if(!payload.new)return;
   const prior=room?.moves?.length||0;
   const oldRound=Number(room?.round_no)||1;
   room=payload.new;showRoom(room);
   if(room.status==='playing'&&(Number(room.round_no)||1)===oldRound){
    (room.moves||[]).slice(prior).forEach(m=>{
     if((m.player!==user?.id||m.timeout)&&Number(m.n)>lastMoveNo){
      lastMoveNo=Number(m.n);
      window.dispatchEvent(new CustomEvent('pisti:remote-move',{detail:{side:m.player===room.host_id?'human':'cpu',card_id:m.card_id}}));
     }
    });
   }
  })
  .on('broadcast',{event:'reaction'},({payload})=>{
   if(payload?.emoji)window.dispatchEvent(new CustomEvent('pisti:reaction',{detail:{emoji:payload.emoji,player:payload.player,remote:true}}));
  })
  .subscribe(s=>{
   if(s==='SUBSCRIBED')window.dispatchEvent(new CustomEvent('pisti:connection',{detail:{online:true}}));
   if(s==='CHANNEL_ERROR'||s==='TIMED_OUT'){window.dispatchEvent(new CustomEvent('pisti:connection',{detail:{online:false}}));status('Bağlantı koptu. Yeniden bağlanmayı dene.',true);}
  });
 clock=setInterval(()=>{
  if(!navigator.onLine){status('Bağlantı yok. Masa donduruldu; internet bekleniyor.',true);return;}
  if(room?.turn_deadline){
   const left=Math.max(0,Math.ceil((new Date(room.turn_deadline)-Date.now())/1000));
   $('onlineTimer').textContent=left+' sn';
   if(left===0&&deadlineNotice!==room.turn_deadline){
    deadlineNotice=room.turn_deadline;
    status('Süre doldu. Otomatik hamle yapılmayacak; oyuncunun hamlesi bekleniyor.');
   }else if(left>0){deadlineNotice=null;}
  }
 },500);
}
async function createRoom(){try{await session();status('Oda oluşturuluyor…');const roomCode=code(),seed=crypto.getRandomValues(new Uint32Array(1))[0];const {data,error}=await supabase.from('pisti_rooms').insert({room_code:roomCode,host_id:user.id,seed,current_turn:user.id,turn_deadline:new Date(Date.now()+25000).toISOString()}).select().single();if(error)throw error;await watchRoom(data);}catch(e){status(e.message||'Oda oluşturulamadı.',true);}}
async function joinRoom(){try{await session();const value=$('roomCodeInput').value.trim().toUpperCase();if(!value)throw new Error('Oda kodunu gir.');status('Odaya katılınıyor…');const {data,error}=await supabase.rpc('pisti_join_room',{p_code:value});if(error)throw error;await watchRoom(data);}catch(e){status(e.message||'Odaya katılınamadı.',true);}}
async function quickMatch(){try{await session();status('Rakip aranıyor…');const {data,error}=await supabase.from('pisti_rooms').select('*').eq('status','waiting').is('guest_id',null).neq('host_id',user.id).order('created_at',{ascending:true}).limit(1).maybeSingle();if(error)throw error;if(data){const {data:joined,error:joinError}=await supabase.rpc('pisti_join_room',{p_code:data.room_code});if(joinError)throw joinError;await watchRoom(joined);return;}await createRoom();status('Oda açıldı. Rakip aranıyor; kodunu arkadaşına da gönderebilirsin.');}catch(e){status(e.message||'Eşleşme başlatılamadı.',true);}}
async function reconnect(){try{await session();const id=localStorage.getItem('pt-pisti-room');if(!id)return;const {data,error}=await supabase.from('pisti_rooms').select('*').eq('id',id).single();if(error)throw error;if(data&&(data.host_id===user.id||data.guest_id===user.id))await watchRoom(data);}catch(e){status('Odaya yeniden bağlanılamadı: '+e.message,true);}}
$('quickMatchBtn')?.addEventListener('click',quickMatch);$('createRoomBtn')?.addEventListener('click',createRoom);$('joinRoomBtn')?.addEventListener('click',joinRoom);$('copyRoomBtn')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(room?.room_code||'');status('Oda kodu kopyalandı.')}catch(e){status('Kod: '+(room?.room_code||''));}});$('leaveRoomBtn')?.addEventListener('click',async()=>{stopChannel();localStorage.removeItem('pt-pisti-room');room=null;readyRoomId=null;lastSeenRoundNo=0;lastMoveNo=0;$('onlineRoom').classList.add('hidden');$('onlineLobby').classList.remove('hidden');status('Odadan ayrıldın.');});
window.addEventListener('online',()=>{if(room)reconnect();});window.addEventListener('offline',()=>{if(room)status('Bağlantı koptu. Masa donduruldu.',true);});
reconnect();

const themeSelect=$('tableTheme');
const themes={classic:'',midnight:'theme-midnight',ruby:'theme-ruby'};
function applyTheme(name){document.body.classList.remove('theme-midnight','theme-ruby');if(themes[name])document.body.classList.add(themes[name]);localStorage.setItem('pt-pisti-theme',name);}
if(themeSelect){themeSelect.value=localStorage.getItem('pt-pisti-theme')||'classic';applyTheme(themeSelect.value);themeSelect.addEventListener('change',()=>applyTheme(themeSelect.value));}
function refreshProgress(){const day=new Date().toISOString().slice(0,10),key='pt-pisti-progress-'+day;let p={hands:0,pistis:0};try{p={...p,...JSON.parse(localStorage.getItem(key)||'{}')}}catch(e){}if($('dailyQuest'))$('dailyQuest').textContent=p.hands?'Günlük görev: 1 el tamamlandı ✓':'Günlük görev: 1 el tamamla';if($('profileBadge'))$('profileBadge').textContent=p.pistis>=5?'Rozet: Pişti ustası':p.hands>=5?'Rozet: Masa müdavimi':p.hands>=1?'Rozet: İlk el':'Rozet: Yeni oyuncu';}
window.addEventListener('pisti:round-finished',event=>{const day=new Date().toISOString().slice(0,10),key='pt-pisti-progress-'+day;let p={hands:0,pistis:0};try{p={...p,...JSON.parse(localStorage.getItem(key)||'{}')}}catch(e){}p.hands++;p.pistis+=Number(event.detail?.pistis||0);localStorage.setItem(key,JSON.stringify(p));refreshProgress();});
refreshProgress();

async function submitMove(cardId){if(!room||!user)throw new Error('Aktif online oda yok.');const moveNo=lastMoveNo+1;const {data,error}=await supabase.rpc('pisti_submit_move',{p_room_id:room.id,p_card_id:Number(cardId),p_move_no:moveNo});if(error)throw error;lastMoveNo=moveNo;room=data;return data;}
async function nextRound(seed,expectedRound){
 if(!room||!user)throw new Error('Aktif online oda yok.');
 for(let attempt=0;attempt<6;attempt++){
  const {data,error}=await supabase.rpc('pisti_start_next_round',{p_room_id:room.id,p_seed:Number(seed),p_expected_round:Number(expectedRound)});
  if(!error){showRoom(data);return data;}
  if(!String(error.message||'').includes('Bu el henüz tamamlanmadı.')||attempt===5)throw error;
  await new Promise(resolve=>setTimeout(resolve,450));
 }
}
async function sendReaction(emoji){
 if(!room||!channel)throw new Error('Önce online masaya katıl.');
 const payload={emoji,player:user?.id};
 const {error}=await channel.send({type:'broadcast',event:'reaction',payload});
 if(error)throw error;
 window.dispatchEvent(new CustomEvent('pisti:reaction',{detail:{...payload,remote:false}}));
}
document.querySelectorAll('[data-reaction]').forEach(btn=>btn.addEventListener('click',()=>{
 sendReaction(btn.dataset.reaction).catch(e=>status('Tepki gönderilemedi: '+e.message,true));
}));
window.PistiOnline={submitMove,nextRound,sendReaction,get seed(){return room?.seed??null},get room(){return room}};
window.addEventListener('pisti:connection',e=>{if(room)status(e.detail?.online?'Bağlantı yeniden kuruldu.':'Bağlantı koptu. Masa donduruldu.',!e.detail?.online);});
