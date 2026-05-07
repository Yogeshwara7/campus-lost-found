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

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Anyone can view items" ON items;
DROP POLICY IF EXISTS "Auth users can post items" ON items;
DROP POLICY IF EXISTS "Owner can update item" ON items;
DROP POLICY IF EXISTS "Owner can delete item" ON items;
DROP POLICY IF EXISTS "Admin can delete any item" ON items;

-- Create new policies
CREATE POLICY "Anyone can view items" ON items FOR SELECT USING (true);
CREATE POLICY "Auth users can post items" ON items FOR INSERT WITH CHECK (auth.uid() = posted_by);
CREATE POLICY "Owner can update item" ON items FOR UPDATE USING (auth.uid() = posted_by);
CREATE POLICY "Owner can delete item" ON items FOR DELETE USING (auth.uid() = posted_by);

-- Admin can delete any item (checks user metadata for admin role)
CREATE POLICY "Admin can delete any item" ON items FOR DELETE USING (
  (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin'
);

-- Admin can update any item
CREATE POLICY "Admin can update any item" ON items FOR UPDATE USING (
  (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin'
);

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

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Auth users can submit claims" ON claims;
DROP POLICY IF EXISTS "Claimant and item owner can view" ON claims;
DROP POLICY IF EXISTS "Item owner can update claim status" ON claims;
DROP POLICY IF EXISTS "Admin can view all claims" ON claims;
DROP POLICY IF EXISTS "Admin can delete any claim" ON claims;

-- Create new policies
CREATE POLICY "Auth users can submit claims" ON claims FOR INSERT WITH CHECK (auth.uid() = claimed_by);
CREATE POLICY "Claimant and item owner can view" ON claims FOR SELECT USING (
  auth.uid() = claimed_by OR
  auth.uid() = (SELECT posted_by FROM items WHERE id = item_id)
);
CREATE POLICY "Item owner can update claim status" ON claims FOR UPDATE USING (
  auth.uid() = (SELECT posted_by FROM items WHERE id = item_id)
);

-- Admin can view all claims
CREATE POLICY "Admin can view all claims" ON claims FOR SELECT USING (
  (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin'
);

-- Admin can delete any claim
CREATE POLICY "Admin can delete any claim" ON claims FOR DELETE USING (
  (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin'
);

-- Storage bucket (run manually in Supabase → Storage → New bucket)
-- Bucket name: item-images | Public: true

-- NOTE: Demo accounts should be created through the registration page
-- After registering, you can manually set admin role in Supabase Dashboard:
-- 1. Go to Authentication → Users
-- 2. Click on the user
-- 3. Edit Raw User Meta Data
-- 4. Add: "role": "admin"
