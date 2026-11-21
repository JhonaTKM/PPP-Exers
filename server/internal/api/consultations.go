package api

import (
	"net/http"
	"time"
)

type consultationSummary struct {
	ID           int64     `json:"id"`
	Topic        string    `json:"topic"`
	SubjectName  string    `json:"subjectName"`
	Color        string    `json:"color"`
	StudentName  string    `json:"studentName"`
	TeacherName  string    `json:"teacherName"`
	FirstMessage string    `json:"firstMessage"`
	Messages     int       `json:"messages"`
	LastActivity time.Time `json:"lastActivity"`
}

const consultationSelect = `
	select c.id, c.topic, s.name, s.color,
		st.nombres || ' ' || st.apellidos, te.nombres || ' ' || te.apellidos,
		coalesce((select m.body from messages m where m.consultation_id = c.id order by m.created_at, m.id limit 1), ''),
		(select count(*) from messages m where m.consultation_id = c.id)::int,
		coalesce((select max(m.created_at) from messages m where m.consultation_id = c.id), c.created_at)
	from consultations c
	join subjects s on s.id = c.subject_id
	join users st on st.id = c.student_id
	join users te on te.id = c.teacher_id`

func scanConsultation(row interface{ Scan(...any) error }, c *consultationSummary) error {
	return row.Scan(&c.ID, &c.Topic, &c.SubjectName, &c.Color, &c.StudentName, &c.TeacherName,
		&c.FirstMessage, &c.Messages, &c.LastActivity)
}

func (s *Server) handleListConsultations(w http.ResponseWriter, r *http.Request) {
	rows, err := s.db.Query(r.Context(),
		consultationSelect+` where c.student_id = $1 or c.teacher_id = $1 order by 9 desc`, currentUser(r).ID)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	defer rows.Close()

	out := []consultationSummary{}
	for rows.Next() {
		var c consultationSummary
		if err := scanConsultation(rows, &c); err != nil {
			s.serverError(w, r, err)
			return
		}
		out = append(out, c)
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleCreateConsultation(w http.ResponseWriter, r *http.Request) {
	var in struct {
		SubjectID int64  `json:"subjectId"`
		Topic     string `json:"topic"`
		Message   string `json:"message"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	clean(&in.Topic, &in.Message)
	if in.SubjectID == 0 || anyEmpty(in.Topic, in.Message) {
		writeError(w, http.StatusBadRequest, "Por favor completa todos los campos")
		return
	}

	ctx := r.Context()
	u := currentUser(r)
	var teacherID string
	err := s.db.QueryRow(ctx, `
		select s.teacher_id::text from subjects s
		join enrollments e on e.subject_id = s.id and e.student_id = $2
		where s.id = $1`, in.SubjectID, u.ID).Scan(&teacherID)
	if isNoRows(err) {
		writeError(w, http.StatusBadRequest, "Solo puedes consultar en materias a las que estás inscrito")
		return
	}
	if err != nil {
		s.serverError(w, r, err)
		return
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)

	var id int64
	if err := tx.QueryRow(ctx, `
		insert into consultations (student_id, teacher_id, subject_id, topic)
		values ($1, $2, $3, $4) returning id`, u.ID, teacherID, in.SubjectID, in.Topic).Scan(&id); err != nil {
		s.serverError(w, r, err)
		return
	}
	if _, err := tx.Exec(ctx, `insert into messages (consultation_id, sender_id, body) values ($1, $2, $3)`,
		id, u.ID, in.Message); err != nil {
		s.serverError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]int64{"id": id})
}

func (s *Server) consultationStudent(w http.ResponseWriter, r *http.Request, id int64) (string, bool) {
	var studentID string
	err := s.db.QueryRow(r.Context(), `
		select student_id::text from consultations
		where id = $1 and (student_id = $2 or teacher_id = $2)`, id, currentUser(r).ID).Scan(&studentID)
	if isNoRows(err) {
		writeError(w, http.StatusNotFound, "Consulta no encontrada")
		return "", false
	}
	if err != nil {
		s.serverError(w, r, err)
		return "", false
	}
	return studentID, true
}

func (s *Server) handleGetConsultation(w http.ResponseWriter, r *http.Request) {
	id := pathID(r)
	studentID, ok := s.consultationStudent(w, r, id)
	if !ok {
		return
	}
	ctx := r.Context()

	var summary consultationSummary
	if err := scanConsultation(s.db.QueryRow(ctx, consultationSelect+` where c.id = $1`, id), &summary); err != nil {
		s.serverError(w, r, err)
		return
	}

	rows, err := s.db.Query(ctx, `
		select id, sender_id::text, body, created_at from messages
		where consultation_id = $1 order by created_at, id`, id)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	defer rows.Close()

	type message struct {
		ID        int64     `json:"id"`
		Sender    string    `json:"sender"`
		Mine      bool      `json:"mine"`
		Text      string    `json:"text"`
		CreatedAt time.Time `json:"createdAt"`
	}
	msgs := []message{}
	me := currentUser(r).ID
	for rows.Next() {
		var m message
		var senderID string
		if err := rows.Scan(&m.ID, &senderID, &m.Text, &m.CreatedAt); err != nil {
			s.serverError(w, r, err)
			return
		}
		m.Sender = "teacher"
		if senderID == studentID {
			m.Sender = "student"
		}
		m.Mine = senderID == me
		msgs = append(msgs, m)
	}
	if err := rows.Err(); err != nil {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"consultation": summary, "messages": msgs})
}

func (s *Server) handleSendMessage(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Text string `json:"text"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	clean(&in.Text)
	if in.Text == "" {
		writeError(w, http.StatusBadRequest, "El mensaje está vacío")
		return
	}
	id := pathID(r)
	if _, ok := s.consultationStudent(w, r, id); !ok {
		return
	}
	var msgID int64
	if err := s.db.QueryRow(r.Context(), `
		insert into messages (consultation_id, sender_id, body) values ($1, $2, $3) returning id`,
		id, currentUser(r).ID, in.Text).Scan(&msgID); err != nil {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]int64{"id": msgID})
}
