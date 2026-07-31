/* ============ ADMIN PORTAL — SHARED JS ============ */

var ZH = (function(){

  var KEYS = { auth:'zh_admin_auth', user:'zh_admin_user', remember:'zh_admin_remember', staff:'zh_staff', results:'zh_results', settings:'zh_settings' };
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
      if(!isFirebaseConfigured()){
        if(email === 'admin@mindbuildersschool.edu.ng' && password === 'admin123'){
          var demoUser = persistUser({displayName:'Admin User', email:email}, remember);
          resolve(demoUser);
          return;
        }
        reject(new Error('Firebase is not configured yet. Use the demo credentials admin@mindbuildersschool.edu.ng / admin123 for now.'));
        return;
      }
      if(!initializeFirebase()){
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

  function seed(){
    if(!localStorage.getItem(KEYS.staff)){
      var staff = [
        {id:'S001', name:'Mrs. Funke Adeyemi', position:'Mathematics Teacher', department:'Mathematics', qualification:'B.Sc Mathematics, PGDE', bio:'Coordinates the JSS mathematics curriculum and WAEC prep classes.', email:'f.adeyemi@zenithheritagecollege.edu.ng', phone:'+234 803 111 2222', photo:''},
        {id:'S002', name:'Mr. Emeka Obi', position:'English Language Teacher', department:'English', qualification:'B.A English, M.Ed', bio:'Leads the debate club and senior WAEC English preparation.', email:'e.obi@zenithheritagecollege.edu.ng', phone:'+234 803 222 3333', photo:''},
        {id:'S003', name:'Dr. Amaka Ibe', position:'Biology Teacher', department:'Sciences', qualification:'Ph.D Biological Sciences', bio:'Runs the science laboratory and the JETS club.', email:'a.ibe@zenithheritagecollege.edu.ng', phone:'+234 803 333 4444', photo:''},
        {id:'S004', name:'Mr. Segun Alabi', position:'Physics Teacher', department:'Sciences', qualification:'B.Sc Physics, PGDE', bio:'Coordinates the senior science track and robotics club.', email:'s.alabi@zenithheritagecollege.edu.ng', phone:'+234 803 444 5555', photo:''},
        {id:'S005', name:'Mrs. Blessing Okoro', position:'Economics Teacher', department:'Commercial', qualification:'B.Sc Economics', bio:'Heads the commercial studies department.', email:'b.okoro@zenithheritagecollege.edu.ng', phone:'+234 803 555 6666', photo:''},
        {id:'S006', name:'Mr. David Ojo', position:'ICT Teacher', department:'ICT', qualification:'B.Sc Computer Science', bio:'Manages the ICT centre and digital literacy curriculum.', email:'d.ojo@zenithheritagecollege.edu.ng', phone:'+234 803 666 7777', photo:''}
      ];
      localStorage.setItem(KEYS.staff, JSON.stringify(staff));
    }
    if(!localStorage.getItem(KEYS.results)){
      var results = [
        {id:'R001', studentName:'Kelechi Anyanwu', admissionNo:'ZH240012', className:'SS3', session:'2025/2026', term:'First Term', subjects:[{subject:'Mathematics',ca:38,exam:55},{subject:'English Language',ca:35,exam:58},{subject:'Biology',ca:33,exam:60}], teacherRemark:'An outstanding, consistent student.', principalRemark:'Keep up the excellent work.', status:'published', dateCreated:'2026-01-14'},
        {id:'R002', studentName:'Chiamaka Umeh', admissionNo:'ZH240045', className:'SS2', session:'2025/2026', term:'First Term', subjects:[{subject:'Literature',ca:36,exam:52},{subject:'Government',ca:30,exam:48},{subject:'English Language',ca:34,exam:55}], teacherRemark:'Good progress this term.', principalRemark:'Encourage more class participation.', status:'draft', dateCreated:'2026-01-20'}
      ];
      localStorage.setItem(KEYS.results, JSON.stringify(results));
    }
    if(!localStorage.getItem(KEYS.settings)){
      localStorage.setItem(KEYS.settings, JSON.stringify({meetingEmail:'admissions@zenithheritagecollege.edu.ng', meetingButtonText:'Schedule a Meeting', autoResponse:false}));
    }
  }

  function requireAuth(){
    if(!isAuthenticated()){
      window.location.href = 'login.html';
    }
  }

  function currentUser(){
    try{ return JSON.parse(sessionStorage.getItem(KEYS.user)) || {name:'Admin User', email:'admin@zenithheritagecollege.edu.ng'}; }
    catch(e){ return {name:'Admin User', email:'admin@zenithheritagecollege.edu.ng'}; }
  }

  function get(key){ try{ return JSON.parse(localStorage.getItem(KEYS[key])) || []; }catch(e){ return []; } }
  function set(key, val){ localStorage.setItem(KEYS[key], JSON.stringify(val)); }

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

  function loadStaff(cb){
    var client = getSupabaseClient();
    if(!client){
      var local = get('staff');
      if(cb) cb(local);
      return Promise.resolve(local);
    }

    return client.from('staff')
      .select('*')
      .order('created_at', { ascending: true })
      .then(function(res){
        if(res.error) throw res.error;
        var staff = (res.data || []).map(normalizeStaff);
        set('staff', staff);
        if(cb) cb(staff);
        return staff;
      })
      .catch(function(err){
        console.error(err);
        var fallback = get('staff');
        if(cb) cb(fallback);
        return fallback;
      });
  }

  function saveStaff(data, id){
    var client = getSupabaseClient();
    if(!client){
      var list = get('staff');
      if(id){
        list = list.map(function(s){ return s.id === id ? Object.assign({}, s, data) : s; });
      } else {
        data.id = data.id || 'S' + String(Date.now()).slice(-6);
        list.push(data);
      }
      set('staff', list);
      return Promise.resolve(list);
    }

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
    if(!client){
      var list = get('staff').filter(function(s){ return s.id !== id; });
      set('staff', list);
      return Promise.resolve(list);
    }

    return client.from('staff')
      .delete()
      .eq('id', id)
      .then(function(res){
        if(res.error) throw res.error;
        return loadStaff();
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
        signOut().then(function(){ window.location.href = 'login.html'; });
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
    el.innerHTML = icon + '<span>' + msg + '</span>';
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

  return { seed:seed, requireAuth:requireAuth, currentUser:currentUser, get:get, set:set, loadStaff:loadStaff, saveStaff:saveStaff, deleteStaff:deleteStaff, initials:initials, initChrome:initChrome, toast:toast, confirmAction:confirmAction, KEYS:KEYS, initAuth:initAuth, isAuthenticated:isAuthenticated, signIn:signIn, signOut:signOut };
})();
