-- Sample data (safe to re-run). Passwords in the app are hashed; these are placeholders.
INSERT INTO users (name, email, password_hash, role, phone, status) VALUES
('Super Admin', 'super@school.com', 'hashed-at-runtime', 'super_admin', '', 'active'),
('School Admin', 'admin@school.com', 'hashed-at-runtime', 'admin', '', 'active')
ON CONFLICT (email) DO NOTHING;

INSERT INTO students (name, cls, roll, guardian, phone) VALUES
('Ayesha Khan', 'Class 5', '101', 'Imran Khan', '0300-1112223'),
('Bilal Ahmed', 'Class 8', '205', 'Sana Ahmed', '0301-4445556'),
('Hira Malik', 'Class 5', '102', 'Tariq Malik', '0333-7778889')
ON CONFLICT DO NOTHING;

INSERT INTO notices (title, body) VALUES
('Parent-teacher meeting', 'PTM on Saturday 10 AM in main hall.')
ON CONFLICT DO NOTHING;