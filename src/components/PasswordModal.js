import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { api } from '../api/client';
import { showAlert } from '../utils/alert';

export default function PasswordModal({ visible, onClose }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setCurrent('');
      setNext('');
      setConfirm('');
      setError('');
    }
  }, [visible]);

  const handleConfirm = async () => {
    if (!current || !next || !confirm) {
      setError('Completa los tres campos.');
      return;
    }
    if (next.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (next !== confirm) {
      setError('Las contraseñas nuevas no coinciden.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.changePassword(current, next);
      onClose();
      showAlert('¡Cambio Exitoso!', 'Tu contraseña ha sido actualizada correctamente.');
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <View style={styles.card}>
          <Text style={styles.title}>Cambiar Contraseña</Text>

          <TextInput
            style={styles.input}
            placeholder="Contraseña actual"
            placeholderTextColor="#a0aab8"
            secureTextEntry
            value={current}
            onChangeText={setCurrent}
          />
          <TextInput
            style={styles.input}
            placeholder="Nueva contraseña"
            placeholderTextColor="#a0aab8"
            secureTextEntry
            value={next}
            onChangeText={setNext}
          />
          <TextInput
            style={styles.input}
            placeholder="Confirmar nueva contraseña"
            placeholderTextColor="#a0aab8"
            secureTextEntry
            value={confirm}
            onChangeText={setConfirm}
            onSubmitEditing={handleConfirm}
          />

          {!!error && <Text style={styles.error}>{error}</Text>}

          <View style={styles.row}>
            <TouchableOpacity style={[styles.btn, styles.btnCancel]} onPress={onClose} disabled={saving}>
              <Text style={styles.btnText}>CANCELAR</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.btnConfirm]} onPress={handleConfirm} disabled={saving}>
              {saving ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.btnText}>CONFIRMAR</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 15, 60, 0.6)',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 25,
    padding: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 14,
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: '#f5f7ff',
    borderWidth: 1.5,
    borderColor: '#e8ecf4',
    borderRadius: 15,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: '#1a1a2e',
    marginBottom: 10,
  },
  error: {
    color: '#fc3d39',
    fontWeight: '600',
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  btn: {
    flex: 1,
    borderRadius: 15,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnCancel: {
    backgroundColor: '#8d99ae',
    marginRight: 8,
  },
  btnConfirm: {
    backgroundColor: '#2835FF',
    marginLeft: 8,
  },
  btnText: {
    color: '#ffffff',
    fontWeight: '900',
    fontSize: 14,
  },
});
