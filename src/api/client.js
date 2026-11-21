import { Platform } from 'react-native';
import { API_URL } from '../config';

let authToken = null;
let unauthorizedHandler = null;

export function setAuthToken(token) {
  authToken = token;
}

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(method, path, body, { isForm = false, timeoutMs = 20000 } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: isForm ? body : body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (e) {
    throw new ApiError(
      `No se pudo conectar con el servidor (${API_URL}). Verifica que el backend esté encendido y que tu celular esté en la misma red Wi-Fi.`,
      0
    );
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 204) return null;

  let data = null;
  try {
    data = await res.json();
  } catch {
  }

  if (!res.ok) {
    if (res.status === 401 && authToken && unauthorizedHandler) unauthorizedHandler();
    throw new ApiError(data?.error || `Error del servidor (${res.status})`, res.status);
  }
  return data;
}

const enc = encodeURIComponent;

export const api = {
  login: (username, password) => request('POST', '/auth/login', { username, password }),
  register: (data) => request('POST', '/auth/register', data),
  me: () => request('GET', '/me'),
  updateMe: (data) => request('PUT', '/me', data),
  changePassword: (currentPassword, newPassword) =>
    request('PUT', '/me/password', { currentPassword, newPassword }),
  deleteMe: () => request('DELETE', '/me'),

  listSubjects: () => request('GET', '/subjects'),
  availableSubjects: () => request('GET', '/subjects/available'),
  createSubject: (data) => request('POST', '/subjects', data),
  enroll: (subjectId) => request('POST', `/subjects/${subjectId}/enroll`),
  subjectTopics: (subjectId) => request('GET', `/subjects/${subjectId}/topics`),
  topicStudents: (subjectId, topic) =>
    request('GET', `/subjects/${subjectId}/topic-students?topic=${enc(topic)}`),
  subjectExercises: (subjectId) => request('GET', `/subjects/${subjectId}/exercises`),

  createExercise: (data) => request('POST', '/exercises', data),
  pendingExercises: () => request('GET', '/exercises/pending'),
  submitExercise: (exerciseId, data) => request('POST', `/exercises/${exerciseId}/submissions`, data),
  exerciseSubmissions: (exerciseId) => request('GET', `/exercises/${exerciseId}/submissions`),
  getSubmission: (id) => request('GET', `/submissions/${id}`),
  gradeSubmission: (id, score, feedback) => request('PUT', `/submissions/${id}/grade`, { score, feedback }),
  myGrades: (subjectId) => request('GET', `/grades?subjectId=${subjectId}`),

  uploadFile: (asset) => {
    const form = new FormData();
    if (Platform.OS === 'web' && asset.file) {
      form.append('file', asset.file, asset.name);
    } else {
      form.append('file', {
        uri: asset.uri,
        name: asset.name || 'solucion',
        type: asset.mimeType || 'application/octet-stream',
      });
    }
    return request('POST', '/uploads', form, { isForm: true, timeoutMs: 60000 });
  },

  listConsultations: () => request('GET', '/consultations'),
  createConsultation: (data) => request('POST', '/consultations', data),
  getConsultation: (id) => request('GET', `/consultations/${id}`),
  sendMessage: (id, text) => request('POST', `/consultations/${id}/messages`, { text }),
};
