-- =============================================
-- Campus Lost & Found — Supabase Setup
-- Run this in Supabase → SQL Editor
-- =============================================

-- Items table
CREATE TABLE IF NOT EXISTS items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title          TEXT NOT NULL,
  description    TEXT DEFAULT '',
  category       TEXT NOT NULL,
  location       TEXT NOT NULL,
  type           TEXT NOT NULL CHECK (type IN ('lost','found')),
  image          TEXT DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','claimed')),
  posted_by      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  poster_name    TEXT DEFAULT '',
  poster_contact TEXT DEFAULT '',
  poster_dept    TEXT DEFAULT '',
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view items"     ON items FOR SELECT USING (true);
CREATE POLICY "Auth users can post items" ON items FOR INSERT WITH CHECK (auth.uid() = posted_by);
CREATE POLICY "Owner can update item"     ON items FOR UPDATE USING (auth.uid() = posted_by);
CREATE POLICY "Owner can delete item"     ON items FOR DELETE USING (auth.uid() = posted_by);

-- Claims table
CREATE TABLE IF NOT EXISTS claims (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id       UUID NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  claimed_by    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  claimer_name  TEXT DEFAULT '',
  claimer_email TEXT DEFAULT '',
  message       TEXT DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE claims ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can submit claims" ON claims FOR INSERT WITH CHECK (auth.uid() = claimed_by);
CREATE POLICY "Claimant and item owner can view" ON claims FOR SELECT USING (
  auth.uid() = claimed_by OR
  auth.uid() = (SELECT posted_by FROM items WHERE id = item_id)
);
CREATE POLICY "Item owner can update claim status" ON claims FOR UPDATE USING (
  auth.uid() = (SELECT posted_by FROM items WHERE id = item_id)
);

-- Storage bucket (run manually in Supabase → Storage → New bucket)
-- Bucket name: item-images | Public: true

-- Demo accounts
INSERT INTO auth.users (
  id, email, encrypted_password, email_confirmed_at,
  raw_user_meta_data, created_at, updated_at, aud, role
)
SELECT
  gen_random_uuid(), 'admin@demo.com',
  crypt('Admin@123', gen_salt('bf')),
  NOW(), '{"full_name":"Demo Admin","role":"admin","department":"Administration","contact":"9999999999"}'::jsonb,
  NOW(), NOW(), 'authenticated', 'authenticated'
WHERE NOT EXISTS (
  SELECT 1 FROM auth.users WHERE email = 'admin@demo.com'
);

INSERT INTO auth.users (
  id, email, encrypted_password, email_confirmed_at,
  raw_user_meta_data, created_at, updated_at, aud, role
)
SELECT
  gen_random_uuid(), 'student@demo.com',
  crypt('Student@123', gen_salt('bf')),
  NOW(), '{"full_name":"Demo Student","role":"student","department":"Computer Science","contact":"8888888888"}'::jsonb,
  NOW(), NOW(), 'authenticated', 'authenticated'
WHERE NOT EXISTS (
  SELECT 1 FROM auth.users WHERE email = 'student@demo.com'
);
