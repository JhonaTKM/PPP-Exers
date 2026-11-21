import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const KEY = 'exers.session';

export async function saveSession(session) {
  const value = JSON.stringify(session);
  try {
    if (Platform.OS === 'web') window.localStorage.setItem(KEY, value);
    else await SecureStore.setItemAsync(KEY, value);
  } catch (e) {
    console.warn('No se pudo guardar la sesión', e);
  }
}

export async function loadSession() {
  try {
    const raw =
      Platform.OS === 'web' ? window.localStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function clearSession() {
  try {
    if (Platform.OS === 'web') window.localStorage.removeItem(KEY);
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
  }
}
