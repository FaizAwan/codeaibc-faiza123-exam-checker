"""Excel School MS — Flask + PostgreSQL backend (run locally; see README)."""
import os
from datetime import date
from flask import Flask, jsonify, request, session, send_from_directory
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "dev-only-change-me")
app.config["SQLALCHEMY_DATABASE_URI"] = os.environ.get("DATABASE_URL", "sqlite:///esms.db")
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
db = SQLAlchemy(app)

ROLES = ("super_admin", "admin", "teacher", "accountant", "clerk")


# ---------- front-end routes (serve the UI from this app) ----------
@app.get("/")
def index():
    """Serve the management UI at the root URL (fixes the 404)."""
    return send_from_directory(app.root_path, "index.html")


@app.get("/css/<path:filename>")
def css_files(filename):
    return send_from_directory(os.path.join(app.root_path, "css"), filename)


@app.get("/js/<path:filename>")
def js_files(filename):
    return send_from_directory(os.path.join(app.root_path, "js"), filename)


class User(db.Model):
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="teacher")
    phone = db.Column(db.String(30), default="")
    status = db.Column(db.String(20), nullable=False, default="pending")  # pending|active

    def to_dict(self):
        return {"id": self.id, "name": self.name, "email": self.email,
                "role": self.role, "phone": self.phone, "status": self.status}


class Student(db.Model):
    __tablename__ = "students"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    cls = db.Column(db.String(30), nullable=False, index=True)
    roll = db.Column(db.String(20), nullable=False)
    guardian = db.Column(db.String(120), nullable=False)
    phone = db.Column(db.String(30), nullable=False)


class Attendance(db.Model):
    __tablename__ = "attendance"
    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id"), nullable=False, index=True)
    date = db.Column(db.Date, nullable=False, index=True)
    status = db.Column(db.String(10), nullable=False)  # present|absent|leave


class Fee(db.Model):
    __tablename__ = "fees"
    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id"), nullable=False, index=True)
    month = db.Column(db.String(7), nullable=False)
    amount = db.Column(db.Numeric(10, 2), nullable=False)
    paid_on = db.Column(db.Date)


class Result(db.Model):
    __tablename__ = "results"
    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id"), nullable=False, index=True)
    exam = db.Column(db.String(40), nullable=False)
    subject = db.Column(db.String(40), nullable=False)
    marks = db.Column(db.Integer, nullable=False)
    total = db.Column(db.Integer, nullable=False)


class Notice(db.Model):
    __tablename__ = "notices"
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(150), nullable=False)
    body = db.Column(db.Text, nullable=False)
    date = db.Column(db.Date, nullable=False, default=date.today)


# ---------- helpers ----------
def login_required(*roles):
    uid = session.get("uid")
    if not uid:
        return None, (jsonify(error={"message": "Login required"}), 401)
    user = db.session.get(User, uid)
    if not user or user.status != "active":
        return None, (jsonify(error={"message": "Account inactive"}), 403)
    if roles and user.role not in roles:
        return None, (jsonify(error={"message": "Permission denied"}), 403)
    return user, None


def body_json():
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        return None
    return {k: (str(v).strip() if isinstance(v, str) else v) for k, v in data.items()}


# ---------- auth ----------
@app.post("/api/register")
def register():
    """Staff self-registration — creates a PENDING account."""
    d = body_json() or {}
    name, email, pw = d.get("name", ""), d.get("email", ""), d.get("password", "")
    role = d.get("role", "teacher")
    if not name or not email or len(pw) < 6:
        return jsonify(error={"message": "Name, email and 6+ char password required"}), 400
    if role not in ROLES or role in ("super_admin", "admin"):
        role = "teacher"
    if User.query.filter_by(email=email.lower()).first():
        return jsonify(error={"message": "Email already registered"}), 409
    u = User(name=name, email=email.lower(), password_hash=generate_password_hash(pw),
             role=role, phone=d.get("phone", ""), status="pending")
    db.session.add(u); db.session.commit()
    return jsonify(data={"message": "Registered. Await admin approval."}), 201


@app.post("/api/login")
def login():
    d = body_json() or {}
    u = User.query.filter_by(email=d.get("email", "").lower()).first()
    if not u or not check_password_hash(u.password_hash, d.get("password", "")):
        return jsonify(error={"message": "Invalid credentials"}), 401
    if u.status != "active":
        return jsonify(error={"message": "Account pending approval"}), 403
    session["uid"] = u.id
    return jsonify(data=u.to_dict())


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(data={"message": "Logged out"})


# ---------- users (admin only) ----------
@app.get("/api/users")
def list_users():
    user, err = login_required("super_admin", "admin")
    if err: return err
    return jsonify(data=[u.to_dict() for u in User.query.order_by(User.id).all()])


@app.post("/api/users")
def create_user():
    user, err = login_required("super_admin", "admin")
    if err: return err
    d = body_json() or {}
    if not d.get("name") or not d.get("email") or len(d.get("password", "")) < 6:
        return jsonify(error={"message": "name, email, password(6+) required"}), 400
    if d.get("role") == "super_admin" and user.role != "super_admin":
        return jsonify(error={"message": "Only super admin creates super admins"}), 403
    if User.query.filter_by(email=d["email"].lower()).first():
        return jsonify(error={"message": "Email exists"}), 409
    u = User(name=d["name"], email=d["email"].lower(),
             password_hash=generate_password_hash(d["password"]),
             role=d.get("role", "teacher") if d.get("role") in ROLES else "teacher",
             phone=d.get("phone", ""), status="active")
    db.session.add(u); db.session.commit()
    return jsonify(data=u.to_dict()), 201


@app.post("/api/users/<int:uid>/approve")
def approve_user(uid):
    user, err = login_required("super_admin", "admin")
    if err: return err
    u = db.session.get(User, uid)
    if not u: return jsonify(error={"message": "Not found"}), 404
    u.status = "active"; db.session.commit()
    return jsonify(data=u.to_dict())


# ---------- students ----------
@app.get("/api/students")
def list_students():
    _, err = login_required()
    if err: return err
    q = request.args.get("q", "").strip().lower()
    query = Student.query
    if q:
        query = query.filter(db.or_(Student.name.ilike(f"%{q}%"), Student.roll.ilike(f"%{q}%")))
    page = request.args.get("page", 1, type=int)
    items = query.order_by(Student.name).paginate(page=page, per_page=25, error_out=False)
    return jsonify(data=[{"id": s.id, "name": s.name, "cls": s.cls, "roll": s.roll,
                          "guardian": s.guardian, "phone": s.phone} for s in items.items])


@app.post("/api/students")
def create_student():
    _, err = login_required("super_admin", "admin")
    if err: return err
    d = body_json() or {}
    if not all(d.get(k) for k in ("name", "cls", "roll", "guardian", "phone")):
        return jsonify(error={"message": "All fields required"}), 400
    s = Student(**{k: d[k] for k in ("name", "cls", "roll", "guardian", "phone")})
    db.session.add(s); db.session.commit()
    return jsonify(data={"id": s.id}), 201


@app.delete("/api/students/<int:sid>")
def delete_student(sid):
    _, err = login_required("super_admin", "admin")
    if err: return err
    s = db.session.get(Student, sid)
    if not s: return jsonify(error={"message": "Not found"}), 404
    db.session.delete(s); db.session.commit()
    return jsonify(data={"message": "Deleted"})


# ---------- attendance ----------
@app.post("/api/attendance")
def save_attendance():
    _, err = login_required("super_admin", "admin", "teacher")
    if err: return err
    d = body_json() or {}
    rows, day = d.get("records", []), d.get("date")
    if not day or not isinstance(rows, list) or not rows:
        return jsonify(error={"message": "date and records[] required"}), 400
    try:
        for r in rows:
            if r.get("status") not in ("present", "absent", "leave"):
                raise ValueError("bad status")
            rec = Attendance.query.filter_by(student_id=r["student_id"], date=day).first()
            if rec: rec.status = r["status"]
            else: db.session.add(Attendance(student_id=r["student_id"], date=day, status=r["status"]))
        db.session.commit()
    except (KeyError, ValueError, TypeError):
        db.session.rollback()
        return jsonify(error={"message": "Invalid attendance data"}), 400
    return jsonify(data={"message": "Saved"}), 201


# ---------- fees ----------
@app.get("/api/fees")
def list_fees():
    _, err = login_required("super_admin", "admin", "accountant")
    if err: return err
    fees = Fee.query.order_by(Fee.month.desc()).all()
    names = {s.id: s.name for s in Student.query.all()}
    return jsonify(data=[{"id": f.id, "student": names.get(f.student_id, "—"), "month": f.month,
                          "amount": float(f.amount), "paid_on": f.paid_on.isoformat() if f.paid_on else None}
                         for f in fees])


@app.post("/api/fees")
def create_fee():
    _, err = login_required("super_admin", "admin", "accountant")
    if err: return err
    d = body_json() or {}
    try:
        amount = round(float(d["amount"]), 2)
        assert amount > 0
    except (KeyError, ValueError, AssertionError):
        return jsonify(error={"message": "Valid amount required"}), 400
    if not d.get("month") or not db.session.get(Student, d.get("student_id")):
        return jsonify(error={"message": "Valid student and month required"}), 400
    f = Fee(student_id=d["student_id"], month=d["month"], amount=amount,
            paid_on=date.today())
    db.session.add(f); db.session.commit()
    return jsonify(data={"id": f.id}), 201


# ---------- results ----------
@app.get("/api/results")
def list_results():
    _, err = login_required()
    if err: return err
    rows = Result.query.order_by(Result.id.desc()).all()
    names = {s.id: s.name for s in Student.query.all()}
    return jsonify(data=[{"id": r.id, "student": names.get(r.student_id, "—"), "exam": r.exam,
                          "subject": r.subject, "marks": r.marks, "total": r.total} for r in rows])


@app.post("/api/results")
def create_result():
    _, err = login_required("super_admin", "admin", "teacher")
    if err: return err
    d = body_json() or {}
    try:
        marks, total = int(d["marks"]), int(d["total"])
        assert 0 <= marks <= total and total > 0
    except (KeyError, ValueError, AssertionError):
        return jsonify(error={"message": "Marks must be 0..total"}), 400
    if not db.session.get(Student, d.get("student_id")):
        return jsonify(error={"message": "Valid student required"}), 400
    r = Result(student_id=d["student_id"], exam=d.get("exam", "Monthly Test"),
               subject=d.get("subject", "English"), marks=marks, total=total)
    db.session.add(r); db.session.commit()
    return jsonify(data={"id": r.id}), 201


# ---------- notices ----------
@app.get("/api/notices")
def list_notices():
    rows = Notice.query.order_by(Notice.date.desc()).all()
    return jsonify(data=[{"id": n.id, "title": n.title, "body": n.body,
                          "date": n.date.isoformat()} for n in rows])


@app.post("/api/notices")
def create_notice():
    _, err = login_required("super_admin", "admin", "teacher")
    if err: return err
    d = body_json() or {}
    if not d.get("title") or not d.get("body"):
        return jsonify(error={"message": "Title and body required"}), 400
    n = Notice(title=d["title"], body=d["body"])
    db.session.add(n); db.session.commit()
    return jsonify(data={"id": n.id}), 201


@app.errorhandler(Exception)
def on_error(e):
    app.logger.exception(e)
    return jsonify(error={"message": "Something went wrong"}), 500


with app.app_context():
    db.create_all()
    if not User.query.filter_by(role="super_admin").first():
        db.session.add(User(name="Super Admin", email="super@school.com",
                            password_hash=generate_password_hash("super123"),
                            role="super_admin", status="active"))
        db.session.add(User(name="School Admin", email="admin@school.com",
                            password_hash=generate_password_hash("admin123"),
                            role="admin", status="active"))
        db.session.commit()

if __name__ == "__main__":
    app.run(debug=True)