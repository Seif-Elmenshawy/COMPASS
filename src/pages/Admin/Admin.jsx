import { Link } from 'react-router-dom';
import React, { useState, useEffect, useRef } from 'react';
import './Admin.css'
import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  setDoc,
  serverTimestamp,
  query,
  orderBy,
  writeBatch,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import emailjs from '@emailjs/browser';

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

// EmailJS config
const EMAILJS_PUBLIC_KEY = 'wRQ3dH4Dlkh4GPO5p';
const EMAILJS_SERVICE_ID = 'service_r6k0ei9';
const EMAILJS_TEMPLATE_ID = 'template_bcn6g7o';

emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });

// Constants
const TRACK_NAMES = {
  classical: 'Classical Physics',
  mathphys: 'Mathematical Physics',
  experimental: 'Experimental Design',
  computational: 'Computational Science',
  astrophysics: 'Astrophysics & Cosmology',
  applied: 'Applied Engineering'
};

const STATUS_CLASS = {
  submitted: 'sp-submitted',
  accepted: 'sp-accepted',
  waitlisted: 'sp-waitlisted',
  rejected: 'sp-rejected',
  draft: 'sp-draft'
};

const STATUS_LABEL = {
  submitted: 'Pending Review',
  accepted: 'Accepted',
  waitlisted: 'Waitlisted',
  rejected: 'Rejected',
  draft: 'Draft'
};

const EMAIL_TEMPLATES = {
  confirm: {
    subject: 'Your COMPASS 2026 Application Was Received',
    body: `Dear {{name}},\n\nThank you for applying to COMPASS 2026.\n\nWe have received your application and our review committee will evaluate it carefully.\n\nThe application deadline is {{deadline}}.\n\nBest regards,\nThe COMPASS Team`
  },
  deadline: {
    subject: 'COMPASS 2026 - Application Deadline Reminder',
    body: `Dear {{name}},\n\nThis is a reminder that the COMPASS 2026 application deadline is {{deadline}}.\n\nBest regards,\nThe COMPASS Team`
  },
  accepted: {
    subject: 'Congratulations! You Have Been Accepted to COMPASS 2026! 🎉',
    body: `Dear {{name}},\n\nCongratulations! We are thrilled to inform you that you have been selected to participate in COMPASS 2026.\n\nBest regards,\nThe COMPASS Team`
  },
  waitlisted: {
    subject: 'COMPASS 2026 - Waitlist Notification',
    body: `Dear {{name}},\n\nThank you for applying to COMPASS 2026. You have been placed on our waitlist.\n\nBest regards,\nThe COMPASS Team`
  },
  rejected: {
    subject: 'COMPASS 2026 - Application Update',
    body: `Dear {{name}},\n\nThank you for applying to COMPASS 2026. After careful review, we are unable to offer you a spot.\n\nBest regards,\nThe COMPASS Team`
  },
  reminder: {
    subject: 'Important Update - COMPASS 2026',
    body: `Dear {{name}},\n\nWe are reaching out with an important update regarding COMPASS 2026.\n\nBest regards,\nThe COMPASS Team`
  },
  results: {
    subject: 'COMPASS 2026 - Results Are Out!',
    body: `Dear {{name}},\n\nThe results for COMPASS 2026 are now available.\n\nBest regards,\nThe COMPASS Team`
  }
};

const AdminDashboard = () => {
  // State
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [user, setUser] = useState(null);
  const [deniedMessage, setDeniedMessage] = useState({ title: '', body: '' });
  const [allApplications, setAllApplications] = useState([]);
  const [filteredApps, setFilteredApps] = useState([]);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [portalOpen, setPortalOpen] = useState(true);
  const [deadlineTs, setDeadlineTs] = useState(null);
  const [emailRecipient, setEmailRecipient] = useState('');
  const [activeView, setActiveView] = useState('overview');
  const [currentAppId, setCurrentAppId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalCurrentTab, setModalCurrentTab] = useState('profile');
  const [modalCurrentIdx, setModalCurrentIdx] = useState(0);
  const [settings, setSettings] = useState({
    isOpen: true,
    showCountdown: true,
    autoClose: true,
    registrationsOpen: true,
    compName: 'COMPASS 2026',
    compEmail: '',
    compMax: 0
  });

  // Refs
  const countdownTimerRef = useRef(null);
  const confirmCallbackRef = useRef(null);

  // Helper functions
  const showToast = (msg, type = '') => {
    const toastEvent = new CustomEvent('showToast', { detail: { msg, type } });
    window.dispatchEvent(toastEvent);
  };

  // Load applications
  const loadApplications = async () => {
    try {
      const q = query(collection(db, 'applications'), orderBy('submittedAt', 'desc'));
      const snap = await getDocs(q);
      const apps = snap.docs.map(d => ({ id: d.id, ...d.data() }));

      const allSnap = await getDocs(collection(db, 'applications'));
      const ids = new Set(apps.map(a => a.id));
      allSnap.docs.forEach(d => {
        if (!ids.has(d.id)) apps.push({ id: d.id, ...d.data() });
      });

      setAllApplications(apps);
      updateStats(apps);
      filterTable(apps);
    } catch (e) {
      console.warn('Load error:', e.message);
      showToast('Error loading applications', 'error');
    }
  };

  // Update stats
  const updateStats = (apps = allApplications) => {
    const total = apps.length;
    const pending = apps.filter(a => (a.status || 'draft') === 'submitted').length;
    const accepted = apps.filter(a => a.status === 'accepted').length;
    const waitlisted = apps.filter(a => a.status === 'waitlisted').length;
    const rejected = apps.filter(a => a.status === 'rejected').length;
    const reviewed = accepted + waitlisted + rejected;

    // Update DOM elements via refs or state - we'll handle in render
    return { total, pending, accepted, waitlisted, rejected, reviewed };
  };

  // Filter table
  const filterTable = (apps = allApplications) => {
    const searchInput = document.getElementById('searchInput')?.value?.toLowerCase() || '';
    const statusFilter = document.getElementById('statusFilter')?.value || '';
    const trackFilter = document.getElementById('trackFilter')?.value || '';
    const gradeFilter = document.getElementById('gradeFilter')?.value || '';

    const filtered = apps.filter(a => {
      const fd = a.formData || {};
      const matchQ = !searchInput ||
        (`${fd.firstName || ''} ${fd.lastName || ''}`).toLowerCase().includes(searchInput) ||
        (a.applicantEmail || '').toLowerCase().includes(searchInput) ||
        (fd.school || '').toLowerCase().includes(searchInput);
      const matchS = !statusFilter || (a.status || 'draft') === statusFilter;
      const matchT = !trackFilter || fd.primaryTrack === trackFilter;
      const matchG = !gradeFilter || fd.grade === gradeFilter;
      return matchQ && matchS && matchT && matchG;
    });

    setFilteredApps(filtered);
    return filtered;
  };

  // Render charts
  const renderCharts = (apps) => {
    const total = apps.length || 1;
    const trackCounts = {};
    Object.keys(TRACK_NAMES).forEach(k => trackCounts[k] = 0);
    apps.forEach(a => {
      const t = a.formData?.primaryTrack;
      if (t && trackCounts[t] !== undefined) trackCounts[t]++;
    });
    const maxT = Math.max(...Object.values(trackCounts), 1);

    return { trackCounts, maxT, total };
  };

  // Update portal UI
  const updatePortalUI = (open) => {
    setPortalOpen(open);
    const pill = document.getElementById('portalStatusPill');
    if (pill) {
      pill.className = `sb-portal-status ${open ? 'open' : 'closed'}`;
    }
    const label = document.getElementById('portalStatusLabel');
    if (label) label.textContent = open ? 'Applications Open' : 'Applications Closed';
  };

  // Save deadline
  const saveDeadline = async (deadline) => {
    try {
      await setDoc(doc(db, 'settings', 'portal'), { deadline }, { merge: true });
      setDeadlineTs(deadline);
      showToast('Deadline saved', 'success');
    } catch (e) {
      showToast('Error: ' + e.message, 'error');
    }
  };

  // Bulk action
  const bulkAction = async (decision) => {
    const count = selectedIds.size;
    if (!count) return;

    const labels = { accepted: 'Accept', waitlisted: 'Waitlist', rejected: 'Reject' };
    const confirmed = window.confirm(`${labels[decision]} ${count} application${count !== 1 ? 's' : ''}?`);
    if (!confirmed) return;

    const batch = writeBatch(db);
    selectedIds.forEach(id => {
      batch.update(doc(db, 'applications', id), {
        status: decision,
        decidedAt: serverTimestamp(),
        decisionBy: user?.email || 'admin'
      });
    });
    await batch.commit();

    const updatedApps = allApplications.map(a =>
      selectedIds.has(a.id) ? { ...a, status: decision } : a
    );
    setAllApplications(updatedApps);
    setSelectedIds(new Set());
    filterTable(updatedApps);
    showToast(`${count} application${count !== 1 ? 's' : ''} marked as ${decision}`, 'success');
  };


    // Alternative - no intermediate variable
    const sendEmail = async (subject, body, recipientGroup) => {
    if (!recipientGroup) {
        showToast('Please select a recipient group first', 'error');
        return false;
    }

    // Get recipients and use them directly in the same expression
    const getRecipientsAndSend = async () => {
        let recipientsToProcess;
        
        if (recipientGroup === 'all') {
        recipientsToProcess = allApplications;
        } else {
        recipientsToProcess = allApplications.filter(a => (a.status || 'draft') === recipientGroup);
        }

        if (recipientsToProcess.length === 0) {
        showToast('No applicants in this group', 'error');
        return false;
        }

        let sent = 0;
        let failed = 0;
        const deadlineStr = deadlineTs
        ? deadlineTs.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })
        : '[Deadline TBD]';

        for (const app of recipientsToProcess) {
        const fd = app.formData || {};
        const firstName = fd.firstName || app.applicantEmail?.split('@')[0] || 'Applicant';
        const toEmail = fd.email || app.applicantEmail;
        
        if (!toEmail) {
            failed++;
            continue;
        }

        const personalised = body
            .replace(/\{\{name\}\}/g, firstName)
            .replace(/\{\{deadline\}\}/g, deadlineStr)
            .replace(/\{\{competition\}\}/g, 'COMPASS 2026');

        try {
            await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
            to_email: toEmail,
            to_name: firstName,
            subject: subject,
            message: personalised,
            });
            sent++;
        } catch (e) {
            console.warn('EmailJS error for', toEmail, e);
            failed++;
        }
        }

        if (failed > 0) {
        showToast(`Sent ${sent}, failed ${failed}. Check console for details.`, 'error');
        return false;
        } else {
        showToast(`✓ ${sent} email${sent > 1 ? 's' : ''} sent successfully`, 'success');
        return true;
        }
    };

    return getRecipientsAndSend();
    };

  // Export CSV
  const exportCSV = () => {
    const rows = [['Name', 'Email', 'School', 'Grade', 'Track', 'Submitted', 'Status', 'Admin Note']];
    allApplications.forEach(a => {
      const fd = a.formData || {};
      const name = `${fd.firstName || ''} ${fd.lastName || ''}`.trim() || a.applicantEmail || '-';
      const date = a.submittedAt?.toDate ? a.submittedAt.toDate().toLocaleDateString('en-GB') : '-';
      rows.push([
        name, a.applicantEmail || '-', fd.school || '-', fd.grade || '-',
        TRACK_NAMES[fd.primaryTrack] || '-', date, a.status || 'draft',
        (a.adminNote || '').replace(/,/g, ';')
      ]);
    });
    const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `compass-applications-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${allApplications.length} applicants as CSV`, 'success');
  };

  // Auth gate
  useEffect(() => {
  const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
    setLoading(false);

    if (!firebaseUser) {
      setIsAdmin(false);
      setDeniedMessage({
        title: 'Sign In Required',
        body: 'You must be signed in with an organizer account to access this dashboard.'
      });
      return;
    }

    setUser(firebaseUser);
    let admin; // ✅ Remove the false assignment, just declare it
    try {
      const snap = await getDoc(doc(db, 'admins', firebaseUser.uid));
      admin = snap.exists();
    } catch (e) {
      const msg = e.message || '';
      if (msg.includes('permission') || msg.includes('Missing or insufficient')) {
        setDeniedMessage({
          title: 'Firestore Rules Not Set Up',
          body: 'The admins collection is not readable. Follow the steps below to configure admin access.'
        });
      } else {
        setDeniedMessage({
          title: 'Connection Error',
          body: `Could not verify admin access: ${msg}. Make sure you are connected to the internet.`
        });
      }
      setIsAdmin(false);
      return;
    }

    if (!admin) { // ✅ admin IS used here
      setIsAdmin(false);
      setDeniedMessage({
        title: 'Access Restricted',
        body: `Your account (${firebaseUser.email}) does not have admin privileges.`
      });
      return;
    }

    setIsAdmin(true);
    await loadApplications();
  });

  return () => unsubscribe();
}, []);

  // Settings listener
  useEffect(() => {
    if (!isAdmin) return;

    const unsubscribe = onSnapshot(doc(db, 'settings', 'portal'), snap => {
      if (!snap.exists()) return;
      const d = snap.data();
      setPortalOpen(d.isOpen !== false);
      setSettings(prev => ({
        ...prev,
        isOpen: d.isOpen !== false,
        showCountdown: d.showCountdown ?? true,
        autoClose: d.autoClose ?? true,
        registrationsOpen: d.registrationsOpen ?? true,
        compName: d.compName || 'COMPASS 2026',
        compEmail: d.compEmail || '',
        compMax: d.compMax || 0
      }));

      if (d.deadline) {
        const deadline = d.deadline.toDate ? d.deadline.toDate() : new Date(d.deadline);
        setDeadlineTs(deadline);
      }
    }, e => console.warn('Settings listen error:', e.message));

    return () => unsubscribe();
  }, [isAdmin]);

  // Countdown timer
  useEffect(() => {
    if (!deadlineTs) return;
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);

    countdownTimerRef.current = setInterval(() => {
      const diff = deadlineTs - new Date();
      if (diff <= 0) {
        ['cdDays', 'cdHours', 'cdMins'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.textContent = '00';
        });
        return;
      }
      const days = Math.floor(diff / 86400000);
      const hours = Math.floor((diff % 86400000) / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);

      const daysEl = document.getElementById('cdDays');
      const hoursEl = document.getElementById('cdHours');
      const minsEl = document.getElementById('cdMins');

      if (daysEl) daysEl.textContent = String(days).padStart(2, '0');
      if (hoursEl) hoursEl.textContent = String(hours).padStart(2, '0');
      if (minsEl) minsEl.textContent = String(mins).padStart(2, '0');
    }, 1000);

    return () => {
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    };
  }, [deadlineTs]);

  // Loading state
  if (loading) {
    return (
      <div id="loadScreen" style={{ display: 'flex' }}>
        <div className="loader-mark">
          <img src="/assets/logo.png" alt="COMPASS" />
        </div>
        <div className="loader-txt">Loading admin panel…</div>
      </div>
    );
  }

  // Access denied state
  if (!isAdmin) {
    return (
      <div id="accessDenied" style={{ display: 'flex' }}>
        <div className="denied-icon">
          <svg viewBox="0 0 24 24">
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0110 0v4" />
          </svg>
        </div>
        <div className="denied-title">{deniedMessage.title}</div>
        <p className="denied-body">{deniedMessage.body}</p>
        <div className="denied-steps">
          <div className="denied-step">
            <div className="denied-step-num">1</div>
            <div className="denied-step-text">
              <strong>Sign in to your account first</strong>, make sure you're logged in via portal.html with the organizer email.
            </div>
          </div>
          <div className="denied-step">
            <div className="denied-step-num">2</div>
            <div className="denied-step-text">
              <strong>Open Firebase Console</strong> → Firestore Database
            </div>
          </div>
          <div className="denied-step">
            <div className="denied-step-num">3</div>
            <div className="denied-step-text">
              <strong>Create a collection called <code>admins</code></strong>, set Collection ID to <code>admins</code>.
            </div>
          </div>
          <div className="denied-step">
            <div className="denied-step-num">4</div>
            <div className="denied-step-text">
              <strong>Add your UID as document ID</strong>, add field: <code>role</code> = <code>admin</code>
            </div>
          </div>
          <div className="denied-step">
            <div className="denied-step-num">5</div>
            <div className="denied-step-text">
              <strong>Refresh this page</strong>, you will be granted access automatically.
            </div>
          </div>
        </div>
        <Link to={'/portal'} className="btn-denied">← Back to Portal</Link>
      </div>
    );
  }

  // Stats calculation
  const stats = updateStats(allApplications);
  const chartData = renderCharts(allApplications);

  return (
    <div className="admin-layout" style={{ display: 'flex' }}>

      {/* SIDEBAR */}
      <aside className="admin-sidebar">
        <div className="sb-brand">
          <div className="sb-brand-mark">
            <img src="/assets/logo.png" alt="COMPASS" />
          </div>
          <div className="sb-brand-tag">Admin Dashboard</div>
          <div className="sb-brand-name">Physics Club · Oct. STEM</div>
        </div>

        <div className={`sb-portal-status ${portalOpen ? 'open' : 'closed'}`} id="portalStatusPill">
          <div className="sb-ps-label">
            <div className="sb-ps-dot"></div>
            <span id="portalStatusLabel">{portalOpen ? 'Applications Open' : 'Applications Closed'}</span>
          </div>
        </div>

        <nav className="sb-nav">
          <div className="sb-section-label">Main</div>
          <button className={`sb-link ${activeView === 'overview' ? 'active' : ''}`} onClick={() => setActiveView('overview')}>
            <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /></svg>
            Overview
          </button>
          <button className={`sb-link ${activeView === 'applications' ? 'active' : ''}`} onClick={() => setActiveView('applications')}>
            <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></svg>
            All Applications
            <span className="sb-badge" id="sbAll">{stats.total}</span>
          </button>

          <div className="sb-section-label">By Status</div>
          <button className="sb-link" onClick={() => {
            setActiveView('applications');
            setTimeout(() => {
              const filter = document.getElementById('statusFilter');
              if (filter) filter.value = 'submitted';
              filterTable();
            }, 100);
          }}>
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
            Pending Review
            <span className="sb-badge blue" id="sbPending">{stats.pending}</span>
          </button>
          <button className="sb-link" onClick={() => {
            setActiveView('applications');
            setTimeout(() => {
              const filter = document.getElementById('statusFilter');
              if (filter) filter.value = 'accepted';
              filterTable();
            }, 100);
          }}>
            <svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12" /></svg>
            Accepted
            <span className="sb-badge green" id="sbAccepted">{stats.accepted}</span>
          </button>
          <button className="sb-link" onClick={() => {
            setActiveView('applications');
            setTimeout(() => {
              const filter = document.getElementById('statusFilter');
              if (filter) filter.value = 'waitlisted';
              filterTable();
            }, 100);
          }}>
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
            Waitlisted
            <span className="sb-badge gold" id="sbWaitlisted">{stats.waitlisted}</span>
          </button>
          <button className="sb-link" onClick={() => {
            setActiveView('applications');
            setTimeout(() => {
              const filter = document.getElementById('statusFilter');
              if (filter) filter.value = 'rejected';
              filterTable();
            }, 100);
          }}>
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" /></svg>
            Rejected
            <span className="sb-badge red" id="sbRejected">{stats.rejected}</span>
          </button>

          <div className="sb-section-label">Tools</div>
          <button className={`sb-link ${activeView === 'controls' ? 'active' : ''}`} onClick={() => setActiveView('controls')}>
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M19.07 4.93a10 10 0 010 14.14M4.93 4.93a10 10 0 000 14.14" /></svg>
            Competition Controls
          </button>
          <button className={`sb-link ${activeView === 'email' ? 'active' : ''}`} onClick={() => setActiveView('email')}>
            <svg viewBox="0 0 24 24"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></svg>
            Email Applicants
          </button>
        </nav>

        <div className="sb-bottom">
          <div className="sb-user">
            <div className="sb-avatar" id="sbAvatar">{user?.displayName?.[0] || user?.email?.[0] || 'A'}</div>
            <div>
              <div className="sb-user-name" id="sbName">{user?.displayName || user?.email?.split('@')[0] || 'Admin'}</div>
              <div className="sb-user-role">Organizer · Physics Club</div>
            </div>
          </div>
          <button className="btn-signout-sb" onClick={() => signOut(auth)}>Sign Out</button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div className="admin-main">

        <div className="admin-topbar">
          <div className="topbar-left">
            <div>
              <div className="topbar-title" id="topbarTitle">
                {activeView === 'overview' && 'Overview'}
                {activeView === 'applications' && 'Applications'}
                {activeView === 'controls' && 'Competition Controls'}
                {activeView === 'email' && 'Email Applicants'}
              </div>
              <div className="topbar-sub">COMPASS 2026 · Physics Club, October STEM School</div>
            </div>
          </div>
          <div className="topbar-actions">
            <button className="btn btn-ghost" onClick={exportCSV}>
              <svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
              Export CSV
            </button>
            <button className="btn btn-ghost" onClick={loadApplications}>
              <svg viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" /><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" /></svg>
              Refresh
            </button>
            <button className="btn btn-primary" onClick={() => setActiveView('email')}>
              <svg viewBox="0 0 24 24"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></svg>
              Send Email
            </button>
          </div>
        </div>

        <div className="admin-content">

          {/* OVERVIEW VIEW */}
          {activeView === 'overview' && (
            <div className="view active" id="view-overview">
              <div className="stats-grid">
                <div className="stat-card">
                  <div className="stat-icon blue"><svg viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" /></svg></div>
                  <div className="stat-num">{stats.total}</div>
                  <div className="stat-label">Total Applicants</div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon blue"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg></div>
                  <div className="stat-num">{stats.pending}</div>
                  <div className="stat-label">Pending Review</div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon green"><svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12" /></svg></div>
                  <div className="stat-num">{stats.accepted}</div>
                  <div className="stat-label">Accepted</div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon gold"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg></div>
                  <div className="stat-num">{stats.waitlisted}</div>
                  <div className="stat-label">Waitlisted</div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon red"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" /></svg></div>
                  <div className="stat-num">{stats.rejected}</div>
                  <div className="stat-label">Rejected</div>
                </div>
              </div>

              {/* Chart sections will render via DOM manipulation or can be componentized further */}
              <div className="deadline-card" style={{ marginBottom: '1.2rem' }} id="deadlineCard">
                <div className="deadline-left">
                  <div className="deadline-eyebrow">Application Deadline</div>
                  <div className="deadline-date" id="deadlineDateDisplay">
                    {deadlineTs?.toLocaleDateString('en-GB', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }) || 'Not set'}
                  </div>
                  <div className="deadline-sub" id="deadlineSubDisplay">
                    Configure in Competition Controls
                  </div>
                </div>
                <div className="countdown-boxes" id="countdownBoxes">
                  <div className="cd-box"><div className="cd-num" id="cdDays">--</div><div className="cd-unit">Days</div></div>
                  <div className="cd-box"><div className="cd-num" id="cdHours">--</div><div className="cd-unit">Hours</div></div>
                  <div className="cd-box"><div className="cd-num" id="cdMins">--</div><div className="cd-unit">Mins</div></div>
                </div>
              </div>
            </div>
          )}

          {/* APPLICATIONS VIEW */}
          {activeView === 'applications' && (
            <div className="view active" id="view-applications">
              <div className="filter-bar">
                <div className="search-wrap">
                  <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
                  <input className="search-input" id="searchInput" placeholder="Search by name, email, school…" onInput={() => filterTable()} />
                </div>
                <select className="filter-select" id="statusFilter" onChange={() => filterTable()}>
                  <option value="">All Statuses</option>
                  <option value="submitted">Pending Review</option>
                  <option value="accepted">Accepted</option>
                  <option value="waitlisted">Waitlisted</option>
                  <option value="rejected">Rejected</option>
                  <option value="draft">Draft</option>
                </select>
                <select className="filter-select" id="trackFilter" onChange={() => filterTable()}>
                  <option value="">All Tracks</option>
                  <option value="classical">Classical Physics</option>
                  <option value="mathphys">Mathematical Physics</option>
                  <option value="experimental">Experimental Design</option>
                  <option value="computational">Computational Science</option>
                  <option value="astrophysics">Astrophysics</option>
                  <option value="applied">Applied Engineering</option>
                </select>
                <select className="filter-select" id="gradeFilter" onChange={() => filterTable()}>
                  <option value="">All Grades</option>
                  <option value="10">Grade 10</option>
                  <option value="11">Grade 11</option>
                  <option value="12">Grade 12</option>
                </select>
              </div>
              <div className="table-card">
                <div className="table-toolbar">
                  <div className="table-toolbar-left">
                    <div className="table-title">Applications</div>
                    <div className="table-count" id="tableCount">{filteredApps.length} result{filteredApps.length !== 1 ? 's' : ''}</div>
                  </div>
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table>
                    <thead>
                      <tr>
                        <th style={{ width: '36px' }}><input type="checkbox" className="row-check" id="checkAll" onChange={(e) => {
                          if (e.target.checked) setSelectedIds(new Set(filteredApps.map(a => a.id)));
                          else setSelectedIds(new Set());
                        }} /></th>
                        <th>Applicant</th>
                        <th>School</th>
                        <th>Grade</th>
                        <th>Track</th>
                        <th>Submitted</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody id="appTableBody">
                      {filteredApps.map(app => {
                        const fd = app.formData || {};
                        const name = `${fd.firstName || ''} ${fd.lastName || ''}`.trim() || app.applicantEmail || '-';
                        const status = app.status || 'draft';
                        return (
                          <tr key={app.id}>
                            <td><input type="checkbox" className="row-check" checked={selectedIds.has(app.id)} onChange={(e) => {
                              const newSelected = new Set(selectedIds);
                              if (e.target.checked) newSelected.add(app.id);
                              else newSelected.delete(app.id);
                              setSelectedIds(newSelected);
                            }} /></td>
                            <td><div className="td-name">{name}</div><div className="td-sub">{app.applicantEmail || '-'}</div></td>
                            <td>{fd.school || '-'}</td>
                            <td>{fd.grade || '-'}</td>
                            <td><span className="td-track">{TRACK_NAMES[fd.primaryTrack] || fd.primaryTrack || '-'}</span></td>
                            <td style={{ color: 'var(--slate-400)', fontSize: '.78rem' }}>
                              {app.submittedAt?.toDate ? app.submittedAt.toDate().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}
                            </td>
                            <td><span className={`sp ${STATUS_CLASS[status] || 'sp-draft'}`}>{STATUS_LABEL[status] || status}</span></td>
                            <td><div className="td-actions"><button className="btn btn-ghost btn-sm">Review</button></div></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {filteredApps.length === 0 && <div className="empty-table">No applications found matching your filters.</div>}
              </div>
            </div>
          )}

          {/* COMPETITION CONTROLS VIEW */}
          {activeView === 'controls' && (
            <div className="view active" id="view-controls">
              <div className="controls-grid">
                <div className="control-card">
                  <div className="control-title">
                    <svg viewBox="0 0 24 24"><path d="M18 8h1a4 4 0 010 8h-1" /><path d="M2 8h16v9a4 4 0 01-4 4H6a4 4 0 01-4-4V8z" /><line x1="6" y1="1" x2="6" y2="4" /><line x1="10" y1="1" x2="10" y2="4" /><line x1="14" y1="1" x2="14" y2="4" /></svg>
                    Application Portal
                  </div>
                  <div className="toggle-row">
                    <div>
                      <div className="toggle-label">Applications Open</div>
                      <div className="toggle-desc">When off, visitors see "Applications Closed"</div>
                    </div>
                    <label className="toggle">
                      <input type="checkbox" checked={portalOpen} onChange={async (e) => {
                        const newValue = e.target.checked;
                        setPortalOpen(newValue);
                        updatePortalUI(newValue);
                        try {
                          await setDoc(doc(db, 'settings', 'portal'), { isOpen: newValue }, { merge: true });
                          showToast(`Portal is now ${newValue ? 'OPEN' : 'CLOSED'}`, newValue ? 'success' : 'info');
                        } catch (err) {
                          showToast('Error saving: ' + err.message, 'error');
                        }
                      }} />
                      <span className="slider"></span>
                    </label>
                  </div>
                </div>

                <div className="control-card">
                  <div className="control-title">
                    <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
                    Deadline Settings
                  </div>
                  <div className="form-group">
                    <div className="form-label">Application Deadline</div>
                    <div className="deadline-input-group">
                      <input type="datetime-local" id="deadlineInput" defaultValue={deadlineTs ? new Date(deadlineTs.getTime() - deadlineTs.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''} />
                      <button className="btn btn-primary btn-sm" onClick={() => {
                        const val = document.getElementById('deadlineInput').value;
                        if (val) saveDeadline(new Date(val));
                      }}>Save</button>
                    </div>
                  </div>
                  <div className="form-group">
                    <div className="form-label">Competition Name</div>
                    <input className="email-input" id="compName" defaultValue={settings.compName} style={{ marginBottom: '.6rem' }} />
                  </div>
                  <button className="btn btn-primary btn-sm" onClick={async () => {
                    const name = document.getElementById('compName').value;
                    try {
                      await setDoc(doc(db, 'settings', 'portal'), { compName: name }, { merge: true });
                      showToast('Competition info saved', 'success');
                    } catch (e) {
                      showToast('Error: ' + e.message, 'error');
                    }
                  }}>Save Changes</button>
                </div>
              </div>
            </div>
          )}

          {/* EMAIL VIEW */}
          {activeView === 'email' && (
            <div className="view active" id="view-email">
              <div className="controls-grid">
                <div className="control-card" style={{ gridColumn: 'span 2 / span 2' }}>
                  <div className="control-title">
                    <svg viewBox="0 0 24 24"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></svg>
                    Compose Email
                  </div>

                  <div className="form-group">
                    <div className="form-label">Send To</div>
                    <div className="email-to-tabs" id="toTabs">
                      {[
                        { key: 'all', label: 'All Applicants', count: allApplications.length },
                        { key: 'submitted', label: 'Pending Review', count: stats.pending },
                        { key: 'accepted', label: 'Accepted Only', count: stats.accepted },
                        { key: 'waitlisted', label: 'Waitlisted', count: stats.waitlisted },
                        { key: 'rejected', label: 'Rejected', count: stats.rejected }
                      ].map(group => (
                        <button key={group.key} className={`to-tab ${emailRecipient === group.key ? 'active' : ''}`} onClick={() => setEmailRecipient(group.key)}>
                          {group.label} ({group.count})
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="form-group">
                    <div className="form-label">Load Template</div>
                    <select className="template-select" onChange={(e) => {
                      if (!e.target.value) return;
                      const t = EMAIL_TEMPLATES[e.target.value];
                      const subjectInput = document.getElementById('emailSubject');
                      const bodyInput = document.getElementById('emailBody');
                      if (subjectInput) subjectInput.value = t.subject;
                      if (bodyInput) bodyInput.value = t.body;
                    }}>
                      <option value="">- Select a template -</option>
                      <option value="confirm">Application Confirmed</option>
                      <option value="deadline">Deadline Reminder</option>
                      <option value="accepted">Acceptance Letter</option>
                      <option value="waitlisted">Waitlist Notice</option>
                      <option value="rejected">Kind Rejection</option>
                      <option value="reminder">General Reminder</option>
                      <option value="results">Results Released</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <div className="form-label">Subject Line</div>
                    <input className="email-input" id="emailSubject" placeholder="Email subject…" />
                  </div>

                  <div className="form-group">
                    <div className="form-label">Body</div>
                    <textarea className="email-textarea" id="emailBody" placeholder="Write your email here…" rows="9"></textarea>
                  </div>

                  <div style={{ display: 'flex', gap: '.6rem', alignItems: 'center' }}>
                    <button className="btn btn-primary" onClick={async () => {
                      const subject = document.getElementById('emailSubject')?.value || '';
                      const body = document.getElementById('emailBody')?.value || '';
                      await sendEmail(subject, body, emailRecipient);
                    }}>
                      <svg viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
                      Send to Group
                    </button>
                    <button className="btn btn-ghost" onClick={() => {
                      const body = document.getElementById('emailBody')?.value || '';
                      alert(body.replace(/{{name}}/g, 'Ahmed Hassan').replace(/{{deadline}}/g, deadlineTs?.toLocaleDateString() || '[Deadline]'));
                    }}>Preview</button>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Bulk action bar */}
      {selectedIds.size > 0 && (
        <div className="bulk-bar visible" id="bulkBar">
          <span className="bulk-count" id="bulkCount">{selectedIds.size} selected</span>
          <div className="bulk-divider"></div>
          <button className="bulk-btn accept" onClick={() => bulkAction('accepted')}>✓ Accept All</button>
          <button className="bulk-btn waitlist" onClick={() => bulkAction('waitlisted')}>! Waitlist All</button>
          <button className="bulk-btn reject" onClick={() => bulkAction('rejected')}>✕ Reject All</button>
          <div className="bulk-divider"></div>
          <button className="bulk-btn clear" onClick={() => setSelectedIds(new Set())}>Clear</button>
        </div>
      )}

    </div>
  );
};

export default AdminDashboard;