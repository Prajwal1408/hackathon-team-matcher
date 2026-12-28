import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import EventsView from "./components/EventsView";
import MatcherView from "./components/MatcherView";
import RequestsView from "./components/RequestsView";
import TeamView from "./components/TeamView";

const tabs = ["Events", "Skill Matcher", "My Team", "Team Requests"];

export default function App() {
  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [activeEvent, setActiveEvent] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState("");
  const [teamRequests, setTeamRequests] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("Events");
  const [error, setError] = useState("");
  const reportError = useCallback((message) => setError(message), []);

  const loadProfiles = useCallback(async (eventId, preferProfileId) => {
    const list = await api.getProfiles(eventId);
    setProfiles(list);
    setActiveProfileId((current) => {
      if (preferProfileId && list.some((profile) => profile.id === preferProfileId)) return String(preferProfileId);
      if (list.some((profile) => String(profile.id) === current)) return current;
      return list[0] ? String(list[0].id) : "";
    });
  }, []);

  useEffect(() => {
    api.getEvents()
      .then((list) => setEvents(list))
      .catch((err) => setError(err.message))
      .finally(() => setEventsLoading(false));
  }, []);

  useEffect(() => {
    if (!activeEvent) return;
    loadProfiles(activeEvent.id).catch((err) => setError(err.message));
  }, [activeEvent?.id, loadProfiles]);

  useEffect(() => {
    if (!activeEvent || !activeProfileId) {
      setTeamRequests([]);
      setRequestsLoading(false);
      return undefined;
    }
    let cancelled = false;
    setRequestsLoading(true);
    api.getRequests(activeEvent.id, activeProfileId)
      .then((list) => { if (!cancelled) setTeamRequests(list); })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setRequestsLoading(false); });
    return () => { cancelled = true; };
  }, [activeEvent?.id, activeProfileId]);

  const refreshRequests = useCallback(async () => {
    if (!activeEvent || !activeProfileId) {
      setTeamRequests([]);
      return [];
    }
    const list = await api.getRequests(activeEvent.id, activeProfileId);
    setTeamRequests(list);
    return list;
  }, [activeEvent?.id, activeProfileId]);

  function selectEvent(event) {
    setProfiles([]);
    setActiveProfileId("");
    setActiveEvent(event);
    setActiveTab("Skill Matcher");
    setError("");
  }

  const refreshEvents = useCallback(async (preferEventId) => {
    const list = await api.getEvents();
    setEvents(list);
    setActiveEvent((current) => {
      const desiredId = preferEventId ?? current?.id;
      return list.find((event) => event.id === desiredId) || null;
    });
    return list;
  }, []);

  async function handleEventCreated(event) {
    await refreshEvents(event.id);
    setActiveTab("Skill Matcher");
    setError("");
  }

  async function handleEventDeleted(eventId) {
    const list = await refreshEvents();
    if (!list.some((event) => event.id === eventId) && activeEvent?.id === eventId) {
      setActiveEvent(null);
      setProfiles([]);
      setActiveProfileId("");
      setTeamRequests([]);
      setActiveTab("Events");
    }
    setError("");
  }

  async function handleProfileSaved(profile) {
    const list = await refreshEvents(profile.event_id);
    const event = list.find((item) => item.id === profile.event_id);
    if (!event) throw new Error("The profile's event could not be found");
    setActiveEvent(event);
    await loadProfiles(profile.event_id, profile.id);
    setError("");
  }

  async function handleProfilesChanged() {
    if (activeEvent) await loadProfiles(activeEvent.id);
    setError("");
  }

  async function handleProfileCreated(profile) {
    await loadProfiles(profile.event_id, profile.id);
    setError("");
  }

  const activeProfile = profiles.find((profile) => String(profile.id) === activeProfileId);
  const pendingIncomingCount = teamRequests.filter(
    (request) => request.to_profile_id === activeProfile?.id && request.status === "pending",
  ).length;

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <a href="#" className="flex items-center gap-3 text-ink no-underline">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-lg font-bold text-white">h</span>
            <span className="block text-sm font-bold tracking-tight">hackmatch</span>
          </a>
          {activeEvent && profiles.length > 0 && (
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <span>Acting as</span>
              <select
                aria-label="Acting as profile"
                value={activeProfileId}
                onChange={(event) => setActiveProfileId(event.target.value)}
                className="max-w-56 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-ink"
              >
                {profiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>{profile.display_name} · {profile.role_desired}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-4 sm:px-8 sm:py-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand">Hackathon Team &amp; Skill Matcher</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">Make your next idea a team effort.</h1>
          </div>
          {activeEvent && <p className="text-sm font-medium text-slate-700">{activeEvent.name}</p>}
        </div>

        <nav className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm" aria-label="Main navigation">
          {tabs.map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab)} aria-current={activeTab === tab ? "page" : undefined} className={`flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${activeTab === tab ? "bg-brand text-white shadow-sm" : "text-slate-700 hover:bg-slate-50 hover:text-ink"}`}>
              {tab}
              {tab === "Team Requests" && pendingIncomingCount > 0 && (
                <span className={`grid min-w-5 place-items-center rounded-full px-1.5 py-0.5 text-xs font-bold ${activeTab === tab ? "bg-white text-brand" : "bg-amber-100 text-amber-900"}`}>{pendingIncomingCount}</span>
              )}
            </button>
          ))}
        </nav>

        {error && <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError("")} className="rounded px-2 py-1 font-bold hover:bg-red-100">×</button></div>}

        {activeTab === "Events" && (
          <EventsView
            events={events}
            activeEventId={activeEvent?.id}
            loading={eventsLoading}
            onSelect={selectEvent}
            onCreated={handleEventCreated}
            onUpdated={refreshEvents}
            onDeleted={handleEventDeleted}
            onError={reportError}
          />
        )}
        {activeTab === "Skill Matcher" && (
          <MatcherView
            event={activeEvent}
            profiles={profiles}
            events={events}
            activeProfileId={activeProfileId}
            teamRequests={teamRequests}
            onProfileChange={setActiveProfileId}
            onProfileCreated={handleProfileCreated}
            onProfileSaved={handleProfileSaved}
            onProfilesChanged={handleProfilesChanged}
            onRequestsChanged={refreshRequests}
            onError={reportError}
          />
        )}
        {activeTab === "My Team" && <TeamView event={activeEvent} profile={activeProfile} />}
        {activeTab === "Team Requests" && (
          <RequestsView
            event={activeEvent}
            profile={activeProfile}
            requests={teamRequests}
            loading={requestsLoading}
            onRequestsChanged={refreshRequests}
            onError={reportError}
          />
        )}
      </main>
      <footer className="mx-auto max-w-6xl px-5 pb-8 text-sm text-slate-600 sm:px-8">Built for better teams, not just bigger teams.</footer>
    </div>
  );
}
