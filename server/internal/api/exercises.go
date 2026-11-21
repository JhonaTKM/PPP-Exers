package api

import (
	"encoding/json"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"
)

type exerciseSubject struct {
	ID    int64  `json:"id"`
	Name  string `json:"name"`
	Color string `json:"color"`
}

func (s *Server) handleCreateExercise(w http.ResponseWriter, r *http.Request) {
	var in struct {
		SubjectID     int64    `json:"subjectId"`
		Topic         string   `json:"topic"`
		Question      string   `json:"question"`
		Options       []string `json:"options"`
		CorrectOption int      `json:"correctOption"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	clean(&in.Topic, &in.Question)
	if in.SubjectID == 0 || anyEmpty(in.Topic, in.Question) {
		writeError(w, http.StatusBadRequest, "Por favor completa la materia, el tema y la pregunta")
		return
	}
	if len(in.Options) != 4 {
		writeError(w, http.StatusBadRequest, "El ejercicio debe tener exactamente 4 opciones")
		return
	}
	for i := range in.Options {
		clean(&in.Options[i])
		if in.Options[i] == "" {
			writeError(w, http.StatusBadRequest, "Por favor llena las 4 opciones de respuesta")
			return
		}
	}
	if in.CorrectOption < 1 || in.CorrectOption > 4 {
		writeError(w, http.StatusBadRequest, "Marca la opción correcta (1 a 4)")
		return
	}
	if !s.teacherOwnsSubject(w, r, in.SubjectID) {
		return
	}

	opts, _ := json.Marshal(in.Options)
	var id int64
	err := s.db.QueryRow(r.Context(), `
		insert into exercises (subject_id, topic, question, options, correct_option)
		values ($1, $2, $3, $4::jsonb, $5) returning id`,
		in.SubjectID, in.Topic, in.Question, string(opts), in.CorrectOption,
	).Scan(&id)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]int64{"id": id})
}

func (s *Server) handleSubjectExercises(w http.ResponseWriter, r *http.Request) {
	id := pathID(r)
	if !s.teacherOwnsSubject(w, r, id) {
		return
	}
	rows, err := s.db.Query(r.Context(), `
		select e.id, e.topic, e.question,
			count(sub.id)::int as submissions,
			count(sub.id) filter (where sub.score is null)::int as pending
		from exercises e
		left join submissions sub on sub.exercise_id = e.id
		where e.subject_id = $1
		group by e.id
		order by e.created_at desc`, id)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	defer rows.Close()

	type item struct {
		ID          int64  `json:"id"`
		Topic       string `json:"topic"`
		Question    string `json:"question"`
		Submissions int    `json:"submissions"`
		Pending     int    `json:"pending"`
	}
	out := []item{}
	for rows.Next() {
		var it item
		if err := rows.Scan(&it.ID, &it.Topic, &it.Question, &it.Submissions, &it.Pending); err != nil {
			s.serverError(w, r, err)
			return
		}
		out = append(out, it)
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handlePendingExercises(w http.ResponseWriter, r *http.Request) {
	rows, err := s.db.Query(r.Context(), `
		select e.id, e.topic, e.question, e.options::text, s.id, s.name, s.color
		from exercises e
		join subjects s on s.id = e.subject_id
		join enrollments en on en.subject_id = s.id and en.student_id = $1
		where not exists (
			select 1 from submissions sub where sub.exercise_id = e.id and sub.student_id = $1
		)
		order by e.created_at desc`, currentUser(r).ID)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	defer rows.Close()

	type item struct {
		ID       int64           `json:"id"`
		Topic    string          `json:"topic"`
		Question string          `json:"question"`
		Options  []string        `json:"options"`
		Subject  exerciseSubject `json:"subject"`
	}
	out := []item{}
	for rows.Next() {
		var it item
		var opts string
		if err := rows.Scan(&it.ID, &it.Topic, &it.Question, &opts, &it.Subject.ID, &it.Subject.Name, &it.Subject.Color); err != nil {
			s.serverError(w, r, err)
			return
		}
		_ = json.Unmarshal([]byte(opts), &it.Options)
		out = append(out, it)
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleSubmitExercise(w http.ResponseWriter, r *http.Request) {
	var in struct {
		SelectedOption int    `json:"selectedOption"`
		FilePath       string `json:"filePath"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	u := currentUser(r)
	in.FilePath = strings.TrimSpace(in.FilePath)
	if in.SelectedOption < 1 || in.SelectedOption > 4 {
		writeError(w, http.StatusBadRequest, "Selecciona una opción válida")
		return
	}

	if in.FilePath != "" && !strings.HasPrefix(in.FilePath, u.ID+"/") {
		writeError(w, http.StatusBadRequest, "Archivo inválido")
		return
	}

	var correct int
	err := s.db.QueryRow(r.Context(), `
		select e.correct_option from exercises e
		join enrollments en on en.subject_id = e.subject_id and en.student_id = $2
		where e.id = $1`, pathID(r), u.ID).Scan(&correct)
	if isNoRows(err) {
		writeError(w, http.StatusNotFound, "Ejercicio no encontrado")
		return
	}
	if err != nil {
		s.serverError(w, r, err)
		return
	}

	var id int64
	err = s.db.QueryRow(r.Context(), `
		insert into submissions (exercise_id, student_id, selected_option, is_correct, file_path)
		values ($1, $2, $3, $4, $5) returning id`,
		pathID(r), u.ID, in.SelectedOption, in.SelectedOption == correct, in.FilePath,
	).Scan(&id)
	if isUniqueViolation(err, "") {
		writeError(w, http.StatusConflict, "Ya enviaste una solución para este ejercicio")
		return
	}
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]int64{"id": id})
}

func (s *Server) handleExerciseSubmissions(w http.ResponseWriter, r *http.Request) {
	rows, err := s.db.Query(r.Context(), `
		select sub.id, u.nombres || ' ' || u.apellidos, sub.selected_option, sub.is_correct,
			sub.score::float8, sub.created_at
		from submissions sub
		join exercises e on e.id = sub.exercise_id
		join subjects s on s.id = e.subject_id and s.teacher_id = $2
		join users u on u.id = sub.student_id
		where sub.exercise_id = $1
		order by (sub.score is not null), sub.created_at`, pathID(r), currentUser(r).ID)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	defer rows.Close()

	type item struct {
		ID             int64     `json:"id"`
		StudentName    string    `json:"studentName"`
		SelectedOption int       `json:"selectedOption"`
		IsCorrect      bool      `json:"isCorrect"`
		Score          *float64  `json:"score"`
		CreatedAt      time.Time `json:"createdAt"`
	}
	out := []item{}
	for rows.Next() {
		var it item
		if err := rows.Scan(&it.ID, &it.StudentName, &it.SelectedOption, &it.IsCorrect, &it.Score, &it.CreatedAt); err != nil {
			s.serverError(w, r, err)
			return
		}
		out = append(out, it)
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleGetSubmission(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var out struct {
		ID             int64           `json:"id"`
		StudentName    string          `json:"studentName"`
		Topic          string          `json:"topic"`
		Question       string          `json:"question"`
		Options        []string        `json:"options"`
		SelectedOption int             `json:"selectedOption"`
		CorrectOption  int             `json:"correctOption"`
		IsCorrect      bool            `json:"isCorrect"`
		Score          *float64        `json:"score"`
		Feedback       string          `json:"feedback"`
		FileURL        string          `json:"fileUrl"`
		Subject        exerciseSubject `json:"subject"`
	}
	var opts, filePath string
	err := s.db.QueryRow(r.Context(), `
		select sub.id, u.nombres || ' ' || u.apellidos, e.topic, e.question, e.options::text,
			sub.selected_option, e.correct_option, sub.is_correct, sub.score::float8, sub.feedback,
			sub.file_path, s.id, s.name, s.color
		from submissions sub
		join exercises e on e.id = sub.exercise_id
		join subjects s on s.id = e.subject_id
		join users u on u.id = sub.student_id
		where sub.id = $1 and (s.teacher_id = $2 or sub.student_id = $2)`, pathID(r), u.ID,
	).Scan(&out.ID, &out.StudentName, &out.Topic, &out.Question, &opts, &out.SelectedOption,
		&out.CorrectOption, &out.IsCorrect, &out.Score, &out.Feedback, &filePath,
		&out.Subject.ID, &out.Subject.Name, &out.Subject.Color)
	if isNoRows(err) {
		writeError(w, http.StatusNotFound, "Entrega no encontrada")
		return
	}
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	_ = json.Unmarshal([]byte(opts), &out.Options)

	if filePath != "" && s.storage != nil {
		if url, err := s.storage.SignedURL(r.Context(), filePath, time.Hour); err == nil {
			out.FileURL = url
		} else {
			s.logError(r, err)
		}
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleGradeSubmission(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Score    json.Number `json:"score"`
		Feedback string      `json:"feedback"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	clean(&in.Feedback)
	score, err := strconv.ParseFloat(in.Score.String(), 64)
	if err != nil || score < 0 || score > 20 || math.IsNaN(score) {
		writeError(w, http.StatusBadRequest, "La calificación debe estar entre 0 y 20")
		return
	}
	if in.Feedback == "" {
		writeError(w, http.StatusBadRequest, "Agrega una observación")
		return
	}

	tag, err := s.db.Exec(r.Context(), `
		update submissions sub set score = $3, feedback = $4, graded_at = now()
		from exercises e, subjects s
		where sub.id = $1 and e.id = sub.exercise_id and s.id = e.subject_id and s.teacher_id = $2`,
		pathID(r), currentUser(r).ID, math.Round(score*10)/10, in.Feedback)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "Entrega no encontrada")
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) handleMyGrades(w http.ResponseWriter, r *http.Request) {
	subjectID, _ := strconv.ParseInt(r.URL.Query().Get("subjectId"), 10, 64)
	rows, err := s.db.Query(r.Context(), `
		select sub.id, e.topic, e.question, sub.is_correct, sub.score::float8, sub.feedback
		from submissions sub
		join exercises e on e.id = sub.exercise_id
		where sub.student_id = $1 and ($2 = 0 or e.subject_id = $2)
		order by sub.created_at desc`, currentUser(r).ID, subjectID)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	defer rows.Close()

	type item struct {
		ID        int64    `json:"id"`
		Topic     string   `json:"topic"`
		Question  string   `json:"question"`
		IsCorrect bool     `json:"isCorrect"`
		Score     *float64 `json:"score"`
		Feedback  string   `json:"feedback"`
	}
	out := []item{}
	for rows.Next() {
		var it item
		if err := rows.Scan(&it.ID, &it.Topic, &it.Question, &it.IsCorrect, &it.Score, &it.Feedback); err != nil {
			s.serverError(w, r, err)
			return
		}
		out = append(out, it)
	}
	writeJSON(w, http.StatusOK, out)
}
