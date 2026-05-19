import './portal.css'
import logo from "../../assets/logo.png"
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  initializeApp 
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// Firebase config
const firebaseConfig = {
    apiKey: import.meta.env.VITE_FB_APIKEY ,
    authDomain: import.meta.env.VITE_FB_AUTHDOMAIN,
    projectId: import.meta.env.VITE_FB_PROJECTID,
    storageBucket: import.meta.env.VITE_FB_STORAGEBUCKET,
    messagingSenderId: import.meta.env.VITE_MESSAGINGSENDERID,
    appId: import.meta.env.VITE_APPID
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const gProvider = new GoogleAuthProvider();

const SECTIONS = [
  { id: 'personal', label: 'Personal Information' },
  { id: 'education', label: 'Education & School' },
  { id: 'family', label: 'Family Background' },
  { id: 'track', label: 'Track Selection' },
  { id: 'essay', label: 'Program Essays' },
  { id: 'problems', label: 'Physics Problems' },
  { id: 'review', label: 'Review & Submit' }
];

const Portal = () => {
  // State variables
  const [portalIsOpen, setPortalIsOpen] = useState(true);
  const [portalDeadline, setPortalDeadline] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [completedSections, setCompletedSections] = useState([]);
  const [appStatus, setAppStatus] = useState('draft');
  const [activeTab, setActiveTab] = useState('login');
  
  // Form states
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginMsg, setLoginMsg] = useState({ text: '', type: '' });
  
  const [regFirst, setRegFirst] = useState('');
  const [regLast, setRegLast] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [regMsg, setRegMsg] = useState({ text: '', type: '' });
  
  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState(1);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMsg, setForgotMsg] = useState({ text: '', type: '' });
  
  const miniCdTimerRef = useRef(null);
  
  const setMsg = (setter, text, type) => setter({ text, type });
  
  // Countdown display helper
  const getDeadlineDisplay = () => {
    if (!portalDeadline) return { date: 'To be announced', time: 'Check back soon', showCountdown: false };
    const now = new Date();
    const expired = portalDeadline <= now;
    return {
      date: portalDeadline.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
      time: expired ? 'Deadline has passed' : portalDeadline.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + ' (EGY)',
      showCountdown: !expired,
      expired
    };
  };
  
  // Countdown timer effect
  useEffect(() => {
    if (!portalDeadline || portalDeadline <= new Date()) return;
    if (miniCdTimerRef.current) clearInterval(miniCdTimerRef.current);
    miniCdTimerRef.current = setInterval(() => {
      setPortalDeadline(prev => new Date(prev));
    }, 1000);
    return () => clearInterval(miniCdTimerRef.current);
  }, [portalDeadline]);
  
  // Portal settings listener
  useEffect(() => {
    const unsubscribe = onSnapshot(doc(db, 'settings', 'portal'), snap => {
      const d = snap.exists() ? snap.data() : {};
      const now = new Date();
      let isOpen = d.isOpen !== false;
      let deadline = d.deadline ? (d.deadline.toDate ? d.deadline.toDate() : new Date(d.deadline)) : null;
      if (deadline && deadline <= now) isOpen = false;
      setPortalIsOpen(isOpen);
      setPortalDeadline(deadline);
    }, err => {
      console.warn('Portal settings:', err.message);
      setPortalIsOpen(true);
      setPortalDeadline(null);
    });
    return () => unsubscribe();
  }, []);
  
  // Auth state listener

  
  // Load application data
  async function loadApp(uid) {
    try {
      const s = await getDoc(doc(db, 'applications', uid));
      if (s.exists()) {
        const d = s.data();
        setCompletedSections(d.completedSections || []);
        setAppStatus(d.status || 'draft');
      } else {
        setCompletedSections([]);
        setAppStatus('draft');
      }
    } catch (e) {
      console.warn('Load error:', e.message);
    }
  }
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setLoading(false);
      setUser(firebaseUser);
      if (firebaseUser) {
        await loadApp(firebaseUser.uid);
      }
    });
    return () => unsubscribe();
  }, []);
  
  // Progress calculations
  const progress = {
    percent: Math.round((completedSections.length / SECTIONS.length) * 100),
    count: `${completedSections.length} of ${SECTIONS.length} sections`
  };
  
  const sectionsWithState = SECTIONS.map((s, i) => {
    const done = completedSections.includes(s.id);
    const next = !done && (i === 0 || completedSections.includes(SECTIONS[i-1]?.id));
    return { ...s, done, next, index: i+1 };
  });
  
  const statusInfo = appStatus === 'submitted' 
    ? { text: 'Submitted', className: 'submitted' }
    : completedSections.length > 0 
      ? { text: 'In progress', className: 'in-progress' }
      : { text: 'Not started', className: 'not-started' };
  
  const appButtonText = completedSections.length > 0 ? 'Continue Application' : 'Start Application';
  const isPortalClosed = !portalIsOpen || (portalDeadline && portalDeadline <= new Date());
  
  // Login handler
  async function handleLogin() {
    setMsg(setLoginMsg, '', '');
    if (!loginEmail || !loginPassword) {
      setMsg(setLoginMsg, 'Please enter your email and password.', 'error');
      return;
    }
    try {
      await signInWithEmailAndPassword(auth, loginEmail, loginPassword);
    } catch (e) {
      const messages = {
        'auth/user-not-found': 'No account found.',
        'auth/wrong-password': 'Incorrect password.',
        'auth/invalid-email': 'Enter a valid email.',
        'auth/too-many-requests': 'Too many attempts.',
        'auth/invalid-credential': 'Incorrect email or password.'
      };
      setMsg(setLoginMsg, messages[e.code] || 'Sign-in failed.', 'error');
    }
  }
  
  // Register handler
  async function handleRegister() {
    setMsg(setRegMsg, '', '');
    if (!regFirst || !regLast || !regEmail || !regPassword) {
      setMsg(setRegMsg, 'Please complete all fields.', 'error');
      return;
    }
    if (regPassword !== regConfirm) {
      setMsg(setRegMsg, 'Passwords do not match.', 'error');
      return;
    }
    if (regPassword.length < 8) {
      setMsg(setRegMsg, 'Password must be at least 8 characters.', 'error');
      return;
    }
    try {
      const cred = await createUserWithEmailAndPassword(auth, regEmail, regPassword);
      await updateProfile(cred.user, { displayName: `${regFirst} ${regLast}` });
      await setDoc(doc(db, 'applicants', cred.user.uid), {
        firstName: regFirst,
        lastName: regLast,
        email: regEmail,
        registeredAt: serverTimestamp(),
        status: 'registered'
      });
    } catch (e) {
      const messages = {
        'auth/email-already-in-use': 'An account with this email already exists.',
        'auth/invalid-email': 'Enter a valid email.',
        'auth/weak-password': 'Password is too weak.',
        'auth/network-request-failed': 'Network error.'
      };
      setMsg(setRegMsg, messages[e.code] || e.message, 'error');
    }
  }
  
  // Google sign-in
  async function handleGoogle() {
    setMsg(setLoginMsg, '', '');
    try {
      const c = await signInWithPopup(auth, gProvider);
      await setDoc(doc(db, 'applicants', c.user.uid), {
        firstName: c.user.displayName?.split(' ')[0] || '',
        lastName: c.user.displayName?.split(' ').slice(1).join(' ') || '',
        email: c.user.email,
        registeredAt: serverTimestamp(),
        status: 'registered'
      }, { merge: true });
    } catch (e) {
      if (e.code === 'auth/popup-blocked') {
        setMsg(setLoginMsg, 'Popup blocked. Allow popups and try again.', 'error');
      } else if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) {
        setMsg(setLoginMsg, `Google sign-in failed: ${e.message}`, 'error');
      }
    }
  }
  
  // Forgot password flow
  function openForgot() {
    setForgotEmail(loginEmail || '');
    setForgotStep(1);
    setForgotMsg({ text: '', type: '' });
    setForgotOpen(true);
  }
  
  function closeForgot() {
    setForgotOpen(false);
  }
  
  function backToForgotStep1() {
    setForgotStep(1);
    setForgotMsg({ text: '', type: '' });
  }
  
  async function sendForgot() {
    setForgotMsg({ text: '', type: '' });
    if (!forgotEmail) {
      setForgotMsg({ text: 'Enter your email.', type: 'error' });
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(forgotEmail)) {
      setForgotMsg({ text: 'Enter a valid email.', type: 'error' });
      return;
    }
    try {
      await sendPasswordResetEmail(auth, forgotEmail);
      setForgotStep(2);
    } catch (e) {
      const messages = {
        'auth/user-not-found': 'No account found.',
        'auth/invalid-email': 'Enter a valid email.',
        'auth/too-many-requests': 'Too many attempts.',
        'auth/network-request-failed': 'Network error.'
      };
      setForgotMsg({ text: messages[e.code] || 'Could not send reset email.', type: 'error' });
    }
  }
  
  // Sign out
  async function handleSignOut() {
    await signOut(auth);
  }
  
  function switchTab(tab) {
    setActiveTab(tab);
    setLoginMsg({ text: '', type: '' });
    setRegMsg({ text: '', type: '' });
  }
  
  // Derived user info
  const userDisplayName = user?.displayName || (user?.email ? user.email.split('@')[0] : 'Guest');
  const userFirstName = userDisplayName.split(' ')[0];
  const userAvatarLetter = userDisplayName[0]?.toUpperCase() || 'A';
  
  if (loading) {
    return (
      <div className="portal-wrap">
        <div id="loadScreen" style={{ display: 'flex' }}>
          <div className="ls-logo">
            <img src={logo} alt="COMPASS" />
          </div>
          <div className="ls-bar"></div>
        </div>
      </div>
    );
  }
  
  return (
    <div className="portal-wrap">
      {/* Hidden load screen */}
      <div id="loadScreen" style={{ display: 'none' }}>
        <div className="ls-logo">
          <img src={logo} alt="COMPASS" />
        </div>
        <div className="ls-bar"></div>
      </div>
      
      {/* NAV */}
      <nav id="siteNav">
        <a href="index.html" className="nav-brand">
          <div className="nav-logobox">
            <img src={logo} alt="COMPASS Logo" />
          </div>
        </a>
        <a href="index.html" className="nav-back">
          <svg viewBox="0 0 24 24">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          Back to main site
        </a>
      </nav>
      
      {/* AUTH SCREEN - shown for unauthenticated users */}
      {!user && (
        <div id="authScreen" style={{ display: 'flex' }}>
          <div className="auth-split">
            <div className="auth-panel-left">
              <div className="apl-top">
                <div className="apl-eyebrow">COMPASS PHYSICS PRIZE</div>
                <h1 className="apl-title">
                  Physics<br /><em>beyond</em><br />the classroom.
                </h1>
                <p className="apl-sub">
                  An international competition for students who see physics as more than a subject, and want to prove it.
                </p>
                <div className="apl-bullets">
                  <div className="apl-bullet">
                    <div className="apl-bullet-icon">
                      <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" fill="none"/><path d="M8 8h8M8 12h8M8 16h4" stroke="currentColor" strokeWidth="1.5"/></svg>
                    </div>
                    <div className="apl-bullet-text">
                      <strong>7‑section application</strong>
                      Complete at your own pace. Progress saves automatically.
                    </div>
                  </div>
                  <div className="apl-bullet">
                    <div className="apl-bullet-icon">
                      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke="currentColor" fill="none"/><path d="M12 8v4l3 3" stroke="currentColor" strokeWidth="1.5"/></svg>
                    </div>
                    <div className="apl-bullet-text">
                      <strong>Self‑paced timeline</strong>
                      Your work is saved as you go.
                    </div>
                  </div>
                  <div className="apl-bullet">
                    <div className="apl-bullet-icon">
                      <svg viewBox="0 0 24 24"><path d="M12 2L15 8.5L22 9.5L17 14L18.5 21L12 17.5L5.5 21L7 14L2 9.5L9 8.5L12 2Z" stroke="currentColor" fill="none" strokeWidth="1.5"/></svg>
                    </div>
                    <div className="apl-bullet-text">
                      <strong>Official certificate</strong>
                      Accredited by STEM Egypt for all participants.
                    </div>
                  </div>
                </div>
              </div>
              <div className="apl-bottom">
                <span>📋 100+ participants from 12 countries</span>
              </div>
            </div>
            <div className="auth-panel-right">
              <div className="auth-form-wrap">
                <div className="auth-tabs">
                  <button
                    className={activeTab === "login" ? "auth-tab active" : "auth-tab"}
                    onClick={() => switchTab("login")}
                  >
                    Sign in
                  </button>
                  <button
                    className={activeTab === "register" ? "auth-tab active" : "auth-tab"}
                    onClick={() => switchTab("register")}
                  >
                    Create account
                  </button>
                </div>
                
                {activeTab === "login" && (
                  <div id="loginForm">
                    <div className="auth-form-title">Welcome back.</div>
                    <div className="field">
                      <label>EMAIL</label>
                      <input
                        type="email"
                        placeholder="your@email.com"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label>PASSWORD</label>
                      <input
                        type="password"
                        placeholder="*********"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                      />
                    </div>
                    <button className="forgot-link" onClick={openForgot}>
                      Forgot password?
                    </button>
                    {loginMsg.text && <div className={`msg ${loginMsg.type}`}>{loginMsg.text}</div>}
                    <button className="btn-auth" onClick={handleLogin}>
                      Sign in
                    </button>
                    <div className="or-divider">or</div>
                    <button className="btn-google" onClick={handleGoogle}>
                      <svg viewBox="0 0 24 24" width="18" height="18">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                      </svg>
                      Continue with Google
                    </button>
                  </div>
                )}
                
                {activeTab === "register" && (
                  <div id="registerForm">
                    <div className="auth-form-title">Create account.</div>
                    <div className="field-row">
                      <div className="field">
                        <label>FIRST NAME</label>
                        <input
                          type="text"
                          placeholder="Ahmed"
                          value={regFirst}
                          onChange={(e) => setRegFirst(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label>LAST NAME</label>
                        <input
                          type="text"
                          placeholder="Mohamed"
                          value={regLast}
                          onChange={(e) => setRegLast(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="field">
                      <label>EMAIL</label>
                      <input
                        type="email"
                        placeholder="your@email.com"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label>PASSWORD</label>
                      <input
                        type="password"
                        placeholder="Create a strong password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label>CONFIRM PASSWORD</label>
                      <input
                        type="password"
                        placeholder="Confirm your password"
                        value={regConfirm}
                        onChange={(e) => setRegConfirm(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleRegister()}
                      />
                    </div>
                    {regMsg.text && <div className={`msg ${regMsg.type}`}>{regMsg.text}</div>}
                    <button className="btn-auth" onClick={handleRegister}>
                      Create account
                    </button>
                    <div className="or-divider">or</div>
                    <button className="btn-google" onClick={handleGoogle}>
                      <svg viewBox="0 0 24 24" width="18" height="18">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                      </svg>
                      Continue with Google
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* FORGOT PASSWORD MODAL */}
      {forgotOpen && (
        <div
          id="forgotOverlay"
          style={{
            display: 'flex',
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
          onClick={(e) => e.target === e.currentTarget && closeForgot()}
        >
          <div className="forgot-box">
            <button className="forgot-close" onClick={closeForgot}>
              <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
            {forgotStep === 1 && (
              <>
                <div className="forgot-hed">Reset password</div>
                <div className="forgot-sub">We'll send a reset link to your email address.</div>
                <input
                  type="email"
                  className="forgot-input"
                  placeholder="your@email.com"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                />
                {forgotMsg.text && <div className={`msg ${forgotMsg.type}`}>{forgotMsg.text}</div>}
                <button className="btn-forgot-send" onClick={sendForgot}>
                  Send reset link
                </button>
                <button className="btn-forgot-cancel" onClick={closeForgot}>
                  Cancel
                </button>
              </>
            )}
            {forgotStep === 2 && (
              <>
                <div className="forgot-success-icon">
                  <svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12" stroke="currentColor" fill="none"/></svg>
                </div>
                <div className="forgot-hed" style={{ textAlign: 'center' }}>Check your inbox</div>
                <div className="forgot-sub" style={{ textAlign: 'center' }}>
                  We sent a reset link to <strong>{forgotEmail}</strong>.
                </div>
                <button className="btn-forgot-cancel" onClick={backToForgotStep1}>
                  Try different email
                </button>
                <button className="btn-forgot-cancel" onClick={closeForgot}>
                  Back to sign in
                </button>
              </>
            )}
          </div>
        </div>
      )}
      
      {/* DASHBOARD - shown for authenticated users */}
      {user && (
        <div id="dashScreen" style={{ display: 'block' }}>
          <div className="dash-header">
            <div>
              <div className="dash-meta">COMPASS 2026 — Application Portal</div>
              <div className="dash-name">
                Welcome back, <em>{userFirstName}</em>
              </div>
              <div className="dash-sub">
                Physics Club · STEM High School
              </div>
            </div>
            <div className="dash-user-row">
              <div className="user-pill">
                <div className="user-avatar">{userAvatarLetter}</div>
                <div>
                  <div className="user-info-name">{userDisplayName}</div>
                  <div className="user-info-email">{user?.email}</div>
                </div>
              </div>
              <button className="btn-signout" onClick={handleSignOut}>
                Sign out
              </button>
            </div>
          </div>
          
          {/* Closed portal warning */}
          {isPortalClosed && (
            <div style={{ 
              background: 'var(--amber-lo)', 
              borderLeft: `4px solid var(--amber)`, 
              padding: '1rem 1.5rem',
              marginBottom: '1.5rem',
              borderRadius: '8px'
            }}>
              <strong style={{ color: 'var(--amber)' }}>⚠️ Applications are currently closed</strong>
              <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.85rem', color: 'var(--t2)' }}>
                {portalDeadline && portalDeadline > new Date() 
                  ? `The submission deadline is ${portalDeadline.toLocaleDateString()}. You can still view your application, but no changes can be saved.`
                  : 'The application period has ended. You can review your submitted application, but further edits are disabled.'}
              </p>
            </div>
          )}
          
          <div className="status-strip">
            <div>
              <div className="status-label">Application status</div>
              <div className={`status-val ${statusInfo.className}`}>
                {statusInfo.text}
              </div>
            </div>
            <span className={`status-badge ${statusInfo.className}`}>
              {statusInfo.text === 'Submitted' ? 'Submitted' : (completedSections.length ? 'Draft' : 'Not started')}
            </span>
          </div>
          
          <div className="dash-grid">
            <div className="card">
              <div className="card-hed">
                Application progress <span>{progress.percent}%</span>
              </div>
              <div className="prog-bar-wrap">
                <div className="prog-numbers">
                  <span>{progress.count}</span>
                  <span>{progress.percent}%</span>
                </div>
                <div className="prog-track">
                  <div className="prog-fill" style={{ width: `${progress.percent}%` }} />
                </div>
              </div>
              <div className="sec-list">
                {sectionsWithState.map((section) => (
                  <div key={section.id} className="sec-item">
                    <div className={`sec-idx ${section.done ? 'done' : section.next ? 'active' : 'pending'}`}>
                      {section.done ? '✓' : section.index}
                    </div>
                    <div className="sec-title">{section.label}</div>
                    <div className={`sec-state ${section.done ? 'done' : section.next ? 'active' : ''}`}>
                      {section.done ? 'Done' : section.next ? 'Next' : '—'}
                    </div>
                  </div>
                ))}
              </div>
              <button 
                className="btn-cta"
                disabled={isPortalClosed}
                style={isPortalClosed ? { opacity: 0.6, cursor: 'not-allowed', pointerEvents: 'none' } : {}}
              >
                {isPortalClosed ? 'Applications Closed' : appButtonText}
                {!isPortalClosed && (
                  <svg viewBox="0 0 24 24">
                    <path d="M5 12h14M12 5l7 7-7 7" stroke="currentColor" fill="none"/>
                  </svg>
                )}
              </button>
            </div>
            
            {/* Deadline card - optional */}
            {portalDeadline && !isPortalClosed && (
              <div className="deadline-card">
                <div className="dl-eyebrow">Submission deadline</div>
                <div className="dl-date">{getDeadlineDisplay().date}</div>
                <div className="dl-time">{getDeadlineDisplay().time}</div>
                {getDeadlineDisplay().showCountdown && (
                  <div className="dl-countdown">
                    <div className="dl-unit"><span className="dl-num" id="mcdDays">--</span><span className="dl-label">DAYS</span></div>
                    <div className="dl-unit"><span className="dl-num" id="mcdHours">--</span><span className="dl-label">HOURS</span></div>
                    <div className="dl-unit"><span className="dl-num" id="mcdMins">--</span><span className="dl-label">MINS</span></div>
                    <div className="dl-unit"><span className="dl-num" id="mcdSecs">--</span><span className="dl-label">SECS</span></div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Portal;