# Excel School Management System

Modules: Dashboard, Students, Staff, Attendance, Fees, Exams/Results, Notices.
Roles: super_admin (full control), admin (manage school), staff (teacher/accountant/clerk — limited, with a self-registration form that requires admin approval).

## Preview (no setup)
Open `index.html` — it runs a full demo using localStorage (data stays in your browser).
Demo logins: super@school.com / super123 · admin@school.com / admin123. New staff can register from the login screen (they start as "pending" until an admin approves them in the Staff module).

## Run the real backend locally
1. `pip install -r requirements.txt`
2. Set environment variables:
   - `DATABASE_URL=postgresql://user:pass@localhost:5432/esms`
   - `SECRET_KEY=any-long-random-string`
3. Create tables: `psql "$DATABASE_URL" -f schema.sql` (optional demo rows: `seed.sql`)
4. `python app.py` → API at http://127.0.0.1:5000

## API summary
- POST /api/register (staff self-signup, pending) · POST /api/login · POST /api/logout
- GET/POST /api/users, POST /api/users/<id>/approve (admin)
- GET/POST/DELETE /api/students (search + pagination via ?q= &page=)
- POST /api/attendance · GET/POST /api/fees · GET/POST /api/results · GET/POST /api/notices

Passwords are hashed (werkzeug). All queries use SQLAlchemy ORM (parameterised). Sessions are server-side signed cookies.