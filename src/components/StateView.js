import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';

export default function StateView({ loading, error, empty, emptyText = 'No hay elementos todavía.', onRetry }) {
  if (loading) {
    return (
      <View style={styles.box}>
        <ActivityIndicator color="#2835FF" />
        <Text style={styles.text}>Cargando...</Text>
      </View>
    );
  }
  if (error) {
    return (
      <View style={styles.box}>
        <Feather name="wifi-off" size={22} color="#fc3d39" />
        <Text style={[styles.text, styles.error]}>{error.message}</Text>
        {onRetry && (
          <TouchableOpacity style={styles.retry} onPress={() => onRetry()}>
            <Text style={styles.retryText}>REINTENTAR</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }
  if (empty) {
    return (
      <View style={styles.box}>
        <Feather name="inbox" size={22} color="#8d99ae" />
        <Text style={styles.text}>{emptyText}</Text>
      </View>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    paddingHorizontal: 10,
  },
  text: {
    marginTop: 8,
    color: '#8d99ae',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  error: {
    color: '#fc3d39',
  },
  retry: {
    marginTop: 12,
    backgroundColor: '#2835FF',
    borderRadius: 15,
    paddingVertical: 8,
    paddingHorizontal: 20,
  },
  retryText: {
    color: '#ffffff',
    fontWeight: '900',
    fontSize: 13,
  },
});
