package api

import (
	"net/http"

	"golang.org/x/crypto/bcrypt"
)

type User struct {
	ID           string `json:"id"`
	Username     string `json:"username"`
	Correo       string `json:"correo"`
	Role         string `json:"role"`
	Nombres      string `json:"nombres"`
	Apellidos    string `json:"apellidos"`
	Telefono     string `json:"telefono"`
	Cedula       string `json:"cedula"`
	Ciudad       string `json:"ciudad"`
	Especialidad string `json:"especialidad"`
	Universidad  string `json:"universidad"`
	Carrera      string `json:"carrera"`
	Descripcion  string `json:"descripcion"`
}

const userColumns = `id::text, username, email, role, nombres, apellidos, telefono, cedula, ciudad,
	especialidad, universidad, carrera, descripcion`

func (u *User) scanTargets() []any {
	return []any{&u.ID, &u.Username, &u.Correo, &u.Role, &u.Nombres, &u.Apellidos, &u.Telefono,
		&u.Cedula, &u.Ciudad, &u.Especialidad, &u.Universidad, &u.Carrera, &u.Descripcion}
}

func (s *Server) handleGetMe(w http.ResponseWriter, r *http.Request) {
	var u User
	err := s.db.QueryRow(r.Context(), `select `+userColumns+` from users where id = $1`, currentUser(r).ID).
		Scan(u.scanTargets()...)
	if isNoRows(err) {
		writeError(w, http.StatusUnauthorized, "La cuenta ya no existe")
		return
	}
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, u)
}

func (s *Server) handleUpdateMe(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Nombres      string `json:"nombres"`
		Apellidos    string `json:"apellidos"`
		Especialidad string `json:"especialidad"`
		Universidad  string `json:"universidad"`
		Carrera      string `json:"carrera"`
		Descripcion  string `json:"descripcion"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	clean(&in.Nombres, &in.Apellidos, &in.Especialidad, &in.Universidad, &in.Carrera, &in.Descripcion)
	if anyEmpty(in.Nombres, in.Apellidos) {
		writeError(w, http.StatusBadRequest, "Nombre y apellido son obligatorios")
		return
	}

	var u User
	err := s.db.QueryRow(r.Context(), `
		update users set nombres = $2, apellidos = $3, especialidad = $4, universidad = $5,
			carrera = $6, descripcion = $7
		where id = $1
		returning `+userColumns,
		currentUser(r).ID, in.Nombres, in.Apellidos, in.Especialidad, in.Universidad, in.Carrera, in.Descripcion,
	).Scan(u.scanTargets()...)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, u)
}

func (s *Server) handleChangePassword(w http.ResponseWriter, r *http.Request) {
	var in struct {
		CurrentPassword string `json:"currentPassword"`
		NewPassword     string `json:"newPassword"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	if len(in.NewPassword) < 6 || len(in.NewPassword) > 72 {
		writeError(w, http.StatusBadRequest, "La contraseña debe tener entre 6 y 72 caracteres")
		return
	}

	uid := currentUser(r).ID
	var hash string
	if err := s.db.QueryRow(r.Context(), `select password_hash from users where id = $1`, uid).Scan(&hash); err != nil {
		s.serverError(w, r, err)
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(in.CurrentPassword)) != nil {
		writeError(w, http.StatusBadRequest, "La contraseña actual es incorrecta")
		return
	}
	newHash, err := bcrypt.GenerateFromPassword([]byte(in.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	if _, err := s.db.Exec(r.Context(), `update users set password_hash = $2 where id = $1`, uid, string(newHash)); err != nil {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) handleDeleteMe(w http.ResponseWriter, r *http.Request) {
	if _, err := s.db.Exec(r.Context(), `delete from users where id = $1`, currentUser(r).ID); err != nil {
		s.serverError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
