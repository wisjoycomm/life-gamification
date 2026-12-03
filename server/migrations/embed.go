// Package migrations embeds the ordered SQL schema files for each database.
// Files are named NNNN_name.sql and applied in name order by internal/store.
package migrations

import "embed"

// FS holds sqlite/*.sql and postgres/*.sql.
//
//go:embed sqlite/*.sql postgres/*.sql
var FS embed.FS
