/* ROUNDUP Cloud: auth Supabase, invitations et statistiques temps reel. */
(function () {
  const SUPABASE_URL = 'https://fkqmzwlqwdnpcrbkhigb.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_q88L20KsCuqvrJN8hkzC3Q_gnbKbiNG';
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  let currentUser = null;
  let channel = null;
  let authRevision = 0;
  let connectedUserId = null;
  let authInitialized = false;
  let refreshTimer = null;
  let refreshInterval = null;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function say(message, error = false) {
    ['cloudStatus','coachStatus','friendStatus'].forEach(id => {
      const el = $(id);
      if (el) { el.textContent = message; el.style.color = error ? 'var(--danger)' : 'var(--primary)'; }
    });
  }
  function toggleAuth(connected) {
    if ($('cloudAuthForm')) $('cloudAuthForm').style.display = connected ? 'none' : 'block';
    if ($('cloudAccountInfo')) $('cloudAccountInfo').style.display = connected ? 'block' : 'none';
  }
  function localSessions() {
    try { return JSON.parse(localStorage.getItem(window.RoundUpAuth.getUserSessionsKey()) || '[]'); }
    catch (_) { return []; }
  }
  async function syncSessions(list) {
    if (!currentUser) return;
    const rows = (list || []).map(s => ({
      user_id: currentUser.id, local_id: String(s.id),
      sport: String(s.sport || 'Autre'), session_type: String(s.type || 'Entrainement'),
      session_date: s.date || new Date().toISOString().slice(0,10),
      duration: Math.max(0, Number(s.duration) || 0),
      intensity: Math.max(0, Math.min(10, Number(s.intensity) || 0)),
      notes: String(s.notes || '').slice(0,1000)
    }));
    if (!rows.length) return;
    const { error } = await client.from('sessions').upsert(rows, { onConflict: 'user_id,local_id' });
    if (error) throw error;
  }
  async function hydrateSessions() {
    if (!currentUser || !window.RoundUpAuth?.getCurrentUser) return;
    const { data, error } = await client.from('sessions')
      .select('local_id,sport,session_type,session_date,duration,intensity,notes')
      .eq('user_id', currentUser.id);
    if (error) throw error;
    const merged = new Map(localSessions().map(s => [String(s.id), s]));
    (data || []).forEach(s => merged.set(String(s.local_id), {
      id: String(s.local_id), sport: s.sport, type: s.session_type,
      date: s.session_date, duration: s.duration, intensity: s.intensity, notes: s.notes || ''
    }));
    const all = [...merged.values()].sort((a,b) => new Date(b.date) - new Date(a.date));
    localStorage.setItem(window.RoundUpAuth.getUserSessionsKey(), JSON.stringify(all));
    return all;
  }
  async function deleteSession(localId) {
    if (!currentUser) return;
    const { error } = await client.from('sessions').delete()
      .eq('user_id', currentUser.id).eq('local_id', String(localId));
    if (error) throw error;
  }

  async function loadFriends() {
    if (!currentUser && !await ensureCloudUser()) return;
    const [sentResult, receivedResult] = await Promise.all([
      client.from('friendships').select('id,requester_id,addressee_id,status').eq('requester_id', currentUser.id),
      client.from('friendships').select('id,requester_id,addressee_id,status').eq('addressee_id', currentUser.id)
    ]);
    if (sentResult.error || receivedResult.error) {
      say('Erreur de chargement des demandes : ' + (sentResult.error || receivedResult.error).message, true);
      return;
    }
    const links = [...(sentResult.data || []), ...(receivedResult.data || [])];

    const incoming = links.filter(x => x.status === 'pending' && x.addressee_id === currentUser.id);
    const outgoing = links.filter(x => x.status === 'pending' && x.requester_id === currentUser.id);
    const accepted = links.filter(x => x.status === 'accepted');
    const friendIds = [...new Set(accepted.map(x => x.requester_id === currentUser.id ? x.addressee_id : x.requester_id))];
    const lookupIds = [...new Set([...friendIds, ...incoming.map(x => x.requester_id), ...outgoing.map(x => x.addressee_id)])];
    let profiles = [], sessions = [];
    if (lookupIds.length) {
      const p = await client.from('profiles').select('id,username,display_name,share_stats,points').in('id', lookupIds);
      if (p.error) { say('Erreur profils : ' + p.error.message, true); return; }
      profiles = p.data || [];
    }
    if (friendIds.length) {
      const s = await client.from('sessions').select('user_id,sport,session_date,duration,intensity').in('user_id', friendIds);
      if (s.error) { say('Erreur statistiques : ' + s.error.message, true); return; }
      sessions = s.data || [];
    }
    const byId = Object.fromEntries(profiles.map(p => [p.id,p]));
    const req = $('cloudRequestsList');
    if (req) {
      req.innerHTML = incoming.map(r => {
        const p = byId[r.requester_id] || {};
        return '<div class="entry" style="align-items:center;"><div><strong>' + esc(p.display_name || p.username || 'Sportif') +
          '</strong><div class="entry-sub">@' + esc(p.username || '') + ' veut devenir ton ami</div></div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;"><button class="btn-mini" data-cloud-accept="' + r.id + '">Accepter</button>' +
          '<button class="btn-mini" data-cloud-decline="' + r.id + '">Refuser</button></div></div>';
      }).join('') || '<p class="entry-sub">Aucune demande reçue.</p>';
      if (outgoing.length) req.innerHTML += '<div class="entry-sub" style="margin-top:12px;">Demandes envoyées</div>' + outgoing.map(r => {
        const p = byId[r.addressee_id] || {};
        return '<div class="entry" style="align-items:center;"><div><strong>' + esc(p.display_name || p.username || 'Sportif') +
          '</strong><div class="entry-sub">@' + esc(p.username || '') + ' · En attente</div></div>' +
          '<button class="btn-mini" data-cloud-cancel="' + r.id + '">Annuler</button></div>';
      }).join('');
    }
    const friendNode = $('cloudFriendsList');
    if (friendNode) {
      if (!friendIds.length) friendNode.innerHTML = '<p class="entry-sub">Aucun ami connecté pour le moment. Ajoute un ami avec son pseudo ROUNDUP.</p>';
      else {
        const stats = {};
        sessions.forEach(s => {
          if (!stats[s.user_id]) stats[s.user_id] = {minutes:0,count:0,intensity:0};
          stats[s.user_id].minutes += Number(s.duration) || 0;
          stats[s.user_id].count++;
          stats[s.user_id].intensity += Number(s.intensity) || 0;
        });
        friendNode.innerHTML = friendIds.map(id => {
          const p = byId[id] || {}, st = stats[id] || {minutes:0,count:0,intensity:0};
          const relation = accepted.find(x => x.requester_id === id || x.addressee_id === id);
          return '<div class="entry" style="align-items:center;"><div style="min-width:0;"><div class="entry-title">' +
            esc(p.display_name || p.username || 'Sportif') + '</div><div class="entry-sub">@' + esc(p.username || '') +
            ' · ' + st.count + ' séance(s) · intensité moy. ' + (st.count ? (st.intensity/st.count).toFixed(1) : '0.0') +
            '/10</div></div><div style="text-align:right;"><strong style="color:var(--primary);">' + st.minutes +
            ' min</strong><div class="entry-sub">' + (p.share_stats ? 'Partage activé' : 'Partage désactivé') +
            '</div><button type="button" class="btn-mini" data-cloud-remove="' + (relation?.id || '') + '">Retirer</button></div></div>';
        }).join('');
      }
    }
  }

  async function loadCoachData() {
    if (!currentUser && !await ensureCloudUser()) return;
    const { data: links, error } = await client.from('coach_links')
      .select('id,coach_id,athlete_id,status,created_at')
      .or('coach_id.eq.' + currentUser.id + ',athlete_id.eq.' + currentUser.id);
    if (error) { say('Erreur suivi coach : ' + error.message, true); return; }
    const incoming = (links || []).filter(x => x.athlete_id === currentUser.id && x.status === 'pending');
    const outgoing = (links || []).filter(x => x.coach_id === currentUser.id && x.status === 'pending');
    const accepted = (links || []).filter(x => x.coach_id === currentUser.id && x.status === 'accepted');
    const relatedIds = [...new Set((links || []).map(x => x.coach_id === currentUser.id ? x.athlete_id : x.coach_id))];
    let profiles = [], sessions = [];
    if (relatedIds.length) {
      const p = await client.from('profiles').select('id,username,display_name,points').in('id', relatedIds);
      if (p.error) { say('Erreur profils coach : ' + p.error.message, true); return; }
      profiles = p.data || [];
    }
    const athleteIds = accepted.map(x => x.athlete_id);
    if (athleteIds.length) {
      const s = await client.from('sessions').select('user_id,sport,session_type,session_date,duration,intensity,notes')
        .in('user_id', athleteIds).order('session_date', {ascending:false});
      if (s.error) { say('Erreur séances des élèves : ' + s.error.message, true); return; }
      sessions = s.data || [];
    }
    const byId = Object.fromEntries(profiles.map(p => [p.id,p]));
    const req = $('coachRequestsList');
    if (req) req.innerHTML = incoming.map(link => {
      const p = byId[link.coach_id] || {};
      return '<div class="entry" style="align-items:center;"><div><strong>' +
        esc(p.display_name || p.username || 'Coach') + '</strong><div class="entry-sub">@' + esc(p.username || '') +
        ' souhaite suivre tes progrès</div></div><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
        '<button class="btn-mini" data-coach-answer="accepted" data-coach-link="' + link.id + '">Accepter</button>' +
        '<button class="btn-mini" data-coach-answer="declined" data-coach-link="' + link.id + '">Refuser</button></div></div>';
    }).join('') || '<p class="entry-sub">Aucune demande de coach reçue.</p>';
    const out = $('coachOutgoingList');
    if (out) out.innerHTML = outgoing.map(link => {
      const p = byId[link.athlete_id] || {};
      return '<div class="entry"><div><strong>' + esc(p.display_name || p.username || 'Sportif') +
        '</strong><div class="entry-sub">@' + esc(p.username || '') + ' · En attente de réponse</div></div></div>';
    }).join('') || '<p class="entry-sub">Aucune demande envoyée en attente.</p>';
    const students = $('coachStudentsList');
    if ($('friendsCount')) $('friendsCount').textContent = accepted.length;
    if (students) {
      const grouped = {};
      sessions.forEach(s => { (grouped[s.user_id] ||= []).push(s); });
      students.innerHTML = accepted.map(link => {
        const p = byId[link.athlete_id] || {}, list = grouped[link.athlete_id] || [];
        const minutes = list.reduce((sum,s) => sum + (Number(s.duration) || 0), 0);
        const avg = list.length ? (list.reduce((sum,s) => sum + (Number(s.intensity) || 0),0) / list.length).toFixed(1) : '0.0';
        const recent = list.slice(0,5).map(s =>
          '<div class="entry-note">' + esc(s.session_date) + ' · ' + esc(s.sport) + ' · ' +
          esc(s.session_type) + ' · ' + (Number(s.duration) || 0) + ' min · Intensité ' +
          (Number(s.intensity) || 0) + '/10' +
          (s.notes ? '<div class="entry-sub" style="margin-top:4px;">' + esc(s.notes) + '</div>' : '') + '</div>'
        ).join('');
        return '<div class="entry" style="flex-direction:column;"><div style="width:100%;display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
          '<div class="entry-title">👤 ' + esc(p.display_name || p.username || 'Élève') + '</div>' +
          '<button class="btn-delete" data-coach-remove="' + link.id + '">Retirer</button></div>' +
          '<div class="entry-sub">@' + esc(p.username || '') + '</div><div class="entry-sub">' + list.length +
          ' séance(s) · ' + minutes + ' min · Intensité moy. ' + avg + '/10</div>' +
          (recent || '<div class="entry-sub">Aucune séance enregistrée pour le moment.</div>') + '</div>';
      }).join('') || '<p class="entry-sub">Aucun élève suivi. Envoie une demande avec son pseudo ROUNDUP.</p>';
    }
  }

  async function inviteCoachStudent() {
    if (!await ensureCloudUser()) return;
    const username = ($('coachStudentUsername')?.value || '').trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return say('Entre un pseudo ROUNDUP valide.', true);
    const {data:profile,error:findError} = await client.from('profiles').select('id,username').eq('username',username).maybeSingle();
    if (findError || !profile) return say('Aucun compte trouvé avec ce pseudo.',true);
    if (profile.id === currentUser.id) return say('Tu ne peux pas te suivre toi-même.',true);
    const {error} = await client.from('coach_links').insert({coach_id:currentUser.id,athlete_id:profile.id,status:'pending'});
    if (error) return say(error.code === '23505' ? 'Une demande existe déjà pour cet élève.' : error.message,true);
    $('coachStudentUsername').value = '';
    say('Demande de suivi envoyée à @' + username + ' !');
    await loadCoachData();
  }

  async function answerCoachRequest(id, status) {
    if (!await ensureCloudUser()) return;
    const {error} = await client.from('coach_links').update({status}).eq('id',id).eq('athlete_id',currentUser.id);
    if (error) return say('Impossible de répondre : ' + error.message,true);
    say(status === 'accepted' ? 'Coach accepté : ton suivi est maintenant partagé.' : 'Demande refusée.');
    await loadCoachData();
  }

  async function removeCoachStudent(id) {
    if (!await ensureCloudUser()) return;
    const {error} = await client.from('coach_links').delete().eq('id',id).eq('coach_id',currentUser.id);
    if (error) return say('Impossible de retirer cet élève : ' + error.message,true);
    say('Élève retiré de ton suivi.');
    await loadCoachData();
  }


  async function loadFeed() {
    const feeds = [$('activityFeed'), $('coachActivityFeed')].filter(Boolean);
    if (!feeds.length) return;
    const render = html => feeds.forEach(feed => { feed.innerHTML = html; });
    if (!currentUser) {
      render('<p class="entry-sub">Connecte ton compte ROUNDUP Cloud pour accéder au fil communautaire.</p>');
      return;
    }
    const { data: posts, error } = await client.from('activity_posts')
      .select('id,user_id,session_id,caption,created_at,profiles(username,display_name),sessions(sport,session_date,duration,intensity)')
      .order('created_at', { ascending: false }).limit(30);
    if (error) {
      render('<p class="entry-sub">Impossible de charger le fil : ' + esc(error.message) + '</p>');
      return;
    }
    if (!posts?.length) {
      render('<p class="entry-sub">Le fil est encore vide. Enregistre une séance et partage-la avec tes amis !</p>');
      return;
    }
    const ids = posts.map(p => p.id);
    const [likesResult, commentsResult] = await Promise.all([
      client.from('activity_likes').select('post_id,user_id').in('post_id', ids),
      client.from('activity_comments').select('id,post_id,user_id,content,created_at,profiles(username,display_name)').in('post_id', ids).order('created_at', { ascending: true })
    ]);
    if (likesResult.error || commentsResult.error) {
      render('<p class="entry-sub">Erreur de chargement des réactions et commentaires.</p>');
      return;
    }
    const likes = likesResult.data || [], comments = commentsResult.data || [];
    render(posts.map(post => {
      const profile = post.profiles || {}, session = post.sessions || {};
      const postLikes = likes.filter(x => x.post_id === post.id);
      const liked = postLikes.some(x => x.user_id === currentUser.id);
      const postComments = comments.filter(x => x.post_id === post.id);
      const commentHtml = postComments.slice(-4).map(c => {
        const author = c.profiles || {};
        return '<div class="entry-sub" style="padding:5px 0;"><strong>' + esc(author.display_name || author.username || 'Sportif') +
          '</strong> : ' + esc(c.content) + '</div>';
      }).join('');
      const date = session.session_date || post.created_at?.slice(0,10) || '';
      return '<article class="entry" style="display:block;margin-bottom:12px;">' +
        '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">' +
        '<strong>' + esc(profile.display_name || profile.username || 'Sportif') + '</strong>' +
        '<span class="entry-sub">@' + esc(profile.username || 'roundup') + '</span></div>' +
        '<p style="margin:10px 0 6px;">' + esc(post.caption || 'Nouvelle séance enregistrée 💪') + '</p>' +
        '<div class="entry-sub">🏅 ' + esc(session.sport || 'Sport') + ' · ' + esc(date) + ' · ' +
        (Number(session.duration) || 0) + ' min · Intensité ' + (Number(session.intensity) || 0) + '/10</div>' +
        '<div style="display:flex;align-items:center;gap:10px;margin-top:10px;">' +
        '<button type="button" class="btn-mini" data-feed-like="' + post.id + '">' + (liked ? '💚 Aimé' : '🤍 J’aime') +
        ' (' + postLikes.length + ')</button><span class="entry-sub">' + postComments.length + ' commentaire(s)</span></div>' +
        '<div style="margin-top:8px;">' + (commentHtml || '') + '</div>' +
        '<form data-feed-comment-form="' + post.id + '" style="display:flex;gap:6px;margin-top:8px;">' +
        '<input type="text" name="comment" maxlength="280" placeholder="Écrire un commentaire…" required style="min-width:0;flex:1;" />' +
        '<button type="submit" class="btn-mini">Envoyer</button></form></article>';
    }).join(''));
  }

  async function publishSession(localId) {
    if (!currentUser) return;
    const { data: session, error: sessionError } = await client.from('sessions')
      .select('id').eq('user_id', currentUser.id).eq('local_id', String(localId)).single();
    if (sessionError) throw sessionError;
    const { error } = await client.from('activity_posts').upsert({
      user_id: currentUser.id, session_id: session.id, caption: 'Nouvelle séance enregistrée 💪'
    }, { onConflict: 'session_id', ignoreDuplicates: true });
    if (error) throw error;
    await loadFeed();
  }

  async function togglePostLike(postId) {
    if (!currentUser) return;
    const { data: existing, error: readError } = await client.from('activity_likes')
      .select('post_id').eq('post_id', postId).eq('user_id', currentUser.id).maybeSingle();
    if (readError) return say('Impossible de vérifier le like : ' + readError.message, true);
    const result = existing
      ? await client.from('activity_likes').delete().eq('post_id', postId).eq('user_id', currentUser.id)
      : await client.from('activity_likes').insert({ post_id: postId, user_id: currentUser.id });
    if (result.error) return say('Impossible d’enregistrer le like : ' + result.error.message, true);
    await loadFeed();
  }

  async function addFeedComment(postId, content) {
    const clean = String(content || '').trim();
    if (!currentUser || !clean || clean.length > 280) return;
    const { error } = await client.from('activity_comments').insert({
      post_id: postId, user_id: currentUser.id, content: clean
    });
    if (error) return say('Impossible de publier le commentaire : ' + error.message, true);
    await loadFeed();
  }

  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => { loadFriends(); loadCoachData(); loadFeed(); }, 300);
  }
  function subscribe() {
    if (channel) client.removeChannel(channel);
    if (refreshInterval) clearInterval(refreshInterval);
    channel = client.channel('roundup-live-' + currentUser.id)
      .on('postgres_changes', {event:'*',schema:'public',table:'sessions'}, scheduleRefresh)
      .on('postgres_changes', {event:'*',schema:'public',table:'friendships'}, scheduleRefresh)
      .on('postgres_changes', {event:'*',schema:'public',table:'profiles'}, scheduleRefresh)
      .on('postgres_changes', {event:'*',schema:'public',table:'coach_links'}, scheduleRefresh)
      .on('postgres_changes', {event:'*',schema:'public',table:'activity_posts'}, scheduleRefresh)
      .on('postgres_changes', {event:'*',schema:'public',table:'activity_likes'}, scheduleRefresh)
      .on('postgres_changes', {event:'*',schema:'public',table:'activity_comments'}, scheduleRefresh)
      .subscribe((status, err) => {
        if (status === 'SUBSCRIBED') say('Compte cloud connecté · demandes synchronisées en direct.');
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          say('Temps réel indisponible : actualisation automatique activée.', true);
        }
      });
    // Filet de sécurité : actualise les demandes même si le temps réel du navigateur est bloqué.
    refreshInterval = setInterval(() => {
      if (currentUser && !document.hidden) {
        loadFriends();
        loadCoachData();
      }
    }, 12000);
  }
  async function connect(session) {
    const nextUser = session?.user || null;
    const nextUserId = nextUser?.id || null;
    if (authInitialized && nextUserId === connectedUserId && nextUserId === (currentUser?.id || null)) return;
    authInitialized = true;
    const revision = ++authRevision;
    currentUser = nextUser;
    toggleAuth(!!currentUser);
    if (!currentUser) {
      connectedUserId = null;
      if (channel) client.removeChannel(channel);
      if (refreshInterval) clearInterval(refreshInterval);
      refreshInterval = null;
      channel = null;
      ['activityFeed','coachActivityFeed'].forEach(id => { if ($(id)) $(id).innerHTML = '<p class="entry-sub">Connecte ton compte ROUNDUP Cloud pour accéder au fil communautaire.</p>'; });
      say('Connecte ton compte ROUNDUP Cloud pour activer les amis en direct.');
      return;
    }
    const { data: profile, error } = await client.from('profiles')
      .select('username,share_stats').eq('id', currentUser.id).maybeSingle();
    if (revision !== authRevision) return;
    if (error) say('Connecté, mais profil introuvable : ' + error.message, true);
    else {
      if ($('cloudConnectedAs')) $('cloudConnectedAs').textContent = '@' + (profile?.username || 'ROUNDUP');
      if ($('cloudShareStats')) $('cloudShareStats').checked = profile?.share_stats !== false;
      say('Compte cloud connecté · synchronisation activée.');
    }
    if (revision !== authRevision) return;
    try {
      if (window.RoundUpAuth?.getCurrentUser) {
        await syncSessions(localSessions());
        await hydrateSessions();
        window.renderAll?.();
      }
    } catch (e) { say('Compte connecté, synchronisation impossible : ' + e.message, true); }
    if (revision !== authRevision) return;
    connectedUserId = nextUserId;
    subscribe();
    await loadFriends();
    if (revision !== authRevision) return;
    await loadCoachData();
    if (revision !== authRevision) return;
    await loadFeed();
  }
  function emailRedirectUrl() {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    return url.toString();
  }
  async function signUp() {
    const button = $('cloudSignUpBtn');
    if (button?.disabled) return;
    if (button) button.disabled = true;
    try {
      const email = ($('cloudEmail')?.value || '').trim().toLowerCase();
      const password = $('cloudPassword')?.value || '';
      const username = ($('cloudUsername')?.value || '').trim().toLowerCase();
      const displayName = window.RoundUpAuth?.getCurrentUser()?.name || username;
      if (!/^[a-z0-9_]{3,20}$/.test(username)) return say('Pseudo : 3 à 20 caractères, lettres sans accent, chiffres ou _.', true);
      if (!email || password.length < 8) return say('Entre un e-mail valide et un mot de passe de 8 caractères minimum.', true);
      say('Création du compte…');
      const {data,error} = await client.auth.signUp({
        email,password,
        options:{data:{username,display_name:displayName},emailRedirectTo:emailRedirectUrl()}
      });
      if (error) return say(error.message,true);
      if (data.session) {
        await connect(data.session);
        return;
      }
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return say('Cette adresse possède déjà un compte ROUNDUP. Utilise « Me connecter » ou « Renvoyer le mail de confirmation » si ton adresse n’est pas encore validée.',true);
      }
      say('Compte créé ! Un e-mail de confirmation a été demandé à ' + email + '. Ouvre le lien reçu (pense aux courriers indésirables), puis reviens ici et appuie sur « Me connecter ». Les fonctions Cloud seront disponibles après validation.');
    } catch (error) {
      say('Création du compte impossible : ' + error.message,true);
    } finally {
      if (button) button.disabled = false;
    }
  }
  async function resendConfirmation() {
    const email = ($('cloudEmail')?.value || '').trim().toLowerCase();
    if (!email) return say('Entre ton adresse e-mail pour renvoyer le lien de confirmation.',true);
    const button = $('cloudResendConfirmationBtn');
    if (button?.disabled) return;
    if (button) button.disabled = true;
    try {
      const {error} = await client.auth.resend({type:'signup',email,options:{emailRedirectTo:emailRedirectUrl()}});
      if (error) return say('Renvoi impossible : ' + error.message,true);
      say('Si cette adresse possède un compte en attente de confirmation, un nouveau lien vient d’être demandé. Vérifie aussi tes courriers indésirables.');
    } catch (error) {
      say('Renvoi du mail impossible : ' + error.message,true);
    } finally {
      if (button) button.disabled = false;
    }
  }
  async function signIn() {
    const email = ($('cloudEmail')?.value || '').trim().toLowerCase();
    const password = $('cloudPassword')?.value || '';
    if (!email || !password) return say('Entre un e-mail et un mot de passe.',true);
    say('Connexion…');
    const {data,error} = await client.auth.signInWithPassword({email,password});
    if (error) {
      const message = /email not confirmed|email_not_confirmed/i.test(error.message)
        ? 'Ton adresse e-mail n’est pas encore confirmée. Ouvre le lien reçu ou demande un nouvel e-mail de confirmation.'
        : error.message;
      return say(message,true);
    }
    if (!data.session) return say('Aucune session active. Confirme ton adresse e-mail puis réessaie.',true);
    await connect(data.session);
  }
  async function ensureCloudUser() {
    // Relit la session persistée avant toute action sensible : évite un currentUser
    // resté null pendant le démarrage ou après un changement d'onglet.
    const { data, error } = await client.auth.getSession();
    if (error) {
      say('Vérification de la connexion impossible : ' + error.message, true);
      return null;
    }
    if (!data.session?.user) {
      await connect(null);
      say('Tu n’es pas connecté à ROUNDUP Cloud. Si tu viens de créer ton compte, confirme d’abord ton adresse e-mail, puis connecte-toi avec ton e-mail et ton mot de passe.', true);
      return null;
    }
    if (currentUser?.id !== data.session.user.id) await connect(data.session);
    currentUser = data.session.user;
    return currentUser;
  }

  async function addFriend() {
    if (!await ensureCloudUser()) return;
    const username = ($('cloudFriendUsername')?.value || '').trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return say('Entre le pseudo ROUNDUP exact (3 à 20 caractères, sans @).',true);
    const {data:profile,error:findError} = await client.from('profiles').select('id,username').eq('username',username).maybeSingle();
    if (findError) return say('Recherche impossible : ' + findError.message,true);
    if (!profile) return say('Aucun compte trouvé avec ce pseudo. Vérifie son orthographe.',true);
    if (profile.id === currentUser.id) return say('Tu ne peux pas t’ajouter toi-même.',true);

    const direct = await client.from('friendships').select('id,requester_id,addressee_id,status')
      .eq('requester_id',currentUser.id).eq('addressee_id',profile.id).maybeSingle();
    if (direct.error) return say('Vérification de la demande impossible : ' + direct.error.message,true);
    const reverse = direct.data ? {data:null,error:null} : await client.from('friendships')
      .select('id,requester_id,addressee_id,status').eq('requester_id',profile.id)
      .eq('addressee_id',currentUser.id).maybeSingle();
    if (reverse.error) return say('Vérification de la demande impossible : ' + reverse.error.message,true);
    const existing = direct.data || reverse.data;
    if (existing?.status === 'accepted') return say('Vous êtes déjà amis.',true);
    if (existing?.status === 'pending' && existing.requester_id === currentUser.id) return say('Tu as déjà envoyé une demande à ce sportif.',true);
    if (existing?.status === 'pending' && existing.addressee_id === currentUser.id) {
      const accepted = await client.from('friendships').update({status:'accepted'}).eq('id',existing.id).eq('addressee_id',currentUser.id);
      if (accepted.error) return say('Impossible d’accepter la demande reçue : ' + accepted.error.message,true);
      $('cloudFriendUsername').value = '';
      say('Cette personne t’avait déjà envoyé une demande : vous êtes maintenant amis !');
      await loadFriends();
      return;
    }
    if (existing?.status === 'declined') {
      const removed = await client.from('friendships').delete().eq('id',existing.id);
      if (removed.error) return say('Impossible de relancer la demande : ' + removed.error.message,true);
    }
    const {data:created,error} = await client.from('friendships')
      .insert({requester_id:currentUser.id,addressee_id:profile.id,status:'pending'})
      .select('id').single();
    if (error) return say(error.code === '23505' ? 'Une demande existe déjà entre ces deux comptes.' : 'Envoi impossible : ' + error.message,true);
    if (!created?.id) return say('La demande n’a pas été confirmée par le serveur. Réessaie.',true);
    $('cloudFriendUsername').value = '';
    say('Demande envoyée à @' + username + ' !');
    await loadFriends();
  }
  async function acceptRequest(id) {
    if (!await ensureCloudUser()) return;
    const {error} = await client.from('friendships').update({status:'accepted'}).eq('id',id).eq('addressee_id',currentUser.id).eq('status','pending');
    if (error) return say('Impossible d’accepter : ' + error.message,true);
    say('Demande acceptée : vous êtes maintenant amis !');
    await loadFriends();
  }
  async function declineRequest(id) {
    if (!await ensureCloudUser()) return;
    const {error} = await client.from('friendships').update({status:'declined'}).eq('id',id).eq('addressee_id',currentUser.id).eq('status','pending');
    if (error) return say('Impossible de refuser : ' + error.message,true);
    say('Demande refusée.');
    await loadFriends();
  }
  async function cancelRequest(id) {
    if (!await ensureCloudUser()) return;
    const {error} = await client.from('friendships').delete().eq('id',id).eq('requester_id',currentUser.id).eq('status','pending');
    if (error) return say('Impossible d’annuler la demande : ' + error.message,true);
    say('Demande annulée.');
    await loadFriends();
  }
  async function removeFriend(id) {
    if (!await ensureCloudUser()) return;
    if (!id || !confirm('Retirer cette personne de tes amis ?')) return;
    const {error} = await client.from('friendships').delete().eq('id',id);
    if (error) return say('Impossible de retirer cet ami : ' + error.message,true);
    say('Ami retiré.');
    await loadFriends();
  }
  async function sharingChanged() {
    if (!await ensureCloudUser()) return;
    const {error} = await client.from('profiles').update({share_stats:!!$('cloudShareStats').checked}).eq('id',currentUser.id);
    if (error) say(error.message,true);
    else { say('Préférence de partage mise à jour.'); await loadFriends(); }
  }
  async function signOut() {
    const {error} = await client.auth.signOut();
    if (error) return say('Déconnexion impossible : ' + error.message, true);
    currentUser = null;
    connectedUserId = null;
    authRevision++;
    if (channel) client.removeChannel(channel);
    if (refreshInterval) clearInterval(refreshInterval);
    refreshInterval = null;
    channel = null;
    toggleAuth(false);
    say('Compte cloud déconnecté.');
  }

  async function onLocalReady() {
    const {data,error} = await client.auth.getSession();
    if (error) return say('Impossible de vérifier le compte cloud : ' + error.message, true);
    await connect(data.session);
  }

  window.RoundUpCloud = {client,syncSessions,deleteSession,publishSession,loadFriends,loadCoachData,loadFeed,onLocalReady};
  $('cloudSignUpBtn')?.addEventListener('click',signUp);
  $('cloudSignInBtn')?.addEventListener('click',signIn);
  $('cloudResendConfirmationBtn')?.addEventListener('click',resendConfirmation);
  $('cloudAddFriendBtn')?.addEventListener('click',async()=>{
    const button=$('cloudAddFriendBtn');
    if(button.disabled)return;
    button.disabled=true;
    try{await addFriend();}
    catch(error){say('Erreur pendant l’envoi de la demande : '+error.message,true);}
    finally{button.disabled=false;}
  });
  $('cloudShareStats')?.addEventListener('change',sharingChanged);
  $('cloudSignOutBtn')?.addEventListener('click',signOut);
  $('cloudRequestsList')?.addEventListener('click',e=>{
    const accept=e.target.closest('[data-cloud-accept]');
    const decline=e.target.closest('[data-cloud-decline]');
    const cancel=e.target.closest('[data-cloud-cancel]');
    if(accept)acceptRequest(accept.dataset.cloudAccept);
    else if(decline)declineRequest(decline.dataset.cloudDecline);
    else if(cancel)cancelRequest(cancel.dataset.cloudCancel);
  });
  $('cloudFriendsList')?.addEventListener('click',e=>{const b=e.target.closest('[data-cloud-remove]');if(b)removeFriend(b.dataset.cloudRemove);});
  $('coachInviteBtn')?.addEventListener('click',inviteCoachStudent);
  $('coachRequestsList')?.addEventListener('click',e=>{const b=e.target.closest('[data-coach-link]');if(b)answerCoachRequest(b.dataset.coachLink,b.dataset.coachAnswer);});
  $('coachStudentsList')?.addEventListener('click',e=>{const b=e.target.closest('[data-coach-remove]');if(b && confirm('Retirer cet élève de ton suivi ?'))removeCoachStudent(b.dataset.coachRemove);});
  ['activityFeed','coachActivityFeed'].forEach(id=>{
    $(id)?.addEventListener('click',e=>{const b=e.target.closest('[data-feed-like]');if(b)togglePostLike(b.dataset.feedLike);});
    $(id)?.addEventListener('submit',e=>{const form=e.target.closest('[data-feed-comment-form]');if(!form)return;e.preventDefault();const input=form.querySelector('input[name=comment]');const value=input?.value||'';addFeedComment(form.dataset.feedCommentForm,value);});
  });
  // INITIAL_SESSION est la source unique de restauration : évite la course
  // entre getSession() et le premier événement d'authentification.
  // Les appels réseau sont différés hors du callback Supabase.
  client.auth.onAuthStateChange((event, session) => {
    if (!['INITIAL_SESSION', 'SIGNED_IN', 'SIGNED_OUT', 'PASSWORD_RECOVERY'].includes(event)) return;
    // Un INITIAL_SESSION retardé ne doit jamais écraser une connexion faite entre-temps.
    if (event === 'INITIAL_SESSION' && authInitialized) return;
    setTimeout(() => {
      connect(session).catch(error => say('Erreur de connexion ROUNDUP Cloud : ' + error.message, true));
    }, 0);
  });

  // À chaque retour dans l’application, rafraîchit les demandes reçues
  // même si le navigateur a suspendu le temps réel en arrière-plan.
  function refreshSocialData() {
    if (!currentUser || document.hidden) return;
    loadFriends();
    loadCoachData();
    loadFeed();
  }
  document.addEventListener('visibilitychange', refreshSocialData);
  window.addEventListener('focus', refreshSocialData);
})();
