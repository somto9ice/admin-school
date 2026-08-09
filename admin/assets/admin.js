/* ============ ADMIN PORTAL — SHARED JS ============ */

var ZH = (function(){

  var supabaseClient = null;
  var currentSession = null;

  function getSupabaseClient(){
    if(!window.ZH_SUPABASE_URL || !window.ZH_SUPABASE_ANON_KEY){ return null; }
    if(!supabaseClient && window.supabase){
      try{
        supabaseClient = window.supabase.createClient(window.ZH_SUPABASE_URL, window.ZH_SUPABASE_ANON_KEY);
      }catch(e){
        supabaseClient = null;
        console.error(e);
      }
    }
    return supabaseClient;
  }

  function initAuth(){
    var client = getSupabaseClient();
    if(!client){ return Promise.resolve(false); }
    return client.auth.getSession().then(function(res){
      currentSession = res.data ? res.data.session : null;
      client.auth.onAuthStateChange(function(event, session){
        currentSession = session;
      });
      return !!currentSession;
    });
  }

  function isAuthenticated(){
    return !!currentSession;
  }

  function isAdmin(){
    var user = currentSession && currentSession.user;
    return !!(user && user.app_metadata && user.app_metadata.role === 'admin');
  }

  function signIn(email, password){
    var client = getSupabaseClient();
    if(!client){ return Promise.reject(new Error('Supabase is not configured. Please check the web config.')); }
    return client.auth.signInWithPassword({ email: email, password: password })
      .then(function(res){
        if(res.error) throw res.error;
        currentSession = res.data.session;
        return currentUser();
      });
  }

  function signOut(){
    var client = getSupabaseClient();
    if(!client){ currentSession = null; return Promise.resolve(); }
    return client.auth.signOut().catch(function(){}).then(function(){
      currentSession = null;
    });
  }

  function resetPassword(email){
    var client = getSupabaseClient();
    if(!client){ return Promise.reject(new Error('Supabase is not configured.')); }
    return client.auth.resetPasswordForEmail(email).then(function(res){
      if(res.error) throw res.error;
    });
  }

  function requireAuth(redirectTo){
    return initAuth().then(function(){
      if(!isAuthenticated()){
        window.location.href = redirectTo || 'Login.html';
        return false;
      }
      return true;
    });
  }

  function requireAdmin(redirectTo){
    return initAuth().then(function(){
      if(!isAdmin()){
        var wasSignedIn = isAuthenticated();
        var go = function(){ window.location.href = redirectTo || 'Login.html'; };
        if(wasSignedIn){ signOut().then(go); } else { go(); }
        return false;
      }
      return true;
    });
  }

  function currentUser(){
    var user = currentSession && currentSession.user;
    if(!user){ return {name:'Admin User', email:'admin@somtonicedigitalcollege.edu.ng'}; }
    var meta = user.user_metadata || {};
    return {
      name: meta.full_name || meta.name || (user.email ? user.email.split('@')[0] : 'Admin User'),
      email: user.email || ''
    };
  }

  function escapeHtml(str){
    var map = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
    return String(str == null ? '' : str).replace(/[&<>"']/g, function(c){ return map[c]; });
  }

  function normalizeStaff(row){
    return {
      id: row.id || '',
      name: row.name || '',
      position: row.position || '',
      department: row.department || '',
      qualification: row.qualification || '',
      email: row.email || '',
      phone: row.phone || '',
      bio: row.bio || '',
      photo: row.photo || ''
    };
  }

  function noSupabaseError(){
    return new Error('Supabase is not configured. Check window.ZH_SUPABASE_URL / window.ZH_SUPABASE_ANON_KEY.');
  }

  function loadStaff(cb){
    var client = getSupabaseClient();
    if(!client){
      var err = noSupabaseError();
      if(cb) cb([], err);
      return Promise.reject(err);
    }
    return client.from('staff')
      .select('*')
      .order('created_at', { ascending: true })
      .then(function(res){
        if(res.error) throw res.error;
        var staff = (res.data || []).map(normalizeStaff);
        if(cb) cb(staff, null);
        return staff;
      })
      .catch(function(err){
        console.error(err);
        if(cb) cb([], err);
        throw err;
      });
  }

  function saveStaff(data, id){
    var client = getSupabaseClient();
    if(!client){ return Promise.reject(noSupabaseError()); }

    var payload = Object.assign({}, data, { updated_at: new Date().toISOString() });
    if(id){
      return client.from('staff')
        .update(payload)
        .eq('id', id)
        .select()
        .then(function(res){
          if(res.error) throw res.error;
          return loadStaff();
        });
    }

    payload.id = payload.id || 'S' + String(Date.now()).slice(-6);
    payload.created_at = new Date().toISOString();
    return client.from('staff')
      .insert(payload)
      .select()
      .then(function(res){
        if(res.error) throw res.error;
        return loadStaff();
      });
  }

  function deleteStaff(id){
    var client = getSupabaseClient();
    if(!client){ return Promise.reject(noSupabaseError()); }

    return client.from('staff')
      .delete()
      .eq('id', id)
      .then(function(res){
        if(res.error) throw res.error;
        return loadStaff();
      });
  }

  function normalizeResult(row){
    return {
      id: row.id || '',
      studentName: row.student_name || '',
      admissionNo: row.admission_no || '',
      portalPin: row.portal_pin || '',
      className: row.class_name || '',
      session: row.session || '',
      term: row.term || '',
      subjects: row.subjects || [],
      teacherRemark: row.teacher_remark || '',
      principalRemark: row.principal_remark || '',
      status: row.status || 'draft',
      dateCreated: row.date_created || ''
    };
  }

  function denormalizeResult(data){
    return {
      student_name: data.studentName,
      admission_no: data.admissionNo,
      portal_pin: data.portalPin,
      class_name: data.className,
      session: data.session,
      term: data.term,
      subjects: data.subjects,
      teacher_remark: data.teacherRemark,
      principal_remark: data.principalRemark,
      status: data.status,
      date_created: data.dateCreated
    };
  }

  function loadResults(cb){
    var client = getSupabaseClient();
    if(!client){
      var err = noSupabaseError();
      if(cb) cb([], err);
      return Promise.reject(err);
    }
    return client.from('results')
      .select('*')
      .order('created_at', { ascending: false })
      .then(function(res){
        if(res.error) throw res.error;
        var results = (res.data || []).map(normalizeResult);
        if(cb) cb(results, null);
        return results;
      })
      .catch(function(err){
        console.error(err);
        if(cb) cb([], err);
        throw err;
      });
  }

  function saveResult(data, id){
    var client = getSupabaseClient();
    if(!client){ return Promise.reject(noSupabaseError()); }

    var payload = denormalizeResult(data);
    payload.updated_at = new Date().toISOString();
    if(id){
      return client.from('results')
        .update(payload)
        .eq('id', id)
        .select()
        .then(function(res){
          if(res.error) throw res.error;
          return loadResults();
        });
    }

    payload.id = data.id || 'R' + String(Date.now()).slice(-6);
    payload.created_at = new Date().toISOString();
    return client.from('results')
      .insert(payload)
      .select()
      .then(function(res){
        if(res.error) throw res.error;
        return loadResults();
      });
  }

  function deleteResult(id){
    var client = getSupabaseClient();
    if(!client){ return Promise.reject(noSupabaseError()); }

    return client.from('results')
      .delete()
      .eq('id', id)
      .then(function(res){
        if(res.error) throw res.error;
        return loadResults();
      });
  }

  function normalizeAnnouncement(row){
    return {
      id: row.id || '',
      title: row.title || '',
      body: row.body || '',
      date: row.announcement_date || '',
      linkText: row.link_text || '',
      linkUrl: row.link_url || '',
      status: row.status || 'published'
    };
  }

  function denormalizeAnnouncement(data){
    return {
      title: data.title,
      body: data.body,
      announcement_date: data.date,
      link_text: data.linkText,
      link_url: data.linkUrl,
      status: data.status
    };
  }

  function loadAnnouncements(cb){
    var client = getSupabaseClient();
    if(!client){
      var err = noSupabaseError();
      if(cb) cb([], err);
      return Promise.reject(err);
    }
    return client.from('announcements')
      .select('*')
      .order('announcement_date', { ascending: false })
      .then(function(res){
        if(res.error) throw res.error;
        var announcements = (res.data || []).map(normalizeAnnouncement);
        if(cb) cb(announcements, null);
        return announcements;
      })
      .catch(function(err){
        console.error(err);
        if(cb) cb([], err);
        throw err;
      });
  }

  function saveAnnouncement(data, id){
    var client = getSupabaseClient();
    if(!client){ return Promise.reject(noSupabaseError()); }

    var payload = denormalizeAnnouncement(data);
    payload.updated_at = new Date().toISOString();
    if(id){
      return client.from('announcements')
        .update(payload)
        .eq('id', id)
        .select()
        .then(function(res){
          if(res.error) throw res.error;
          return loadAnnouncements();
        });
    }

    payload.id = data.id || 'AN' + String(Date.now()).slice(-6);
    payload.created_at = new Date().toISOString();
    return client.from('announcements')
      .insert(payload)
      .select()
      .then(function(res){
        if(res.error) throw res.error;
        return loadAnnouncements();
      });
  }

  function deleteAnnouncement(id){
    var client = getSupabaseClient();
    if(!client){ return Promise.reject(noSupabaseError()); }

    return client.from('announcements')
      .delete()
      .eq('id', id)
      .then(function(res){
        if(res.error) throw res.error;
        return loadAnnouncements();
      });
  }

  function loadSiteContent(key, cb){
    var client = getSupabaseClient();
    if(!client){
      var err = noSupabaseError();
      if(cb) cb(null, err);
      return Promise.reject(err);
    }
    return client.from('site_content')
      .select('*')
      .eq('key', key)
      .maybeSingle()
      .then(function(res){
        if(res.error) throw res.error;
        var value = res.data ? res.data.value : null;
        if(cb) cb(value, null);
        return value;
      })
      .catch(function(err){
        console.error(err);
        if(cb) cb(null, err);
        throw err;
      });
  }

  function saveSiteContent(key, value){
    var client = getSupabaseClient();
    if(!client){ return Promise.reject(noSupabaseError()); }

    return client.from('site_content')
      .upsert({ key: key, value: value, updated_at: new Date().toISOString() })
      .then(function(res){
        if(res.error) throw res.error;
        return value;
      });
  }

  function initials(name){
    return (name || '?').split(' ').filter(Boolean).slice(0,2).map(function(w){return w[0];}).join('').toUpperCase();
  }

  function initChrome(){
    var toggleBtn = document.getElementById('sidebarToggle');
    var sidebar = document.getElementById('sidebar');
    var scrim = document.getElementById('scrimMobile');
    if(toggleBtn && sidebar && scrim){
      toggleBtn.addEventListener('click', function(){ sidebar.classList.add('open'); scrim.classList.add('show'); });
      scrim.addEventListener('click', function(){ sidebar.classList.remove('open'); scrim.classList.remove('show'); });
    }
    var logoutBtn = document.getElementById('logoutBtn');
    if(logoutBtn){
      logoutBtn.addEventListener('click', function(){
        signOut().then(function(){ window.location.href = 'Login.html'; });
      });
    }
    var u = currentUser();
    var nameEl = document.getElementById('sbUserName');
    var avEl = document.getElementById('sbAvatar');
    if(nameEl) nameEl.textContent = u.name;
    if(avEl) avEl.textContent = initials(u.name);
  }

  function toast(msg, type){
    var wrap = document.getElementById('toastWrap');
    if(!wrap) return;
    var el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    var icon = type === 'danger'
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v5M12 16h.01"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
    el.innerHTML = icon;
    var msgSpan = document.createElement('span');
    msgSpan.textContent = msg;
    el.appendChild(msgSpan);
    wrap.appendChild(el);
    requestAnimationFrame(function(){ el.classList.add('show'); });
    setTimeout(function(){
      el.classList.remove('show');
      setTimeout(function(){ el.remove(); }, 400);
    }, 3800);
  }

  function confirmAction(opts, onConfirm){
    var scrim = document.getElementById('confirmScrim');
    var modal = document.getElementById('confirmModal');
    if(!scrim || !modal) return;
    document.getElementById('confirmTitle').textContent = opts.title || 'Are you sure?';
    document.getElementById('confirmText').textContent = opts.text || 'This action cannot be undone.';
    var okBtn = document.getElementById('confirmOkBtn');
    okBtn.textContent = opts.okLabel || 'Delete';
    scrim.classList.add('show');
    modal.classList.add('show');
    function close(){ scrim.classList.remove('show'); modal.classList.remove('show'); cleanup(); }
    function handleOk(){ close(); onConfirm(); }
    function cleanup(){
      okBtn.removeEventListener('click', handleOk);
      scrim.removeEventListener('click', close);
    }
    okBtn.addEventListener('click', handleOk);
    scrim.addEventListener('click', close);
    document.getElementById('confirmCancelBtn').onclick = close;
  }

  return {
    currentUser:currentUser,
    loadStaff:loadStaff, saveStaff:saveStaff, deleteStaff:deleteStaff,
    loadResults:loadResults, saveResult:saveResult, deleteResult:deleteResult,
    loadAnnouncements:loadAnnouncements, saveAnnouncement:saveAnnouncement, deleteAnnouncement:deleteAnnouncement,
    loadSiteContent:loadSiteContent, saveSiteContent:saveSiteContent,
    initials:initials, initChrome:initChrome, toast:toast, confirmAction:confirmAction,
    initAuth:initAuth, isAuthenticated:isAuthenticated, isAdmin:isAdmin,
    requireAuth:requireAuth, requireAdmin:requireAdmin,
    signIn:signIn, signOut:signOut, resetPassword:resetPassword,
    escapeHtml:escapeHtml
  };
})();
