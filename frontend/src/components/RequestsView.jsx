import { useState } from "react";
import { api } from "../api";

export default function RequestsView({ event, profile, requests, loading, onRequestsChanged }) {
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [requestErrors, setRequestErrors] = useState({});

  if (!event || !profile) {
    return <Empty title="Choose a profile to view requests" text="Select an event and an acting profile in the header first." />;
  }

  const incoming = requests.filter((request) => request.to_profile_id === profile.id);
  const outgoing = requests.filter((request) => request.from_profile_id === profile.id);

  async function respond(requestId, status) {
    try {
      await api.updateRequest(requestId, status);
      clearError(requestId);
      await onRequestsChanged();
    } catch (err) {
      setRequestErrors((errors) => ({ ...errors, [requestId]: err.message }));
    }
  }

  async function saveNote(requestId) {
    try {
      await api.updateRequestNote(requestId, noteDraft);
      setEditingNoteId(null);
      clearError(requestId);
      await onRequestsChanged();
    } catch (err) {
      setRequestErrors((errors) => ({ ...errors, [requestId]: err.message }));
    }
  }

  async function removeRequest(item) {
    if (!window.confirm("Delete this team request?")) return;
    try {
      await api.deleteRequest(item.id);
      clearError(item.id);
      await onRequestsChanged();
    } catch (err) {
      setRequestErrors((errors) => ({ ...errors, [item.id]: err.message }));
    }
  }

  function clearError(requestId) {
    setRequestErrors((errors) => {
      const next = { ...errors };
      delete next[requestId];
      return next;
    });
  }

  return (
    <section>
      <div className="mb-5"><h2 className="text-xl font-bold text-ink">Team requests</h2><p className="mt-1 text-sm text-slate-700">Incoming invites and the requests you've sent as {profile.display_name}.</p></div>
      {loading && <p className="py-5 text-center text-sm text-slate-700">Loading requests…</p>}
      {!loading && requests.length === 0 && <Empty title="No requests yet" text="Invitations and responses for this profile will appear here." />}
      {!loading && requests.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-2">
          <RequestGroup
            title="Incoming"
            items={incoming}
            profile={profile}
            editingNoteId={editingNoteId}
            noteDraft={noteDraft}
            onNoteDraftChange={setNoteDraft}
            onEditNote={(item) => { setEditingNoteId(item.id); setNoteDraft(item.note); clearError(item.id); }}
            onCancelNote={() => setEditingNoteId(null)}
            onSaveNote={saveNote}
            onRespond={respond}
            onDelete={removeRequest}
            requestErrors={requestErrors}
          />
          <RequestGroup
            title="Outgoing"
            items={outgoing}
            profile={profile}
            editingNoteId={editingNoteId}
            noteDraft={noteDraft}
            onNoteDraftChange={setNoteDraft}
            onEditNote={(item) => { setEditingNoteId(item.id); setNoteDraft(item.note); clearError(item.id); }}
            onCancelNote={() => setEditingNoteId(null)}
            onSaveNote={saveNote}
            onDelete={removeRequest}
            requestErrors={requestErrors}
          />
        </div>
      )}
    </section>
  );
}

function RequestGroup({
  title,
  items,
  profile,
  editingNoteId,
  noteDraft,
  onNoteDraftChange,
  onEditNote,
  onCancelNote,
  onSaveNote,
  onRespond,
  onDelete,
  requestErrors,
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="mb-4 flex items-center justify-between"><h3 className="font-bold text-ink">{title}</h3><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{items.length}</span></div>
      {items.length === 0 ? <p className="rounded-xl bg-slate-50 px-4 py-5 text-center text-sm text-slate-700">Nothing here yet.</p> : <div className="space-y-3">
        {items.map((item) => {
          const incoming = item.to_profile_id === profile.id;
          const otherName = incoming ? item.from_name : item.to_name;
          return (
            <article key={item.id} className="rounded-xl border border-slate-100 p-4">
              <div className="flex items-start justify-between gap-3"><div><p className="text-sm font-bold text-ink">{incoming ? `${otherName} invited you` : `You invited ${otherName}`}</p><p className="mt-1 text-sm text-slate-700">{new Date(item.created_at).toLocaleDateString()}</p></div><StatusBadge status={item.status} /></div>
              {editingNoteId === item.id ? (
                <div className="mt-3 space-y-2">
                  <textarea maxLength="500" rows="2" value={noteDraft} onChange={(e) => onNoteDraftChange(e.target.value)} className="form-input resize-y" aria-label="Edit request note" />
                  <div className="flex justify-end gap-2"><button onClick={onCancelNote} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700">Cancel</button><button onClick={() => onSaveNote(item.id)} className="rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-600">Save note</button></div>
                </div>
              ) : item.note ? (
                <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm leading-5 text-slate-700">{item.note}</p>
              ) : null}
              {item.status === "pending" && editingNoteId !== item.id && <button onClick={() => onEditNote(item)} className="mt-3 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:border-brand hover:text-brand">Edit note</button>}
              {requestErrors[item.id] && <p role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-5 text-amber-950">{requestErrors[item.id]}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {incoming && item.status === "pending" && <><button onClick={() => onRespond(item.id, "accepted")} className="rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-600">Accept</button><button onClick={() => onRespond(item.id, "declined")} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Decline</button></>}
                <button onClick={() => onDelete(item)} className="rounded-lg border border-red-100 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">{incoming ? "Delete request" : "Withdraw request"}</button>
              </div>
            </article>
          );
        })}
      </div>}
    </div>
  );
}

function StatusBadge({ status }) {
  const style = status === "accepted" ? "bg-emerald-50 text-emerald-800" : status === "declined" ? "bg-slate-100 text-slate-700" : "bg-amber-50 text-amber-900";
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${style}`}>{status}</span>;
}

function Empty({ title, text }) {
  return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center"><h3 className="font-bold text-ink">{title}</h3><p className="mt-1 text-sm text-slate-700">{text}</p></div>;
}
