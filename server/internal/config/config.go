package config

import (
	"errors"
	"os"
	"strings"
	"time"
)

type Config struct {
	Port               string
	DatabaseURL        string
	JWTSecret          string
	JWTTTL             time.Duration
	SupabaseURL        string
	SupabaseServiceKey string
	StorageBucket      string
	AllowedOrigins     []string
	MaxUploadBytes     int64
}

func Load() (Config, error) {
	cfg := Config{
		Port:               getenv("PORT", "8080"),
		DatabaseURL:        os.Getenv("DATABASE_URL"),
		JWTSecret:          os.Getenv("JWT_SECRET"),
		SupabaseURL:        strings.TrimRight(os.Getenv("SUPABASE_URL"), "/"),
		SupabaseServiceKey: os.Getenv("SUPABASE_SERVICE_ROLE_KEY"),
		StorageBucket:      getenv("STORAGE_BUCKET", "soluciones"),
		AllowedOrigins:     splitList(getenv("ALLOWED_ORIGINS", "*")),
		MaxUploadBytes:     10 << 20,
	}

	ttl, err := time.ParseDuration(getenv("JWT_TTL", "168h"))
	if err != nil {
		return cfg, errors.New("JWT_TTL inválido (ej. 168h)")
	}
	cfg.JWTTTL = ttl

	switch {
	case cfg.DatabaseURL == "":
		return cfg, errors.New("falta DATABASE_URL")
	case len(cfg.JWTSecret) < 32:
		return cfg, errors.New("JWT_SECRET debe tener al menos 32 caracteres")
	}
	return cfg, nil
}

func (c Config) StorageEnabled() bool {
	return c.SupabaseURL != "" && c.SupabaseServiceKey != ""
}

func getenv(key, def string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return def
}

func splitList(s string) []string {
	var out []string
	for _, p := range strings.Split(s, ",") {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}
