import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import TeacherHeader from '../../components/TeacherHeader';
import StateView from '../../components/StateView';
import { api } from '../../api/client';
import { useApi } from '../../hooks/useApi';

function progressColor(st) {
  if (st.total === 0 || st.submitted === 0) return '#fc3d39';
  if (st.submitted < st.total) return '#ffd166';
  return '#06d6a0';
}

export default function SubjectsScreen({ onBack, onCreateNewSubject }) {
  const [subView, setSubView] = useState('list'); // 'list' | 'detail' | 'topic'
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [selectedTopic, setSelectedTopic] = useState(null);

  const subjects = useApi(() => api.listSubjects(), [], []);
  const topics = useApi(
    selectedSubject ? () => api.subjectTopics(selectedSubject.id) : null,
    [selectedSubject?.id],
    []
  );
  const students = useApi(
    selectedSubject && selectedTopic ? () => api.topicStudents(selectedSubject.id, selectedTopic.name) : null,
    [selectedSubject?.id, selectedTopic?.name],
    []
  );

  const handleSubjectSelect = (sub) => {
    setSelectedSubject(sub);
    setSubView('detail');
  };

  const handleTopicSelect = (topic) => {
    setSelectedTopic(topic);
    setSubView('topic');
  };

  const handleBackAction = () => {
    if (subView === 'topic') {
      setSelectedTopic(null);
      setSubView('detail');
    } else if (subView === 'detail') {
      setSelectedSubject(null);
      setSubView('list');
      subjects.reload({ silent: true });
    } else {
      onBack();
    }
  };

  const renderList = () => (
    <View style={styles.cardContainer}>
      <View style={styles.titleRow}>
        <Feather name="folder" size={24} color="#1a1a2e" style={styles.titleIcon} />
        <Text style={styles.titleText}>Materias</Text>
      </View>

      <StateView
        loading={subjects.loading}
        error={subjects.error}
        empty={subjects.data.length === 0}
        emptyText="Aún no tienes materias. Presiona CREAR para registrar la primera."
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
                <Feather name="file-text" size={20} color="#8d99ae" style={styles.listFileIcon} />
                <Text style={styles.listItemText}>
                  {sub.name} <Text style={styles.listItemMeta}>· Secc. {sub.section}</Text>
                </Text>
              </View>
              <View style={[styles.statusDot, { backgroundColor: sub.color || '#7209b7' }]} />
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={styles.actionsRow}>
        <TouchableOpacity style={styles.btnVolver} onPress={handleBackAction}>
          <Text style={styles.btnText}>VOLVER</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btnCrear} onPress={onCreateNewSubject}>
          <Text style={styles.btnText}>CREAR</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderDetail = () => (
    <View style={styles.cardContainer}>
      <View style={styles.titleRow}>
        <Feather name="folder" size={24} color="#1a1a2e" style={styles.titleIcon} />
        <Text style={styles.titleText}>{selectedSubject?.name}</Text>
        <View style={[styles.statusDotHeader, { backgroundColor: selectedSubject?.color }]} />
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.inputLabel}>Sección / Aula</Text>
        <Text style={styles.detailBoxText}>
          Sección {selectedSubject?.section} · Aula {selectedSubject?.classroom}
        </Text>
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.inputLabel}>Alumnos inscritos</Text>
        <Text style={styles.detailBoxText}>
          {selectedSubject?.enrolled} de {selectedSubject?.capacity} vacantes
        </Text>
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.inputLabel}>Descripción</Text>
        <Text style={styles.detailBoxTextArea}>{selectedSubject?.description}</Text>
      </View>

      <View style={styles.divider} />

      <Text style={styles.sectionSubtitle}>Temas Registrados</Text>
      <StateView
        loading={topics.loading}
        error={topics.error}
        empty={topics.data.length === 0}
        emptyText="Todavía no hay ejercicios en esta materia. Los temas aparecen al publicar ejercicios."
        onRetry={topics.reload}
      />
      {!topics.loading && !topics.error && (
        <View style={styles.listContainer}>
          {topics.data.map((topic) => (
            <TouchableOpacity
              key={topic.name}
              activeOpacity={0.8}
              style={styles.listItem}
              onPress={() => handleTopicSelect(topic)}
            >
              <View style={styles.listItemLeft}>
                <Feather name="file-text" size={20} color="#8d99ae" style={styles.listFileIcon} />
                <Text style={styles.listItemText}>
                  {topic.name} <Text style={styles.listItemMeta}>· {topic.exercises} ej.</Text>
                </Text>
              </View>
              <View style={[styles.statusDot, { backgroundColor: selectedSubject?.color }]} />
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

  const renderTopic = () => (
    <View style={styles.cardContainer}>
      <View style={styles.titleRow}>
        <Feather name="file-text" size={24} color="#1a1a2e" style={styles.titleIcon} />
        <Text style={styles.titleText}>{selectedTopic?.name}</Text>
        <View style={[styles.statusDotHeader, { backgroundColor: selectedSubject?.color }]} />
      </View>

      <Text style={styles.sectionSubtitle}>Alumnos en el Tema</Text>
      <StateView
        loading={students.loading}
        error={students.error}
        empty={students.data.length === 0}
        emptyText="No hay alumnos inscritos en esta materia."
        onRetry={students.reload}
      />
      {!students.loading && !students.error && (
        <View style={styles.listContainer}>
          {students.data.map((student) => (
            <View key={student.id} style={styles.listItemStatic}>
              <View style={styles.listItemLeft}>
                <Feather name="user" size={18} color="#8d99ae" style={styles.listFileIcon} />
                <Text style={styles.listItemStaticText}>
                  {student.name}
                  {'\n'}
                  <Text style={styles.listItemMeta}>
                    Entregó {student.submitted}/{student.total}
                    {student.avgScore != null ? ` · Promedio ${student.avgScore.toFixed(1)}/20` : ''}
                  </Text>
                </Text>
              </View>
              <View style={[styles.statusDot, { backgroundColor: progressColor(student) }]} />
            </View>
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

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#2835FF" />
      <View style={styles.container}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <TeacherHeader />

          {subView === 'list' && renderList()}
          {subView === 'detail' && renderDetail()}
          {subView === 'topic' && renderTopic()}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  listItemMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8d99ae',
  },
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
  listItemStatic: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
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
  listFileIcon: {
    marginRight: 10,
  },
  listItemText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1a1a2e',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  listItemStaticText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1a1a2e',
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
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
  detailBoxText: {
    backgroundColor: '#f4f6fc',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 14,
    color: '#1a1a2e',
    fontWeight: '600',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  detailBoxTextArea: {
    backgroundColor: '#f4f6fc',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 13,
    color: '#1a1a2e',
    fontWeight: '600',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    minHeight: 80,
    lineHeight: 18,
    overflow: 'hidden',
  },
  divider: {
    height: 1,
    backgroundColor: '#f0f3ff',
    marginVertical: 15,
  },
  sectionSubtitle: {
    fontSize: 13,
    fontWeight: '900',
    color: '#1a1a2e',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginTop: 5,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 25,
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
  btnCrear: {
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
