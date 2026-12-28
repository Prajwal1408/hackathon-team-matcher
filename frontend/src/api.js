const API_BASE = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const error = new Error(body.detail || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  if (response.status === 204) return null;
  return response.json();
}

export const api = {
  getEvents: () => request("/events"),
  getPlatforms: () => request("/events/platforms"),
  getEventPresets: () => request("/events/presets"),
  importEvents: (events) =>
    request("/events/import", { method: "POST", body: JSON.stringify({ events }) }),
  createEvent: (payload) =>
    request("/events", { method: "POST", body: JSON.stringify(payload) }),
  updateEvent: (eventId, payload) =>
    request(`/events/${eventId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteEvent: (eventId) =>
    request(`/events/${eventId}`, { method: "DELETE" }),
  getProfiles: (eventId) => request(`/profiles?event_id=${eventId}`),
  getProfileOptions: () => request("/profiles/options"),
  createProfile: (payload) =>
    request("/profiles", { method: "POST", body: JSON.stringify(payload) }),
  updateProfile: (profileId, payload) =>
    request(`/profiles/${profileId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteProfile: (profileId) =>
    request(`/profiles/${profileId}`, { method: "DELETE" }),
  getMatches: (profileId) => request(`/matches/${profileId}`),
  getTeam: (profileId) => request(`/teams/${profileId}`),
  createRequest: (payload) =>
    request("/team-requests", { method: "POST", body: JSON.stringify(payload) }),
  getRequests: (eventId, profileId) =>
    request(`/team-requests?event_id=${eventId}&profile_id=${profileId}`),
  updateRequest: (requestId, status) =>
    request(`/team-requests/${requestId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  updateRequestNote: (requestId, note) =>
    request(`/team-requests/${requestId}/note`, {
      method: "PATCH",
      body: JSON.stringify({ note }),
    }),
  deleteRequest: (requestId) =>
    request(`/team-requests/${requestId}`, { method: "DELETE" }),
  loadSampleData: () => request("/seed", { method: "POST" }),
};
