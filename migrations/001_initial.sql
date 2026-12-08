CREATE TABLE schools (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE
) STRICT;
CREATE TABLE users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password_hash TEXT NOT NULL
) STRICT;
CREATE TABLE school_memberships (
  school_id TEXT NOT NULL REFERENCES schools, user_id TEXT NOT NULL REFERENCES users,
  role TEXT NOT NULL CHECK (role IN ('admin','teacher','student')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  PRIMARY KEY (school_id,user_id)
) STRICT;
CREATE TABLE classes (
  id TEXT PRIMARY KEY, school_id TEXT NOT NULL REFERENCES schools, name TEXT NOT NULL,
  grade TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0,1)),
  UNIQUE (school_id,id), UNIQUE (school_id,name)
) STRICT;
CREATE TABLE class_memberships (
  school_id TEXT NOT NULL, class_id TEXT NOT NULL, user_id TEXT NOT NULL,
  PRIMARY KEY (school_id,class_id,user_id),
  FOREIGN KEY (school_id,class_id) REFERENCES classes(school_id,id),
  FOREIGN KEY (school_id,user_id) REFERENCES school_memberships(school_id,user_id)
) STRICT;
CREATE TABLE teacher_profiles (
  school_id TEXT NOT NULL, user_id TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (school_id,user_id),
  FOREIGN KEY (school_id,user_id) REFERENCES school_memberships(school_id,user_id)
) STRICT;
CREATE TABLE student_profiles (
  school_id TEXT NOT NULL, user_id TEXT NOT NULL,
  PRIMARY KEY (school_id,user_id),
  FOREIGN KEY (school_id,user_id) REFERENCES school_memberships(school_id,user_id)
) STRICT;
CREATE TABLE invitations (
  id TEXT PRIMARY KEY, school_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('teacher','student')),
  class_id TEXT, created_by TEXT NOT NULL, expires_at INTEGER NOT NULL,
  revoked_at INTEGER, consumed_at INTEGER,
  FOREIGN KEY (school_id,class_id) REFERENCES classes(school_id,id),
  FOREIGN KEY (school_id,created_by) REFERENCES school_memberships(school_id,user_id)
) STRICT;
CREATE TABLE auth_sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users,
  school_id TEXT, expires_at INTEGER NOT NULL,
  FOREIGN KEY (school_id,user_id) REFERENCES school_memberships(school_id,user_id)
) STRICT;
CREATE INDEX auth_session_expiry ON auth_sessions(expires_at);
CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX rate_limit_expiry ON rate_limits(expires_at);
CREATE TABLE quizzes (
  id TEXT PRIMARY KEY, school_id TEXT NOT NULL, teacher_id TEXT NOT NULL,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  UNIQUE (school_id,id), UNIQUE (school_id,id,teacher_id),
  FOREIGN KEY (school_id,teacher_id) REFERENCES school_memberships(school_id,user_id)
) STRICT;
CREATE TABLE quiz_versions (
  id TEXT PRIMARY KEY, school_id TEXT NOT NULL, quiz_id TEXT NOT NULL, revision INTEGER NOT NULL,
  subject TEXT NOT NULL, grade TEXT NOT NULL, topic TEXT NOT NULL, difficulty TEXT NOT NULL,
  UNIQUE (school_id,id), UNIQUE (school_id,quiz_id,id), UNIQUE (school_id,quiz_id,revision),
  FOREIGN KEY (school_id,quiz_id) REFERENCES quizzes(school_id,id)
) STRICT;
CREATE TABLE questions (
  id TEXT PRIMARY KEY, school_id TEXT NOT NULL, version_id TEXT NOT NULL,
  position INTEGER NOT NULL, prompt TEXT NOT NULL,
  UNIQUE (school_id,id), UNIQUE (school_id,version_id,id), UNIQUE (school_id,version_id,position),
  FOREIGN KEY (school_id,version_id) REFERENCES quiz_versions(school_id,id)
) STRICT;
CREATE TABLE answer_options (
  id TEXT PRIMARY KEY, school_id TEXT NOT NULL, question_id TEXT NOT NULL,
  position INTEGER NOT NULL, label TEXT NOT NULL, correct INTEGER NOT NULL CHECK (correct IN (0,1)),
  UNIQUE (school_id,question_id,id), UNIQUE (school_id,question_id,position),
  FOREIGN KEY (school_id,question_id) REFERENCES questions(school_id,id)
) STRICT;
CREATE UNIQUE INDEX answer_options_one_correct ON answer_options(school_id,question_id) WHERE correct=1;
CREATE TABLE quiz_sessions (
  id TEXT PRIMARY KEY, school_id TEXT NOT NULL, quiz_id TEXT NOT NULL, version_id TEXT NOT NULL,
  class_id TEXT NOT NULL, teacher_id TEXT NOT NULL, code TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL CHECK (state IN ('lobby','active','closed')),
  created_at INTEGER NOT NULL, started_at INTEGER, closed_at INTEGER,
  UNIQUE (school_id,id), UNIQUE (school_id,id,version_id),
  FOREIGN KEY (school_id,quiz_id,version_id) REFERENCES quiz_versions(school_id,quiz_id,id),
  FOREIGN KEY (school_id,quiz_id,teacher_id) REFERENCES quizzes(school_id,id,teacher_id),
  FOREIGN KEY (school_id,class_id) REFERENCES classes(school_id,id)
) STRICT;
CREATE TABLE participants (
  school_id TEXT NOT NULL, session_id TEXT NOT NULL, user_id TEXT NOT NULL, joined_at INTEGER NOT NULL,
  PRIMARY KEY (school_id,session_id,user_id),
  FOREIGN KEY (school_id,session_id) REFERENCES quiz_sessions(school_id,id),
  FOREIGN KEY (school_id,user_id) REFERENCES school_memberships(school_id,user_id)
) STRICT;
CREATE TABLE answer_submissions (
  school_id TEXT NOT NULL, session_id TEXT NOT NULL, version_id TEXT NOT NULL, user_id TEXT NOT NULL,
  question_id TEXT NOT NULL, option_id TEXT NOT NULL, submitted_at INTEGER NOT NULL,
  PRIMARY KEY (school_id,session_id,user_id,question_id),
  FOREIGN KEY (school_id,session_id,user_id) REFERENCES participants(school_id,session_id,user_id),
  FOREIGN KEY (school_id,session_id,version_id) REFERENCES quiz_sessions(school_id,id,version_id),
  FOREIGN KEY (school_id,version_id,question_id) REFERENCES questions(school_id,version_id,id),
  FOREIGN KEY (school_id,question_id,option_id) REFERENCES answer_options(school_id,question_id,id)
) STRICT;
CREATE TABLE results (
  school_id TEXT NOT NULL, session_id TEXT NOT NULL, user_id TEXT NOT NULL,
  score INTEGER NOT NULL, total INTEGER NOT NULL, answered INTEGER NOT NULL,
  PRIMARY KEY (school_id,session_id,user_id),
  FOREIGN KEY (school_id,session_id,user_id) REFERENCES participants(school_id,session_id,user_id)
) STRICT;
CREATE TABLE audit_events (
  id INTEGER PRIMARY KEY, school_id TEXT NOT NULL, actor_id TEXT NOT NULL,
  action TEXT NOT NULL, target TEXT NOT NULL, created_at INTEGER NOT NULL,
  FOREIGN KEY (school_id,actor_id) REFERENCES school_memberships(school_id,user_id)
) STRICT;
CREATE INDEX school_classes ON classes(school_id,archived,name);
CREATE INDEX class_member_user ON class_memberships(school_id,user_id,class_id);
CREATE INDEX membership_user ON school_memberships(user_id,active);
CREATE INDEX invitations_school ON invitations(school_id,role,expires_at);
CREATE INDEX quizzes_teacher ON quizzes(school_id,teacher_id,updated_at DESC);
CREATE INDEX sessions_teacher ON quiz_sessions(school_id,teacher_id,created_at DESC);
CREATE INDEX sessions_class ON quiz_sessions(school_id,class_id,state,created_at DESC);
CREATE INDEX results_student ON results(school_id,user_id,session_id);

CREATE TABLE teaching_documents (
  id TEXT PRIMARY KEY, school_id TEXT NOT NULL, teacher_id TEXT NOT NULL,
  title TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('material','presentation','worksheet')),
  content TEXT NOT NULL, created_at INTEGER NOT NULL,
  FOREIGN KEY (school_id,teacher_id) REFERENCES school_memberships(school_id,user_id)
) STRICT;
CREATE INDEX documents_teacher ON teaching_documents(school_id,teacher_id,created_at DESC);
