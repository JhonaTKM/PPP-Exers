import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Platform,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import StudentHeader from '../../components/StudentHeader';
import StateView from '../../components/StateView';
import { api } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import { showAlert, showError } from '../../utils/alert';

export default function SolveExerciseScreen({ onBack }) {
  const [solveView, setSolveView] = useState('list'); // 'list' | 'solver'
  const [selectedExercise, setSelectedExercise] = useState(null);

  const [selectedOption, setSelectedOption] = useState(null);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);

  const exercises = useApi(() => api.pendingExercises(), [], []);

  const handleExerciseSelect = (ex) => {
    setSelectedExercise(ex);
    setSelectedOption(null);
    setUploadedFile(null);
    setSolveView('solver');
  };

  const handleUploadSolution = async () => {
    if (uploading) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];
      if (asset.size && asset.size > 10 * 1024 * 1024) {
        showAlert('Archivo muy grande', 'El archivo no puede superar los 10 MB.');
        return;
      }
      setUploading(true);
      const { path } = await api.uploadFile(asset);
      setUploadedFile({ name: asset.name, path });
      showAlert('¡Carga Exitosa!', `Archivo "${asset.name}" adjuntado exitosamente a tu solución.`);
    } catch (e) {
      showError(e, 'No se pudo subir el archivo');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitExercise = async () => {
    if (!selectedOption) {
      showAlert('Opción sin marcar', 'Por favor selecciona la opción que consideres correcta antes de enviar.');
      return;
    }

    if (!uploadedFile) {
      showAlert('Falta comprobante', 'Por favor sube tu desarrollo matemático presionando en "Subir Solución" para respaldar tu respuesta.');
      return;
    }

    setLoading(true);
    try {
      await api.submitExercise(selectedExercise.id, {
        selectedOption,
        filePath: uploadedFile.path,
      });
      showAlert('¡Ejercicio Enviado!', 'Tu solución ha sido enviada exitosamente para la revisión del profesor.');
      setSolveView('list');
      exercises.reload({ silent: true });
    } catch (e) {
      showError(e, 'No se pudo enviar tu solución');
    } finally {
      setLoading(false);
    }
  };

  const handleBackAction = () => {
    if (solveView === 'solver') {
      setSolveView('list');
    } else {
      onBack();
    }
  };

  // Renders list of subjects with exercises (CELAR 9)
  const renderList = () => (
    <View style={styles.cardContainer}>
      <View style={styles.titleRow}>
        <Feather name="edit" size={24} color="#1a1a2e" style={styles.titleIcon} />
        <Text style={styles.titleText}>Resolver Ejercicio</Text>
      </View>

      <StateView
        loading={exercises.loading}
        error={exercises.error}
        empty={exercises.data.length === 0}
        emptyText="¡Estás al día! No tienes ejercicios pendientes. Únete a materias para recibir nuevos ejercicios."
        onRetry={exercises.reload}
      />
      {!exercises.loading && !exercises.error && (
        <View style={styles.listContainer}>
          {exercises.data.map((ex) => (
            <TouchableOpacity
              key={ex.id}
              activeOpacity={0.8}
              style={styles.listItem}
              onPress={() => handleExerciseSelect(ex)}
            >
              <View style={styles.listItemLeft}>
                <Feather name="file-text" size={20} color="#8d99ae" style={styles.listIcon} />
                <View style={styles.itemTextContainer}>
                  <Text style={styles.itemSubjectText}>{ex.subject.name}</Text>
                  <Text style={styles.itemSubtitleText}>{ex.topic}</Text>
                </View>
              </View>
              <View style={[styles.statusDot, { backgroundColor: ex.subject.color }]} />
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={styles.actionsRowSingle}>
        <TouchableOpacity style={styles.btnVolver} onPress={handleBackAction}>
          <Text style={styles.btnText}>VOLVER</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // Renders exercise solver viewport (CELAR 10)
  const renderSolver = () => (
    <View style={styles.cardContainer}>
      {/* Subject Header card inside white container */}
      <View style={styles.titleRow}>
        <Feather name="file-text" size={24} color="#1a1a2e" style={styles.titleIcon} />
        <View style={styles.headerInfoCol}>
          <Text style={styles.headerSubjectTitle}>{selectedExercise?.subject.name}</Text>
          <Text style={styles.headerSubjectSub}>{selectedExercise?.topic}</Text>
        </View>
        <View style={[styles.statusDotHeader, { backgroundColor: selectedExercise?.subject.color }]} />
      </View>

      {/* Pregunta Box */}
      <View style={styles.formGroup}>
        <Text style={styles.inputLabel}>Pregunta</Text>
        <Text style={styles.questionBox}>{selectedExercise?.question}</Text>
      </View>

      {/* Multiple choice options */}
      <View style={styles.formGroup}>
        <Text style={styles.inputLabel}>Respuesta</Text>
        {(selectedExercise?.options || []).map((text, idx) => {
          const optId = idx + 1;
          return (
          <TouchableOpacity
            key={optId}
            activeOpacity={0.9}
            style={[
              styles.optionRow,
              selectedOption === optId && styles.selectedOptionRow
            ]}
            onPress={() => setSelectedOption(optId)}
          >
            <Text style={styles.optionIndex}>{optId}.</Text>
            <Text style={styles.optionText}>{text}</Text>
            <View style={styles.checkboxWrapper}>
              <MaterialCommunityIcons
                name={selectedOption === optId ? 'check-circle' : 'circle-outline'}
                size={22}
                color={selectedOption === optId ? '#06d6a0' : '#2835FF'}
              />
            </View>
          </TouchableOpacity>
          );
        })}
      </View>

      {/* Subir Solución Button */}
      <View style={styles.attachmentWrapper}>
        <TouchableOpacity
          style={[
            styles.btnSubirSolucion,
            uploadedFile && styles.btnSubirSolucionDone
          ]}
          onPress={handleUploadSolution}
        >
          <Feather
            name={uploadedFile ? 'check' : 'upload'}
            size={16}
            color="#ffffff"
            style={styles.attachmentIcon}
          />
          <Text style={styles.btnSubirText}>
            {uploading ? 'SUBIENDO...' : uploadedFile ? 'SOLUCIÓN SUBIDA' : 'SUBIR SOLUCIÓN'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Action buttons */}
      <View style={styles.actionsRow}>
        <TouchableOpacity style={styles.btnVolver} onPress={handleBackAction}>
          <Text style={styles.btnText}>VOLVER</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.btnEnviar}
          onPress={handleSubmitExercise}
          disabled={loading}
        >
          <Text style={styles.btnText}>{loading ? 'ENVIANDO...' : 'ENVIAR'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#2835FF" />
      <View style={styles.container}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Header */}
          <StudentHeader />

          {/* Sub-view rendering */}
          {solveView === 'list' && renderList()}
          {solveView === 'solver' && renderSolver()}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#2835FF',
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
  },
  cardContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 25,
    padding: 20,
    marginTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
    elevation: 4,
    borderWidth: 1.5,
    borderColor: '#e8ecf4',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f3ff',
    paddingBottom: 10,
  },
  titleIcon: {
    marginRight: 10,
  },
  titleText: {
    flex: 1,
    fontSize: 20,
    fontWeight: '900',
    color: '#1a1a2e',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  headerInfoCol: {
    flex: 1,
  },
  headerSubjectTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#1a1a2e',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  headerSubjectSub: {
    fontSize: 11,
    color: '#8d99ae',
    fontWeight: '700',
    marginTop: 2,
  },
  statusDotHeader: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginLeft: 10,
  },
  listContainer: {
    width: '100%',
    marginVertical: 10,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f4f6fc',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
    marginVertical: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  listItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  listIcon: {
    marginRight: 10,
  },
  itemTextContainer: {
    flex: 1,
  },
  itemSubjectText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1a1a2e',
    textTransform: 'uppercase',
  },
  itemSubtitleText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8d99ae',
    marginTop: 2,
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  formGroup: {
    marginBottom: 15,
    width: '100%',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#8d99ae',
    textTransform: 'uppercase',
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  questionBox: {
    backgroundColor: '#f4f6fc',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 13,
    color: '#1a1a2e',
    fontWeight: '600',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    lineHeight: 18,
    minHeight: 60,
    overflow: 'hidden',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f4f6fc',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginVertical: 4,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
  },
  selectedOptionRow: {
    borderColor: '#06d6a0',
    backgroundColor: '#06d6a008',
  },
  optionIndex: {
    fontSize: 14,
    fontWeight: '900',
    color: '#1a1a2e',
    width: 16,
  },
  optionText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#1a1a2e',
    lineHeight: 16,
  },
  checkboxWrapper: {
    paddingLeft: 8,
  },
  attachmentWrapper: {
    width: '100%',
    alignItems: 'center',
    marginVertical: 15,
  },
  btnSubirSolucion: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#00bdff',
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderRadius: 20,
    shadowColor: '#00bdff',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 3,
  },
  btnSubirSolucionDone: {
    backgroundColor: '#06d6a0',
    shadowColor: '#06d6a0',
  },
  attachmentIcon: {
    marginRight: 8,
  },
  btnSubirText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  actionsRowSingle: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginTop: 25,
  },
  btnVolver: {
    backgroundColor: '#fc3d39',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 25,
    shadowColor: '#fc3d39',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 3,
  },
  btnEnviar: {
    backgroundColor: '#2835FF',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 25,
    shadowColor: '#2835FF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 3,
  },
  btnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
});
