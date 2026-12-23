import { useEffect, useState } from 'react';
import { Routes, Route, Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { api, getToken, setToken } from './api.js';
import AdminPanel, { GoogleSignIn, JobsPanel, InterviewPanel } from './Extras.jsx';

const Page = ({ children }) => (
  <motion.main initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="page">
    {children}
  </motion.main>
);

function Nav() {
  const nav = useNavigate();
  const logged = !!getToken();
  return (
    <nav className="nav">
      <Link to="/" className="brand">CareerAI</Link>
      <div>
        {logged ? (
          <>
            <Link to="/dashboard">Dashboard</Link>
            <button className="ghost" onClick={() => { setToken(''); nav('/'); }}>Logout</button>
          </>
        ) : <Link to="/auth">Login</Link>}
      </div>
    </nav>
  );
}

function Landing() {
  return (
    <Page>
      <section className="hero">
        <motion.h1 initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6 }}>
          Find the career that fits you, and the path to get there.
        </motion.h1>
        <p>AI-powered career matching, skill-gap analysis, and a personal learning roadmap.</p>
        <Link className="btn" to="/auth">Get started</Link>
      </section>
    </Page>
  );
}

function Auth() {
  const nav = useNavigate();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const submit = async e => {
    e.preventDefault();
    try {
      const r = await api(`/auth/${mode}`, { method: 'POST', body: form });
      setToken(r.token);
      nav(r.hasProfile ? '/dashboard' : '/onboarding');
    } catch (ex) {
      setErr(ex.message);
    }
  };
  return (
    <Page>
      <form className="card narrow" onSubmit={submit}>
        <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
        <GoogleSignIn onDone={hp => nav(hp ? '/dashboard' : '/onboarding')} />
        {mode === 'signup' && <input placeholder="Name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />}
        <input type="email" placeholder="Email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required />
        <input type="password" placeholder="Password (min 6 characters)" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} required />
        {err && <p className="error">{err}</p>}
        <button className="btn">{mode === 'login' ? 'Login' : 'Sign up'}</button>
        <p className="link" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
          {mode === 'login' ? 'New here? Sign up' : 'Have an account? Login'}
        </p>
      </form>
    </Page>
  );
}

const STEPS = ['Background', 'Interests', 'Skills'];

function Onboarding() {
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [meta, setMeta] = useState({ skills: [], interests: [] });
  const [f, setF] = useState({ education: '', experience: '', interests: [], skills: [], workStyle: 'hybrid', hoursPerWeek: 5 });
  const [resume, setResume] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => { api('/meta').then(setMeta).catch(() => {}); }, []);

  const toggle = (key, v) => setF(p => ({ ...p, [key]: p[key].includes(v) ? p[key].filter(x => x !== v) : [...p[key], v] }));

  const detect = async () => {
    const { skills } = await api('/profile/extract', { method: 'POST', body: { text: resume } });
    setF(p => ({ ...p, skills: [...new Set([...p.skills, ...skills])] }));
  };

  const uploadResume = async e => {
    const file = e.target.files[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('resume', file);
    try {
      const res = await fetch('/api/profile/resume', { method: 'POST', headers: { Authorization: `Bearer ${getToken()}` }, body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setF(p => ({ ...p, skills: [...new Set([...p.skills, ...data.skills])] }));
    } catch (ex) { setErr(ex.message); }
  };

  const save = async () => {
    try { await api('/profile', { method: 'PUT', body: f }); nav('/dashboard'); }
    catch (e) { setErr(e.message); }
  };

  return (
    <Page>
      <div className="card wide">
        <div className="steps">{STEPS.map((s, i) => <span key={s} className={i <= step ? 'on' : ''}>{i + 1}. {s}</span>)}</div>
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
            {step === 0 && (
              <>
                <label>Education<input value={f.education} onChange={e => setF({ ...f, education: e.target.value })} placeholder="e.g. B.Tech Computer Science, 3rd year" /></label>
                <label>Experience<textarea rows="3" value={f.experience} onChange={e => setF({ ...f, experience: e.target.value })} placeholder="Internships, projects, part-time work" /></label>
                <label>Hours per week you can learn: {f.hoursPerWeek}
                  <input type="range" min="1" max="40" value={f.hoursPerWeek} onChange={e => setF({ ...f, hoursPerWeek: +e.target.value })} />
                </label>
              </>
            )}
            {step === 1 && (
              <div className="chips">
                {meta.interests.map(i => (
                  <button key={i} className={f.interests.includes(i) ? 'chip on' : 'chip'} onClick={() => toggle('interests', i)}>{i}</button>
                ))}
              </div>
            )}
            {step === 2 && (
              <>
                <div className="chips">
                  {meta.skills.map(s => (
                    <button key={s} className={f.skills.includes(s) ? 'chip on' : 'chip'} onClick={() => toggle('skills', s)}>{s}</button>
                  ))}
                </div>
                <label>Upload resume (PDF or DOCX, up to 5 MB)<input type="file" accept=".pdf,.docx" onChange={uploadResume} /></label>
                <label>Or paste your resume text and we will detect your skills
                  <textarea rows="4" value={resume} onChange={e => setResume(e.target.value)} />
                </label>
                <button className="ghost" onClick={detect}>Detect skills</button>
              </>
            )}
          </motion.div>
        </AnimatePresence>
        {err && <p className="error">{err}</p>}
        <div className="row">
          <button className="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
          {step < 2
            ? <button className="btn" onClick={() => setStep(step + 1)}>Next</button>
            : <button className="btn" onClick={save}>See my matches</button>}
        </div>
      </div>
    </Page>
  );
}

function Dashboard() {
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!getToken()) { nav('/auth'); return; }
    api('/dashboard').then(setD).catch(e => {
      if (e.message.includes('onboarding')) nav('/onboarding');
      else { setToken(''); nav('/auth'); }
    });
  }, []);

  const choose = async slug => {
    try {
      const roadmap = await api('/roadmap', { method: 'POST', body: { slug } });
      setD(p => ({ ...p, roadmap }));
    } catch (e) { setErr(e.message); }
  };

  const toggleStep = async i => {
    const roadmap = await api(`/roadmap/step/${i}`, { method: 'PATCH' });
    setD(p => ({ ...p, roadmap }));
  };

  const send = async e => {
    e.preventDefault();
    if (!msg.trim()) return;
    const text = msg;
    setMsg('');
    try {
      const reply = await api('/chat', { method: 'POST', body: { message: text } });
      setD(p => ({ ...p, messages: [...p.messages, { role: 'user', text }, reply] }));
    } catch (ex) { setErr(ex.message); }
  };

  if (!d) return <Page><p className="center">Loading your matches...</p></Page>;

  const top = d.recommendations[0];
  const done = d.roadmap ? d.roadmap.steps.filter(s => s.done).length : 0;
  const total = d.roadmap ? d.roadmap.steps.length : 0;

  return (
    <Page>
      <h2>Your career matches</h2>
      <div className="grid">
        {d.recommendations.map((c, i) => (
          <motion.div key={c.slug} className="card" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}>
            <h3>{c.title}</h3>
            <p className="muted small">{c.description}</p>
            <div className="bar"><motion.span initial={{ width: 0 }} animate={{ width: `${c.score}%` }} transition={{ duration: 1 }} /></div>
            <p><b>{c.score}% match</b> · ₹{c.salaryINR} LPA · {c.outlook}</p>
            <p className="small muted">Missing: {c.gaps.slice(0, 4).join(', ') || 'none, you are ready'}</p>
            <button className="btn small" onClick={() => choose(c.slug)}>Make this my goal</button>
          </motion.div>
        ))}
      </div>

      <div className="card">
        <h3>Skill gap: {top.title}</h3>
        {top.requiredSkills.map(s => {
          const got = top.matched.includes(s.name);
          return (
            <div key={s.name} className="gap-row">
              <span>{s.name}</span>
              <div className="bar"><motion.span className={got ? 'ok' : 'miss'} initial={{ width: 0 }} animate={{ width: `${s.weight * 10}%` }} transition={{ duration: 0.8 }} /></div>
              <small className="muted">{got ? 'You have it' : 'To learn'}</small>
            </div>
          );
        })}
      </div>

      <div className="card">
        <h3>Your roadmap {d.roadmap && `· ${d.roadmap.title}`}</h3>
        {!d.roadmap
          ? <p className="muted">Choose a goal above and your week-by-week roadmap will appear here.</p>
          : <>
              <p className="small muted">{done} of {total} steps complete</p>
              {d.roadmap.steps.map((s, i) => (
                <label key={i} className={`step ${s.done ? 'done' : ''}`}>
                  <input type="checkbox" checked={s.done} onChange={() => toggleStep(i)} />
                  <span><b>Week {s.week}:</b> {s.title} <span className="muted">· {s.resource}</span></span>
                </label>
              ))}
            </>}
      </div>

      <JobsPanel />
      <InterviewPanel slug={d.roadmap?.career || top.slug} />
      <div className="card">
        <h3>AI mentor</h3>
        <div className="chat">
          {d.messages.length === 0 && <p className="muted small">Ask about careers, skills, interviews or your roadmap.</p>}
          {d.messages.map((m, i) => <div key={i} className={`bubble ${m.role}`}>{m.text}</div>)}
        </div>
        <form className="row" onSubmit={send}>
          <input value={msg} onChange={e => setMsg(e.target.value)} placeholder="e.g. How do I prepare for a React interview?" />
          <button className="btn">Send</button>
        </form>
        {err && <p className="error">{err}</p>}
      </div>
    </Page>
  );
}

export default function App() {
  const loc = useLocation();
  return (
    <>
      <Nav />
      <AnimatePresence mode="wait">
        <Routes location={loc} key={loc.pathname}>
          <Route path="/" element={<Landing />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/admin" element={<AdminPanel />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </AnimatePresence>
    </>
  );
}
