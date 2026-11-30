-- ============================================================
-- 011  user_avatars — customer profile pictures
-- ============================================================
-- Backlog: P3.15 (storefront roadmap R9, ACCT-AV-01). Owner decision D14 (2026-11-23): store the
-- pictures in a separate database table.
-- Status: applied LOCAL ONLY (test database nf_test_phase1_20261029 and the local working
--         database, after a backup dump and the PRE-CHECK). NOT applied to production —
--         production application pending with 002–010 (Phase 5).
--
-- WHY
--   Customers can add a profile picture in My Account. Render's disk is ephemeral (files written
--   there disappear on every redeploy), so a file store on the API host would lose every picture;
--   the database is the one durable store this architecture already has, and the owner chose it
--   over a third-party image host. Pictures are small: the API decodes every upload with sharp and
--   stores only a re-encoded 512 x 512 WebP (no EXIF/GPS/ICC/XMP metadata), typically 10–60 KB,
--   capped by the API well below this server's 1 MB max_allowed_packet.
--
-- DESIGN
--   * One row per customer: the primary key IS the user id, so a customer can never have two
--     pictures and replacing one is a single atomic upsert (no orphaned files to clean up).
--   * A separate table, not columns on `users`: profile reads (SELECT ... FROM users) and every
--     existing query stay exactly as they were, and no binary data is pulled by accident.
--   * ON DELETE CASCADE: if a user row is ever deleted, its picture goes with it.
--   * Only what is needed to serve the picture is kept: the stored format, its pixel size, its
--     byte size and when it changed. No original file name, no upload metadata.
--
-- PRE-CHECK (must return 0 before applying, on every database)
--   SELECT COUNT(*) AS table_exists
--     FROM information_schema.TABLES
--    WHERE TABLE_SCHEMA = DATABASE()
--      AND TABLE_NAME   = 'user_avatars';
--
-- ROLLBACK (removes every stored picture)
--   DROP TABLE user_avatars;
-- ============================================================

CREATE TABLE user_avatars (
  user_id     INT               NOT NULL,
  mime        VARCHAR(20)       NOT NULL,
  image       MEDIUMBLOB        NOT NULL,
  width       SMALLINT UNSIGNED NOT NULL,
  height      SMALLINT UNSIGNED NOT NULL,
  byte_size   INT UNSIGNED      NOT NULL,
  updated_at  TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_user_avatars_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
