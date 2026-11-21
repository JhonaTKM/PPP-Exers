package api

import (
	"net/http"

	"github.com/gorilla/handlers"
	"github.com/gorilla/mux"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/mateochoy/exers-server/internal/config"
	"github.com/mateochoy/exers-server/internal/storage"
)

type Server struct {
	cfg     config.Config
	db      *pgxpool.Pool
	storage *storage.Client
}

func NewServer(cfg config.Config, db *pgxpool.Pool) *Server {
	s := &Server{cfg: cfg, db: db}
	if cfg.StorageEnabled() {
		s.storage = storage.New(cfg.SupabaseURL, cfg.SupabaseServiceKey, cfg.StorageBucket)
	}
	return s
}

func (s *Server) Handler() http.Handler {
	r := mux.NewRouter()
	r.NotFoundHandler = http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusNotFound, "Ruta no encontrada")
	})
	r.MethodNotAllowedHandler = http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusMethodNotAllowed, "Método no permitido")
	})

	api := r.PathPrefix("/api").Subrouter()

	api.HandleFunc("/health", s.handleHealth).Methods(http.MethodGet)
	api.HandleFunc("/auth/register", s.handleRegister).Methods(http.MethodPost)
	api.HandleFunc("/auth/login", s.handleLogin).Methods(http.MethodPost)

	p := api.NewRoute().Subrouter()
	p.Use(s.authMiddleware)

	p.HandleFunc("/me", s.handleGetMe).Methods(http.MethodGet)
	p.HandleFunc("/me", s.handleUpdateMe).Methods(http.MethodPut)
	p.HandleFunc("/me", s.handleDeleteMe).Methods(http.MethodDelete)
	p.HandleFunc("/me/password", s.handleChangePassword).Methods(http.MethodPut)

	p.HandleFunc("/subjects", s.handleListSubjects).Methods(http.MethodGet)
	p.HandleFunc("/subjects", requireRole(RoleTeacher, s.handleCreateSubject)).Methods(http.MethodPost)
	p.HandleFunc("/subjects/available", requireRole(RoleStudent, s.handleAvailableSubjects)).Methods(http.MethodGet)
	p.HandleFunc("/subjects/{id:[0-9]+}/enroll", requireRole(RoleStudent, s.handleEnroll)).Methods(http.MethodPost)
	p.HandleFunc("/subjects/{id:[0-9]+}/topics", requireRole(RoleTeacher, s.handleSubjectTopics)).Methods(http.MethodGet)
	p.HandleFunc("/subjects/{id:[0-9]+}/topic-students", requireRole(RoleTeacher, s.handleTopicStudents)).Methods(http.MethodGet)
	p.HandleFunc("/subjects/{id:[0-9]+}/exercises", requireRole(RoleTeacher, s.handleSubjectExercises)).Methods(http.MethodGet)

	p.HandleFunc("/exercises", requireRole(RoleTeacher, s.handleCreateExercise)).Methods(http.MethodPost)
	p.HandleFunc("/exercises/pending", requireRole(RoleStudent, s.handlePendingExercises)).Methods(http.MethodGet)
	p.HandleFunc("/exercises/{id:[0-9]+}/submissions", requireRole(RoleStudent, s.handleSubmitExercise)).Methods(http.MethodPost)
	p.HandleFunc("/exercises/{id:[0-9]+}/submissions", requireRole(RoleTeacher, s.handleExerciseSubmissions)).Methods(http.MethodGet)
	p.HandleFunc("/submissions/{id:[0-9]+}", s.handleGetSubmission).Methods(http.MethodGet)
	p.HandleFunc("/submissions/{id:[0-9]+}/grade", requireRole(RoleTeacher, s.handleGradeSubmission)).Methods(http.MethodPut)
	p.HandleFunc("/grades", requireRole(RoleStudent, s.handleMyGrades)).Methods(http.MethodGet)
	p.HandleFunc("/uploads", s.handleUpload).Methods(http.MethodPost)

	p.HandleFunc("/consultations", s.handleListConsultations).Methods(http.MethodGet)
	p.HandleFunc("/consultations", requireRole(RoleStudent, s.handleCreateConsultation)).Methods(http.MethodPost)
	p.HandleFunc("/consultations/{id:[0-9]+}", s.handleGetConsultation).Methods(http.MethodGet)
	p.HandleFunc("/consultations/{id:[0-9]+}/messages", s.handleSendMessage).Methods(http.MethodPost)

	cors := handlers.CORS(
		handlers.AllowedOrigins(s.cfg.AllowedOrigins),
		handlers.AllowedMethods([]string{"GET", "POST", "PUT", "DELETE", "OPTIONS"}),
		handlers.AllowedHeaders([]string{"Authorization", "Content-Type"}),
	)
	return handlers.RecoveryHandler(handlers.PrintRecoveryStack(true))(cors(r))
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	dbOK := s.db.Ping(r.Context()) == nil
	status := http.StatusOK
	if !dbOK {
		status = http.StatusServiceUnavailable
	}
	writeJSON(w, status, map[string]any{
		"ok":      dbOK,
		"db":      dbOK,
		"storage": s.storage != nil,
	})
}
