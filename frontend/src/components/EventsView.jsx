import { useEffect, useMemo, useState } from "react";
import { api } from "../api";

const blankEvent = {
  name: "",
  platform: "",
  custom_platform: "",
  start_date: "",
  deadline: "",
  max_team_size: 4,
  notes: "",
  external_url: "",
  source_label: "",
};
const eventAccents = ["from-indigo-500 to-violet-500", "from-cyan-500 to-blue-500"];

export default function EventsView({
  events,
  activeEventId,
  loading,
  onSelect,
  onCreated,
  onUpdated,
  onDeleted,
  onError,
}) {
  const [form, setForm] = useState(blankEvent);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [platforms, setPlatforms] = useState([]);
  const [showImporter, setShowImporter] = useState(false);
  const [presets, setPresets] = useState([]);
  const [presetsLoading, setPresetsLoading] = useState(false);
  const [presetFilter, setPresetFilter] = useState("");
  const [selectedPresets, setSelectedPresets] = useState([]);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState("");

  useEffect(() => {
    api.getPlatforms()
      .then(setPlatforms)
      .catch((error) => onError(error.message));
  }, [onError]);

  function startCreate() {
    setForm(blankEvent);
    setEditingId(null);
    setShowForm(true);
  }

  function startEdit(event) {
    const knownPlatform = platforms.includes(event.platform);
    setForm({
      name: event.name,
      platform: knownPlatform ? event.platform : "Other",
      custom_platform: knownPlatform ? "" : event.platform,
      start_date: event.start_date || "",
      deadline: event.deadline,
      max_team_size: event.max_team_size,
      notes: event.notes || "",
      external_url: event.external_url || "",
      source_label: event.source_label || "",
    });
    setEditingId(event.id);
    setShowForm(true);
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    const payload = {
      ...form,
      platform: form.platform === "Other" ? form.custom_platform.trim() : form.platform,
      max_team_size: Number(form.max_team_size),
    };
    delete payload.custom_platform;
    try {
      if (editingId) {
        await api.updateEvent(editingId, payload);
        onUpdated();
      } else {
        const created = await api.createEvent(payload);
        await onCreated(created);
      }
      setShowForm(false);
      setForm(blankEvent);
      setEditingId(null);
    } catch (error) {
      onError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function removeEvent(event) {
    if (!window.confirm(`Delete "${event.name}" and all its profiles and requests?`)) return;
    try {
      await api.deleteEvent(event.id);
      await onDeleted(event.id);
    } catch (error) {
      onError(error.message);
    }
  }

  async function toggleImporter() {
    if (showImporter) {
      setShowImporter(false);
      return;
    }
    setShowImporter(true);
    setPresetsLoading(true);
    setImportResult("");
    try {
      const [platformList, presetList] = await Promise.all([
        api.getPlatforms(),
        api.getEventPresets(),
      ]);
      setPlatforms(platformList);
      setPresets(presetList);
    } catch (error) {
      onError(error.message);
    } finally {
      setPresetsLoading(false);
    }
  }

  const visiblePresets = useMemo(
    () => presets.filter((preset) => !presetFilter || preset.platform === presetFilter),
    [presets, presetFilter],
  );
  const selectedPresetRecords = presets.filter((preset) =>
    selectedPresets.includes(presetKey(preset)),
  );

  function isAlreadyAdded(preset) {
    const externalUrl = preset.external_url?.toLowerCase();
    return events.some((event) =>
      (externalUrl && event.external_url?.toLowerCase() === externalUrl)
      || (event.name.trim().toLowerCase() === preset.name.trim().toLowerCase()
        && event.platform.trim().toLowerCase() === preset.platform.trim().toLowerCase()),
    );
  }

  function togglePreset(preset) {
    const key = presetKey(preset);
    setSelectedPresets((selected) => selected.includes(key)
      ? selected.filter((item) => item !== key)
      : [...selected, key]);
  }

  function toggleVisiblePresets() {
    const selectableKeys = visiblePresets
      .filter((preset) => !isAlreadyAdded(preset))
      .map(presetKey);
    const allSelected = selectableKeys.every((key) => selectedPresets.includes(key));
    setSelectedPresets((selected) => allSelected
      ? selected.filter((key) => !selectableKeys.includes(key))
      : [...new Set([...selected, ...selectableKeys])]);
  }

  async function importSelected() {
    if (selectedPresetRecords.length === 0) return;
    setImporting(true);
    setImportResult("");
    try {
      const result = await api.importEvents(selectedPresetRecords);
      setImportResult(`Imported ${result.imported}; skipped ${result.skipped} duplicate${result.skipped === 1 ? "" : "s"}.`);
      setSelectedPresets([]);
      await onUpdated();
    } catch (error) {
      onError(error.message);
    } finally {
      setImporting(false);
    }
  }

  const platformSelection = !form.platform
    ? ""
    : platforms.includes(form.platform)
      ? form.platform
      : "Other";

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-ink">Your hackathons</h2>
          <p className="mt-1 text-sm text-muted">Create an event and add people who are looking for teammates.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={toggleImporter} className="rounded-xl border border-brand/20 bg-violet-50 px-4 py-2.5 text-sm font-semibold text-brand hover:bg-violet-100">{showImporter ? "Close importer" : "Import Real Hackathons"}</button>
          <button onClick={startCreate} className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-600">+ Create Event</button>
        </div>
      </div>

      {showImporter && (
        <section className="mb-6 rounded-2xl border border-violet-200 bg-white p-5 shadow-card sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand">Curated directory</p>
              <h3 className="mt-1 text-lg font-bold text-ink">Import Real Hackathons</h3>
              <p className="mt-1 max-w-2xl text-sm leading-5 text-muted">Choose events to add to your workspace. This offline catalog includes source links; confirm deadlines and team rules with organizers.</p>
            </div>
            <select aria-label="Filter presets by platform" value={presetFilter} onChange={(e) => setPresetFilter(e.target.value)} className="form-input w-auto min-w-48">
              <option value="">All platforms</option>
              {platforms.map((platform) => <option key={platform} value={platform}>{platform}</option>)}
            </select>
          </div>

          {importResult && <div role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{importResult}</div>}

          {presetsLoading ? (
            <p className="py-8 text-center text-sm text-muted">Loading the curated directory…</p>
          ) : presets.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-5 text-center text-sm text-muted">There are no curated listings available right now.</p>
          ) : (
            <>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted">{visiblePresets.length} listing{visiblePresets.length === 1 ? "" : "s"} shown · already-added entries are marked</p>
                <button onClick={toggleVisiblePresets} className="text-xs font-semibold text-brand hover:underline">{visiblePresets.filter((item) => !isAlreadyAdded(item)).every((item) => selectedPresets.includes(presetKey(item))) ? "Clear visible selection" : "Select visible"}</button>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {visiblePresets.map((preset) => {
                  const key = presetKey(preset);
                  const duplicate = isAlreadyAdded(preset);
                  const checked = selectedPresets.includes(key);
                  return (
                    <label key={key} className={`flex gap-3 rounded-xl border p-4 transition ${duplicate ? "cursor-not-allowed border-slate-100 bg-slate-50 opacity-70" : checked ? "cursor-pointer border-brand/40 bg-violet-50/50" : "cursor-pointer border-slate-200 hover:border-violet-200"}`}>
                      <input type="checkbox" className="mt-1 h-4 w-4 accent-indigo-600" disabled={duplicate} checked={checked} onChange={() => togglePreset(preset)} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div><p className="text-xs font-bold uppercase tracking-wide text-brand">{preset.platform}</p><p className="mt-1 font-semibold text-ink">{preset.name}</p></div>
                          {duplicate && <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-slate-700">Already added</span>}
                        </div>
                        <p className="mt-2 text-xs text-muted">{preset.start_date} – {preset.deadline} · Up to {preset.max_team_size} people</p>
                        {preset.notes && <p className="mt-2 text-xs leading-5 text-slate-600">{preset.notes}</p>}
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-slate-600">{preset.source_label}</span>
                          {preset.external_url && <a href={preset.external_url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} className="text-xs font-semibold text-brand hover:underline">View source ↗</a>}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="text-sm text-muted">{selectedPresetRecords.length} selected</p>
                <button disabled={importing || selectedPresetRecords.length === 0} onClick={importSelected} className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-50">{importing ? "Importing…" : `Import ${selectedPresetRecords.length} selected`}</button>
              </div>
            </>
          )}
        </section>
      )}

      {showForm && (
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="font-bold text-ink">{editingId ? "Edit event" : "Create your hackathon"}</h3>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-muted hover:bg-slate-50">Cancel</button>
          </div>
          <form onSubmit={submit}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Hackathon name"><input required maxLength="160" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your event name" className="form-input" /></Field>
              <Field label="Platform">
                <select required value={platformSelection} onChange={(e) => setForm({ ...form, platform: e.target.value, custom_platform: e.target.value === "Other" && form.platform !== "Other" ? "" : form.custom_platform })} className="form-input">
                  <option value="">Choose a platform</option>
                  {platforms.filter((platform) => platform !== "Other").map((platform) => <option key={platform} value={platform}>{platform}</option>)}
                  <option value="Other">Other</option>
                </select>
              </Field>
              {platformSelection === "Other" && <Field label="Platform name"><input required maxLength="80" value={form.custom_platform} onChange={(e) => setForm({ ...form, custom_platform: e.target.value })} placeholder="Enter platform name" className="form-input" /></Field>}
              <Field label="Start date"><input required type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} className="form-input" /></Field>
              <Field label="Deadline"><input required type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className="form-input" /></Field>
              <Field label="Maximum team size"><input required type="number" min="2" max="100" value={form.max_team_size} onChange={(e) => setForm({ ...form, max_team_size: e.target.value })} className="form-input" /></Field>
              <Field label="Notes (optional)"><input maxLength="1000" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Details for your participants" className="form-input" /></Field>
              <Field label="Event URL (optional)"><input type="url" maxLength="2000" value={form.external_url} onChange={(e) => setForm({ ...form, external_url: e.target.value })} placeholder="https://…" className="form-input" /></Field>
              <Field label="Source label (optional)"><input maxLength="200" value={form.source_label} onChange={(e) => setForm({ ...form, source_label: e.target.value })} placeholder="Where you found this event" className="form-input" /></Field>
            </div>
            <button disabled={saving} className="mt-5 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-600 disabled:opacity-60">{saving ? "Saving…" : editingId ? "Save changes" : "Create event"}</button>
          </form>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-muted">Loading events…</div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-violet-50 text-lg text-brand">✳</div>
          <h3 className="font-bold text-ink">Your event list is ready for its first hackathon</h3>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted">Add the event name, platform, dates, and team size. You can add profiles as soon as it’s created.</p>
          <button onClick={startCreate} className="mt-5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-600">+ Create Event</button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {events.map((event, index) => {
            const countdown = deadlineCountdown(event.deadline);
            return <article key={event.id} className={`overflow-hidden rounded-2xl border border-slate-200 ${countdown.past ? "bg-slate-50 grayscale-[0.6]" : "bg-white"} shadow-card`}>
              <div className={`h-2 bg-gradient-to-r ${eventAccents[index % eventAccents.length]}`} />
              <div className="p-6">
                <div className="mb-5 flex items-start justify-between gap-3">
                  <div><p className="mb-2 text-xs font-bold uppercase tracking-wider text-brand">{event.platform}</p><h3 className="text-lg font-bold text-ink">{event.name}</h3></div>
                </div>
                {event.source_type === "imported" && <p className="mb-3 text-xs font-medium text-violet-700">Imported · {event.source_label || "Curated listing"}</p>}
                <p className={`mb-4 text-sm font-semibold ${countdown.past ? "text-slate-600" : "text-emerald-800"}`}>{countdown.label}</p>
                <div className="mb-4 grid grid-cols-2 gap-3">
                  <Info label="Starts" value={event.start_date || "Set start date"} />
                  <Info label="Deadline" value={event.deadline} />
                  <Info label="Team size" value={`Up to ${event.max_team_size} people`} />
                </div>
                {event.notes && <p className="mb-4 rounded-xl bg-slate-50 p-3 text-sm leading-5 text-slate-600">{event.notes}</p>}
                {event.external_url && <a href={event.external_url} target="_blank" rel="noreferrer" className="mb-4 inline-block text-xs font-semibold text-brand hover:underline">Open event source ↗</a>}
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => onSelect(event)} className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${activeEventId === event.id ? "bg-violet-50 text-brand" : "bg-ink text-white hover:bg-slate-700"}`}>{activeEventId === event.id ? "Selected" : "Open matcher"} <span className="ml-1" aria-hidden="true">→</span></button>
                  <button onClick={() => startEdit(event)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-ink hover:border-brand hover:text-brand">Edit</button>
                  <button onClick={() => removeEvent(event)} className="rounded-xl border border-red-100 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50">Delete</button>
                </div>
              </div>
            </article>;
          })}
        </div>
      )}
    </section>
  );
}

function Field({ label, children }) {
  return <label className="block text-xs font-semibold text-slate-600">{label}<span className="mt-1.5 block">{children}</span></label>;
}

function Info({ label, value }) {
  return <div className="rounded-xl bg-canvas p-3"><p className="text-xs font-semibold uppercase tracking-wide text-slate-700">{label}</p><p className="mt-1 text-sm font-semibold text-ink">{value}</p></div>;
}

function presetKey(preset) {
  return preset.external_url || `${preset.platform.toLowerCase()}::${preset.name.toLowerCase()}`;
}

function deadlineCountdown(deadline) {
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  if (!deadline) return { past: false, label: "Deadline not set" };
  const days = Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86400000);
  if (days < 0) return { past: true, label: "Registration closed" };
  if (days === 0) return { past: false, label: "Closes today" };
  return { past: false, label: `Closes in ${days} day${days === 1 ? "" : "s"}` };
}
