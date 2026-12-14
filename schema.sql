-- Excel School MS schema (PostgreSQL). Re-runnable.
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'teacher'
    CHECK (role IN ('super_admin','admin','teacher','accountant','clerk')),
  phone VARCHAR(30) DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active'))
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS students (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  cls VARCHAR(30) NOT NULL,
  roll VARCHAR(20) NOT NULL,
  guardian VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_students_cls ON students(cls);

CREATE TABLE IF NOT EXISTS attendance (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  status VARCHAR(10) NOT NULL CHECK (status IN ('present','absent','leave'))
);
CREATE INDEX IF NOT EXISTS idx_att_student ON attendance(student_id);
CREATE INDEX IF NOT EXISTS idx_att_date ON attendance(date);

CREATE TABLE IF NOT EXISTS fees (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  month VARCHAR(7) NOT NULL,
  amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  paid_on DATE
);
CREATE INDEX IF NOT EXISTS idx_fees_student ON fees(student_id);

CREATE TABLE IF NOT EXISTS results (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  exam VARCHAR(40) NOT NULL,
  subject VARCHAR(40) NOT NULL,
  marks INTEGER NOT NULL CHECK (marks >= 0),
  total INTEGER NOT NULL CHECK (total > 0)
);
CREATE INDEX IF NOT EXISTS idx_results_student ON results(student_id);

CREATE TABLE IF NOT EXISTS notices (
  id SERIAL PRIMARY KEY,
  title VARCHAR(150) NOT NULL,
  body TEXT NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE
);