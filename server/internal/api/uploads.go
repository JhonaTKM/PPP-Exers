package api

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io"
	"log"
	"net/http"
	"time"
)

var allowedUploadTypes = map[string]string{
	"image/png":       ".png",
	"image/jpeg":      ".jpg",
	"image/gif":       ".gif",
	"image/webp":      ".webp",
	"application/pdf": ".pdf",
}

func (s *Server) logError(r *http.Request, err error) {
	log.Printf("ERROR %s %s: %v", r.Method, r.URL.Path, err)
}

func (s *Server) handleUpload(w http.ResponseWriter, r *http.Request) {
	if s.storage == nil {
		writeError(w, http.StatusServiceUnavailable,
			"La subida de archivos no está configurada en el servidor (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, s.cfg.MaxUploadBytes+1<<20)
	file, _, err := r.FormFile("file")
	if err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			writeError(w, http.StatusRequestEntityTooLarge, "El archivo supera los 10 MB")
			return
		}
		writeError(w, http.StatusBadRequest, "Adjunta un archivo en el campo 'file'")
		return
	}
	defer file.Close()

	data, err := io.ReadAll(io.LimitReader(file, s.cfg.MaxUploadBytes+1))
	if err != nil {
		writeError(w, http.StatusBadRequest, "No se pudo leer el archivo")
		return
	}
	if int64(len(data)) > s.cfg.MaxUploadBytes {
		writeError(w, http.StatusRequestEntityTooLarge, "El archivo supera los 10 MB")
		return
	}

	contentType := http.DetectContentType(data)
	ext, ok := allowedUploadTypes[contentType]
	if !ok {
		writeError(w, http.StatusUnsupportedMediaType, "Solo se permiten imágenes (PNG, JPG, GIF, WEBP) o PDF")
		return
	}

	rnd := make([]byte, 8)
	_, _ = rand.Read(rnd)
	path := currentUser(r).ID + "/" + time.Now().UTC().Format("20060102-150405") + "-" + hex.EncodeToString(rnd) + ext

	if err := s.storage.Upload(r.Context(), path, contentType, data); err != nil {
		s.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"path": path})
}
