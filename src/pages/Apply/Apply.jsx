import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom';
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, serverTimestamp } from "firebase/firestore";
import compassLogo from '../../assets/logo.png'
import viteLogo from '../../assets/vite.svg'
import heroImg from '../../assets/hero.png'
import './Apply.css'

function Apply() {
  


  const firebaseConfig = {
    apiKey: import.meta.env.VITE_FB_APIKEY ,
    authDomain: import.meta.env.VITE_FB_AUTHDOMAIN,
    projectId: import.meta.env.VITE_FB_PROJECTID,
    storageBucket: import.meta.env.VITE_FB_STORAGEBUCKET,
    messagingSenderId: import.meta.env.VITE_MESSAGINGSENDERID,
    appId: import.meta.env.VITE_APPID
  };
  initializeApp(firebaseConfig);
  const auth = getAuth();
  const db   = getFirestore();

  const SECTIONS = [
    { id:'personal',  label:'Personal Information' },
    { id:'education', label:'Education & School'   },
    { id:'family',    label:'Family Background'    },
    { id:'essay',     label:'Program Essays'       },
    { id:'problems',  label:'Physics Problems'     },
    { id:'review',    label:'Review & Submit'      },
  ];

  const REQUIRED = {
    personal:  ['firstName','lastName','dob','gender','nationality','email','phone','emergName','emergPhone'],
    education: ['school','governorate','grade'],
    family:    ['parent1Name','parent1Phone'],
    essay:     ['essay1','essay2'],
    problems:  ['prob1','prob2','prob3'],
    review:    [],
  };

  
  const [currentUser, setCurrentUser] = useState(null);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [formData, setFormData] = useState({});
  const [completed, setCompleted] = useState([]);
  const [appStatus, setAppStatus] = useState("draft")
  const [saveTimer, setSaveTimer] = useState(null)

  // Portal state
  let portalIsOpen = true;
  let portalDeadline = null;

  function applyPortalState(d) {
    const now = new Date();
    portalIsOpen   = (d && d.isOpen !== false);
    portalDeadline = d && d.deadline
      ? (d.deadline.toDate ? d.deadline.toDate() : new Date(d.deadline))
      : null;
    if (portalDeadline && portalDeadline <= now) portalIsOpen = false;
    const banner = document.getElementById('portalClosedBanner');
    if (banner) { if (!portalIsOpen) banner.classList.add('show'); else banner.classList.remove('show'); }
    const submitB = document.getElementById('submitBtn');
    if (submitB) { submitB.disabled = !portalIsOpen; submitB.title = portalIsOpen ? '' : 'Applications are closed'; }
  }

  try {
    db.collection('settings').doc('portal').onSnapshot(
      function(snap) { applyPortalState(snap.exists ? snap.data() : {}); },
      function(err)  { console.warn('Portal settings unavailable:', err.message); applyPortalState({}); }
    );
  } catch(e) { console.warn('Portal snapshot setup error:', e.message); applyPortalState({}); }

  // Auth gate
  auth.onAuthStateChanged(async function(user) {
    if (!user) {
      document.getElementById('authRequired').style.display  = 'block';
      document.getElementById('appMain').style.display       = 'none';
      return;
    }
    setCurrentUser(user);
    document.getElementById('authRequired').style.display = 'none';
    document.getElementById('appMain').style.display      = 'block';
    try {
      const snap = await db.collection('applications').doc(user.uid).get();
      if (snap.exists) {
        const d   = snap.data();
        setFormData(d.formData  || {});
        setCompleted(d.completedSections || []);
        setAppStatus(d.status || 'draft');
      }
      if (!formData.email && user.email) setFormData({formData, email:user.email});
    } catch(e) { console.warn('Load error:', e.message); }
    try {
      renderTopSteps();
      //renderSidebar();
      renderSection(currentIdx);
      updateProgress();
    } catch(e) {
      console.error('Render error:', e);
      document.getElementById('appMain').innerHTML =
        '<div style="padding:2rem;color:var(--red);font-size:.9rem"><strong>Something went wrong loading the form.</strong><br>Please refresh the page. If the problem persists, contact us at <a href="mailto:physicsclub@octstem.edu.eg" style="color:var(--blue-bright)">physicsclub@octstem.edu.eg</a>.</div>';
    }
  });

  // Save
  async function saveToFirestore() {
    if (!currentUser) return;
    setSaving(true);
    try {
      await db.collection('applications').doc(currentUser.uid).set({
        formData, completedSections: completed, status: appStatus,
        updatedAt: getFirestore.FieldValue.serverTimestamp(),
        applicantId: currentUser.uid, applicantEmail: currentUser.email,
      }, { merge: true });
      setSaving(false);
    } catch(e) { console.warn('Save error:', e.message); setSaving(false); }
  }
  function scheduleSave() {
    setSaving(true);
    clearTimeout(saveTimer);
    setSaveTimer(setTimeout(saveToFirestore, 1800));
  }
  function setSaving(s) {
    document.getElementById('saveDot').className    = 'save-dot' + (s ? ' saving' : '');
    document.getElementById('saveLabel').textContent = s ? 'Saving…' : 'Saved';
  }

  // Topbar step indicators
  function renderTopSteps() {
    const wrap = document.getElementById('topSteps');
    if (!wrap) return;
    wrap.innerHTML = '';
    SECTIONS.forEach(function(s, i) {
      const div = document.createElement('div');
      const done = completed.indexOf(s.id) !== -1;
      const active = i === currentIdx;
      div.className = 'tp-step' + (done ? ' done' : active ? ' active' : '');
      div.title = s.label;
      wrap.appendChild(div);
    });
  }

  // Sidebar
  function renderSidebar() {
    const wrap = document.getElementById('sbSteps');
    wrap.innerHTML = '';
    SECTIONS.forEach(function(s, i) {
      const done   = completed.indexOf(s.id) !== -1;
      const active = i === currentIdx;
      const div    = document.createElement('div');
      div.innerHTML =
        '<div class="sb-step' + (active?' active':'') + (done?' done':'') + '" onclick="goTo(' + i + ')">' +
          '<div class="sb-num">' + (done ? '✓' : i+1) + '</div>' +
          '<div class="sb-step-name">' + s.label + '</div>' +
        '</div>' +
        (i < SECTIONS.length-1 ? '<div class="sb-connector"></div>' : '');
      wrap.appendChild(div);
    });
  }

  function updateProgress() {
    const pct = Math.round((completed.length / SECTIONS.length) * 100);
    document.getElementById('topPct').textContent = pct + '%';
    renderTopSteps();
  }

  // Helpers
  function fd(key) {
    var v = formData[key];
    if (v === undefined || v === null) return '';
    return String(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
  function fdRaw(key) { return formData[key] || ''; }

  function onInput(el) {
    setFormData(prev => ({
      ...prev,
      [el.name]: el.value
    }));
    var fg = el.closest('.fg');
    if (fg) fg.classList.remove('invalid');
    scheduleSave();
  }
  

  function countChars(el, max, countId) {
    var countEl = document.getElementById(countId);
    if (!countEl) return;
    var len = el.value.length;
    countEl.textContent = len + ' / ' + max;
    countEl.className = 'char-count' + (len > max ? ' over' : len > max * .85 ? ' warn' : '');
  }
  

  function selectTrack(val, labelEl) {
    document.querySelectorAll('.radio-opt').forEach(function(l){ l.classList.remove('selected'); });
    labelEl.classList.add('selected');
    setFormData(prev => ({
      ...prev,
      primaryTrack: val
    }));
    scheduleSave();
  }
  

  // Validation
  function validateSection(idx) {
    var sid      = SECTIONS[idx].id;
    var required = REQUIRED[sid] || [];
    var errors   = [];
    required.forEach(function(name) {
      if (name === 'primaryTrack') { if (!formData.primaryTrack) errors.push(name); return; }
      var el = document.querySelector('[name="' + name + '"]');
      if (!el) return;
      var val = (el.value || '').trim();
      var fg  = el.closest('.fg');
      if (!val) {
        errors.push(name);
        if (fg) {
          fg.classList.add('invalid');
          if (!fg.querySelector('.field-err')) {
            var err = document.createElement('span');
            err.className = 'field-err'; err.textContent = 'This field is required.';
            fg.appendChild(err);
          }
        }
      } else { if (fg) fg.classList.remove('invalid'); }
    });
    if (required.indexOf('primaryTrack') !== -1 && !formData.primaryTrack) {
      var radioBlock = document.querySelector('.radio-list');
      if (radioBlock) { radioBlock.style.outline = '2px solid var(--red)'; radioBlock.style.borderRadius = '10px'; }
    } else {
      var radioBlock2 = document.querySelector('.radio-list');
      if (radioBlock2) radioBlock2.style.outline = '';
    }
    var banner = document.getElementById('validationBanner');
    if (!banner) {
      banner = document.createElement('div'); banner.id = 'validationBanner'; banner.className = 'validation-banner';
      banner.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span></span>';
      var main = document.getElementById('appMain');
      main.insertBefore(banner, main.firstChild);
    }
    if (errors.length > 0) {
      banner.classList.add('show');
      banner.querySelector('span').textContent = 'Please complete all required fields (' + errors.length + ' missing)';
      var firstInvalid = document.querySelector('.fg.invalid');
      if (firstInvalid) firstInvalid.scrollIntoView({ behavior:'smooth', block:'center' });
      return false;
    }
    banner.classList.remove('show');
    return true;
  }

  // Navigation
  function goTo(i) {
    setCurrentIdx(i);
    renderSection(i);
    renderSidebar();
    renderTopSteps();
    document.getElementById('appSidebar').classList.remove('open');
    window.scrollTo({ top:0, behavior:'smooth' });
  }
  

  function navigate(dir) {
    if (dir > 0 && !validateSection(currentIdx)) return;
    if (completed.indexOf(SECTIONS[currentIdx].id) === -1) completed.push(SECTIONS[currentIdx].id);
    saveToFirestore();
    setCurrentIdx(Math.max(0, Math.min(SECTIONS.length - 1, currentIdx + dir)));
    renderSection(currentIdx);
    renderSidebar();
    updateProgress();
    window.scrollTo({ top:0, behavior:'smooth' });
  }
  

  // ── Render Section ─────────────────────────────────────────
  function renderSection(idx) {
    var main = document.getElementById('appMain');
    var s    = SECTIONS[idx];

    if (appStatus === 'submitted' && idx < SECTIONS.length - 1) {
      main.innerHTML = '<div style="padding:3rem;text-align:center"><div style="font-family:var(--poppins);font-size:1.4rem;font-weight:700;color:var(--text-1);margin-bottom:.75rem">Application Submitted</div><p style="color:var(--text-2);margin-bottom:1.5rem">Your application has been submitted and locked. You will receive a confirmation by email.</p><a href="portal.html" class="btn-back-dash">Back to Dashboard</a></div>';
      return;
    }

    var eye = '<div class="sec-hd"><span class="sec-eye"><span class="step-dot"></span>Section ' + (idx+1) + ' of ' + SECTIONS.length + '</span><h1 class="sec-title">' + s.label + '</h1></div>';
    var body = '';

    if (s.id === 'personal') {
      body =
        '<div class="form-block"><div class="block-title">Identity</div><div class="grid-2">' +
        '<div class="fg"><label>First Name <span class="req">*</span></label><input type="text" name="firstName" value="' + fd('firstName') + '" placeholder="Ahmed" autocomplete="given-name"></div>' +
        '<div class="fg"><label>Last Name <span class="req">*</span></label><input type="text" name="lastName" value="' + fd('lastName') + '" placeholder="Mohamed" autocomplete="family-name"></div>' +
        '<div class="fg"><label>Date of Birth <span class="req">*</span></label><input type="date" name="dob" value="' + fd('dob') + '"></div>' +
        '<div class="fg"><label>Gender <span class="req">*</span></label><select name="gender"><option value="">Select…</option><option value="male"' + (fdRaw('gender')==='male'?' selected':'') + '>Male</option><option value="female"' + (fdRaw('gender')==='female'?' selected':'') + '>Female</option></select></div>' +
        '<div class="fg"><label>Nationality <span class="req">*</span></label><input type="text" name="nationality" value="' + fd('nationality') + '" placeholder="Egyptian"></div>' +
        '<div class="fg"><label>National / Student ID <span class="req">*</span></label><input type="text" name="nationalId" value="' + fd('nationalId') + '" placeholder="National ID"></div>' +
        '</div></div>' +
        '<div class="form-block"><div class="block-title">Contact Information</div><div class="grid-2">' +
        '<div class="fg"><label>Email Address <span class="req">*</span></label><input type="email" name="email" value="' + fd('email') + '" placeholder="student@email.com"></div>' +
        '<div class="fg"><label>Phone Number <span class="req">*</span></label><input type="tel" name="phone" value="' + fd('phone') + '" placeholder="+20 100 000 0000"></div>' +
        '<div class="fg col-span-2"><label>Residential City / Governorate</label><input type="text" name="address" value="' + fd('address') + '" placeholder="City, Governorate"></div>' +
        '</div></div>'
    }

    else if (s.id === 'education') {
      var govs = ['Cairo','Giza','Alexandria','Assiut','Aswan','Beheira','Beni Suef','Dakahlia','Damietta','Fayoum','Gharbia','Ismailia','Kafr El Sheikh','Luxor','Matrouh','Minya','Monufia','New Valley','North Sinai','Port Said','Qalyubia','Qena','Red Sea','Sharqia','Sohag','South Sinai','Suez'];
      var govOptions = govs.map(function(g){ return '<option value="' + g + '"' + (fdRaw('governorate')===g?' selected':'') + '>' + g + '</option>'; }).join('');
      body =
        '<div class="form-block"><div class="block-title">School Information</div><div class="grid-2">' +
        '<div class="fg"><label>School Name <span class="req">*</span></label><input type="text" name="school" value="' + fd('school') + '" placeholder="STEM October School"></div>' +
        '<div class="fg"><label>Governorate <span class="req">*</span></label><select name="governorate"><option value="">Select…</option>' + govOptions + '</select></div>' +
        '<div class="fg"><label>Current Grade / Year <span class="req">*</span></label><select name="grade"><option value="">Select…</option><option value="grade10"' + (fdRaw('grade')==='grade10'?' selected':'') + '>Grade 10 , Year 1</option><option value="grade11"' + (fdRaw('grade')==='grade11'?' selected':'') + '>Grade 11 , Year 2</option><option value="grade12"' + (fdRaw('grade')==='grade12'?' selected':'') + '>Grade 12 , Year 3</option></select></div>' +
        '<div class="fg"><label>Expected Graduation Year</label><input type="text" name="gradYear" value="' + fd('gradYear') + '" placeholder="e.g. 2026"></div>' +
        '</div></div>' +
        '<div class="form-block"><div class="block-title">Academic Performance</div><div class="grid-2">' +
        '<div class="fg"><label>Overall GPA / Grade <span class="hint">(last term)</span></label><input type="text" name="gpa" value="' + fd('gpa') + '" placeholder="e.g. 96.5% or Excellent"></div>' +
        '<div class="fg"><label>Physics Grade <span class="hint">(last term)</span></label><input type="text" name="physicsGrade" value="' + fd('physicsGrade') + '" placeholder="e.g. 98%"></div>' +
        '<div class="fg"><label>Mathematics Grade <span class="hint">(last term)</span></label><input type="text" name="mathGrade" value="' + fd('mathGrade') + '" placeholder="e.g. 95%"></div>' +
        '<div class="fg"><label>Class Ranking <span class="hint">(if known)</span></label><input type="text" name="classRank" value="' + fd('classRank') + '" placeholder="e.g. 3rd of 120"></div>' +
        '</div></div>' +
        '<div class="form-block"><div class="block-title">Competitions & Activities</div>' +
        '<div class="fg"><label>Prior competitions, olympiads, or awards <span class="hint">(optional)</span></label><textarea name="awards" rows="4" placeholder="e.g. Regional Physics Olympiad 2024 , 2nd Place">' + fd('awards') + '</textarea></div>' +
        '<div class="fg" style="margin-top:.75rem"><label>Scientific clubs or extracurricular STEM activities</label><textarea name="activities" rows="3" placeholder="Robotics club, programming, research projects…">' + fd('activities') + '</textarea></div>' +
        '</div>';
    }

    else if (s.id === 'family') {
      body =
        '<div class="form-block"><div class="block-title">Parent / Guardian 1</div><div class="grid-2">' +
        '<div class="fg"><label>Full Name <span class="req">*</span></label><input type="text" name="parent1Name" value="' + fd('parent1Name') + '" placeholder="Full name"></div>' +
        '<div class="fg"><label>Occupation</label><input type="text" name="parent1Job" value="' + fd('parent1Job') + '" placeholder="Engineer, Doctor…"></div>' +
        '<div class="fg"><label>Phone Number <span class="req">*</span></label><input type="tel" name="parent1Phone" value="' + fd('parent1Phone') + '" placeholder="+20 100 000 0000"></div>' +
        '<div class="fg"><label>Email Address</label><input type="email" name="parent1Email" value="' + fd('parent1Email') + '" placeholder="parent@email.com"></div>' +
        '</div></div>' +
        '<div class="form-block"><div class="block-title">Parent / Guardian 2 <span style="font-size:.68rem;color:var(--text-3);font-weight:400;text-transform:none;letter-spacing:0">(optional)</span></div><div class="grid-2">' +
        '<div class="fg"><label>Full Name</label><input type="text" name="parent2Name" value="' + fd('parent2Name') + '" placeholder="Full name"></div>' +
        '<div class="fg"><label>Occupation</label><input type="text" name="parent2Job" value="' + fd('parent2Job') + '" placeholder="Occupation"></div>' +
        '<div class="fg"><label>Phone Number</label><input type="tel" name="parent2Phone" value="' + fd('parent2Phone') + '" placeholder="+20 100 000 0000"></div>' +
        '</div></div>' +
        '<div class="form-block"><div class="block-title">Additional Information</div><div class="grid-2">' +
        '<div class="fg"><label>Number of siblings</label><input type="number" name="siblings" value="' + fd('siblings') + '" min="0" max="20" placeholder="0"></div>' +
        '<div class="fg"><label>Family members in STEM?</label><select name="familyStem"><option value="">Select…</option><option value="yes"' + (fdRaw('familyStem')==='yes'?' selected':'') + '>Yes</option><option value="no"' + (fdRaw('familyStem')==='no'?' selected':'') + '>No</option></select></div>' +
        '<div class="fg col-span-2"><label>How did you hear about COMPASS?</label><select name="hearAbout"><option value="">Select…</option><option value="school"' + (fdRaw('hearAbout')==='school'?' selected':'') + '>School / Teacher</option><option value="friend"' + (fdRaw('hearAbout')==='friend'?' selected':'') + '>Friend / Classmate</option><option value="social"' + (fdRaw('hearAbout')==='social'?' selected':'') + '>Social Media</option><option value="club"' + (fdRaw('hearAbout')==='club'?' selected':'') + '>Physics Club directly</option><option value="other"' + (fdRaw('hearAbout')==='other'?' selected':'') + '>Other</option></select></div>' +
        '</div></div>';
    }

    else if (s.id === 'essay') {
      body =
        '<div class="form-block"><div class="block-title">Essay 1 , Motivation <span style="color:var(--red);font-size:.75rem">*</span></div>' +
        '<p style="font-size:.875rem;font-weight:600;color:var(--text-1);margin-bottom:.35rem">Why do you want to participate in COMPASS?</p>' +
        '<p style="font-size:.8rem;color:var(--text-2);margin-bottom:.9rem;line-height:1.7">Tell us what motivates you to compete, what you hope to achieve, and what you believe you can contribute. Be specific and genuine.</p>' +
        '<div class="fg"><textarea name="essay1" rows="9" placeholder="Write your response here…" oninput="onInput(this);countChars(this,600,\'essay1Count\')">' + fd('essay1') + '</textarea><div class="char-count" id="essay1Count">0 / 600</div></div></div>' +

        '<div class="form-block"><div class="block-title">Essay 2 , Scientific Thinking <span style="color:var(--red);font-size:.75rem">*</span></div>' +
        '<p style="font-size:.875rem;font-weight:600;color:var(--text-1);margin-bottom:.35rem">Describe a physics concept or phenomenon that genuinely fascinates you. Why does it fascinate you?</p>' +
        '<p style="font-size:.8rem;color:var(--text-2);margin-bottom:.9rem;line-height:1.7">Depth of thought matters more than breadth of knowledge. Show how you think about science.</p>' +
        '<div class="fg"><textarea name="essay2" rows="9" placeholder="Write your response here…" oninput="onInput(this);countChars(this,600,\'essay2Count\')">' + fd('essay2') + '</textarea><div class="char-count" id="essay2Count">0 / 600</div></div></div>' +

        '<div class="form-block"><div class="block-title">Essay 3 , Growth Mindset <span style="font-size:.66rem;color:var(--text-3);font-weight:400;text-transform:none;letter-spacing:0">(optional)</span></div>' +
        '<p style="font-size:.875rem;font-weight:600;color:var(--text-1);margin-bottom:.35rem">Describe a time you struggled with a difficult concept. How did you approach it, and what did you learn?</p>' +
        '<div class="fg"><textarea name="essay3" rows="7" placeholder="Write your response here… (optional)" oninput="onInput(this);countChars(this,400,\'essay3Count\')">' + fd('essay3') + '</textarea><div class="char-count" id="essay3Count">0 / 400</div></div></div>';
    }

    else if (s.id === 'problems') {
      body =
        '<div class="instructions-box"><strong>Instructions:</strong> Attempt all problems. Show full reasoning , partial solutions with clear thinking are valued. Use proper scientific notation and units where applicable.</div>' +

        '<div class="problem-block"><div class="prob-num">Problem 01 , Classical Mechanics</div>' +
        '<div class="prob-text">A ball is launched horizontally from a cliff of height <em>h = 80 m</em> with initial speed <em>v₀ = 15 m/s</em>. Ignoring air resistance (<em>g = 9.8 m/s²</em>):<br><br>(a) Find the time of flight.<br>(b) Find the horizontal range.<br>(c) Determine the magnitude and direction of velocity just before impact.</div>' +
        '<div class="prob-note">Show all working with units at each step.</div>' +
        '<div class="fg"><textarea name="prob1" rows="7" placeholder="Write your solution here…" oninput="onInput(this)">' + fd('prob1') + '</textarea></div></div>' +

        '<div class="problem-block"><div class="prob-num">Problem 02 , Electromagnetism</div>' +
        '<div class="prob-text">Two long parallel wires separated by <em>d = 10 cm</em> carry currents <em>I₁ = 3 A</em> and <em>I₂ = 5 A</em> in opposite directions.<br><br>(a) Find the magnetic force per unit length. Is it attractive or repulsive?<br>(b) Find the point between the wires where the net magnetic field is zero.</div>' +
        '<div class="prob-note">Use μ₀ = 4π × 10⁻⁷ T·m/A.</div>' +
        '<div class="fg"><textarea name="prob2" rows="7" placeholder="Write your solution here…" oninput="onInput(this)">' + fd('prob2') + '</textarea></div></div>' +

        '<div class="problem-block"><div class="prob-num">Problem 03 , Open-Ended Reasoning</div>' +
        '<div class="prob-text">Explain, using physical principles, why a spinning gyroscope resists changes to its orientation. What role does angular momentum play? Propose a real-world application where this property is critical.</div>' +
        '<div class="prob-note">There is no single correct answer , your reasoning is what matters.</div>' +
        '<div class="fg"><textarea name="prob3" rows="8" placeholder="Write your explanation here…" oninput="onInput(this)">' + fd('prob3') + '</textarea></div></div>' +

        '<div class="form-block"><div class="block-title">Supporting Work <span style="font-size:.66rem;color:var(--text-3);font-weight:400;text-transform:none;letter-spacing:0">(optional)</span></div>' +
        '<p style="font-size:.82rem;color:var(--text-2);margin-bottom:.9rem;line-height:1.65">Upload handwritten working or diagrams (PDF or image, max 10 MB).</p>' +
        '<div class="upload-zone" onclick="document.getElementById(\'workFile\').click()">' +
        '<input type="file" id="workFile" accept=".pdf,.png,.jpg,.jpeg">' +
        '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--blue-bright)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>' +
        '<div class="upload-title">Click to upload supporting work</div>' +
        '<div class="upload-sub">PDF, PNG, or JPG , max 10 MB</div>' +
        '</div></div>';
    }

    else if (s.id === 'review') {
      var d = formData;
      body =
        '<p style="font-size:.86rem;color:var(--text-2);margin-bottom:1.8rem;line-height:1.7">Review your application before submitting. Once submitted, it cannot be edited.</p>' +
        '<div class="form-block"><div class="review-group"><div class="review-group-title">Personal Information</div>' +
        '<div class="review-row"><span class="review-key">Full Name</span><span class="review-val">' + (d.firstName||',') + ' ' + (d.lastName||'') + '</span><a class="review-edit" href="#" onclick="goTo(0);return false;">Edit</a></div>' +
        '<div class="review-row"><span class="review-key">Date of Birth</span><span class="review-val">' + (d.dob||',') + '</span></div>' +
        '<div class="review-row"><span class="review-key">Email</span><span class="review-val">' + (d.email||',') + '</span></div>' +
        '<div class="review-row"><span class="review-key">Phone</span><span class="review-val">' + (d.phone||',') + '</span></div>' +
        '</div>' +
        '<div class="review-group"><div class="review-group-title">Education</div>' +
        '<div class="review-row"><span class="review-key">School</span><span class="review-val">' + (d.school||',') + '</span><a class="review-edit" href="#" onclick="goTo(1);return false;">Edit</a></div>' +
        '<div class="review-row"><span class="review-key">Grade</span><span class="review-val">' + (d.grade||',') + '</span></div>' +
        '<div class="review-row"><span class="review-key">GPA</span><span class="review-val">' + (d.gpa||',') + '</span></div>' +
        '</div>' +
        '<div class="review-group"><div class="review-group-title">Essays</div>' +
        '<div class="review-row"><span class="review-key">Essay 1</span><span class="review-val" style="color:var(--text-2);font-size:.8rem">' + (d.essay1 ? d.essay1.substring(0,100)+'…' : ', Not answered') + '</span><a class="review-edit" href="#" onclick="goTo(3);return false;">Edit</a></div>' +
        '<div class="review-row"><span class="review-key">Essay 2</span><span class="review-val" style="color:var(--text-2);font-size:.8rem">' + (d.essay2 ? d.essay2.substring(0,100)+'…' : ', Not answered') + '</span></div>' +
        '</div>' +
        '<div class="review-group"><div class="review-group-title">Physics Problems</div>' +
        '<div class="review-row"><span class="review-key">Problem 1</span><span class="review-val">' + (d.prob1?'Answered':'Not answered') + '</span><a class="review-edit" href="#" onclick="goTo(4);return false;">Edit</a></div>' +
        '<div class="review-row"><span class="review-key">Problem 2</span><span class="review-val">' + (d.prob2?'Answered':'Not answered') + '</span></div>' +
        '<div class="review-row"><span class="review-key">Problem 3</span><span class="review-val">' + (d.prob3?'Answered':'Not answered') + '</span></div>' +
        '</div></div>' +
        '<div class="consent-box"><p>By submitting this application, <strong>I confirm all information is accurate and truthful</strong>. I understand that misrepresentation may result in disqualification. I agree to abide by the COMPASS competition rules and the Physics Club code of conduct.</p></div>';
    }

    var prevBtn = idx > 0
      ? '<button class="btn-prev" onclick="navigate(-1)"><svg viewBox="0 0 24 24"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>Previous</button>'
      : '<div></div>';
    var nextBtn = idx < SECTIONS.length - 1
      ? '<button class="btn-next" onclick="navigate(1)">Next Section<svg viewBox="0 0 24 24"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg></button>'
      : '<button class="btn-submit-form" id="submitBtn" onclick="handleSubmit()"><svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>Submit Application</button>';

    main.innerHTML =
      '<div id="formView">' + eye + body +
      '<div class="form-nav">' + prevBtn + nextBtn + '</div></div>' +
      '<div class="success-view" id="successView">' +
      '<div class="success-icon"><svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg></div>' +
      '<div class="success-title">Application Submitted</div>' +
      '<p class="success-body">Your COMPASS 2026 application has been received. A confirmation will be sent to your email address. Good luck!</p>' +
      '<Link to={"/portal"} class="btn-back-dash">Back to Dashboard</Link>' +
      '</div>';

    main.querySelectorAll('input,select,textarea').forEach(function(el) {
      if (el.type === 'file') return;
      el.addEventListener('input', function() { onInput(el); });
      el.addEventListener('change', function() { onInput(el); });
    });

    var submitB = document.getElementById('submitBtn');
    if (submitB && !portalIsOpen) { submitB.disabled = true; submitB.title = 'Applications are closed'; }

    [['essay1','essay1Count',600],['essay2','essay2Count',600],['essay3','essay3Count',400],['trackReason','trackReasonCount',300]].forEach(function(item) {
      var el = main.querySelector('[name="' + item[0] + '"]');
      if (el && el.value) countChars(el, item[2], item[1]);
    });
  }

  // Submit
  async function handleSubmit() {
    if (!currentUser) return;
    var missing = SECTIONS.slice(0,-1).filter(function(s){ return completed.indexOf(s.id) === -1; });
    if (missing.length > 0) {
      alert('Please complete all required sections before submitting:\n\n' + missing.map(function(s){ return '• ' + s.label; }).join('\n'));
      goTo(SECTIONS.findIndex(function(s){ return s.id === missing[0].id; }));
      return;
    }
    if (completed.indexOf('review') === -1) completed.push('review');
    setAppStatus('submitted');
    try {
      await db.collection('applications').doc(currentUser.uid).set({
        formData, completedSections: completed, status: 'submitted',
        submittedAt: getFirestore.FieldValue.serverTimestamp(),
        applicantId: currentUser.uid, applicantEmail: currentUser.email,
        applicantName: currentUser.displayName || '',
      }, { merge: true });
      document.getElementById('formView').style.display    = 'none';
      document.getElementById('successView').style.display = 'block';
      document.getElementById('successView').scrollIntoView({ behavior: 'smooth' });
    } catch(e) {
      alert('Submission failed: ' + e.message + '\n\nPlease try again or contact us at physicsclub@octstem.edu.eg');
      setAppStatus("draft");
    }
  }
  useEffect(() => {
    window.onInput = onInput;
    window.countChars = countChars;
    window.selectTrack = selectTrack;
    window.goTo = goTo;
    window.navigate = navigate;
    window.handleSubmit = handleSubmit;

    return () => {
      delete window.onInput;
      delete window.countChars;
      delete window.selectTrack;
      delete window.goTo;
      delete window.navigate;
      delete window.handleSubmit;
    };
  }, []);

  return (
    <>
      <div className="topbar">
        <Link to={'/portal'} className="topbar-brand">
          <div className="topbar-logo"><img src={compassLogo} alt="COMPASS Logo" /></div>
        </Link>
        <div className="topbar-steps" id="topSteps"></div>
        <span className="topbar-pct" id="topPct">0%</span>
        <div className="topbar-right">
          <div className="save-badge"><div className="save-dot" id="saveDot"></div><span id="saveLabel">Saved</span></div>
          <Link to={'/portal'} className="btn-back-portal">
            <svg viewBox="0 0 24 24"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>Dashboard
          </Link>
        </div>
      </div>

      
      <div className="app-layout">
      

        <div>
          <div className="portal-closed-banner" id="portalClosedBanner">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
            Applications are currently closed. Your progress is saved but you cannot submit at this time.
          </div>
          <div className="auth-required" id="authRequired">
            <div className="auth-req-title">Sign In Required</div>
            <p className="auth-req-body">You must be signed in to access the application.</p>
            <Link to={'/portal'} className="btn-go-portal">Go to Portal</Link>
          </div>
          <main className="app-main" id="appMain"></main>
        </div>
      </div>
    </>
  )
}

export default Apply
