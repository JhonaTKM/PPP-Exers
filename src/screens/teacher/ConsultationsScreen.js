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
import TeacherHeader from '../../components/TeacherHeader';
import StateView from '../../components/StateView';
import { api } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import { showError } from '../../utils/alert';

const POLL_MS = 5000;

export default function ConsultationsScreen({ onBack }) {
  const [consultView, setConsultView] = useState('list'); // 'list' | 'detail' | 'chat'
  const [selectedId, setSelectedId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollViewRef = useRef();

  const threads = useApi(() => api.listConsultations(), [], []);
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

  const handleThreadSelect = (item) => {
    setSelectedId(item.id);
    setReplyText('');
    setConsultView(item.messages > 1 ? 'chat' : 'detail');
  };

  const send = async (text, clear) => {
    if (!text.trim() || sending) return false;
    setSending(true);
    try {
      await api.sendMessage(selectedId, text.trim());
      clear('');
      await thread.reload({ silent: true });
      return true;
    } catch (e) {
      showError(e, 'No se pudo enviar el mensaje');
      return false;
    } finally {
      setSending(false);
    }
  };

  const handleSendReply = async () => {
    if (await send(replyText, setReplyText)) setConsultView('chat');
  };

  const handleSendChatMessage = () => send(chatInput, setChatInput);

  const handleBackAction = () => {
    if (consultView === 'chat' || consultView === 'detail') {
      setSelectedId(null);
      setConsultView('list');
      threads.reload({ silent: true });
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
        loading={threads.loading}
        error={threads.error}
        empty={threads.data.length === 0}
        emptyText="No tienes consultas de tus alumnos."
        onRetry={threads.reload}
      />
      {!threads.loading && !threads.error && (
        <View style={styles.listContainer}>
          {threads.data.map((item) => (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.8}
              style={styles.listItem}
              onPress={() => handleThreadSelect(item)}
            >
              <View style={styles.listItemLeft}>
                <Feather name="help-circle" size={20} color="#8d99ae" style={styles.listIcon} />
                <View style={styles.itemTextContainer}>
                  <Text style={styles.itemSubjectText}>{item.subjectName}</Text>
                  <Text style={styles.itemStudentText}>
                    De: {item.studentName} · {item.topic}
                  </Text>
                </View>
              </View>
              <View style={[styles.statusDot, { backgroundColor: item.messages > 1 ? '#8d99ae' : item.color }]} />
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

  const renderDetail = () => (
    <View style={styles.cardContainer}>
      <View style={styles.titleRow}>
        <Feather name="help-circle" size={24} color="#1a1a2e" style={styles.titleIcon} />
        <Text style={styles.titleText}>{info?.subjectName}</Text>
        <View style={[styles.statusDotHeader, { backgroundColor: info?.color }]} />
      </View>

      <StateView loading={thread.loading} error={thread.error} onRetry={thread.reload} />
      {info && !thread.loading && (
        <>
          <View style={styles.formGroup}>
            <Text style={styles.inputLabel}>Tema</Text>
            <Text style={styles.staticBoxText}>{info.topic}</Text>
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.inputLabel}>Alumno</Text>
            <Text style={styles.staticBoxText}>{info.studentName}</Text>
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.inputLabel}>Consulta</Text>
            <Text style={styles.staticBoxTextArea}>{info.firstMessage}</Text>
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.inputLabel}>Respuesta</Text>
            <View style={styles.replyInputWrapper}>
              <TextInput
                style={styles.replyTextInput}
                placeholder="Escribe tu respuesta aquí..."
                placeholderTextColor="#a0aab8"
                multiline={true}
                numberOfLines={4}
                value={replyText}
                onChangeText={setReplyText}
              />
            </View>
          </View>
        </>
      )}

      <View style={styles.actionsRow}>
        <TouchableOpacity style={styles.btnVolver} onPress={handleBackAction}>
          <Text style={styles.btnText}>VOLVER</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btnEnviar} onPress={handleSendReply} disabled={sending}>
          <Text style={styles.btnText}>{sending ? 'ENVIANDO...' : 'ENVIAR'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderChat = () => (
    <View style={styles.cardContainer}>
      <View style={styles.titleRow}>
        <Feather name="message-square" size={24} color="#1a1a2e" style={styles.titleIcon} />
        <Text style={styles.titleText}>{info?.subjectName}</Text>
        <View style={[styles.statusDotHeader, { backgroundColor: info?.color }]} />
      </View>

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
              msg.sender === 'teacher' ? styles.bubbleWrapperRight : styles.bubbleWrapperLeft,
            ]}
          >
            <View
              style={[
                styles.bubble,
                msg.sender === 'teacher' ? styles.bubbleRight : styles.bubbleLeft,
              ]}
            >
              <Text style={msg.sender === 'teacher' ? styles.bubbleTextRight : styles.bubbleTextLeft}>
                {msg.text}
              </Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.chatInputBar}>
        <TextInput
          style={styles.chatInputField}
          placeholder="Escribe..."
          placeholderTextColor="#a0aab8"
          value={chatInput}
          onChangeText={setChatInput}
          onSubmitEditing={handleSendChatMessage}
        />
        <TouchableOpacity style={styles.chatSendBtn} onPress={handleSendChatMessage} disabled={sending}>
          <Feather name="send" size={16} color="#ffffff" />
        </TouchableOpacity>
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
          <TeacherHeader />

          {consultView === 'list' && renderList()}
          {consultView === 'detail' && renderDetail()}
          {consultView === 'chat' && renderChat()}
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
  itemStudentText: {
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
    minHeight: 70,
    lineHeight: 18,
    overflow: 'hidden',
  },
  replyInputWrapper: {
    backgroundColor: '#f4f6fc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    position: 'relative',
  },
  replyTextInput: {
    minHeight: 80,
    paddingHorizontal: 15,
    paddingTop: 12,
    paddingRight: 40,
    fontSize: 14,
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
    height: 160,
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
    paddingLeft: 15,
    paddingRight: 5,
    marginBottom: 15,
  },
  chatInputField: {
    flex: 1,
    fontSize: 13,
    color: '#1a1a2e',
    fontWeight: '600',
    height: '100%',
  },
  chatSendBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#2835FF',
    justifyContent: 'center',
    alignItems: 'center',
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
