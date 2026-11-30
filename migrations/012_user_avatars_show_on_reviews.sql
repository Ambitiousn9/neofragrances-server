-- Migration 012: let a customer choose to show their profile picture on their published reviews.
--
-- WHY: owner decision 2026-11-23 ("Opt-in switch"). Customers uploaded pictures under the promise
--      "only you can see it" (P3.15, migration 011), so no picture may appear publicly unless its owner
--      turns this on. OFF by default, including for every picture that already exists.
-- DESIGN: one flag on the picture's own row.
--      Replacing the picture keeps the choice (the upsert does not touch this column), so published
--      reviews show the new picture at once; the panel says the choice covers whatever picture is saved.
--      Removing the picture deletes the row, so a later upload starts private again.
-- PRE-CHECK: SHOW COLUMNS FROM user_avatars LIKE 'show_on_reviews';  -- must return nothing
-- APPLIED: LOCAL ONLY (working + isolated test database), after dumps
--      NeoFragrances-DB-Backups\pre-012-review-avatars-<timestamp>. NOT applied to production.
-- ROLLBACK: ALTER TABLE user_avatars DROP COLUMN show_on_reviews;

ALTER TABLE user_avatars
  ADD COLUMN show_on_reviews TINYINT(1) NOT NULL DEFAULT 0 AFTER byte_size;
