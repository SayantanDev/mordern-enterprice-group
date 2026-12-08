export function getClientAuthHeaders(): HeadersInit {
  if (typeof window === "undefined") return {};
  const token = localStorage.getItem("meg_demo_token");
  if (token && token !== "demo-jwt-token") {
    return { Authorization: `Bearer ${token}` };
  }
  return {};
}
