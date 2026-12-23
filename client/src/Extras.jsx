import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { api, getToken, setToken } from './api.js';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

export function GoogleSignIn({ onDone }) {
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!CLIENT_ID) return;
    const render = () => {
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: async ({ credential }) => {
          try {
            const r = await api('/auth/google', { method: 'POST', body: { credential } });
            setToken(r.token);
            onDone(r.hasProfile);
          } catch (e) { setErr(e.message); }
        }
      });
      window.google.accounts.id.renderButton(document.getElementById('gsi-btn'), { theme: 'filled_black', size: 'large', width: 360 });
    };
    if (window.google) return render();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = render;
    document.body.appendChild(s);
  }, []);
  if (!CLIENT_ID) return <p className="muted small">Google sign-in is off until VITE_GOOGLE_CLIENT_ID is set.</p>;
  return (
    <>
      <div id="gsi-btn" style={{ display: 'flex', justifyContent: 'center' }} />
      {err && <p className="error">{err}</p>}
    </>
  );
}

export function JobsPanel() {
  const [jobs, setJobs] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/jobs').then(setJobs).catch(e => setErr(e.message)); }, []);
  if (err) return <div className="card"><p className="error">{err}</p></div>;
  if (!jobs) return null;
  return (
    <div className="card">
      <h3>Jobs and internships that match you</h3>
      {jobs.map((j, i) => (
        <motion.div key={j._id} className="job" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.05 }}>
          <div>
            <b>{j.title}</b> <span className="muted small">· {j.company} · {j.location}</span>
            <div className="small muted">Uses: {j.skills.join(', ')} · Missing: {j.missing.join(', ') || 'none'}</div>
          </div>
          <b>{j.fit}%</b>
        </motion.div>
      ))}
    </div>
  );
}

export function InterviewPanel({ slug }) {
  const [qs, setQs] = useState([]);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [ai, setAi] = useState(null);
  const [aiErr, setAiErr] = useState('');
  useEffect(() => {
    if (!slug) return;
    setResult(null);
    setAi(null);
    setAnswers({});
    api(`/interview/${slug}`).then(r => setQs(r.questions)).catch(() => setQs([]));
  }, [slug]);
  const submit = async () => {
    const res = await api('/interview/evaluate', { method: 'POST', body: { slug, answers: qs.map((_, i) => answers[i] || '') } });
    setResult(res);
  };
  const aiGrade = async () => {
    setAiErr('');
    try {
      setAi(await api('/interview/ai-grade', { method: 'POST', body: { slug, answers: qs.map((_, i) => answers[i] || '') } }));
    } catch (e) { setAiErr(e.message); }
  };
  if (!slug || !qs.length) return null;
  return (
    <div className="card">
      <h3>Mock interview · {slug.replace(/-/g, ' ')}</h3>
      {qs.map((q, i) => (
        <label key={i}>{q}
          <textarea rows="3" value={answers[i] || ''} onChange={e => setAnswers({ ...answers, [i]: e.target.value })} />
        </label>
      ))}
      <button className="btn" onClick={submit}>Get feedback</button>{' '}
      <button className="ghost" onClick={aiGrade}>AI grade</button>
      {aiErr && <p className="error small">{aiErr}</p>}
      {ai && (
        <div className="feedback">
          <p><b>AI overall: {ai.overall}%</b></p>
          {ai.items.map((it, i) => <p key={i} className="small">AI Q{i + 1}: {it.score}% · {it.feedback}</p>)}
        </div>
      )}
      {result && (
        <div className="feedback">
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }}><b>Overall: {result.overall}%</b></motion.p>
          {result.items.map((it, i) => (
            <p key={i} className="small">Q{i + 1}: {it.score}% · {it.missing.length ? `Could also mention: ${it.missing.join(', ')}` : 'Strong answer'}</p>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdminPanel() {
  const [stats, setStats] = useState(null);
  const [msg, setMsg] = useState('');
  const [f, setF] = useState({ slug: '', title: '', description: '', salaryINR: '', outlook: '', skills: 'javascript:10' });
  const load = () => api('/admin/stats').then(setStats).catch(e => setMsg(e.message));
  useEffect(() => { if (getToken()) load(); else setMsg('Please log in first'); }, []);

  const addCareer = async e => {
    e.preventDefault();
    try {
      const requiredSkills = f.skills.split(',').map(s => {
        const [name, w] = s.split(':');
        return { name: name.trim().toLowerCase(), weight: Number(w) || 5 };
      });
      await api('/admin/careers', { method: 'POST', body: { ...f, slug: f.slug.trim(), requiredSkills, interests: [], courses: [] } });
      setMsg('Career saved');
      load();
    } catch (ex) { setMsg(ex.message); }
  };
  const remove = async slug => { await api(`/admin/careers/${slug}`, { method: 'DELETE' }); load(); };

  return (
    <main className="page">
      <h2>Admin</h2>
      {msg && <p className={msg === 'Career saved' ? 'small' : 'error'}>{msg}</p>}
      {stats && <div className="card"><p>Users: <b>{stats.users}</b> · Profiles: <b>{stats.profiles}</b> · Jobs: <b>{stats.jobs}</b></p></div>}
      {stats && (
        <div className="card">
          <h3>Careers</h3>
          {stats.careers.map(c => (
            <div key={c.slug} className="job"><span>{c.title}</span><button className="ghost small" onClick={() => remove(c.slug)}>Delete</button></div>
          ))}
        </div>
      )}
      <form className="card" onSubmit={addCareer}>
        <h3>Add or update a career</h3>
        {['slug', 'title', 'description', 'salaryINR', 'outlook'].map(k => (
          <label key={k}>{k}<input value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} required={k !== 'description'} /></label>
        ))}
        <label>Skills (name:weight, comma separated)<input value={f.skills} onChange={e => setF({ ...f, skills: e.target.value })} /></label>
        <button className="btn">Save career</button>
      </form>
    </main>
  );
}
