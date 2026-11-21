package api

import (
	"context"
	"crypto/rand"
	"fmt"
	"math/big"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"golang.org/x/text/runes"
	"golang.org/x/text/transform"
	"golang.org/x/text/unicode/norm"
)

const (
	RoleStudent = "Estudiante"
	RoleTeacher = "Profesor"
)

var emailRe = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)

var dummyHash, _ = bcrypt.GenerateFromPassword([]byte("dummy-password"), bcrypt.DefaultCost)

type ctxKey struct{}

type authUser struct {
	ID   string
	Role string
}

type claims struct {
	Role string `json:"role"`
	jwt.RegisteredClaims
}

func currentUser(r *http.Request) authUser {
	u, _ := r.Context().Value(ctxKey{}).(authUser)
	return u
}

func (s *Server) issueToken(userID, role string) (string, error) {
	now := time.Now()
	t := jwt.NewWithClaims(jwt.SigningMethodHS256, claims{
		Role: role,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(s.cfg.JWTTTL)),
		},
	})
	return t.SignedString([]byte(s.cfg.JWTSecret))
}

func (s *Server) authMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || raw == "" {
			writeError(w, http.StatusUnauthorized, "Sesión requerida")
			return
		}
		var c claims
		_, err := jwt.ParseWithClaims(raw, &c, func(*jwt.Token) (any, error) {
			return []byte(s.cfg.JWTSecret), nil
		}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}))
		if err != nil || c.Subject == "" {
			writeError(w, http.StatusUnauthorized, "Sesión inválida o expirada")
			return
		}
		ctx := context.WithValue(r.Context(), ctxKey{}, authUser{ID: c.Subject, Role: c.Role})
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func requireRole(role string, h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if currentUser(r).Role != role {
			writeError(w, http.StatusForbidden, "No tienes permiso para esta acción")
			return
		}
		h(w, r)
	}
}

type authResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Nombres     string `json:"nombres"`
		Apellidos   string `json:"apellidos"`
		Correo      string `json:"correo"`
		Telefono    string `json:"telefono"`
		TipoUsuario string `json:"tipoUsuario"`
		Cedula      string `json:"cedula"`
		Ciudad      string `json:"ciudad"`
		Password    string `json:"password"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	clean(&in.Nombres, &in.Apellidos, &in.Correo, &in.Telefono, &in.TipoUsuario, &in.Cedula, &in.Ciudad)
	in.Correo = strings.ToLower(in.Correo)

	switch {
	case anyEmpty(in.Nombres, in.Apellidos, in.Correo, in.Telefono, in.TipoUsuario, in.Cedula, in.Ciudad, in.Password):
		writeError(w, http.StatusBadRequest, "Por favor llena todos los datos")
		return
	case !emailRe.MatchString(in.Correo):
		writeError(w, http.StatusBadRequest, "Correo electrónico inválido")
		return
	case in.TipoUsuario != RoleStudent && in.TipoUsuario != RoleTeacher:
		writeError(w, http.StatusBadRequest, "Tipo de usuario inválido")
		return
	case len(in.Password) < 6:
		writeError(w, http.StatusBadRequest, "La contraseña debe tener al menos 6 caracteres")
		return
	case len(in.Password) > 72:
		writeError(w, http.StatusBadRequest, "La contraseña no puede tener más de 72 caracteres")
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		s.serverError(w, r, err)
		return
	}

	base := usernameBase(in.Nombres)
	var u User
	for attempt := 0; attempt < 10; attempt++ {
		username := base
		if attempt > 0 {
			n, _ := rand.Int(rand.Reader, big.NewInt(900))
			username = fmt.Sprintf("%s%d", base, n.Int64()+100)
		}
		err = s.db.QueryRow(r.Context(), `
			insert into users (username, email, password_hash, role, nombres, apellidos, telefono, cedula, ciudad)
			values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
			returning `+userColumns,
			username, in.Correo, string(hash), in.TipoUsuario, in.Nombres, in.Apellidos, in.Telefono, in.Cedula, in.Ciudad,
		).Scan(u.scanTargets()...)
		if err == nil || !isUniqueViolation(err, "username") {
			break
		}
	}
	switch {
	case isUniqueViolation(err, "email"):
		writeError(w, http.StatusConflict, "Ese correo ya está registrado")
		return
	case err != nil:
		s.serverError(w, r, err)
		return
	}

	token, err := s.issueToken(u.ID, u.Role)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, authResponse{Token: token, User: u})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	in.Username = strings.ToLower(strings.TrimSpace(in.Username))
	if in.Username == "" || in.Password == "" {
		writeError(w, http.StatusBadRequest, "Ingresa tu usuario y contraseña")
		return
	}

	var u User
	var hash string
	err := s.db.QueryRow(r.Context(), `
		select `+userColumns+`, password_hash from users
		where lower(username) = $1 or email = $1
		limit 1`, in.Username,
	).Scan(append(u.scanTargets(), &hash)...)
	if err != nil && !isNoRows(err) {
		s.serverError(w, r, err)
		return
	}
	if isNoRows(err) {
		_ = bcrypt.CompareHashAndPassword(dummyHash, []byte(in.Password))
		writeError(w, http.StatusUnauthorized, "Usuario o contraseña incorrectos")
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(in.Password)) != nil {
		writeError(w, http.StatusUnauthorized, "Usuario o contraseña incorrectos")
		return
	}

	token, err := s.issueToken(u.ID, u.Role)
	if err != nil {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, authResponse{Token: token, User: u})
}

func usernameBase(nombres string) string {
	t := transform.Chain(norm.NFD, runes.Remove(runes.In(unicode.Mn)), norm.NFC)
	s, _, _ := transform.String(t, strings.ToLower(nombres))
	var b strings.Builder
	for _, r := range s {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
		}
	}
	if b.Len() == 0 {
		return "usuario"
	}
	out := b.String()
	if len(out) > 24 {
		out = out[:24]
	}
	return out
}
