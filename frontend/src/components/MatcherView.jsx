import { useEffect, useState } from "react";
import { api } from "../api";

const emptyForm = {
  display_name: "",
  role_desired: "",
  skills: "",
  timezone: "",
  availability_hours: 15,
  event_id: "",
};

export default function MatcherView({
  event,
  events,
  profiles,
  activeProfileId,
  onProfileChange,
  onProfileCreated,
  onProfileSaved,
  onProfilesChanged,
  onError,
}) {
  const [matches, setMatches] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [inviteId, setInviteId] = useState(null);
  const [note, setNote] = useState("");
  const [sentIds, setSentIds] = useState([]);

  useEffect(() => {
    if (!activeProfileId) {
      setMatches([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api.getMatches(activeProfileId)
      .then((result) => { if (!cancelled) setMatches(result); })
      .catch((err) => { if (!cancelled) onError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [activeProfileId, profiles, onError]);

  function openCreate() {
    setEditingId(null);
    setForm({ ...emptyForm, event_id: String(event.id) });
    setShowForm(true);
  }

  function openEdit(profile) {
    setEditingId(profile.id);
    setForm({
      display_name: profile.display_name,
      role_desired: profile.role_desired,
      skills: profile.skills.join(", "),
      timezone: profile.timezone,
      availability_hours: profile.availability_hours,
      event_id: String(profile.event_id),
    });
    setShowForm(true);
  }

  async function submitProfile(eventSubmit) {
    eventSubmit.preventDefault();
    setSaving(true);
    const payload = {
      display_name: form.display_name,
      role_desired: form.role_desired,
      skills: form.skills.split(","),
      timezone: form.timezone,
      availability_hours: Number(form.availability_hours),
    };
    try {
      if (editingId) {
        const updated = await api.updateProfile(editingId, {
          ...payload,
          event_id: Number(form.event_id),
        });
        await onProfileSaved(updated);
      } else {
        const created = await api.createProfile({
          ...payload,
          event_id: Number(form.event_id),
        });
        await onProfileCreated(created);
      }
      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm);
    } catch (err) {
      onError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function removeProfile(profile) {
    if (!window.confirm(`Delete profile "${profile.display_name}" and its team requests?`)) return;
    try {
      await api.deleteProfile(profile.id);
      await onProfilesChanged();
      if (editingId === profile.id) setShowForm(false);
    } catch (err) {
      onError(err.message);
    }
  }

  async function sendInvite(candidateId) {
    try {
      await api.createRequest({
        event_id: event.id,
        from_profile_id: Number(activeProfileId),
        to_profile_id: candidateId,
        note,
      });
      setSentIds((ids) => [...ids, candidateId]);
      setInviteId(null);
      setNote("");
    } catch (err) {
      onError(err.message);
    }
  }

  if (!event) {
    return <EmptyState title="Create or choose an event first" text="Add your hackathon under Events, then you can create its participant profiles." />;
  }

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-xl font-bold text-ink">Find your event teammates</h2><p className="mt-1 text-sm text-muted">Profiles and matches for {event.name}.</p></div>
        <button onClick={openCreate} className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-600">+ Add Profile</button>
      </div>

      {showForm && (
        <form onSubmit={submitProfile} className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="font-bold text-ink">{editingId ? "Edit participant profile" : "Add a participant profile"}</h3>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-muted hover:bg-slate-50">Cancel</button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Display name"><input required maxLength="100" value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} placeholder="Participant name" className="form-input" /></Field>
            <Field label="Role desired"><input required maxLength="80" value={form.role_desired} onChange={(e) => setForm({ ...form, role_desired: e.target.value })} placeholder="Frontend, Backend, Designer…" className="form-input" /></Field>
            <Field label="Skills (comma separated)"><input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} placeholder="React, Python, Figma" className="form-input" /></Field>
            <Field label="Timezone"><input required maxLength="80" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} placeholder="Your timezone" className="form-input" /></Field>
            <Field label="Availability (hours)"><input required type="number" min="1" max="168" value={form.availability_hours} onChange={(e) => setForm({ ...form, availability_hours: e.target.value })} className="form-input" /></Field>
            {editingId && <Field label="Assigned event"><select required value={form.event_id} onChange={(e) => setForm({ ...form, event_id: e.target.value })} className="form-input">{events.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>}
          </div>
          <button disabled={saving} className="mt-5 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-600 disabled:opacity-60">{saving ? "Saving…" : editingId ? "Save profile" : "Add profile"}</button>
        </form>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <label htmlFor="active-profile" className="text-sm font-semibold text-ink">Acting as profile</label>
        <select id="active-profile" value={activeProfileId} onChange={(e) => onProfileChange(e.target.value)} className="min-w-52 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-ink">
          {profiles.length === 0 && <option value="">No profiles yet</option>}
          {profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.display_name} · {profile.role_desired}</option>)}
        </select>
        <span className="text-xs text-muted">{profiles.length} participant{profiles.length === 1 ? "" : "s"}</span>
      </div>

      {!profiles.length ? (
        <EmptyState title="Add the first participant" text="Create a profile for yourself or a teammate. Your event members are editable and can be assigned to another event later." />
      ) : (
        <div className="mb-8">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">Event participants</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {profiles.map((profile) => (
              <article key={profile.id} className={`rounded-2xl border bg-white p-4 shadow-sm ${String(profile.id) === activeProfileId ? "border-brand/50 ring-1 ring-brand/10" : "border-slate-200"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-50 text-xs font-bold text-brand">{initials(profile.display_name)}</div>
                    <div className="min-w-0"><h4 className="truncate text-sm font-bold text-ink">{profile.display_name}</h4><p className="truncate text-xs text-muted">{profile.role_desired}</p></div>
                  </div>
                  <button onClick={() => onProfileChange(String(profile.id))} className="shrink-0 rounded-lg bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-violet-50 hover:text-brand">Act as</button>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">{profile.skills.map((skill) => <span key={skill} className="rounded-full bg-slate-100 px-2 py-1 text-[11px] text-slate-600">{skill}</span>)}</div>
                <p className="mt-3 text-xs text-muted">{profile.timezone} · {profile.availability_hours} hours</p>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => openEdit(profile)} className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-ink hover:border-brand hover:text-brand">Edit profile</button>
                  <button onClick={() => removeProfile(profile)} className="rounded-lg border border-red-100 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50">Delete</button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {profiles.length > 0 && (
        <>
          <div className="mb-4"><h3 className="text-xl font-bold text-ink">Ranked matches</h3><p className="mt-1 text-sm text-muted">Scored on complementary roles, shared and new skills, and availability.</p></div>
          {loading && <p className="py-8 text-center text-sm text-muted">Finding great matches…</p>}
          {!loading && matches.length === 0 && <EmptyState title="No other teammates yet" text="Add another participant profile to compare skills and send an invitation." />}
          {!loading && matches.length > 0 && (
            <div className="grid gap-4 lg:grid-cols-2">
              {matches.map((match) => (
                <article key={match.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100 text-sm font-bold text-brand">{initials(match.display_name)}</div>
                      <div><h4 className="font-bold text-ink">{match.display_name}</h4><p className="mt-0.5 text-sm text-muted">{match.role_desired}</p></div>
                    </div>
                    <div className={`min-w-16 rounded-xl px-3 py-2 text-center ${match.score >= 70 ? "bg-emerald-50 text-emerald-700" : "bg-violet-50 text-brand"}`}><span className="block text-lg font-bold leading-none">{match.score}</span><span className="mt-1 block text-[10px] font-bold uppercase tracking-wide">Match</span></div>
                  </div>
                  <p className="mt-4 text-sm leading-6 text-slate-600">{match.reason}.</p>
                  <div className="mt-4 grid grid-cols-3 gap-3" aria-label="Match score breakdown">
                    <ScoreBreakdown label="Role fit" score={match.role_score} maximum={40} />
                    <ScoreBreakdown label="Skills" score={match.skill_score} maximum={40} />
                    <ScoreBreakdown label="Availability" score={match.availability_score} maximum={20} />
                  </div>
                  {match.missing_skills_filled.length > 0 && (
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-600">Brings:</span>
                      {match.missing_skills_filled.slice(0, 4).map((skill) => <span key={skill} className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">{skill}</span>)}
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">{match.skills.map((skill) => <span key={skill} className={`rounded-full px-2.5 py-1 text-xs font-medium ${match.overlapping_skills.includes(skill) ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-600"}`}>{skill}</span>)}</div>
                  <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"><span>{match.timezone}</span><span>{match.availability_hours} hrs available</span>{match.complementary_role && <span className="font-semibold text-emerald-700">Complementary role</span>}</div>
                  {sentIds.includes(match.id) ? (
                    <div className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-center text-sm font-semibold text-emerald-700">Invitation sent</div>
                  ) : inviteId === match.id ? (
                    <div className="mt-5 space-y-2"><textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength="500" rows="2" placeholder="Add a note (optional)" className="form-input resize-y" /><div className="flex justify-end gap-2"><button onClick={() => setInviteId(null)} className="rounded-lg px-3 py-2 text-sm font-semibold text-muted">Cancel</button><button onClick={() => sendInvite(match.id)} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-600">Send invite</button></div></div>
                  ) : (
                    <button onClick={() => setInviteId(match.id)} className="mt-5 w-full rounded-xl border border-brand/20 bg-violet-50/60 px-4 py-2.5 text-sm font-semibold text-brand hover:bg-violet-100">Invite to Team <span aria-hidden="true">↗</span></button>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Field({ label, children }) {
  return <label className="block text-xs font-semibold text-slate-600">{label}<span className="mt-1.5 block">{children}</span></label>;
}

function ScoreBreakdown({ label, score, maximum }) {
  const fill = `${Math.max(0, Math.min(100, (score / maximum) * 100))}%`;
  return (
    <div>
      <div className="mb-1 flex justify-between gap-1 text-[10px] font-semibold text-slate-500">
        <span>{label}</span>
        <span>{score}/{maximum}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${label}: ${score} out of ${maximum}`}>
        <div className="h-full rounded-full bg-brand" style={{ width: fill }} />
      </div>
    </div>
  );
}

function EmptyState({ title, text }) {
  return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center"><div className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full bg-violet-50 text-lg text-brand">✳</div><h3 className="font-bold text-ink">{title}</h3><p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted">{text}</p></div>;
}

function initials(name) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}
