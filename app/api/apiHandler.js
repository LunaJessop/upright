

import {
  getStoredToken,
  loginHref,
  requestLoginRedirect,
  setStoredToken,
} from "@/lib/auth";
import { customerListQuery } from "@/lib/adminCustomers";
import { activityQuery, auditQuery } from "@/lib/adminOps";
import {
  FEEDBACK_STATUSES,
  feedbackListQuery,
  validateFeedback,
} from "@/lib/feedback";
import {
  ItemPhotoError,
  PHOTO_MESSAGES,
  itemPhotoThumbPath,
  photoContentType,
  photoMetadata,
} from "@/lib/itemPhoto";

function getBaseUrl() {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!baseUrl) {
    throw new Error("API URL is not configured (NEXT_PUBLIC_API_URL).");
  }
  return baseUrl;
}

function authHeaders(extra = {}) {
  const headers = { ...extra };
  const token = getStoredToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function bearerTokenFrom(headers) {
  if (!headers) return null;
  const value =
    typeof Headers !== "undefined" && headers instanceof Headers
      ? headers.get("Authorization")
      : headers.Authorization || headers.authorization;
  if (typeof value !== "string") return null;
  const match = /^Bearer\s+(\S+)/i.exec(value);
  return match ? match[1] : null;
}

let onUnauthorized = null;
let onImpersonationReadOnly = null;

/** Registered by AuthProvider so a 401 drops React session state and routes to /login. */
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

/** Registered while viewing as a user so a blocked write shows one friendly toast. */
export function setImpersonationReadOnlyHandler(handler) {
  onImpersonationReadOnly = handler;
}

function expireSession(sentToken) {
  // Ignore 401s for a token that was already replaced or cleared (logout, or a
  // newer login). Otherwise a late response would sign the user out again.
  if (!sentToken || sentToken !== getStoredToken()) return;
  requestLoginRedirect();
  setStoredToken(null);
  if (onUnauthorized) {
    onUnauthorized();
    return;
  }
  if (typeof window !== "undefined" && window.location.pathname !== "/login") {
    window.location.replace(loginHref());
  }
}

async function apiFetch(url, options) {
  const sentToken = bearerTokenFrom(options?.headers);
  const response = await fetch(url, options);
  if (response.status === 401) {
    expireSession(sentToken);
  } else if (response.status === 403 && onImpersonationReadOnly) {
    const data = await response.clone().json().catch(() => null);
    if (data?.code === "IMPERSONATION_READ_ONLY") onImpersonationReadOnly();
  }
  return response;
}

async function parseError(response, fallback) {
  const data = await response.json().catch(() => null);
  return data?.error ?? `${fallback} (${response.status})`;
}

function httpError(response, data, fallback) {
  const error = new Error(data?.error ?? `${fallback} (${response.status})`);
  error.status = response.status;
  error.code = data?.code ?? null;
  return error;
}

export const checkHealth = async ({ signal } = {}) => {
  const response = await apiFetch(`${process.env.NEXT_PUBLIC_API_URL}/api/health`, {
    signal,
  });
  return response.json();
};

export const requestPasswordReset = async (email) => {
  const response = await apiFetch(`${getBaseUrl()}/api/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Could not send reset email (${response.status})`);
  }
  return data;
};

export const resetPassword = async ({ token, password }) => {
  const response = await apiFetch(`${getBaseUrl()}/api/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, password }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Could not reset password (${response.status})`);
  }
  return data;
};

export const loginUser = async (email, password) => {
  const response = await apiFetch(`${getBaseUrl()}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Login failed (${response.status})`);
  }
  return data;
};

export const registerUser = async ({ companyName, name, email, password }) => {
  const response = await apiFetch(`${getBaseUrl()}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ companyName, name, email, password }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Registration failed (${response.status})`);
  }
  return data;
};

export const getMe = async () => {
  const response = await apiFetch(`${getBaseUrl()}/api/auth/me`, {
    headers: authHeaders(),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Session invalid (${response.status})`);
  }
  return data;
};

export const createBillingCheckout = async (plan = "monthly") => {
  const response = await apiFetch(`${getBaseUrl()}/api/billing/checkout`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ plan }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Checkout failed (${response.status})`);
  }
  return data;
};

export const createBillingPortal = async () => {
  const response = await apiFetch(`${getBaseUrl()}/api/billing/portal`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Portal failed (${response.status})`);
  }
  return data;
};

export const getClient = async () => {
  const response = await apiFetch(`${getBaseUrl()}/api/client`, {
    headers: authHeaders(),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Failed to load client (${response.status})`);
  }
  return data;
};

export const getAdminClients = async () => {
  const response = await apiFetch(`${getBaseUrl()}/api/admin/clients`, {
    headers: authHeaders(),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw httpError(response, data, "Failed to load clients");
  }
  return data;
};

export const listAdminCustomers = async ({ q = "", limit = 25, offset = 0 } = {}) => {
  const qs = customerListQuery({ q, limit, offset });
  const response = await apiFetch(`${getBaseUrl()}/api/admin/customers?${qs}`, {
    headers: authHeaders(),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw httpError(response, data, "Failed to load customers");
  }
  return data;
};

export const getAdminCustomer = async (id) => {
  const response = await apiFetch(
    `${getBaseUrl()}/api/admin/customers/${encodeURIComponent(id)}`,
    { headers: authHeaders() }
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw httpError(response, data, "Failed to load customer");
  }
  return data;
};

async function getAdminJson(path, fallback) {
  const response = await apiFetch(`${getBaseUrl()}${path}`, { headers: authHeaders() });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw httpError(response, data, fallback);
  return data;
}

async function postAdminJson(path, body, fallback) {
  const response = await apiFetch(`${getBaseUrl()}${path}`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ confirm: true, ...body }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw httpError(response, data, fallback);
  return data;
}

export const listAdminActivity = async (query = {}) => {
  const qs = activityQuery(query);
  return getAdminJson(`/api/admin/activity?${qs}`, "Failed to load activity");
};

export const getAdminCustomerActivity = async (id, query = {}) => {
  const qs = activityQuery(query);
  return getAdminJson(
    `/api/admin/customers/${encodeURIComponent(id)}/activity?${qs}`,
    "Failed to load activity"
  );
};

export const listAdminAudit = async (query = {}) => {
  const qs = auditQuery(query);
  return getAdminJson(`/api/admin/audit?${qs}`, "Failed to load audit log");
};

export const getAdminCustomerBilling = async (id) =>
  getAdminJson(
    `/api/admin/customers/${encodeURIComponent(id)}/billing`,
    "Failed to load billing"
  );

export const sendAdminPasswordReset = (customerId, userId) =>
  postAdminJson(
    `/api/admin/customers/${encodeURIComponent(customerId)}/users/${encodeURIComponent(userId)}/password-reset`,
    {},
    "Failed to send password reset"
  );

export const resendAdminInvite = (customerId, userId) =>
  postAdminJson(
    `/api/admin/customers/${encodeURIComponent(customerId)}/users/${encodeURIComponent(userId)}/invite`,
    {},
    "Failed to resend invite"
  );

export const setAdminMemberActive = (customerId, userId, active) =>
  postAdminJson(
    `/api/admin/customers/${encodeURIComponent(customerId)}/users/${encodeURIComponent(userId)}/active`,
    { active },
    "Failed to update user"
  );

export const setAdminCustomerActive = (customerId, active) =>
  postAdminJson(
    `/api/admin/customers/${encodeURIComponent(customerId)}/active`,
    { active },
    "Failed to update customer"
  );

export const extendAdminGrace = (customerId, days) =>
  postAdminJson(
    `/api/admin/customers/${encodeURIComponent(customerId)}/grace`,
    { days },
    "Failed to extend grace"
  );

export const submitFeedback = async (input) => {
  const prepared = validateFeedback(input);
  if (!prepared.ok) {
    const error = new Error(prepared.message);
    error.status = 400;
    error.errors = prepared.errors;
    throw error;
  }
  const response = await apiFetch(`${getBaseUrl()}/api/feedback`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(prepared.body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw httpError(response, data, "Could not send feedback");
  return data;
};

export const listAdminFeedback = async ({ status } = {}) => {
  const qs = feedbackListQuery(status);
  const path = qs ? `/api/admin/feedback?${qs}` : "/api/admin/feedback";
  return getAdminJson(path, "Failed to load feedback");
};

export const updateAdminFeedbackStatus = async (id, status) => {
  if (!FEEDBACK_STATUSES.includes(status)) {
    const error = new Error("Choose new, reviewed, or archived.");
    error.status = 400;
    throw error;
  }
  const response = await apiFetch(
    `${getBaseUrl()}/api/admin/feedback/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ status }),
    }
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) throw httpError(response, data, "Failed to update feedback");
  return data;
};

export const startAdminImpersonation = (customerId, userId, reason) =>
  postAdminJson(
    `/api/admin/customers/${encodeURIComponent(customerId)}/users/${encodeURIComponent(userId)}/impersonate`,
    { reason },
    "Failed to start view-as-user"
  );

export const getOnboardingTemplates = () =>
  getAdminJson("/api/onboarding/templates", "Failed to load starter packs");

export const getOnboardingStatus = () =>
  getAdminJson("/api/onboarding/status", "Failed to load setup status");

export const applyOnboardingTemplate = async ({ templateKey, include }) => {
  const response = await apiFetch(`${getBaseUrl()}/api/onboarding/apply`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ templateKey, include }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw httpError(response, data, "Failed to set up the shop");
  return data;
};

export const endAdminImpersonation = async () => {
  const response = await apiFetch(`${getBaseUrl()}/api/admin/impersonation/end`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw httpError(response, data, "Failed to end view-as-user");
  return data;
};

export const createClientUser = async ({ name, email, password, role }) => {
  const response = await apiFetch(`${getBaseUrl()}/api/client/users`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ name, email, password, role }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Failed to create user (${response.status})`);
  }
  return data;
};

export const logoutUser = () => {
  const headers = authHeaders();
  if (!headers.Authorization) return Promise.resolve();

  let baseUrl;
  try {
    baseUrl = getBaseUrl();
  } catch {
    return Promise.resolve();
  }

  // keepalive so the revoke still finishes if navigation unloads the page.
  // Failures are ignored; AuthProvider clears the local session either way.
  return fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    keepalive: true,
    headers,
  }).catch(() => undefined);
};

export const GetAllItems = async ({ tagId } = {}) => {
  const params = new URLSearchParams();
  if (tagId != null && tagId !== "") {
    params.set("tag_id", String(tagId));
  }
  const qs = params.toString();
  const response = await apiFetch(
    `${getBaseUrl()}/api/items${qs ? `?${qs}` : ""}`,
    {
      headers: authHeaders(),
    }
  );
  if (!response.ok) {
    throw new Error(await parseError(response, "Failed to load items"));
  }
  return response.json();
};

export const GetItemById = async (id) => {
  const response = await apiFetch(`${getBaseUrl()}/api/items/${id}`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, "Failed to load item"));
  }
  return response.json();
};

export const GetAllInventory = async () => {
  const response = await apiFetch(`${getBaseUrl()}/api/inventory`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, "Failed to load inventory"));
  }
  return response.json();
};

export const GetItemInventory = async (id) => {
  const response = await apiFetch(`${getBaseUrl()}/api/items/${id}/inventory`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, "Failed to load inventory"));
  }
  return response.json();
};

export const UpdateItemInventory = async (id, { quantity }) => {
  const response = await apiFetch(`${getBaseUrl()}/api/items/${id}/inventory`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ quantity }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Update inventory failed (${response.status})`);
  }
  return data;
};

export const UpdateItemInventoryGoal = async (id, { goal_min, goal_max }) => {
  const response = await apiFetch(
    `${getBaseUrl()}/api/items/${id}/inventory/goal`,
    {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ goal_min, goal_max }),
    }
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Update inventory goal failed (${response.status})`);
  }
  return data;
};

export const GetItemInventoryTransactions = async (id, { limit, before } = {}) => {
  const params = new URLSearchParams();
  if (limit != null && limit !== "") params.set("limit", String(limit));
  if (before != null && before !== "") params.set("before", String(before));
  const qs = params.toString();
  const response = await apiFetch(
    `${getBaseUrl()}/api/items/${id}/inventory/transactions${qs ? `?${qs}` : ""}`,
    { headers: authHeaders() }
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw httpError(response, data, "Failed to load stock history");
  }
  return data;
};

export const CreateItemInventoryTransaction = async (id, body) => {
  const response = await apiFetch(
    `${getBaseUrl()}/api/items/${id}/inventory/transactions`,
    {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
    }
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw httpError(response, data, "Could not record the stock change");
  }
  return data;
};

export const GetPurchaseLots = async (itemId) => {
  const response = await apiFetch(
    `${getBaseUrl()}/api/items/${itemId}/purchase-lots`,
    { headers: authHeaders() }
  );
  if (!response.ok) {
    throw new Error(await parseError(response, "Failed to load purchase lots"));
  }
  return response.json();
};

export const CreatePurchaseLot = async (
  itemId,
  { lot_number, quantity, total_cost, arrival_date }
) => {
  const response = await apiFetch(
    `${getBaseUrl()}/api/items/${itemId}/purchase-lots`,
    {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ lot_number, quantity, total_cost, arrival_date }),
    }
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Receive lot failed (${response.status})`);
  }
  return data;
};

export const DeletePurchaseLot = async (itemId, lotId) => {
  const response = await apiFetch(
    `${getBaseUrl()}/api/items/${itemId}/purchase-lots/${lotId}`,
    {
      method: "DELETE",
      headers: authHeaders(),
    }
  );
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error ?? `Delete lot failed (${response.status})`);
  }
  return true;
};

export const GetItemProductionTree = async (id, quantity = 1) => {
  const response = await apiFetch(
    `${getBaseUrl()}/api/items/${id}/production-tree?quantity=${encodeURIComponent(quantity)}`,
    {
      headers: authHeaders(),
    }
  );
  if (!response.ok) {
    throw new Error(await parseError(response, "Failed to load production tree"));
  }
  return response.json();
};

export const CreateItem = async (item) => {
  const response = await apiFetch(`${getBaseUrl()}/api/items`, {
    method: "POST",
    body: JSON.stringify(item),
    headers: authHeaders({ "Content-Type": "application/json" }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Create failed (${response.status})`);
  }
  return data;
};

export const ChangeItemUnit = async (id, unitOfMeasure, options = {}) => {
  const extra =
    unitOfMeasure != null && typeof unitOfMeasure === "object"
      ? unitOfMeasure
      : options;
  const unit =
    unitOfMeasure != null && typeof unitOfMeasure === "object"
      ? unitOfMeasure.unitOfMeasure
      : unitOfMeasure;
  const body = { unit_of_measure: unit };
  if (extra.factor != null && extra.factor !== "") body.factor = extra.factor;
  if (extra.dryRun) body.dryRun = true;
  const response = await apiFetch(`${getBaseUrl()}/api/items/${id}/change-unit`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error ?? `Could not change unit (${response.status})`);
    error.code = data?.code ?? null;
    error.details = data;
    throw error;
  }
  return data;
};

export const UpdateItem = async (id, item) => {
  const response = await apiFetch(`${getBaseUrl()}/api/items/${id}`, {
    method: "PUT",
    body: JSON.stringify(item),
    headers: authHeaders({ "Content-Type": "application/json" }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Update failed (${response.status})`);
  }
  return data;
};

export const DeleteItem = async (id) => {
  const response = await apiFetch(`${getBaseUrl()}/api/items/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error ?? `Delete failed (${response.status})`);
  }
  return true;
};

async function photoError(response, fallback) {
  if (response.status === 413) {
    throw new ItemPhotoError(PHOTO_MESSAGES.tooLargeStored, "PHOTO_TOO_LARGE");
  }
  const data = await response.json().catch(() => null);
  const error = new ItemPhotoError(data?.error ?? fallback, data?.code ?? null);
  error.status = response.status;
  throw error;
}

export const GetItemPhoto = async (id, { signal } = {}) => {
  const response = await apiFetch(`${getBaseUrl()}/api/items/${id}/photo`, {
    headers: authHeaders(),
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    await photoError(response, PHOTO_MESSAGES.load);
  }
  return response.blob();
};

/**
 * The items list uses the small photo. The browser may reuse it for a few
 * minutes. version is on the address so a replaced photo shows up inside
 * that window. The full photo stays uncached and is not requested here.
 */
export const GetItemPhotoThumb = async (id, { version, signal } = {}) => {
  const path = itemPhotoThumbPath(id, { version });
  if (!path) {
    throw new ItemPhotoError(PHOTO_MESSAGES.load, "PHOTO_INVALID");
  }
  const response = await apiFetch(`${getBaseUrl()}${path}`, {
    headers: authHeaders(),
    cache: "default",
    signal,
  });
  if (!response.ok) {
    await photoError(response, PHOTO_MESSAGES.load);
  }
  const blob = await response.blob();
  if (!blob || blob.size < 1) {
    throw new ItemPhotoError(PHOTO_MESSAGES.load, "PHOTO_INVALID");
  }
  return blob;
};

export const UploadItemPhoto = async (id, file) => {
  const contentType = photoContentType(file);
  if (!contentType) {
    throw new ItemPhotoError(PHOTO_MESSAGES.invalid, "PHOTO_INVALID");
  }
  const response = await apiFetch(`${getBaseUrl()}/api/items/${id}/photo`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": contentType }),
    body: file,
    cache: "no-store",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 413) {
      throw new ItemPhotoError(PHOTO_MESSAGES.tooLargeStored, "PHOTO_TOO_LARGE");
    }
    const error = new ItemPhotoError(
      data?.error ?? PHOTO_MESSAGES.store,
      data?.code ?? null
    );
    error.status = response.status;
    throw error;
  }
  return { photo: photoMetadata(data?.photo) };
};

export const DeleteItemPhoto = async (id) => {
  const response = await apiFetch(`${getBaseUrl()}/api/items/${id}/photo`, {
    method: "DELETE",
    headers: authHeaders(),
    cache: "no-store",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new ItemPhotoError(
      data?.error ?? PHOTO_MESSAGES.remove,
      data?.code ?? null
    );
    error.status = response.status;
    throw error;
  }
  return { photo: null };
};

export const GetAllBatches = async () => {
  const response = await apiFetch(`${getBaseUrl()}/api/batches`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, "Failed to load batches"));
  }
  return response.json();
};

export const GetBatchById = async (id) => {
  const response = await apiFetch(`${getBaseUrl()}/api/batches/${id}`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, "Failed to load batch"));
  }
  return response.json();
};

export const GetRouterPhaseTemplates = async () => {
  const response = await apiFetch(`${getBaseUrl()}/api/router-phase-templates`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, "Failed to load phase library"));
  }
  return response.json();
};

export const CreateRouterPhaseTemplate = async ({
  name,
  description,
  estimated_minutes,
}) => {
  const response = await apiFetch(`${getBaseUrl()}/api/router-phase-templates`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ name, description, estimated_minutes }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Create phase failed (${response.status})`);
  }
  return data;
};

export const UpdateRouterPhaseTemplate = async (
  id,
  { name, description, estimated_minutes }
) => {
  const response = await apiFetch(
    `${getBaseUrl()}/api/router-phase-templates/${id}`,
    {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ name, description, estimated_minutes }),
    }
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Update phase failed (${response.status})`);
  }
  return data;
};

export const DeleteRouterPhaseTemplate = async (id) => {
  const response = await apiFetch(
    `${getBaseUrl()}/api/router-phase-templates/${id}`,
    {
      method: "DELETE",
      headers: authHeaders(),
    }
  );
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error ?? `Delete phase failed (${response.status})`);
  }
  return true;
};

export const GetRouters = async () => {
  const response = await apiFetch(`${getBaseUrl()}/api/routers`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, "Failed to load routers"));
  }
  return response.json();
};

export const CreateRouter = async (router) => {
  const response = await apiFetch(`${getBaseUrl()}/api/routers`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(router),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Create router failed (${response.status})`);
  }
  return data;
};

export const UpdateRouter = async (id, router) => {
  const response = await apiFetch(`${getBaseUrl()}/api/routers/${id}`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(router),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Update router failed (${response.status})`);
  }
  return data;
};

export const DeleteRouter = async (id) => {
  const response = await apiFetch(`${getBaseUrl()}/api/routers/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error ?? `Delete router failed (${response.status})`);
  }
  return true;
};

export const GetVendors = async () => {
  const response = await apiFetch(`${getBaseUrl()}/api/vendors`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, "Failed to load vendors"));
  }
  return response.json();
};

export const GetTags = async () => {
  const response = await apiFetch(`${getBaseUrl()}/api/tags`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, "Failed to load tags"));
  }
  return response.json();
};

export const CreateTag = async (name) => {
  const response = await apiFetch(`${getBaseUrl()}/api/tags`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ name }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Create tag failed (${response.status})`);
  }
  return data;
};

export const UpdateTag = async (id, name) => {
  const response = await apiFetch(`${getBaseUrl()}/api/tags/${id}`, {
    method: "PATCH",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ name }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Could not rename tag (${response.status})`);
  }
  return data;
};

export const DeleteTag = async (id) => {
  const response = await apiFetch(`${getBaseUrl()}/api/tags/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (response.status === 204 || response.ok) return true;
  const data = await response.json().catch(() => null);
  throw new Error(data?.error ?? `Could not delete tag (${response.status})`);
};

export const CreateVendor = async ({ name, email, site_link, phone }) => {
  const response = await apiFetch(`${getBaseUrl()}/api/vendors`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ name, email, site_link, phone }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Create vendor failed (${response.status})`);
  }
  return data;
};

export const UpdateVendor = async (id, { name, email, site_link, phone }) => {
  const response = await apiFetch(`${getBaseUrl()}/api/vendors/${id}`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ name, email, site_link, phone }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Update vendor failed (${response.status})`);
  }
  return data;
};

export const DeleteVendor = async (id) => {
  const response = await apiFetch(`${getBaseUrl()}/api/vendors/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error ?? `Delete vendor failed (${response.status})`);
  }
  return true;
};

export const CreateBatch = async ({ item_id, quantity, sku }) => {
  const response = await apiFetch(`${getBaseUrl()}/api/batches`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ item_id, quantity, sku }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Create batch failed (${response.status})`);
  }
  return data;
};

export const CancelBatch = async (batchId) => {
  const response = await apiFetch(
    `${getBaseUrl()}/api/batches/${batchId}/cancel`,
    {
      method: "POST",
      headers: authHeaders(),
    }
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Cancel batch failed (${response.status})`);
  }
  return data;
};

export const CompleteBatch = async (batchId) => {
  const response = await apiFetch(
    `${getBaseUrl()}/api/batches/${batchId}/complete`,
    {
      method: "POST",
      headers: authHeaders(),
    }
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Complete batch failed (${response.status})`);
  }
  return data;
};

export const SaveBatchComponentProgress = async (
  batchId,
  componentId,
  { batchPhaseId = null, quantityEntered } = {}
) => {
  const response = await apiFetch(
    `${getBaseUrl()}/api/batches/${batchId}/components/${componentId}/progress`,
    {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        batch_phase_id: batchPhaseId ?? null,
        quantity_entered: quantityEntered,
      }),
    }
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error ?? `Could not save progress (${response.status})`);
    error.status = response.status;
    error.code = data?.code ?? null;
    throw error;
  }
  return data;
};

export const UpdateBatchPhase = async (batchId, phaseId, status) => {
  const response = await apiFetch(
    `${getBaseUrl()}/api/batches/${batchId}/phases/${phaseId}`,
    {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ status }),
    }
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `Update phase failed (${response.status})`);
  }
  return data;
};
