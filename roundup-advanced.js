/* ROUNDUP Advanced: coach training + messaging */
(function(){
const $=id=>document.getElementById(id), esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let db,user,students=[],activeChat=null,chatChannel=null;
function addUI(){
 const st=document.createElement('style');st.textContent=`
 /* Layout safeguards: les formulaires avancés doivent s'empiler, pas hériter du flex horizontal des cartes .entry. */
 #ruAdvancedCoach,#ruAdvancedCoach * ,#view-training,#view-training * ,#messagesMount,#messagesMount *{box-sizing:border-box;min-width:0}
 #ruAdvancedCoach,#view-training,#messagesMount{width:100%;max-width:100%;min-width:0}
 #ruAdvancedCoach .entry,#view-training .entry,#messagesMount .entry{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;gap:7px;width:100%;max-width:100%;min-width:0;overflow-wrap:anywhere}
 #ruAdvancedCoach form.entry,#view-training form.entry{display:flex;flex-direction:column;align-items:stretch}
 #ruAdvancedCoach input,#ruAdvancedCoach select,#ruAdvancedCoach textarea,#view-training input,#view-training select,#view-training textarea,#messagesMount input,#messagesMount textarea{display:block;width:100%;max-width:100%;min-width:0}
 #ruAdvancedCoach .ru-input,#view-training .ru-input,#messagesMount .ru-input{width:100%;max-width:100%;min-width:0;box-sizing:border-box;padding:10px 12px;border:1px solid var(--border);border-radius:10px;background:var(--surface-2);color:var(--text);margin:5px 0 10px}
 #ruAdvancedCoach .ru-inline{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;width:100%;min-width:0}
 #ruAdvancedCoach .ru-inline>*{width:100%;min-width:0}
 .ru-chat-layout{display:grid;grid-template-columns:minmax(0,.7fr) minmax(0,1.8fr);gap:8px;min-height:280px;width:100%;max-width:100%;min-width:0}
 #ruChatList{border:1px solid var(--border);border-radius:12px;padding:5px;overflow:auto;max-height:420px;min-width:0}
 .ru-chat-item{display:block;width:100%;max-width:100%;min-width:0;text-align:left;padding:9px 5px;border:0;border-radius:8px;background:transparent;color:var(--text);cursor:pointer;overflow-wrap:anywhere}
 .ru-chat-main{border:1px solid var(--border);border-radius:12px;padding:8px;min-width:0;max-width:100%;overflow:hidden}
 .ru-chat-messages{max-height:320px;min-height:170px;overflow:auto;min-width:0}
 .ru-bubble{padding:9px;margin:7px 0;border-radius:12px;background:var(--surface-2);overflow-wrap:anywhere;min-width:0}
 .ru-bubble.mine{margin-left:15%;background:rgba(60,190,130,.15)}
 #athleteBottomNav{overflow-x:auto;max-width:100vw}
 #athleteBottomNav .nav-item{min-width:62px;font-size:.68rem;flex:1 0 auto}
 @media(max-width:480px){
   #ruAdvancedCoach .ru-inline{grid-template-columns:repeat(2,minmax(0,1fr))}
   .ru-chat-layout{grid-template-columns:minmax(78px,.75fr) minmax(0,1.8fr);gap:6px}
   #ruAdvancedCoach .section,#view-training .section,#messagesMount .section{padding:14px}
 }
 @media(max-width:340px){
   #ruAdvancedCoach .ru-inline{grid-template-columns:minmax(0,1fr)}
   .ru-chat-layout{grid-template-columns:minmax(0,1fr)}
   #ruChatList{max-height:120px}
 }
 `;document.head.appendChild(st);
 const a=$('athleteInterface'),c=$('coachInterface'); if(!a||!c)return;
 if(!$('view-training')){let d=document.createElement('div');d.id='view-training';d.className='tab-view';d.innerHTML='<div class="hero"><div class="kicker">ROUNDUP TRAINING</div><h1>Ton programme.</h1><p class="entry-sub">Valide tes exercices et suis tes objectifs.</p></div><div id="athletePrograms"></div><div id="athleteGoals"></div><div id="athleteFeedback"></div>';a.appendChild(d);}
 if(!$('view-messages')){let d=document.createElement('div');d.id='view-messages';d.className='tab-view';d.innerHTML='<div class="hero"><div class="kicker">ROUNDUP MESSAGES</div><h1>Discutons.</h1><p class="entry-sub">Messages privés et groupes sportifs.</p></div><div id="messagesMount"></div>';a.appendChild(d);}
 const nav=$('athleteBottomNav'); if(nav&&!$('navTraining')){let b=document.createElement('button');b.type='button';b.id='navTraining';b.className='nav-item';b.dataset.view='view-training';b.textContent='🎯 Training';nav.insertBefore(b,nav.lastElementChild);}
 if(nav&&!$('navMessages')){let b=document.createElement('button');b.type='button';b.id='navMessages';b.className='nav-item';b.dataset.view='view-messages';b.textContent='💬 Messages';nav.insertBefore(b,nav.lastElementChild);}
 // Les onglets ajoutés dynamiquement doivent aussi recevoir le comportement de switchTab.
 [ $('navTraining'), $('navMessages') ].filter(Boolean).forEach(b=>{
   if(b.dataset.ruTabBound)return;
   b.dataset.ruTabBound='1';
   b.addEventListener('click',()=>{
     const viewId=b.dataset.view;
     document.querySelectorAll('.nav-item').forEach(x=>x.classList.toggle('active',x.dataset.view===viewId));
     document.querySelectorAll('.tab-view').forEach(x=>x.classList.toggle('active',x.id===viewId));
     if(viewId==='view-training')loadAthlete().catch(e=>say('athletePrograms','Impossible de charger Training : '+e.message));
     if(viewId==='view-messages')loadMessages().catch(e=>say('messagesMount','Impossible de charger les messages : '+e.message));
     window.scrollTo({top:0,behavior:'smooth'});
   });
 });
 if(!$('ruAdvancedCoach')){let d=document.createElement('div');d.id='ruAdvancedCoach';d.innerHTML=
 '<div class="section"><div class="kicker">ROUNDUP TRAINING</div><h2>Programmes personnalisés</h2><form id="ruProgramForm" class="entry">'+
 '<label class="field-label">Élève</label><select id="ruProgramAthlete" class="ru-input" required><option value="">Choisir un élève</option></select>'+
 '<label class="field-label">Nom du programme</label><input id="ruProgramTitle" class="ru-input" required maxlength="100" placeholder="Préparation compétition">'+
 '<label class="field-label">Description</label><textarea id="ruProgramDesc" class="ru-input"></textarea>'+
 '<div class="field-label">Date de fin</div><input id="ruProgramEnd" type="date" class="ru-input"><button class="btn-submit">Créer le programme</button></form>'+
 '<div class="entry"><h3>Ajouter un exercice</h3><select id="ruExerciseProgram" class="ru-input"><option value="">Programme</option></select>'+
 '<input id="ruExerciseTitle" class="ru-input" placeholder="Nom de l’exercice">'+
 '<textarea id="ruExerciseDesc" class="ru-input" placeholder="Consignes"></textarea>'+
 '<div class="field-label">Séries / répétitions / durée en minutes</div><div class="ru-inline"><input id="ruSets" type="number" min="1" class="ru-input" placeholder="Séries"><input id="ruReps" class="ru-input" placeholder="Répétitions"><input id="ruDuration" type="number" min="1" class="ru-input" placeholder="Min"></div>'+
 '<button id="ruAddExercise" type="button" class="btn-submit">Ajouter l’exercice</button></div><div id="ruCoachPrograms"></div></div>'+
 '<div class="section"><div class="kicker">OBJECTIFS</div><h2>Attribuer un objectif</h2><form id="ruGoalForm" class="entry">'+
 '<select id="ruGoalAthlete" class="ru-input" required><option value="">Choisir un élève</option></select>'+
 '<input id="ruGoalTitle" class="ru-input" required placeholder="Ex. 3 entraînements par semaine">'+
 '<textarea id="ruGoalDesc" class="ru-input" placeholder="Description"></textarea>'+
 '<div class="ru-inline"><input id="ruGoalTarget" class="ru-input" type="number" min=".1" step=".1" required placeholder="Cible"><input id="ruGoalUnit" class="ru-input" placeholder="Unité (km, min...)"></div>'+
 '<input id="ruGoalDate" class="ru-input" type="date"><button class="btn-submit">Attribuer l’objectif</button></form><div id="ruCoachGoals"></div></div>'+
 '<div class="section"><div class="kicker">SUIVI DES ATHLÈTES</div><h2>Progression</h2><div id="ruCoachProgress"></div><h3>Commentaires sur les séances</h3><div id="ruCoachSessions"></div></div>'+
 '<div class="section"><h2>Messagerie coach</h2><button id="ruCoachOpenMessages" class="btn-submit" type="button">Ouvrir les messages</button></div>';
 c.appendChild(d);}
}
function say(id,t){if($(id))$(id).textContent=t;}
async function getUser(){let r=await db.auth.getUser();if(r.error)throw r.error;user=r.data.user;}
async function loadCoach(){
 if(!user)return;
 let l=await db.from('coach_links').select('athlete_id').eq('coach_id',user.id).eq('status','accepted');if(l.error)throw l.error;
 let ids=(l.data||[]).map(x=>x.athlete_id);
 let p=ids.length?await db.from('profiles').select('id,username,display_name').in('id',ids):{data:[]};if(p.error)throw p.error;students=p.data||[];
 let opts='<option value="">Choisir un élève</option>'+students.map(x=>'<option value="'+x.id+'">'+esc(x.display_name)+' (@'+esc(x.username)+')</option>').join('');
 ['ruProgramAthlete','ruGoalAthlete'].forEach(id=>{if($(id))$(id).innerHTML=opts;});
 let pr=await db.from('training_programs').select('*').eq('coach_id',user.id).order('created_at',{ascending:false});if(pr.error)throw pr.error;
 let programs=pr.data||[],pids=programs.map(x=>x.id);
 $('ruExerciseProgram').innerHTML='<option value="">Programme</option>'+programs.map(x=>'<option value="'+x.id+'">'+esc(x.title)+'</option>').join('');
 let ex=pids.length?await db.from('program_exercises').select('*').in('program_id',pids):{data:[]};if(ex.error)throw ex.error;let exercises=ex.data||[],eids=exercises.map(x=>x.id);
 let done=eids.length?await db.from('exercise_completions').select('*').in('exercise_id',eids):{data:[]};if(done.error)throw done.error;let cm=Object.fromEntries((done.data||[]).map(x=>[x.exercise_id,x]));
 $('ruCoachPrograms').innerHTML=programs.map(p=>{let a=students.find(x=>x.id===p.athlete_id),ee=exercises.filter(x=>x.program_id===p.id);return '<div class="entry"><b>'+esc(p.title)+'</b><p class="entry-sub">'+esc(a?.display_name||'Élève')+' · '+ee.filter(x=>cm[x.id]?.completed).length+'/'+ee.length+' exercices validés</p>'+ee.map(x=>'<p class="entry-sub">'+esc(x.title)+' · '+(cm[x.id]?.completed?'✓ Validé':'En attente')+'</p>').join('')+'</div>';}).join('')||'<p class="entry-sub">Crée ton premier programme.</p>';
 let gr=ids.length?await db.from('athlete_goals').select('*').in('athlete_id',ids):{data:[]};if(gr.error)throw gr.error;let goals=gr.data||[],gids=goals.map(x=>x.id);
 let gu=gids.length?await db.from('goal_updates').select('*').in('goal_id',gids).order('created_at',{ascending:false}):{data:[]};if(gu.error)throw gu.error;
 $('ruCoachGoals').innerHTML=goals.map(g=>{let u=(gu.data||[]).find(x=>x.goal_id===g.id),a=students.find(x=>x.id===g.athlete_id),pct=Math.min(100,Math.round(Number(u?.current_value||0)/Number(g.target_value)*100));return '<div class="entry"><b>'+esc(g.title)+'</b><p class="entry-sub">'+esc(a?.display_name)+' · '+(u?.current_value||0)+' / '+g.target_value+' '+esc(g.unit)+' · '+pct+'%</p></div>';}).join('')||'<p class="entry-sub">Aucun objectif attribué.</p>';
 let sr=ids.length?await db.from('sessions').select('id,user_id,sport,session_date,duration,intensity,notes').in('user_id',ids).order('session_date',{ascending:false}).limit(25):{data:[]};if(sr.error)throw sr.error;let sessions=sr.data||[],sids=sessions.map(x=>x.id);
 let fr=sids.length?await db.from('session_feedback').select('*').in('session_id',sids):{data:[]};if(fr.error)throw fr.error;let feedback=fr.data||[];
 $('ruCoachProgress').innerHTML=students.map(a=>{let ss=sessions.filter(x=>x.user_id===a.id),mins=ss.reduce((n,x)=>n+Number(x.duration||0),0),avg=ss.length?ss.reduce((n,x)=>n+Number(x.intensity||0),0)/ss.length:0;return '<div class="entry"><b>'+esc(a.display_name)+' (@'+esc(a.username)+')</b><p class="entry-sub">'+ss.length+' séances · '+mins+' min · intensité moyenne '+avg.toFixed(1)+'/10</p></div>';}).join('')||'<p class="entry-sub">Aucun élève accepté.</p>';
 $('ruCoachSessions').innerHTML=sessions.map(s=>{let a=students.find(x=>x.id===s.user_id),f=feedback.find(x=>x.session_id===s.id);return '<form class="entry" data-feedback="'+s.id+'" data-athlete="'+s.user_id+'"><b>'+esc(a?.display_name||'Sportif')+' · '+esc(s.sport)+'</b><p class="entry-sub">'+esc(s.session_date)+' · '+s.duration+' min · intensité '+s.intensity+'/10</p><textarea class="ru-input" name="comment" placeholder="Retour du coach">'+esc(f?.comment||'')+'</textarea><button class="btn-submit">'+(f?'Modifier le commentaire':'Commenter la séance')+'</button></form>';}).join('')||'<p class="entry-sub">Les séances de tes élèves apparaîtront ici.</p>';
}
async function loadAthlete(){
 if(!user)return;
 let r=await db.from('training_programs').select('*').eq('athlete_id',user.id).order('created_at',{ascending:false});if(r.error)throw r.error;
 let ps=r.data||[],ids=ps.map(x=>x.id),ex=ids.length?await db.from('program_exercises').select('*').in('program_id',ids).order('sort_order'):{data:[]};if(ex.error)throw ex.error;let ee=ex.data||[],eids=ee.map(x=>x.id);
 let cc=eids.length?await db.from('exercise_completions').select('*').in('exercise_id',eids).eq('athlete_id',user.id):{data:[]};if(cc.error)throw cc.error;let cm=Object.fromEntries((cc.data||[]).map(x=>[x.exercise_id,x]));
 $('athletePrograms').innerHTML=ps.map(p=>'<div class="entry"><b>'+esc(p.title)+'</b><p class="entry-sub">'+esc(p.description)+'</p>'+ee.filter(x=>x.program_id===p.id).map(x=>'<form class="entry" data-exercise="'+x.id+'"><b>'+esc(x.title)+'</b><p class="entry-sub">'+esc(x.instructions)+' · '+(x.target_sets||'')+' séries '+esc(x.target_reps||'')+' '+(x.target_duration_minutes||'')+' min</p><input class="ru-input" name="note" placeholder="Ton retour" value="'+esc(cm[x.id]?.athlete_note||'')+'"><button class="btn-submit">'+(cm[x.id]?.completed?'Validé ✓':'Valider l’exercice')+'</button></form>').join('')+'</div>').join('')||'<div class="entry-sub">Ton coach ne t’a pas encore attribué de programme.</div>';
 let g=await db.from('athlete_goals').select('*').eq('athlete_id',user.id).order('created_at',{ascending:false});if(g.error)throw g.error;let goals=g.data||[],gids=goals.map(x=>x.id),u=gids.length?await db.from('goal_updates').select('*').in('goal_id',gids).order('created_at',{ascending:false}):{data:[]};if(u.error)throw u.error;
 $('athleteGoals').innerHTML=goals.length?'<div class="section"><h2>Mes objectifs</h2>'+goals.map(x=>{let last=(u.data||[]).find(y=>y.goal_id===x.id),val=Number(last?.current_value||0),pct=Math.min(100,Math.round(val/Number(x.target_value)*100));return '<div class="entry"><b>'+esc(x.title)+'</b><p class="entry-sub">'+val+' / '+x.target_value+' '+esc(x.unit)+' · '+pct+'%</p><form data-goal="'+x.id+'"><input class="ru-input" name="value" type="number" min="0" step=".1" placeholder="Progression actuelle" required><input class="ru-input" name="note" placeholder="Commentaire"><button class="btn-submit">Actualiser</button></form></div>';}).join('')+'</div>':'';
 let ss=await db.from('sessions').select('id,sport,session_date').eq('user_id',user.id).order('session_date',{ascending:false}).limit(20);if(ss.error)throw ss.error;let sids=(ss.data||[]).map(x=>x.id),f=sids.length?await db.from('session_feedback').select('*').in('session_id',sids).order('created_at',{ascending:false}):{data:[]};if(f.error)throw f.error;
 $('athleteFeedback').innerHTML=(f.data||[]).length?'<div class="section"><h2>Retours des coachs</h2>'+(f.data||[]).map(x=>'<div class="entry">'+esc(x.comment)+'</div>').join('')+'</div>':'';
}
async function saveProgram(e){e.preventDefault();let r=await db.from('training_programs').insert({coach_id:user.id,athlete_id:$('ruProgramAthlete').value,title:$('ruProgramTitle').value.trim(),description:$('ruProgramDesc').value.trim(),ends_on:$('ruProgramEnd').value||null});if(r.error)return say('coachStatus',r.error.message);e.target.reset();loadCoach();}
async function addExercise(){let r=await db.from('program_exercises').insert({program_id:$('ruExerciseProgram').value,title:$('ruExerciseTitle').value.trim(),instructions:$('ruExerciseDesc').value.trim(),target_sets:$('ruSets').value?Number($('ruSets').value):null,target_reps:$('ruReps').value,target_duration_minutes:$('ruDuration').value?Number($('ruDuration').value):null});if(r.error)return say('coachStatus',r.error.message);['ruExerciseTitle','ruExerciseDesc','ruSets','ruReps','ruDuration'].forEach(id=>$(id).value='');loadCoach();}
async function saveGoal(e){e.preventDefault();let r=await db.from('athlete_goals').insert({coach_id:user.id,athlete_id:$('ruGoalAthlete').value,title:$('ruGoalTitle').value.trim(),description:$('ruGoalDesc').value.trim(),target_value:Number($('ruGoalTarget').value),unit:$('ruGoalUnit').value,due_date:$('ruGoalDate').value||null});if(r.error)return say('coachStatus',r.error.message);e.target.reset();loadCoach();}
async function saveFeedback(e){e.preventDefault();let f=e.target,r=await db.from('session_feedback').upsert({session_id:f.dataset.feedback,athlete_id:f.dataset.athlete,coach_id:user.id,comment:f.elements.comment.value.trim()},{onConflict:'session_id,coach_id'});if(r.error)alert(r.error.message);else loadCoach();}
async function completeExercise(e){e.preventDefault();let f=e.target,r=await db.from('exercise_completions').upsert({exercise_id:f.dataset.exercise,athlete_id:user.id,completed:true,athlete_note:f.elements.note.value,completed_at:new Date().toISOString(),updated_at:new Date().toISOString()},{onConflict:'exercise_id,athlete_id'});if(r.error)alert(r.error.message);else loadAthlete();}
async function updateGoal(e){e.preventDefault();let f=e.target,r=await db.from('goal_updates').insert({goal_id:f.dataset.goal,athlete_id:user.id,current_value:Number(f.elements.value.value),note:f.elements.note.value});if(r.error)alert(r.error.message);else loadAthlete();}

async function usernames(raw){let names=[...new Set(raw.split(',').map(x=>x.trim().replace(/^@/,'').toLowerCase()).filter(Boolean))];if(!names.length)throw Error('Saisis un ou plusieurs pseudos.');let r=await db.from('profiles').select('id,username').in('username',names);if(r.error)throw r.error;let missing=names.filter(n=>!(r.data||[]).some(x=>x.username===n));if(missing.length)throw Error('Pseudo introuvable : '+missing.join(', '));return (r.data||[]).filter(x=>x.id!==user.id);}
async function createChat(kind,title,people){let c=await db.from('conversations').insert({kind,title,created_by:user.id}).select('id').single();if(c.error)throw c.error;let rows=[user.id,...people].map((id,i)=>({conversation_id:c.data.id,user_id:id,role:i?'member':'owner'}));let m=await db.from('conversation_members').insert(rows);if(m.error)throw m.error;activeChat=c.data.id;await loadMessages();}
async function loadMessages(){
 let mr=await db.from('conversation_members').select('conversation_id').eq('user_id',user.id);if(mr.error)throw mr.error;
 let ids=(mr.data||[]).map(x=>x.conversation_id),cr=ids.length?await db.from('conversations').select('*').in('id',ids).order('updated_at',{ascending:false}):{data:[]};if(cr.error)throw cr.error;let convs=cr.data||[];
 if(!activeChat||!ids.includes(activeChat))activeChat=ids[0]||null;
 let mem=ids.length?await db.from('conversation_members').select('conversation_id,user_id,profiles(username,display_name)').in('conversation_id',ids):{data:[]};if(mem.error)throw mem.error;let members=mem.data||[];
 let title=c=>c.kind==='group'?c.title:(members.filter(m=>m.conversation_id===c.id&&m.user_id!==user.id).map(m=>m.profiles?.display_name||m.profiles?.username).join(', ')||'Message privé');
 let active=convs.find(x=>x.id===activeChat);
 $('messagesMount').innerHTML='<div class="section"><h2>Nouvelle conversation</h2><div class="entry"><input id="ruChatUsers" class="ru-input" placeholder="Pseudos séparés par des virgules"><button id="ruDirect" class="btn-submit" type="button">Message privé</button><input id="ruChatTitle" class="ru-input" placeholder="Nom du groupe"><button id="ruGroup" class="btn-submit" type="button">Créer un groupe</button><p id="ruChatStatus" class="entry-sub">Les sportifs et les coachs peuvent créer des groupes.</p></div><div class="ru-chat-layout"><div id="ruChatList">'+convs.map(c=>'<button class="ru-chat-item" data-chat="'+c.id+'">'+esc(title(c))+'</button>').join('')+'</div><div class="ru-chat-main">'+(active?'<b>'+esc(title(active))+'</b><div id="ruChatHistory" class="ru-chat-messages">Chargement…</div><form id="ruSend"><input class="ru-input" name="content" maxlength="4000" placeholder="Écrire un message..." required><button class="btn-submit">Envoyer</button></form>':'<p class="entry-sub">Choisis une conversation ou crée-en une.</p>')+'</div></div></div>';
 $('ruChatList')?.querySelectorAll('[data-chat]').forEach(b=>b.onclick=()=>{activeChat=b.dataset.chat;loadMessages();});
 $('ruDirect')?.addEventListener('click',async()=>{try{let p=await usernames($('ruChatUsers').value);if(p.length!==1)throw Error('Un message privé nécessite un seul autre pseudo.');await createChat('direct','',[p[0].id]);}catch(e){say('ruChatStatus',e.message);}});
 $('ruGroup')?.addEventListener('click',async()=>{try{let p=await usernames($('ruChatUsers').value),t=$('ruChatTitle').value.trim();if(!t||!p.length)throw Error('Indique un nom de groupe et au moins un membre.');await createChat('group',t,p.map(x=>x.id));}catch(e){say('ruChatStatus',e.message);}});
 $('ruSend')?.addEventListener('submit',async e=>{e.preventDefault();let r=await db.from('messages').insert({conversation_id:activeChat,sender_id:user.id,content:e.target.elements.content.value.trim()});if(r.error)say('ruChatStatus',r.error.message);else{e.target.reset();loadChatHistory();}});
 if(active)loadChatHistory();
}
async function loadChatHistory(){let r=await db.from('messages').select('id,sender_id,content,created_at,profiles(display_name,username)').eq('conversation_id',activeChat).order('created_at',{ascending:true}).limit(100);let box=$('ruChatHistory');if(!box)return;if(r.error){box.textContent=r.error.message;return;}box.innerHTML=(r.data||[]).map(m=>'<div class="ru-bubble '+(m.sender_id===user.id?'mine':'')+'"><b>'+esc(m.profiles?.display_name||m.profiles?.username||'Sportif')+'</b><p>'+esc(m.content)+'</p><small>'+new Date(m.created_at).toLocaleString('fr-FR')+'</small></div>').join('')||'<p class="entry-sub">Commence la conversation 👋</p>';box.scrollTop=box.scrollHeight;}
function subscribe(){if(chatChannel)db.removeChannel(chatChannel);chatChannel=db.channel('roundup-advanced-'+user.id).on('postgres_changes',{event:'*',schema:'public',table:'messages'},p=>{if(p.new?.conversation_id===activeChat)loadChatHistory();}).on('postgres_changes',{event:'*',schema:'public',table:'exercise_completions'},()=>{loadCoach();loadAthlete();}).on('postgres_changes',{event:'*',schema:'public',table:'goal_updates'},()=>{loadCoach();loadAthlete();}).on('postgres_changes',{event:'*',schema:'public',table:'session_feedback'},()=>{loadCoach();loadAthlete();}).subscribe();}
function bind(){
 $('ruProgramForm')?.addEventListener('submit',saveProgram);$('ruAddExercise')?.addEventListener('click',addExercise);$('ruGoalForm')?.addEventListener('submit',saveGoal);
 $('ruCoachSessions')?.addEventListener('submit',saveFeedback);$('athletePrograms')?.addEventListener('submit',completeExercise);$('athleteGoals')?.addEventListener('submit',updateGoal);
 $('ruCoachOpenMessages')?.addEventListener('click',()=>{let cb=$('coachModeCheckbox');cb.checked=false;cb.dispatchEvent(new Event('change'));document.querySelector('[data-view="view-messages"]')?.click();});
 // Les boutons ajoutés après le chargement principal sont reliés dans addUI().
 $('coachModeCheckbox')?.addEventListener('change',()=>{if($('coachModeCheckbox').checked)loadCoach();});
}
let activeUserId=null,sessionRevision=0;
function handleSession(session){
 const nextUser=session?.user||null,nextId=nextUser?.id||null;
 if(nextId===activeUserId&&(nextId===null||user?.id===nextId))return;
 activeUserId=nextId;
 const revision=++sessionRevision;
 user=nextUser;
 if(!user){
  if(chatChannel){db.removeChannel(chatChannel);chatChannel=null;}
  activeChat=null;
  return;
 }
 // Ne jamais appeler Supabase depuis le callback onAuthStateChange :
 // le callback est différé et on réutilise directement session.user.
 Promise.all([
  loadCoach().catch(e=>say('coachStatus','Erreur coach : '+e.message)),
  loadAthlete().catch(e=>say('athletePrograms','Erreur Training : '+e.message)),
  loadMessages().catch(e=>say('messagesMount','Erreur messagerie : '+e.message))
 ]).then(()=>{if(revision===sessionRevision&&user?.id===nextId)subscribe();});
}
function start(){
 addUI();db=window.RoundUpCloud?.client;
 if(!db){setTimeout(start,250);return;}
 bind();
 db.auth.getSession().then(({data,error})=>{
  if(error){console.error('ROUNDUP session:',error);return;}
  handleSession(data?.session||null);
 }).catch(e=>console.error('ROUNDUP session:',e));
 db.auth.onAuthStateChange((event,session)=>{
  if(!['INITIAL_SESSION','SIGNED_IN','SIGNED_OUT','PASSWORD_RECOVERY'].includes(event))return;
  // Sortir du callback avant toute requête Supabase pour éviter les blocages d'auth.
  setTimeout(()=>handleSession(session),0);
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();