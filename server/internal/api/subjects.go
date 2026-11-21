package api

import (
	"context"
	"net/http"
	"regexp"
	"strings"
)

type Subject struct {
	ID          int64  `json:"id"`
	Name        string `json:"name"`
	Color       string `json:"color"`
	Section     string `json:"section"`
	Classroom   string `json:"classroom"`
	Description string `json:"description"`
	Capacity    int    `json:"capacity"`
	Enrolled    int    `json:"enrolled"`
	Vacancies   int    `json:"vacancies"`
	TeacherName string `json:"teacherName"`
}

const subjectSelect = `
	select s.id, s.name, s.color, s.section, s.classroom, s.description, s.capacity,
		(select count(*) from enrollments e where e.subject_id = s.id)::int as enrolled,
		u.nombres || ' ' || u.apellidos as teacher_name
	from subjects s
	join users u on u.id = s.teacher_id`

var colorRe = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

func (s *Server) querySubjects(ctx context.Context, where string, args ...any) ([]Subject, error) {
	rows, err := s.db.Query(ctx, subjectSelect+" "+where+" order by s.name, s.section", args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []Subject{}
	for rows.Next() {
		var sub Subject
		if err := rows.Scan(&sub.ID, &sub.Name, &sub.Color, &sub.Section, &sub.Classroom, &sub.Description,
			&sub.Capacity, &sub.Enrolled, &sub.TeacherName); err != nil {
			return nil, err
		}
		sub.Vacancies = max(sub.Capacity-sub.Enrolled, 0)
		out = append(out, sub)
	}
	return out, rows.Err()
}

func (s *Server) handleListSubjects(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var (
		subs []Subject
		err  error
	)
	if u.Role == RoleTeacher {
		subs, err = s.querySubjects(r.Context(), "where s.teacher_id = $1", u.ID)
	} else {
		subs, err = s.querySubjects(r.Context(),
			"where exists (select 1 from enrollments e where e.subject_id = s.id and e.student_id = $1)", u.ID)
	}
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, subs)
}

func (s *Server) handleAvailableSubjects(w http.ResponseWriter, r *http.Request) {
	subs, err := s.querySubjects(r.Context(),
		"where not exists (select 1 from enrollments e where e.subject_id = s.id and e.student_id = $1)",
		currentUser(r).ID)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, subs)
}

func (s *Server) handleCreateSubject(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name        string `json:"name"`
		Color       string `json:"color"`
		Section     string `json:"section"`
		Classroom   string `json:"classroom"`
		Description string `json:"description"`
		Capacity    int    `json:"capacity"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	clean(&in.Name, &in.Color, &in.Section, &in.Classroom, &in.Description)
	in.Name = strings.ToUpper(in.Name)
	if anyEmpty(in.Name, in.Section, in.Classroom, in.Description) {
		writeError(w, http.StatusBadRequest, "Por favor completa todos los campos")
		return
	}
	if !colorRe.MatchString(in.Color) {
		in.Color = "#7209b7"
	}
	if in.Capacity <= 0 {
		in.Capacity = 30
	}

	var id int64
	err := s.db.QueryRow(r.Context(), `
		insert into subjects (teacher_id, name, color, section, classroom, description, capacity)
		values ($1, $2, $3, $4, $5, $6, $7) returning id`,
		currentUser(r).ID, in.Name, in.Color, in.Section, in.Classroom, in.Description, in.Capacity,
	).Scan(&id)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	subs, err := s.querySubjects(r.Context(), "where s.id = $1", id)
	if err != nil || len(subs) == 0 {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, subs[0])
}

func (s *Server) handleEnroll(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	subjectID := pathID(r)
	studentID := currentUser(r).ID

	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	defer tx.Rollback(ctx)

	var name string
	var capacity, enrolled int
	err = tx.QueryRow(ctx, `select name, capacity from subjects where id = $1 for update`, subjectID).
		Scan(&name, &capacity)
	if isNoRows(err) {
		writeError(w, http.StatusNotFound, "Materia no encontrada")
		return
	}
	if err != nil {
		s.serverError(w, r, err)
		return
	}

	var alreadySameName bool
	err = tx.QueryRow(ctx, `
		select exists (
			select 1 from enrollments e join subjects s on s.id = e.subject_id
			where e.student_id = $1 and upper(s.name) = upper($2)
		)`, studentID, name).Scan(&alreadySameName)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	if alreadySameName {
		writeError(w, http.StatusConflict, "Ya estás matriculado en una sección de esta materia")
		return
	}

	if err := tx.QueryRow(ctx, `select count(*) from enrollments where subject_id = $1`, subjectID).Scan(&enrolled); err != nil {
		s.serverError(w, r, err)
		return
	}
	if enrolled >= capacity {
		writeError(w, http.StatusConflict, "Ya no hay vacantes en esta materia")
		return
	}

	if _, err := tx.Exec(ctx, `insert into enrollments (student_id, subject_id) values ($1, $2)`, studentID, subjectID); err != nil {
		s.serverError(w, r, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]bool{"ok": true})
}

func (s *Server) teacherOwnsSubject(w http.ResponseWriter, r *http.Request, subjectID int64) bool {
	var ok bool
	err := s.db.QueryRow(r.Context(),
		`select exists (select 1 from subjects where id = $1 and teacher_id = $2)`,
		subjectID, currentUser(r).ID).Scan(&ok)
	if err != nil {
		s.serverError(w, r, err)
		return false
	}
	if !ok {
		writeError(w, http.StatusNotFound, "Materia no encontrada")
	}
	return ok
}

func (s *Server) handleSubjectTopics(w http.ResponseWriter, r *http.Request) {
	id := pathID(r)
	if !s.teacherOwnsSubject(w, r, id) {
		return
	}
	rows, err := s.db.Query(r.Context(), `
		select topic, count(*)::int from exercises where subject_id = $1
		group by topic order by min(created_at)`, id)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	defer rows.Close()

	type topic struct {
		Name      string `json:"name"`
		Exercises int    `json:"exercises"`
	}
	out := []topic{}
	for rows.Next() {
		var t topic
		if err := rows.Scan(&t.Name, &t.Exercises); err != nil {
			s.serverError(w, r, err)
			return
		}
		out = append(out, t)
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleTopicStudents(w http.ResponseWriter, r *http.Request) {
	id := pathID(r)
	topic := strings.TrimSpace(r.URL.Query().Get("topic"))
	if !s.teacherOwnsSubject(w, r, id) {
		return
	}
	rows, err := s.db.Query(r.Context(), `
		select u.id::text, u.nombres || ' ' || u.apellidos,
			(select count(*) from exercises e where e.subject_id = $1 and e.topic = $2)::int as total,
			count(sub.id)::int as submitted,
			avg(sub.score)::float8 as avg_score
		from enrollments en
		join users u on u.id = en.student_id
		left join exercises e on e.subject_id = en.subject_id and e.topic = $2
		left join submissions sub on sub.exercise_id = e.id and sub.student_id = u.id
		where en.subject_id = $1
		group by u.id, u.nombres, u.apellidos
		order by u.apellidos, u.nombres`, id, topic)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	defer rows.Close()

	type student struct {
		ID        string   `json:"id"`
		Name      string   `json:"name"`
		Total     int      `json:"total"`
		Submitted int      `json:"submitted"`
		AvgScore  *float64 `json:"avgScore"`
	}
	out := []student{}
	for rows.Next() {
		var st student
		if err := rows.Scan(&st.ID, &st.Name, &st.Total, &st.Submitted, &st.AvgScore); err != nil {
			s.serverError(w, r, err)
			return
		}
		out = append(out, st)
	}
	writeJSON(w, http.StatusOK, out)
}
