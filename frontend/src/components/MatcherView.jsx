import { useEffect, useMemo, useState } from "react";
import { api } from "../api";

const emptyForm = {
  display_name: "",
  role_desired: "",
  skills: "",
  timezone: "",
  availability_hours: 15,
  event_id: "",
};
const defaultRoles = [
  "Frontend Developer",
  "Backend Developer",
  "Full-Stack Developer",
  "AI/ML Engineer",
  "UI/UX Designer",
  "DevOps Engineer",
  "Product / Pitch",
];
const defaultTimezones = [
  "UTC",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Australia/Sydney",
];
const fallbackSkills = ["react", "python", "javascript", "typescript", "figma", "sql", "fastapi", "docker"];

export default function MatcherView({
  event,
  events,
  profiles,
  activeProfileId,
  teamRequests,
  onProfileChange,
  onProfileCreated,
  onProfileSaved,
  onProfilesChanged,
  onRequestsChanged,
  onError,
}) {
  const [matches, setMatches] = useState([]);
  const [team, setTeam] = useState(null);
  const [options, setOptions] = useState({ roles: defaultRoles, timezones: defaultTimezones, skill_suggestions: fallbackSkills });
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [inviteId, setInviteId] = useState(null);
  const [note, setNote] = useState("");
  const [inviteErrors, setInviteErrors] = useState({});
  const [matchError, setMatchError] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [skillFilter, setSkillFilter] = useState("");

  useEffect(() => {
    api.getProfileOptions()
      .then(setOptions)
      .catch((err) => onError(err.message));
  }, [onError]);

  useEffect(() => {
    if (!activeProfileId) {
      setMatches([]);
      setTeam(null);
      setMatchError("");
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setMatchError("");
    Promise.all([api.getMatches(activeProfileId), api.getTeam(activeProfileId)])
      .then(([matchResults, teamResult]) => {
        if (cancelled) return;
        setMatches(matchResults);
        setTeam(teamResult);
      })
      .catch((err) => { if (!cancelled) setMatchError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [activeProfileId, event?.id, profiles]);

  const allRoles = useMemo(
    () => [...new Set([...options.roles, ...profiles.map((profile) => canonicalRole(profile.role_desired))])],
    [options.roles, profiles],
  );
  const allSkills = useMemo(
    () => [...new Set(profiles.flatMap((profile) => profile.skills.map(canonicalSkill)))].sort(),
    [profiles],
  );
  const normalizedSearch = search.trim().toLowerCase();
  const matchesFilter = (person) => {
    const text = `${person.display_name} ${person.role_desired} ${person.skills.join(" ")}`.toLowerCase();
    return (!normalizedSearch || text.includes(normalizedSearch))
      && (!roleFilter || canonicalRole(person.role_desired) === roleFilter)
      && (!skillFilter || person.skills.some((skill) => canonicalSkill(skill) === skillFilter));
  };
  const visibleMatches = matches.filter(matchesFilter);
  const visibleProfiles = profiles.filter(matchesFilter);

  function openCreate() {
    setEditingId(null);
    setForm({ ...emptyForm, event_id: String(event.id) });
    setShowForm(true);
  }

  function openEdit(profile) {
    setEditingId(profile.id);
    setForm({
      display_name: profile.display_name,
      role_desired: canonicalRole(profile.role_desired),
      skills: profile.skills.join(", "),
      timezone: canonicalTimezone(profile.timezone),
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
      setInviteErrors((errors) => ({ ...errors, [candidateId]: "" }));
      setInviteId(null);
      setNote("");
      await onRequestsChanged();
    } catch (err) {
      setInviteErrors((errors) => ({ ...errors, [candidateId]: err.message }));
    }
  }

  if (!event) {
    return <EmptyState title="Create or choose an event first" text="Add your hackathon under Events, then you can create its participant profiles." />;
  }

  function inviteStateFor(candidateId) {
    const related = teamRequests.filter(
      (request) => (
        (request.from_profile_id === Number(activeProfileId) && request.to_profile_id === candidateId)
        || (request.to_profile_id === Number(activeProfileId) && request.from_profile_id === candidateId)
      ),
    );
    return related.find((request) => request.status === "accepted")
      || related.find((request) => request.status === "pending")
      || related[0]
      || null;
  }

  function addSuggestedSkill(skill) {
    const current = form.skills.split(",").map((item) => item.trim()).filter(Boolean);
    if (!current.some((item) => canonicalSkill(item) === skill)) {
      setForm((value) => ({ ...value, skills: [...current, skill].join(", ") }));
    }
  }

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-xl font-bold text-ink">Find your event teammates</h2><p className="mt-1 text-sm text-slate-700">Profiles and matches for {event.name}.</p></div>
        <button onClick={openCreate} className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-600">+ Add Profile</button>
      </div>

      {showForm && (
        <form onSubmit={submitProfile} className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="font-bold text-ink">{editingId ? "Edit participant profile" : "Add a participant profile"}</h3>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Display name"><input required maxLength="100" value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} placeholder="Participant name" className="form-input" /></Field>
            <Field label="Role desired"><select required value={form.role_desired} onChange={(e) => setForm({ ...form, role_desired: e.target.value })} className="form-input"><option value="">Choose a role</option>{form.role_desired && !options.roles.includes(form.role_desired) && <option value={form.role_desired}>{form.role_desired} (current value)</option>}{options.roles.map((role) => <option key={role} value={role}>{role}</option>)}</select></Field>
            <Field label="Skills (comma separated)"><input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} placeholder="React, Python, Figma" className="form-input" /></Field>
            <Field label="Timezone"><select required value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} className="form-input"><option value="">Choose a timezone</option>{form.timezone && !options.timezones.includes(form.timezone) && <option value={form.timezone}>{form.timezone} (current value)</option>}{options.timezones.map((timezone) => <option key={timezone} value={timezone}>{timezone}</option>)}</select></Field>
            <Field label="Availability (hours)"><input required type="number" min="1" max="168" value={form.availability_hours} onChange={(e) => setForm({ ...form, availability_hours: e.target.value })} className="form-input" /></Field>
            {editingId && <Field label="Assigned event"><select required value={form.event_id} onChange={(e) => setForm({ ...form, event_id: e.target.value })} className="form-input">{events.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-slate-700">Suggested skills:</span>
            {options.skill_suggestions.map((skill) => <button key={skill} type="button" onClick={() => addSuggestedSkill(skill)} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-brand hover:text-brand">{skill}</button>)}
          </div>
          <button disabled={saving} className="mt-5 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-600 disabled:opacity-60">{saving ? "Saving…" : editingId ? "Save profile" : "Add profile"}</button>
        </form>
      )}

      <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <Field label="Search participants and matches"><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, role, or skill" className="form-input" /></Field>
        <Field label="Filter by role"><select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="form-input"><option value="">All roles</option>{allRoles.map((role) => <option key={role} value={role}>{role}</option>)}</select></Field>
        <Field label="Filter by skill"><select value={skillFilter} onChange={(e) => setSkillFilter(e.target.value)} className="form-input"><option value="">All skills</option>{allSkills.map((skill) => <option key={skill} value={skill}>{skill}</option>)}</select></Field>
      </div>

      {profiles.length > 0 && (
        <section className="mb-8">
          <div className="mb-4"><h3 className="text-xl font-bold text-ink">Ranked matches</h3><p className="mt-1 text-sm text-slate-700">Scored on complementary roles, shared and new skills, and timezone/availability overlap.</p></div>
          {matchError && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{matchError}</p>}
          {loading && <p className="py-6 text-center text-sm text-slate-700">Finding great matches…</p>}
          {!loading && matches.length === 0 && <EmptyState title="No other teammates yet" text="Add another participant profile to compare skills and send an invitation." />}
          {!loading && matches.length > 0 && visibleMatches.length === 0 && <EmptyState title="No matches fit these filters" text="Try clearing a search term or changing the role and skill filters." />}
          {!loading && visibleMatches.length > 0 && (
            <div className="grid gap-4 lg:grid-cols-2">
              {visibleMatches.map((match) => {
                const requestState = inviteStateFor(match.id);
                const relatedSkills = team?.missing_skills.filter((skill) => match.skills.includes(skill)) || [];
                const fillsRole = team?.missing_roles.includes(canonicalRole(match.role_desired)) || false;
                const accepted = match.already_teammate || requestState?.status === "accepted";
                const pending = requestState?.status === "pending";
                return (
                  <article key={match.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100 text-sm font-bold text-brand">{initials(match.display_name)}</div>
                        <div><h4 className="font-bold text-ink">{match.display_name}</h4><p className="mt-0.5 text-sm text-slate-700">{match.role_desired}</p></div>
                      </div>
                      <div className={`min-w-16 rounded-xl px-3 py-2 text-center ${match.score >= 70 ? "bg-emerald-50 text-emerald-800" : "bg-violet-50 text-brand"}`}><span className="block text-lg font-bold leading-none">{match.score}</span><span className="mt-1 block text-xs font-bold uppercase tracking-wide">Match</span></div>
                    </div>
                    <p className="mt-4 text-sm leading-6 text-slate-700">{match.reason}.</p>
                    <div className="mt-4 grid grid-cols-3 gap-3" aria-label="Match score breakdown">
                      <ScoreBreakdown label="Role fit" score={match.role_score} maximum={40} />
                      <ScoreBreakdown label="Skills" score={match.skill_score} maximum={40} />
                      <ScoreBreakdown label="Availability" score={match.availability_score} maximum={20} />
                    </div>
                    {match.missing_skills_filled.length > 0 && (
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-700">Brings:</span>
                        {match.missing_skills_filled.slice(0, 4).map((skill) => <span key={skill} className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">{skill}</span>)}
                      </div>
                    )}
                    {(fillsRole || relatedSkills.length > 0) && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-amber-900">Fills team gap:</span>
                        {fillsRole && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900">{canonicalRole(match.role_desired)}</span>}
                        {relatedSkills.slice(0, 4).map((skill) => <span key={skill} className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900">{skill}</span>)}
                      </div>
                    )}
                    <div className="mt-4 flex flex-wrap gap-2">{match.skills.map((skill) => <span key={skill} className={`rounded-full px-2.5 py-1 text-xs font-medium ${match.overlapping_skills.includes(skill) ? "bg-indigo-50 text-indigo-800" : "bg-slate-100 text-slate-700"}`}>{skill}</span>)}</div>
                    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700"><span>{match.timezone}</span><span>{match.availability_hours} hrs available</span>{match.complementary_role && <span className="font-semibold text-emerald-800">Complementary role</span>}</div>
                    {accepted ? (
                      <div className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-center text-sm font-semibold text-emerald-800">Already on your team</div>
                    ) : pending ? (
                      <div className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-center text-sm font-semibold text-amber-900">Invitation pending</div>
                    ) : inviteId === match.id ? (
                      <div className="mt-5 space-y-2">
                        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength="500" rows="2" placeholder="Add a note (optional)" className="form-input resize-y" aria-label={`Invitation note for ${match.display_name}`} />
                        <div className="flex justify-end gap-2"><button onClick={() => { setInviteId(null); setInviteErrors((errors) => ({ ...errors, [match.id]: "" })); }} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700">Cancel</button><button onClick={() => sendInvite(match.id)} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-600">Send invite</button></div>
                        {inviteErrors[match.id] && <p role="alert" className="text-sm font-medium text-red-800">{inviteErrors[match.id]}</p>}
                      </div>
                    ) : (
                      <>
                        <button onClick={() => { setInviteId(match.id); setInviteErrors((errors) => ({ ...errors, [match.id]: "" })); }} className="mt-5 w-full rounded-xl border border-brand/20 bg-violet-50/60 px-4 py-2.5 text-sm font-semibold text-brand hover:bg-violet-100">Invite to Team <span aria-hidden="true">↗</span></button>
                        {inviteErrors[match.id] && <p role="alert" className="mt-2 text-sm font-medium text-red-800">{inviteErrors[match.id]}</p>}
                      </>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {!profiles.length ? (
        <EmptyState title="Add the first participant" text="Create a profile for yourself or a teammate. Your event members are editable and can be assigned to another event later." />
      ) : (
        <section>
          <div className="mb-3"><h3 className="text-lg font-bold text-ink">Event participants</h3><p className="mt-1 text-sm text-slate-700">{visibleProfiles.length} of {profiles.length} profiles shown.</p></div>
          {visibleProfiles.length === 0 ? <EmptyState title="No participants fit these filters" text="Try clearing a search term or changing the role and skill filters." /> : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visibleProfiles.map((profile) => (
                <article key={profile.id} className={`rounded-2xl border bg-white p-4 shadow-sm ${String(profile.id) === activeProfileId ? "border-brand/50 ring-1 ring-brand/10" : "border-slate-200"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-50 text-xs font-bold text-brand">{initials(profile.display_name)}</div>
                      <div className="min-w-0"><h4 className="truncate text-sm font-bold text-ink">{profile.display_name}</h4><p className="truncate text-sm text-slate-700">{profile.role_desired}</p></div>
                    </div>
                    <button onClick={() => onProfileChange(String(profile.id))} className="shrink-0 rounded-lg bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-violet-50 hover:text-brand">Act as</button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">{profile.skills.map((skill) => <span key={skill} className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-700">{skill}</span>)}</div>
                  <p className="mt-3 text-sm text-slate-700">{profile.timezone} · {profile.availability_hours} hours</p>
                  <div className="mt-3 flex gap-2">
                    <button onClick={() => openEdit(profile)} className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-ink hover:border-brand hover:text-brand">Edit profile</button>
                    <button onClick={() => removeProfile(profile)} className="rounded-lg border border-red-100 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">Delete</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </section>
  );
}

function Field({ label, children }) {
  return <label className="block text-sm font-semibold text-slate-700">{label}<span className="mt-1.5 block">{children}</span></label>;
}

function ScoreBreakdown({ label, score, maximum }) {
  const fill = `${Math.max(0, Math.min(100, (score / maximum) * 100))}%`;
  return (
    <div>
      <div className="mb-1 flex justify-between gap-1 text-xs font-semibold text-slate-700">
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
  return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center"><div className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full bg-violet-50 text-lg text-brand">✳</div><h3 className="font-bold text-ink">{title}</h3><p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-700">{text}</p></div>;
}

function initials(name) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function canonicalRole(role) {
  const aliases = {
    frontend: "Frontend Developer",
    backend: "Backend Developer",
    "full stack": "Full-Stack Developer",
    fullstack: "Full-Stack Developer",
    "machine learning": "AI/ML Engineer",
    "product designer": "UI/UX Designer",
    devops: "DevOps Engineer",
  };
  return aliases[role.trim().toLowerCase()] || role;
}

function canonicalSkill(skill) {
  const normalized = skill.trim().toLowerCase();
  const aliases = { reactjs: "react", "react.js": "react", js: "javascript", nodejs: "node.js", py: "python", ml: "machine learning", postgres: "postgresql" };
  return aliases[normalized] || normalized;
}

function canonicalTimezone(timezone) {
  return timezone.trim().toLowerCase() === "ist" ? "Asia/Kolkata" : timezone;
}
