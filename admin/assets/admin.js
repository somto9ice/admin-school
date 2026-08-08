/* ============ ADMIN PORTAL — SHARED JS ============ */

var ZH = (function(){

  var KEYS = { auth:'zh_admin_auth', user:'zh_admin_user', remember:'zh_admin_remember' };
  var FIREBASE_CONFIG = Object.assign({
    apiKey: '',
    authDomain: '',
    projectId: '',
    appId: ''
  }, window.ZH_FIREBASE_CONFIG || {});
  var firebaseApp = null;
  var firebaseAuth = null;
  var supabaseClient = null;

  function isFirebaseConfigured(){
    return !!(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.authDomain && FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.appId);
  }

  function initializeFirebase(){
    if(!window.firebase || !window.firebase.apps){ return false; }
    if(!firebaseApp){
      try{
        if(window.firebase.apps.length){
          firebaseApp = window.firebase.apps[0];
        }else{
          firebaseApp = window.firebase.initializeApp(FIREBASE_CONFIG);
        }
      }catch(e){
        firebaseApp = window.firebase.apps[0] || null;
      }
    }
    if(!firebaseAuth && firebaseApp){
      firebaseAuth = window.firebase.auth();
    }
    return !!firebaseAuth;
  }

  function persistUser(user, remember){
    var profile = {
      name: user && user.displayName ? user.displayName : 'Admin User',
      email: user && user.email ? user.email : ''
    };
    if(user){
      if(remember){
        localStorage.setItem(KEYS.remember, 'true');
      } else {
        localStorage.removeItem(KEYS.remember);
      }
      sessionStorage.setItem(KEYS.auth, 'true');
      sessionStorage.setItem(KEYS.user, JSON.stringify(profile));
    } else {
      localStorage.removeItem(KEYS.remember);
      sessionStorage.removeItem(KEYS.auth);
      sessionStorage.removeItem(KEYS.user);
    }
    return profile;
  }

  function initAuth(){
    var authReady = Promise.resolve();
    if(isFirebaseConfigured() && window.firebase){
      authReady = new Promise(function(resolve){
        if(!initializeFirebase()){
          resolve(false);
          return;
        }
        firebaseAuth.onAuthStateChanged(function(user){
          if(user){
            var remember = localStorage.getItem(KEYS.remember) === 'true';
            persistUser(user, remember);
          }else{
            sessionStorage.removeItem(KEYS.auth);
            sessionStorage.removeItem(KEYS.user);
          }
          resolve(!!user);
        });
      });
    }
    return authReady;
  }

  function isAuthenticated(){
    if(!firebaseAuth){ return sessionStorage.getItem(KEYS.auth) === 'true'; }
    return !!firebaseAuth.currentUser;
  }

  function signIn(email, password, remember){
    return new Promise(function(resolve, reject){
      if(!isFirebaseConfigured() || !initializeFirebase()){
        reject(new Error('Firebase Auth is unavailable. Please check the web config.'));
        return;
      }
      firebaseAuth.signInWithEmailAndPassword(email, password)
        .then(function(result){ resolve(persistUser(result.user, remember)); })
        .catch(function(err){ reject(err); });
    });
  }

  function signOut(){
    return new Promise(function(resolve){
      if(firebaseAuth){
        firebaseAuth.signOut().catch(function(){}).finally(function(){
          persistUser(null, false);
          resolve();
        });
        return;
      }
      persistUser(null, false);
      resolve();
    });
  }

  function requireAuth(){
    return initAuth().then(function(){
      if(!isAuthenticated()){
        window.location.href = 'Login.html';
        return false;
      }
      return true;
    });
  }

  function currentUser(){
    try{ return JSON.parse(sessionStorage.getItem(KEYS.user)) || {name:'Admin User', email:'admin@somtonicedigitalcollege.edu.ng'}; }
    catch(e){ return {name:'Admin User', email:'admin@somtonicedigitalcollege.edu.ng'}; }
  }

  function escapeHtml(str){
    var map = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
    return String(str == null ? '' : str).replace(/[&<>"']/g, function(c){ return map[c]; });
  }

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
    requireAuth:requireAuth, currentUser:currentUser,
    loadStaff:loadStaff, saveStaff:saveStaff, deleteStaff:deleteStaff,
    loadResults:loadResults, saveResult:saveResult, deleteResult:deleteResult,
    loadSiteContent:loadSiteContent, saveSiteContent:saveSiteContent,
    initials:initials, initChrome:initChrome, toast:toast, confirmAction:confirmAction,
    KEYS:KEYS, initAuth:initAuth, isAuthenticated:isAuthenticated, signIn:signIn, signOut:signOut,
    escapeHtml:escapeHtml
  };
})();
