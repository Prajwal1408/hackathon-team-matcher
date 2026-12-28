import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import EventsView from "./components/EventsView";
import MatcherView from "./components/MatcherView";
import RequestsView from "./components/RequestsView";

const tabs = ["Events", "Skill Matcher", "Team Requests"];

export default function App() {
  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [activeEvent, setActiveEvent] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState("");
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
  }, [activeEvent, loadProfiles]);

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

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <a href="#" className="flex items-center gap-3 text-ink no-underline">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-lg font-bold text-white">h</span>
            <span>
              <span className="block text-sm font-bold tracking-tight">hackmatch</span>
              <span className="block text-xs text-muted">Find your people. Build something great.</span>
            </span>
          </a>
          <span className="hidden rounded-full bg-violet-50 px-3 py-1.5 text-xs font-semibold text-brand sm:block">Community-powered matching</span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
        <div className="mb-8">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-brand">Hackathon Team & Skill Matcher</p>
          <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">Make your next idea a team effort.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">Discover collaborators whose skills, working style, and goals make a great fit.</p>
        </div>

        <nav className="mb-7 flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm" aria-label="Main navigation">
          {tabs.map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab)} className={`shrink-0 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${activeTab === tab ? "bg-brand text-white shadow-sm" : "text-muted hover:bg-slate-50 hover:text-ink"}`}>
              {tab}
            </button>
          ))}
        </nav>

        {error && <div role="alert" className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError("")} className="rounded px-2 py-1 font-bold hover:bg-red-100">×</button></div>}
        {activeTab !== "Events" && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-100 bg-violet-50/70 px-4 py-3">
            <div className="text-sm"><span className="text-muted">Active event</span><span className="ml-2 font-semibold text-ink">{activeEvent?.name || "Choose an event to get started"}</span></div>
            {activeEvent && <button className="text-sm font-semibold text-brand hover:underline" onClick={() => setActiveTab("Events")}>Change event</button>}
          </div>
        )}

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
            onProfileChange={setActiveProfileId}
            onProfileCreated={handleProfileCreated}
            onProfileSaved={handleProfileSaved}
            onProfilesChanged={handleProfilesChanged}
            onError={reportError}
          />
        )}
        {activeTab === "Team Requests" && (
          <RequestsView event={activeEvent} profile={activeProfile} onError={reportError} />
        )}
      </main>
      <footer className="mx-auto max-w-6xl px-5 pb-8 text-xs text-slate-400 sm:px-8">Built for better teams, not just bigger teams.</footer>
    </div>
  );
}
