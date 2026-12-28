import { useEffect, useState } from "react";
import { api } from "../api";

export default function TeamView({ event, profile }) {
  const [team, setTeam] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!event || !profile) {
      setTeam(null);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    api.getTeam(profile.id)
      .then((result) => { if (!cancelled) setTeam(result); })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [event?.id, profile?.id]);

  if (!event || !profile) {
    return <Empty title="Choose an acting profile" text="Select an event and profile to see your accepted teammates and skill gaps." />;
  }

  return (
    <section>
      <div className="mb-5">
        <h2 className="text-xl font-bold text-ink">My Team</h2>
        <p className="mt-1 text-sm text-slate-700">Accepted teammates and current coverage for {event.name}.</p>
      </div>
      {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {loading && <p className="py-6 text-center text-sm text-slate-700">Loading your team…</p>}
      {!loading && team && (
        <>
          <div className="mb-5 rounded-2xl border border-violet-100 bg-violet-50 p-5">
            <p className="text-lg font-bold text-ink">{team.team_size} / {team.max_team_size} seats filled</p>
            <p className="mt-1 text-sm text-slate-700">{team.open_seats} open {team.open_seats === 1 ? "seat" : "seats"} remaining</p>
          </div>
          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-4 font-bold text-ink">Team members</h3>
              <div className="space-y-3">
                {team.team_members.map((member) => (
                  <article key={member.id} className="rounded-xl border border-slate-100 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div><h4 className="font-semibold text-ink">{member.display_name}{member.id === profile.id ? " (you)" : ""}</h4><p className="mt-1 text-sm text-slate-700">{member.role_desired}</p></div>
                      <p className="text-sm text-slate-700">{member.timezone} · {member.availability_hours} hrs</p>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {member.skills.map((skill) => <span key={skill} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">{skill}</span>)}
                      {member.skills.length === 0 && <span className="text-sm text-slate-600">No skills added</span>}
                    </div>
                  </article>
                ))}
              </div>
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="font-bold text-ink">Skill gap analysis</h3>
              <p className="mt-1 text-sm text-slate-700">Gaps are skills and roles listed by other participants but not yet represented on this team.</p>
              <GapList title="Roles to add" items={team.missing_roles} empty="All available participant roles are represented." />
              <GapList title="Skills to add" items={team.missing_skills} empty="No additional skills are listed by other participants." />
            </section>
          </div>
        </>
      )}
    </section>
  );
}

function GapList({ title, items, empty }) {
  return (
    <div className="mt-5">
      <h4 className="text-sm font-bold text-ink">{title}</h4>
      {items.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2">{items.map((item) => <span key={item} className="rounded-full bg-amber-50 px-2.5 py-1 text-sm font-medium text-amber-900">{item}</span>)}</div>
      ) : <p className="mt-2 text-sm text-slate-700">{empty}</p>}
    </div>
  );
}

function Empty({ title, text }) {
  return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center"><h3 className="font-bold text-ink">{title}</h3><p className="mt-1 text-sm text-slate-700">{text}</p></div>;
}
