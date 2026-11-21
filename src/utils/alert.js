import { Alert, Platform } from 'react-native';

export function showAlert(title, message, buttons) {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons);
    return;
  }

  const text = [title, message].filter(Boolean).join('\n\n');
  const list = buttons && buttons.length ? buttons : [{ text: 'OK' }];
  const cancel = list.find((b) => b.style === 'cancel');
  const actions = list.filter((b) => b.style !== 'cancel');

  if (!cancel || actions.length === 0) {
    window.alert(text);
    (actions[0] || cancel)?.onPress?.();
    return;
  }
  if (window.confirm(text)) actions[0].onPress?.();
  else cancel.onPress?.();
}

export function showError(error, title = 'Error') {
  showAlert(title, error?.message || 'Ocurrió un error inesperado.');
}
