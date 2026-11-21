import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { AuthProvider, useAuth } from './src/context/AuthContext';

import WelcomeScreen from './src/screens/WelcomeScreen';
import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen1 from './src/screens/RegisterScreen1';
import RegisterScreen2 from './src/screens/RegisterScreen2';

import StudentMenuScreen from './src/screens/student/StudentMenuScreen';
import SolveExerciseScreen from './src/screens/student/SolveExerciseScreen';
import StudentSubjectsScreen from './src/screens/student/StudentSubjectsScreen';
import StudentConsultationsScreen from './src/screens/student/StudentConsultationsScreen';
import StudentGradingScreen from './src/screens/student/StudentGradingScreen';
import StudentSettingsScreen from './src/screens/student/StudentSettingsScreen';

import TeacherMenuScreen from './src/screens/teacher/TeacherMenuScreen';
import CreateExerciseScreen from './src/screens/teacher/CreateExerciseScreen';
import CreateSubjectScreen from './src/screens/teacher/CreateSubjectScreen';
import SubjectsScreen from './src/screens/teacher/SubjectsScreen';
import ConsultationsScreen from './src/screens/teacher/ConsultationsScreen';
import GradingScreen from './src/screens/teacher/GradingScreen';
import SettingsScreen from './src/screens/teacher/SettingsScreen';

export default function App() {
  return (
    <AuthProvider>
      <View style={styles.container}>
        <Root />
        <StatusBar style="light" />
      </View>
    </AuthProvider>
  );
}

function Root() {
  const { user, restoring, logout } = useAuth();
  const [currentScreen, setCurrentScreen] = useState('welcome');
  const [registrationData, setRegistrationData] = useState({});

  const go = (screen) => setCurrentScreen(screen);

  const handleLogout = async () => {
    await logout();
    setCurrentScreen('login');
  };

  if (restoring) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#ffffff" />
      </View>
    );
  }

  if (!user) {
    switch (currentScreen) {
      case 'welcome':
        return <WelcomeScreen onNext={() => go('login')} />;
      case 'register_1':
        return (
          <RegisterScreen1
            existingData={registrationData}
            onNext={(step1) => {
              setRegistrationData((prev) => ({ ...prev, ...step1 }));
              go('register_2');
            }}
            onBack={() => go('login')}
          />
        );
      case 'register_2':
        return (
          <RegisterScreen2
            registrationData={registrationData}
            onRegistered={() => {
              setRegistrationData({});
              go('menu');
            }}
            onBack={() => go('register_1')}
          />
        );
      case 'login':
      default:
        return (
          <LoginScreen
            onLoginSuccess={() => go('menu')}
            onRegister={() => {
              setRegistrationData({});
              go('register_1');
            }}
          />
        );
    }
  }

  if (user.role === 'Estudiante') {
    const back = () => go('menu');
    switch (currentScreen) {
      case 'solve_exercise':
        return <SolveExerciseScreen onBack={back} />;
      case 'student_subjects':
        return <StudentSubjectsScreen onBack={back} />;
      case 'student_consultations':
        return <StudentConsultationsScreen onBack={back} />;
      case 'student_grading':
        return <StudentGradingScreen onBack={back} />;
      case 'student_settings':
        return <StudentSettingsScreen onBack={back} onLogout={handleLogout} />;
      default:
        return <StudentMenuScreen onNavigate={go} onLogout={handleLogout} />;
    }
  }

  const back = () => go('menu');
  switch (currentScreen) {
    case 'create_exercise':
      return <CreateExerciseScreen onBack={back} />;
    case 'subjects':
      return <SubjectsScreen onCreateNewSubject={() => go('create_subject')} onBack={back} />;
    case 'create_subject':
      return <CreateSubjectScreen onBack={() => go('subjects')} />;
    case 'consultations':
      return <ConsultationsScreen onBack={back} />;
    case 'grading':
      return <GradingScreen onBack={back} />;
    case 'settings':
      return <SettingsScreen onBack={back} onLogout={handleLogout} />;
    default:
      return <TeacherMenuScreen onNavigate={go} onLogout={handleLogout} />;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#2835FF',
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2835FF',
  },
});
