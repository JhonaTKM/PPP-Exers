import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Linking,
  Platform,
  SafeAreaView,
  StatusBar,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import TeacherHeader from '../../components/TeacherHeader';
import StateView from '../../components/StateView';
import { api } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import { showAlert, showError } from '../../utils/alert';

export default function GradingScreen({ onBack }) {
  const [gradeView, setGradeView] = useState('subjects');
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState(null);

  const [score, setScore] = useState('');
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(false);

  const subjects = useApi(() => api.listSubjects(), [], []);
  const tasks = useApi(
    selectedSubject ? () => api.subjectExercises(selectedSubject.id) : null,
    [selectedSubject?.id],
    []
  );
  const submissions = useApi(
    selectedTask ? () => api.exerciseSubmissions(selectedTask.id) : null,
    [selectedTask?.id],
    []
  );
  const detail = useApi(
    selectedSubmissionId
      ? async () => {
          const d = await api.getSubmission(selectedSubmissionId);
          setScore(d.score != null ? String(d.score) : '');
          setFeedback(d.feedback || '');
          return d;
        }
      : null,
    [selectedSubmissionId]
  );

  const handleSubjectSelect = (sub) => {
    setSelectedSubject(sub);
    setGradeView('tasks');
  };

  const handleTaskSelect = (task) => {
    setSelectedTask(task);
    setGradeView('submissions');
  };

  const handleSubmissionSelect = (sub) => {
    setSelectedSubmissionId(sub.id);
    setScore('');
    setFeedback('');
    setGradeView('grade');
  };

  const handleGradeSubmit = async () => {
    if (!score.trim() || !feedback.trim()) {
      showAlert('Calificación incompleta', 'Por favor ingresa la calificación y una observación.');
      return;
    }

    const numScore = parseFloat(score.replace(',', '.'));
    if (isNaN(numScore) || numScore < 0 || numScore > 20) {
      showAlert('Calificación inválida', 'Por favor ingresa un puntaje válido entre 0 y 20.');
      return;
    }

    setLoading(true);
    try {
      await api.gradeSubmission(selectedSubmissionId, numScore, feedback.trim());
      showAlert(
        '¡Calificación Enviada!',
        `El alumno ${detail.data?.studentName} ha sido calificado con ${numScore}/20 exitosamente.`
      );
      setSelectedSubmissionId(null);
      setGradeView('submissions');
      submissions.reload({ silent: true });
      tasks.reload({ silent: true });
    } catch (e) {
      showError(e, 'No se pudo guardar la calificación');
    } finally {
      setLoading(false);
    }
  };

  const handleViewAttachment = async () => {
    const url = detail.data?.fileUrl;
    if (!url) {
      showAlert('Sin archivo', 'El alumno no adjuntó un archivo o el almacenamiento no está configurado.');
      return;
    }
    try {
      await Linking.openURL(url);
    } catch (e) {
      showError(e, 'No se pudo abrir el archivo');
    }
  };

  const handleBackAction = () => {
    if (gradeView === 'grade') {
      setSelectedSubmissionId(null);
      setGradeView('submissions');
    } else if (gradeView === 'submissions') {
      setSelectedTask(null);
      setGradeView('tasks');
    } else if (gradeView === 'tasks') {
      setSelectedSubject(null);
      setGradeView('subjects');
    } else {
      onBack();
    }
  };

  const backButton = (
    <View style={styles.actionsRowSingle}>
      <TouchableOpacity style={styles.btnVolver} onPress={handleBackAction}>
        <Text style={styles.btnText}>VOLVER</Text>
      </TouchableOpacity>
    </View>
  );

  const renderSubjects = () => (
    <View style={styles.cardContainer}>
      <View style={styles.titleRow}>
        <Feather name="bar-chart-2" size={24} color="#1a1a2e" style={styles.titleIcon} />
        <Text style={styles.titleText}>Calificación</Text>
      </View>

      <StateView
        loading={subjects.loading}
        error={subjects.error}
        empty={subjects.data.length === 0}
        emptyText="Aún no tienes materias."
        onRetry={subjects.reload}
      />
      {!subjects.loading && !subjects.error && (
        <View style={styles.listContainer}>
          {subjects.data.map((sub) => (
            <TouchableOpacity
              key={sub.id}
              activeOpacity={0.8}
              style={styles.listItem}
              onPress={() => handleSubjectSelect(sub)}
            >
              <View style={styles.listItemLeft}>
                <Feather name="file-text" size={20} color="#8d99ae" style={styles.listIcon} />
                <Text style={styles.listItemText}>
                  {sub.name} · {sub.section}
                </Text>
              </View>
              <View style={[styles.statusDot, { backgroundColor: sub.color }]} />
            </TouchableOpacity>
          ))}
        </View>
      )}
      {backButton}
    </View>
  );

  const renderTasks = () => (
    <View style={styles.cardContainer}>
      <View style={styles.titleRow}>
        <Feather name="folder" size={24} color="#1a1a2e" style={styles.titleIcon} />
        <Text style={styles.titleText}>{selectedSubject?.name}</Text>
        <View style={[styles.statusDotHeader, { backgroundColor: selectedSubject?.color }]} />
      </View>

      <StateView
        loading={tasks.loading}
        error={tasks.error}
        empty={tasks.data.length === 0}
        emptyText="Esta materia aún no tiene ejercicios."
        onRetry={tasks.reload}
      />
      {!tasks.loading && !tasks.error && (
        <View style={styles.listContainer}>
          {tasks.data.map((task) => {
            const status =
              task.submissions === 0 ? 'SIN ENTREGAS' : task.pending > 0 ? `${task.pending} POR CALIFICAR` : 'COMPLETADO';
            const color = task.submissions === 0 ? '#8d99ae' : task.pending > 0 ? '#06d6a0' : '#2835FF';
            return (
              <TouchableOpacity
                key={task.id}
                activeOpacity={0.8}
                style={styles.listItem}
                onPress={() => handleTaskSelect(task)}
              >
                <View style={styles.listItemLeft}>
                  <Feather name="edit-3" size={20} color="#8d99ae" style={styles.listIcon} />
                  <Text style={styles.listItemText} numberOfLines={1}>
                    {task.topic}
                  </Text>
                </View>
                <View style={[styles.badge, { backgroundColor: color }]}>
                  <Text style={styles.badgeText}>{status}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
      {backButton}
    </View>
  );

  const renderSubmissions = () => (
    <View style={styles.cardContainer}>
      <View style={styles.titleRow}>
        <Feather name="users" size={24} color="#1a1a2e" style={styles.titleIcon} />
        <Text style={styles.titleText}>{selectedTask?.topic}</Text>
        <View style={[styles.statusDotHeader, { backgroundColor: selectedSubject?.color }]} />
      </View>

      <StateView
        loading={submissions.loading}
        error={submissions.error}
        empty={submissions.data.length === 0}
        emptyText="Ningún alumno ha entregado este ejercicio todavía."
        onRetry={submissions.reload}
      />
      {!submissions.loading && !submissions.error && (
        <View style={styles.listContainer}>
          {submissions.data.map((sub) => (
            <TouchableOpacity
              key={sub.id}
              activeOpacity={0.8}
              style={styles.listItem}
              onPress={() => handleSubmissionSelect(sub)}
            >
              <View style={styles.listItemLeft}>
                <Feather name="user" size={20} color="#8d99ae" style={styles.listIcon} />
                <Text style={styles.listItemText} numberOfLines={1}>
                  {sub.studentName}
                </Text>
              </View>
              <View style={[styles.badge, { backgroundColor: sub.score != null ? '#2835FF' : '#06d6a0' }]}>
                <Text style={styles.badgeText}>{sub.score != null ? `${sub.score}/20` : 'PENDIENTE'}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {backButton}
    </View>
  );

  const renderGradingPortal = () => {
    const d = detail.data;
    return (
      <View style={styles.cardContainer}>
        <View style={styles.titleRow}>
          <Feather name="check-square" size={24} color="#1a1a2e" style={styles.titleIcon} />
          <Text style={styles.titleText}>{selectedTask?.topic}</Text>
          <View style={[styles.statusDotHeader, { backgroundColor: selectedSubject?.color }]} />
        </View>

        <StateView loading={detail.loading} error={detail.error} onRetry={detail.reload} />
        {d && !detail.loading && (
          <>
            <View style={styles.formGroup}>
              <Text style={styles.inputLabel}>Alumno</Text>
              <Text style={styles.staticBoxText}>{d.studentName}</Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.inputLabel}>Pregunta</Text>
              <Text style={styles.staticBoxTextArea}>{d.question}</Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.inputLabel}>
                Respuesta del Alumno {d.isCorrect ? '✅ Correcta' : '❌ Incorrecta'}
              </Text>
              <Text style={styles.staticBoxTextArea}>
                {d.selectedOption}. {d.options?.[d.selectedOption - 1]}
                {!d.isCorrect && `\n\nCorrecta: ${d.correctOption}. ${d.options?.[d.correctOption - 1]}`}
              </Text>
            </View>

            <View style={styles.attachmentRow}>
              <TouchableOpacity style={styles.btnVerSolucion} onPress={handleViewAttachment}>
                <Feather name="eye" size={16} color="#ffffff" style={styles.btnSolucionIcon} />
                <Text style={styles.btnSolucionText}>VER SOLUCIÓN</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.gradeFeedbackRow}>
              <View style={styles.gradeInputCol}>
                <Text style={styles.inputLabel}>Calificación</Text>
                <TextInput
                  style={styles.gradeInput}
                  placeholder="0-20"
                  placeholderTextColor="#a0aab8"
                  keyboardType="decimal-pad"
                  maxLength={4}
                  value={score}
                  onChangeText={setScore}
                />
              </View>
              <View style={styles.feedbackInputCol}>
                <Text style={styles.inputLabel}>Observación</Text>
                <TextInput
                  style={styles.feedbackInput}
                  placeholder="Observaciones de la tarea..."
                  placeholderTextColor="#a0aab8"
                  multiline={true}
                  numberOfLines={3}
                  value={feedback}
                  onChangeText={setFeedback}
                />
              </View>
            </View>
          </>
        )}

        <View style={styles.actionsRow}>
          <TouchableOpacity style={styles.btnVolver} onPress={handleBackAction}>
            <Text style={styles.btnText}>VOLVER</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btnEnviar} onPress={handleGradeSubmit} disabled={loading || !d}>
            <Text style={styles.btnText}>{loading ? 'ENVIANDO...' : 'ENVIAR'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#2835FF" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <TeacherHeader />

          {gradeView === 'subjects' && renderSubjects()}
          {gradeView === 'tasks' && renderTasks()}
          {gradeView === 'submissions' && renderSubmissions()}
          {gradeView === 'grade' && renderGradingPortal()}
        </ScrollView>
      </KeyboardAvoidingView>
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
  listItemText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1a1a2e',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  badge: {
    borderRadius: 8,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '900',
  },
  formGroup: {
    marginBottom: 12,
    width: '100%',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#8d99ae',
    textTransform: 'uppercase',
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  staticBoxText: {
    backgroundColor: '#f4f6fc',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 10,
    fontSize: 14,
    color: '#1a1a2e',
    fontWeight: '600',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  staticBoxTextArea: {
    backgroundColor: '#f4f6fc',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 13,
    color: '#1a1a2e',
    fontWeight: '600',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    minHeight: 60,
    lineHeight: 18,
    overflow: 'hidden',
  },
  attachmentRow: {
    width: '100%',
    marginVertical: 10,
    alignItems: 'flex-start',
  },
  btnVerSolucion: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#00bdff',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 15,
    shadowColor: '#00bdff',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 3,
  },
  btnSolucionIcon: {
    marginRight: 6,
  },
  btnSolucionText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  gradeFeedbackRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 10,
    marginBottom: 15,
  },
  gradeInputCol: {
    width: '26%',
  },
  gradeInput: {
    backgroundColor: '#f4f6fc',
    borderRadius: 12,
    height: 48,
    textAlign: 'center',
    fontSize: 16,
    color: '#1a1a2e',
    fontWeight: '800',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  feedbackInputCol: {
    width: '70%',
  },
  feedbackInput: {
    backgroundColor: '#f4f6fc',
    borderRadius: 12,
    height: 80,
    paddingHorizontal: 15,
    paddingTop: 12,
    fontSize: 13,
    color: '#1a1a2e',
    fontWeight: '600',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    textAlignVertical: 'top',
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
