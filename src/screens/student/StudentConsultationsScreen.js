import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  StatusBar,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import StudentHeader from '../../components/StudentHeader';
import StateView from '../../components/StateView';
import { api } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import { showAlert, showError } from '../../utils/alert';

const POLL_MS = 5000;

export default function StudentConsultationsScreen({ onBack }) {
  const [consultView, setConsultView] = useState('list'); // 'list' | 'create' | 'chat'

  const [materia, setMateria] = useState(null);
  const [tema, setTema] = useState('');
  const [consulta, setConsulta] = useState('');
  const [creating, setCreating] = useState(false);

  const [selectedId, setSelectedId] = useState(null);
  const [chatInput, setChatInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollViewRef = useRef();

  const inquiries = useApi(() => api.listConsultations(), [], []);
  const subjects = useApi(consultView === 'create' ? () => api.listSubjects() : null, [consultView === 'create'], []);
  const thread = useApi(selectedId ? () => api.getConsultation(selectedId) : null, [selectedId]);
  const info = thread.data?.consultation;
  const messages = thread.data?.messages || [];

  useEffect(() => {
    if (consultView !== 'chat' || !selectedId) return undefined;
    const t = setInterval(() => thread.reload({ silent: true }), POLL_MS);
    return () => clearInterval(t);
  }, [consultView, selectedId, thread.reload]);

  useEffect(() => {
    if (consultView === 'chat') {
      setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [consultView, messages.length]);

  const handleInquirySelect = (item) => {
    setSelectedId(item.id);
    setConsultView('chat');
  };

  const handleCreateInquiry = async () => {
    if (!materia || !tema.trim() || !consulta.trim()) {
      showAlert('Campos vacíos', 'Por favor elige la materia y completa el tema y la consulta.');
      return;
    }

    setCreating(true);
    try {
      await api.createConsultation({ subjectId: materia.id, topic: tema.trim(), message: consulta.trim() });
      showAlert('¡Consulta Enviada!', 'Tu consulta ha sido enviada exitosamente al profesor ' + materia.teacherName + '.');
      setMateria(null);
      setTema('');
      setConsulta('');
      setConsultView('list');
      inquiries.reload({ silent: true });
    } catch (e) {
      showError(e, 'No se pudo enviar la consulta');
    } finally {
      setCreating(false);
    }
  };

  const handleSendChatMessage = async () => {
    if (!chatInput.trim() || sending) return;
    setSending(true);
    try {
      await api.sendMessage(selectedId, chatInput.trim());
      setChatInput('');
      await thread.reload({ silent: true });
    } catch (e) {
      showError(e, 'No se pudo enviar el mensaje');
    } finally {
      setSending(false);
    }
  };

  const handleBackAction = () => {
    if (consultView === 'chat' || consultView === 'create') {
      setSelectedId(null);
      setConsultView('list');
      inquiries.reload({ silent: true });
    } else {
      onBack();
    }
  };

  const renderList = () => (
    <View style={styles.cardContainer}>
      <View style={styles.titleRow}>
        <Feather name="help-circle" size={24} color="#1a1a2e" style={styles.titleIcon} />
        <Text style={styles.titleText}>Consultas</Text>
      </View>

      <StateView
        loading={inquiries.loading}
        error={inquiries.error}
        empty={inquiries.data.length === 0}
        emptyText="Aún no tienes consultas. Presiona NUEVA para escribirle a un profesor."
        onRetry={inquiries.reload}
      />
      {!inquiries.loading && !inquiries.error && (
        <View style={styles.listContainer}>
          {inquiries.data.map((item) => (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.8}
              style={styles.listItem}
              onPress={() => handleInquirySelect(item)}
            >
              <View style={styles.listItemLeft}>
                <Feather name="message-square" size={20} color="#8d99ae" style={styles.listIcon} />
                <View style={styles.itemTextContainer}>
                  <Text style={styles.itemSubjectText}>{item.subjectName}</Text>
                  <Text style={styles.itemProfessorText}>
                    Profesor: {item.teacherName} · {item.topic}
                  </Text>
                </View>
              </View>
              <View style={[styles.statusDot, { backgroundColor: item.messages > 1 ? '#06d6a0' : item.color }]} />
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={styles.actionsRow}>
        <TouchableOpacity style={styles.btnVolver} onPress={handleBackAction}>
          <Text style={styles.btnText}>VOLVER</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btnNueva} onPress={() => setConsultView('create')}>
          <Text style={styles.btnText}>NUEVA</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderCreateForm = () => (
    <View style={styles.cardContainer}>
      <View style={styles.titleRow}>
        <Feather name="help-circle" size={24} color="#1a1a2e" style={styles.titleIcon} />
        <Text style={styles.titleText}>Consulta</Text>
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.inputLabel}>Materia</Text>
        <StateView
          loading={subjects.loading}
          error={subjects.error}
          empty={subjects.data.length === 0}
          emptyText="Únete a una materia para poder hacer consultas."
          onRetry={subjects.reload}
        />
        <View style={styles.chipsRow}>
          {subjects.data.map((sub) => {
            const active = materia?.id === sub.id;
            return (
              <TouchableOpacity
                key={sub.id}
                style={[styles.chip, active && { backgroundColor: sub.color, borderColor: sub.color }]}
                onPress={() => setMateria(sub)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{sub.name}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.inputLabel}>Tema</Text>
        <TextInput
          style={styles.textInput}
          placeholder="Escribe el tema de consulta..."
          placeholderTextColor="#a0aab8"
          value={tema}
          onChangeText={setTema}
        />
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.inputLabel}>Profesor</Text>
        <Text style={[styles.textInput, !materia && styles.placeholderText]}>
          {materia ? materia.teacherName : 'Se completa al elegir la materia'}
        </Text>
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.inputLabel}>Consulta</Text>
        <View style={styles.largeInputWrapper}>
          <TextInput
            style={styles.largeTextInput}
            placeholder="Escribe tu consulta o duda aquí..."
            placeholderTextColor="#a0aab8"
            multiline={true}
            numberOfLines={4}
            value={consulta}
            onChangeText={setConsulta}
          />
        </View>
      </View>

      <View style={styles.actionsRow}>
        <TouchableOpacity style={styles.btnVolver} onPress={handleBackAction}>
          <Text style={styles.btnText}>VOLVER</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btnEnviar} onPress={handleCreateInquiry} disabled={creating}>
          <Text style={styles.btnText}>{creating ? 'ENVIANDO...' : 'ENVIAR'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderChat = () => (
    <View style={styles.cardContainer}>
      <View style={styles.titleRow}>
        <Feather name="message-square" size={24} color="#1a1a2e" style={styles.titleIcon} />
        <Text style={styles.titleText}>{info?.subjectName}</Text>
        <View style={[styles.statusDotHeader, info && { backgroundColor: info.color }]} />
      </View>

      {info && (
        <View style={styles.teacherDetailsBox}>
          <Text style={styles.teacherDetailsText}>Profesor: {info.teacherName}</Text>
          <Text style={styles.teacherDetailsSub}>Tema: {info.topic}</Text>
        </View>
      )}

      <StateView loading={thread.loading} error={thread.error} onRetry={thread.reload} />
      <ScrollView
        ref={scrollViewRef}
        style={styles.chatScroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.chatScrollContent}
      >
        {messages.map((msg) => (
          <View
            key={msg.id}
            style={[
              styles.bubbleWrapper,
              msg.sender === 'student' ? styles.bubbleWrapperRight : styles.bubbleWrapperLeft,
            ]}
          >
            <View
              style={[
                styles.bubble,
                msg.sender === 'student' ? styles.bubbleRight : styles.bubbleLeft,
              ]}
            >
              <Text style={msg.sender === 'student' ? styles.bubbleTextRight : styles.bubbleTextLeft}>
                {msg.text}
              </Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.chatInputBar}>
        <TextInput
          style={styles.chatInputField}
          placeholder="escribir..."
          placeholderTextColor="#a0aab8"
          value={chatInput}
          onChangeText={setChatInput}
          onSubmitEditing={handleSendChatMessage}
        />
      </View>

      <View style={styles.actionsRow}>
        <TouchableOpacity style={styles.btnVolver} onPress={handleBackAction}>
          <Text style={styles.btnText}>VOLVER</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btnEnviar} onPress={handleSendChatMessage} disabled={sending}>
          <Text style={styles.btnText}>{sending ? 'ENVIANDO...' : 'ENVIAR'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#2835FF" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <StudentHeader />

          {consultView === 'list' && renderList()}
          {consultView === 'create' && renderCreateForm()}
          {consultView === 'chat' && renderChat()}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    borderWidth: 1.5,
    borderColor: '#e8ecf4',
    backgroundColor: '#f4f6fc',
    borderRadius: 15,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginRight: 8,
    marginBottom: 8,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1a1a2e',
  },
  chipTextActive: {
    color: '#ffffff',
  },
  placeholderText: {
    color: '#a0aab8',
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
    backgroundColor: '#7209b7',
    marginLeft: 10,
  },
  teacherDetailsBox: {
    backgroundColor: '#f4f6fc',
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  teacherDetailsText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1a1a2e',
  },
  teacherDetailsSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8d99ae',
    marginTop: 2,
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
    paddingVertical: 12,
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
  itemProfessorText: {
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
  textInput: {
    backgroundColor: '#f4f6fc',
    borderRadius: 12,
    height: 42,
    paddingHorizontal: 15,
    fontSize: 13,
    color: '#1a1a2e',
    fontWeight: '600',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  largeInputWrapper: {
    backgroundColor: '#f4f6fc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    position: 'relative',
  },
  largeTextInput: {
    minHeight: 80,
    paddingHorizontal: 15,
    paddingTop: 12,
    paddingRight: 40,
    fontSize: 13,
    color: '#1a1a2e',
    fontWeight: '600',
    textAlignVertical: 'top',
  },
  attachmentIcon: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    padding: 4,
  },
  chatScroll: {
    height: 140,
    backgroundColor: '#f4f6fc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 10,
    marginBottom: 15,
  },
  chatScrollContent: {
    paddingBottom: 10,
  },
  bubbleWrapper: {
    width: '100%',
    marginVertical: 4,
    flexDirection: 'row',
  },
  bubbleWrapperLeft: {
    justifyContent: 'flex-start',
  },
  bubbleWrapperRight: {
    justifyContent: 'flex-end',
  },
  bubble: {
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    maxWidth: '80%',
  },
  bubbleLeft: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  bubbleRight: {
    backgroundColor: '#2835FF',
  },
  bubbleTextLeft: {
    color: '#1a1a2e',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  bubbleTextRight: {
    color: '#ffffff',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  chatInputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f4f6fc',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    height: 40,
    paddingHorizontal: 15,
    marginBottom: 15,
  },
  chatInputField: {
    flex: 1,
    fontSize: 13,
    color: '#1a1a2e',
    fontWeight: '600',
    height: '100%',
  },
  attachmentIconInChat: {
    padding: 4,
    marginLeft: 10,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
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
  btnNueva: {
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
