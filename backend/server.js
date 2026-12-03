require('dotenv').config();
const express = require('express');
const path = require('node:path');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { sql, getPool } = require('./db');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 ||
    process.env.JWT_SECRET === 'replace-with-a-long-random-secret') {
  throw new Error('Set JWT_SECRET to at least 32 random characters in .env');
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});
const api = express.Router();
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (message, status = 400) => Object.assign(new Error(message), { status });
const whole = (value, label, min = 1, max = 2147483647) => {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`Invalid ${label}`);
  return n;
};
const str = (value, label, max = 200, required = true) => {
  const s = String(value ?? '').trim();
  if ((required && !s) || s.length > max) throw bad(`Invalid ${label}`);
  return s;
};
const date = (value, label) => {
  const s = str(value, label, 10);
  const parsed = new Date(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0,10)!==s) throw bad(`Invalid ${label}`);
  return s;
};
const request = (pool, params = {}) => {
  const r = pool.request();
  for (const [key, value] of Object.entries(params)) r.input(key, value === undefined ? null : value);
  return r;
};
const rows = async (pool, query, params) => (await request(pool, params).query(query)).recordset;
const one = async (pool, query, params) => (await rows(pool, query, params))[0];
const id = req => whole(req.params.id, 'ID');

api.post('/auth/login', asyncRoute(async (req, res) => {
  const username = str(req.body?.username, 'username', 80);
  const password = str(req.body?.password, 'password', 256);
  const pool = await getPool();
  const user = await one(pool, `SELECT UserID,Username,PasswordHash,FullName,Role FROM dbo.SystemUsers
    WHERE Username=@username AND IsActive=1`, { username });
  if (!user || !(await bcrypt.compare(password, user.PasswordHash))) throw bad('Invalid credentials', 401);
  const token = jwt.sign({ userId: user.UserID, username: user.Username, role: user.Role },
    process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '8h', jwtid: crypto.randomUUID() });
  res.json({ token, user: { userId: user.UserID, username: user.Username, fullName: user.FullName, role: user.Role } });
}));

api.use(asyncRoute(async (req, res, next) => {
  const match = /^Bearer (.+)$/i.exec(req.get('authorization') || '');
  if (!match) throw bad('Sign in to continue', 401);
  let payload;
  try { payload = jwt.verify(match[1], process.env.JWT_SECRET); }
  catch { throw bad('Session expired. Sign in again', 401); }
  const pool = await getPool();
  const revoked = await one(pool, 'SELECT 1 AS blocked FROM dbo.RevokedTokens WHERE TokenID=@jti', { jti: payload.jti });
  if (revoked) throw bad('Session ended. Sign in again', 401);
  const active = await one(pool, 'SELECT 1 AS active FROM dbo.SystemUsers WHERE UserID=@userId AND IsActive=1', { userId: payload.userId });
  if (!active) throw bad('Account unavailable. Sign in again', 401);
  req.user = payload;
  next();
}));

api.get('/auth/me', (req, res) => res.json(req.user));
api.post('/auth/logout', asyncRoute(async (req, res) => {
  const pool = await getPool();
  await request(pool, { jti: req.user.jti, expires: new Date(req.user.exp * 1000) })
    .query('INSERT dbo.RevokedTokens(TokenID,ExpiresAt) VALUES(@jti,@expires)');
  res.status(204).end();
}));

api.get('/meta', asyncRoute(async (req, res) => {
  const pool = await getPool();
  const [departments, lecturers, years] = await Promise.all([
    rows(pool, 'SELECT DepartmentID,DeptCode,DeptName FROM dbo.Departments ORDER BY DeptName'),
    rows(pool, "SELECT LecturerID,Title,FirstName,LastName FROM dbo.Lecturers WHERE IsActive=1 ORDER BY LastName"),
    rows(pool, 'SELECT AcademicYearID,YearCode,IsCurrent FROM dbo.AcademicYears ORDER BY YearCode DESC'),
  ]);
  res.json({ departments, lecturers, years });
}));

api.get('/students/stats', asyncRoute(async (req, res) => {
  const pool = await getPool();
  res.json(await one(pool, `SELECT
    (SELECT COUNT(*) FROM dbo.Students WHERE Status='Active') AS totalStudents,
    (SELECT COUNT(*) FROM dbo.Courses WHERE IsActive=1) AS activeCourses,
    (SELECT COUNT(*) FROM dbo.Enrolments WHERE Status='Active') AS totalEnrolments,
    (SELECT COUNT(*) FROM (SELECT e.EnrolmentID FROM dbo.Enrolments e
      JOIN dbo.Grades g ON g.EnrolmentID=e.EnrolmentID
      JOIN dbo.Assessments a ON a.AssessmentID=g.AssessmentID
      WHERE e.Status='Active' GROUP BY e.EnrolmentID
      HAVING SUM(g.MarksObtained/a.MaxMarks*a.Weighting)/NULLIF(SUM(a.Weighting),0)<0.5) risk) AS atRiskCount`));
}));

api.get('/students/:id/transcript', asyncRoute(async (req, res) => {
  const pool = await getPool();
  const student = await one(pool, `SELECT StudentID,StudentNumber,FirstName,LastName FROM dbo.Students WHERE StudentID=@id`, { id: id(req) });
  if (!student) throw bad('Student not found',404);
  const courses = await rows(pool, `SELECT e.EnrolmentID,e.AcademicYear,c.CourseCode,c.CourseName,c.Credits,
    CASE WHEN COUNT(g.GradeID)=0 THEN NULL ELSE CAST(ROUND(
      SUM(g.MarksObtained/a.MaxMarks*a.Weighting)/NULLIF(SUM(a.Weighting),0)*100,1) AS decimal(5,1)) END AS FinalMark
    FROM dbo.Enrolments e JOIN dbo.Courses c ON c.CourseID=e.CourseID
    LEFT JOIN dbo.Grades g ON g.EnrolmentID=e.EnrolmentID
    LEFT JOIN dbo.Assessments a ON a.AssessmentID=g.AssessmentID
    WHERE e.StudentID=@id GROUP BY e.EnrolmentID,e.AcademicYear,c.CourseCode,c.CourseName,c.Credits
    ORDER BY e.AcademicYear,c.CourseCode`, { id: student.StudentID });
  res.json({ student, courses });
}));

api.get('/students', asyncRoute(async (req, res) => {
  const page = whole(req.query.page || 1, 'page', 1, 100000);
  const limit = whole(req.query.limit || 15, 'limit', 1, 100);
  const params = { search: `%${str(req.query.search, 'search', 100, false)}%`, offset: (page - 1) * limit, limit,
    dept: req.query.departmentId ? whole(req.query.departmentId, 'department') : null,
    level: str(req.query.level, 'level', 20, false) || null,
    status: str(req.query.status, 'status', 20, false) || null };
  const pool = await getPool();
  const result = await request(pool, params).query(`SELECT s.StudentID,s.StudentNumber,s.FirstName,s.LastName,s.Email,
    s.ProgrammeLevel,s.Status,d.DeptCode FROM dbo.Students s
    JOIN dbo.Departments d ON d.DepartmentID=s.DepartmentID
    WHERE (s.FirstName LIKE @search OR s.LastName LIKE @search OR s.StudentNumber LIKE @search OR s.Email LIKE @search)
    AND (@dept IS NULL OR s.DepartmentID=@dept) AND (@level IS NULL OR s.ProgrammeLevel=@level)
    AND (@status IS NULL OR s.Status=@status)
    ORDER BY s.LastName,s.FirstName,s.StudentID OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
    SELECT COUNT(*) AS total FROM dbo.Students s WHERE
    (s.FirstName LIKE @search OR s.LastName LIKE @search OR s.StudentNumber LIKE @search OR s.Email LIKE @search)
    AND (@dept IS NULL OR s.DepartmentID=@dept) AND (@level IS NULL OR s.ProgrammeLevel=@level)
    AND (@status IS NULL OR s.Status=@status);`);
  const total = result.recordsets[1][0].total;
  res.json({ students: result.recordsets[0], total, page, pages: Math.ceil(total / limit) });
}));
api.get('/students/:id', asyncRoute(async (req, res) => {
  const pool = await getPool();
  const student = await one(pool, 'SELECT * FROM dbo.Students WHERE StudentID=@id', { id: id(req) });
  if (!student) throw bad('Student not found', 404);
  res.json(student);
}));
const studentFields = body => ({
  number: str(body.StudentNumber, 'student number', 12), first: str(body.FirstName, 'first name', 80),
  last: str(body.LastName, 'last name', 80), dob: date(body.DateOfBirth, 'date of birth'),
  gender: str(body.Gender, 'gender', 1), email: str(body.Email, 'email', 150),
  phone: str(body.Phone, 'phone', 20, false) || null, address: str(body.Address, 'address', 300, false) || null,
  dept: whole(body.DepartmentID, 'department'), year: whole(body.EnrolmentYear, 'enrolment year', 2000, 2100),
  level: str(body.ProgrammeLevel, 'programme level', 20),
});
api.post('/students', asyncRoute(async (req, res) => {
  const pool = await getPool();
  const result = await request(pool, studentFields(req.body || {})).query(`INSERT dbo.Students
    (StudentNumber,FirstName,LastName,DateOfBirth,Gender,Email,Phone,Address,DepartmentID,EnrolmentYear,ProgrammeLevel)
    OUTPUT INSERTED.StudentID VALUES(@number,@first,@last,@dob,@gender,@email,@phone,@address,@dept,@year,@level)`);
  res.status(201).json(result.recordset[0]);
}));
api.put('/students/:id', asyncRoute(async (req, res) => {
  const pool = await getPool();
  const result = await request(pool, { ...studentFields(req.body || {}), id: id(req) }).query(`UPDATE dbo.Students
    SET StudentNumber=@number,FirstName=@first,LastName=@last,DateOfBirth=@dob,Gender=@gender,Email=@email,
    Phone=@phone,Address=@address,DepartmentID=@dept,EnrolmentYear=@year,ProgrammeLevel=@level
    WHERE StudentID=@id`);
  if (!result.rowsAffected[0]) throw bad('Student not found', 404);
  res.json({ updated: true });
}));
api.patch('/students/:id/status', asyncRoute(async (req, res) => {
  const status = str(req.body?.status, 'status', 20);
  if (!['Active','Suspended','Graduated','Withdrawn'].includes(status)) throw bad('Invalid status');
  const pool = await getPool();
  const result = await request(pool, { id: id(req), status }).query('UPDATE dbo.Students SET Status=@status WHERE StudentID=@id');
  if (!result.rowsAffected[0]) throw bad('Student not found', 404);
  res.json({ updated: true });
}));

api.get('/courses', asyncRoute(async (req, res) => {
  const pool = await getPool();
  const year = await one(pool, 'SELECT TOP 1 YearCode FROM dbo.AcademicYears WHERE IsCurrent=1 ORDER BY StartDate DESC');
  res.json(await rows(pool, `SELECT c.*,d.DeptCode,l.Title AS LecturerTitle,
    l.FirstName+' '+l.LastName AS LecturerName,
    (SELECT COUNT(*) FROM dbo.Enrolments e WHERE e.CourseID=c.CourseID AND e.Status='Active' AND e.AcademicYear=@year) AS EnrolledCount
    FROM dbo.Courses c JOIN dbo.Departments d ON d.DepartmentID=c.DepartmentID
    JOIN dbo.Lecturers l ON l.LecturerID=c.LecturerID
    WHERE c.IsActive=1 ORDER BY c.CourseCode`, { year: year?.YearCode || '' }));
}));
const courseFields = body => ({
  code: str(body.CourseCode, 'course code', 10), name: str(body.CourseName, 'course name', 200),
  dept: whole(body.DepartmentID, 'department'), lecturer: whole(body.LecturerID, 'lecturer'),
  credits: whole(body.Credits, 'credits', 1, 60), level: whole(body.Level, 'level', 4, 8),
  semester: whole(body.Semester, 'semester', 1, 2), capacity: whole(body.MaxStudents, 'capacity', 1, 1000),
  description: str(body.Description, 'description', 500, false) || null,
});
api.post('/courses', asyncRoute(async (req, res) => {
  const pool = await getPool();
  const result = await request(pool, courseFields(req.body || {})).query(`INSERT dbo.Courses
    (CourseCode,CourseName,DepartmentID,LecturerID,Credits,Level,Semester,MaxStudents,Description)
    OUTPUT INSERTED.CourseID VALUES(@code,@name,@dept,@lecturer,@credits,@level,@semester,@capacity,@description)`);
  res.status(201).json(result.recordset[0]);
}));
api.put('/courses/:id', asyncRoute(async (req, res) => {
  const pool = await getPool();
  const result = await request(pool, { ...courseFields(req.body || {}), id: id(req) }).query(`UPDATE dbo.Courses SET
    CourseCode=@code,CourseName=@name,DepartmentID=@dept,LecturerID=@lecturer,Credits=@credits,
    Level=@level,Semester=@semester,MaxStudents=@capacity,Description=@description WHERE CourseID=@id`);
  if (!result.rowsAffected[0]) throw bad('Course not found', 404);
  res.json({ updated: true });
}));

api.get('/enrolments/by-department', asyncRoute(async (req, res) => {
  const pool = await getPool();
  const year = str(req.query.year, 'academic year', 9, false);
  res.json(await rows(pool, `SELECT d.DeptCode,COUNT(e.EnrolmentID) AS [Count]
    FROM dbo.Departments d JOIN dbo.Courses c ON c.DepartmentID=d.DepartmentID
    LEFT JOIN dbo.Enrolments e ON e.CourseID=c.CourseID AND e.Status='Active'
      AND (@year='' OR e.AcademicYear=@year)
    GROUP BY d.DeptCode ORDER BY [Count] DESC`, { year }));
}));
api.get('/enrolments', asyncRoute(async (req, res) => {
  const limit = whole(req.query.limit || 20, 'limit', 1, 100);
  const pool = await getPool();
  res.json(await rows(pool, `SELECT TOP (@limit) e.EnrolmentID,e.EnrolmentDate,e.Status,e.AcademicYear,
    s.StudentNumber,s.FirstName+' '+s.LastName AS StudentName,c.CourseCode,c.CourseName
    FROM dbo.Enrolments e JOIN dbo.Students s ON s.StudentID=e.StudentID
    JOIN dbo.Courses c ON c.CourseID=e.CourseID
    ORDER BY e.EnrolmentDate DESC,e.EnrolmentID DESC`, { limit }));
}));
api.post('/enrolments', asyncRoute(async (req, res) => {
  const pool = await getPool();
  const courseId = whole(req.body?.courseId, 'course');
  const course = await one(pool, 'SELECT CourseCode FROM dbo.Courses WHERE CourseID=@courseId', { courseId });
  if (!course) throw bad('Course not found', 404);
  const result = await request(pool, {
    StudentNumber: str(req.body.studentNumber, 'student number', 12),
    CourseCode: course.CourseCode,
    AcademicYear: str(req.body.academicYear, 'academic year', 9),
    Semester: whole(req.body.semester, 'semester', 1, 2),
  }).execute('dbo.usp_EnrolStudent');
  res.status(201).json(result.recordset[0]);
}));
api.delete('/enrolments/:id', asyncRoute(async (req, res) => {
  const pool = await getPool();
  const result = await request(pool, { id: id(req) }).query("UPDATE dbo.Enrolments SET Status='Withdrawn' WHERE EnrolmentID=@id AND Status='Active'");
  if (!result.rowsAffected[0]) throw bad('Active enrolment not found', 404);
  res.status(204).end();
}));

api.get('/grades/assessments/:courseId', asyncRoute(async (req, res) => {
  const pool = await getPool();
  res.json(await rows(pool, `SELECT AssessmentID,AssessmentName,AssessmentType,MaxMarks,Weighting,DueDate
    FROM dbo.Assessments WHERE CourseID=@courseId ORDER BY AssessmentID`,
    { courseId: whole(req.params.courseId, 'course') }));
}));
api.get('/grades/distribution', asyncRoute(async (req, res) => {
  const pool = await getPool();
  res.json(await rows(pool, `SELECT band.GradeBand,COUNT(*) AS [Count] FROM
    (SELECT CASE WHEN g.MarksObtained/a.MaxMarks*100>=70 THEN 'Distinction'
      WHEN g.MarksObtained/a.MaxMarks*100>=60 THEN 'Merit'
      WHEN g.MarksObtained/a.MaxMarks*100>=50 THEN 'Pass' ELSE 'Fail' END AS GradeBand
      FROM dbo.Grades g JOIN dbo.Assessments a ON a.AssessmentID=g.AssessmentID) band
    GROUP BY band.GradeBand`));
}));
api.get('/grades', asyncRoute(async (req, res) => {
  const courseId = whole(req.query.courseId, 'course');
  const assessmentId = whole(req.query.assessmentId, 'assessment');
  const pool = await getPool();
  const assessment = await one(pool, `SELECT AssessmentName,MaxMarks FROM dbo.Assessments
    WHERE CourseID=@courseId AND AssessmentID=@assessmentId`, { courseId, assessmentId });
  if (!assessment) throw bad('Assessment not found', 404);
  const students = await rows(pool, `SELECT e.EnrolmentID,s.StudentNumber,s.FirstName,s.LastName,g.MarksObtained,
    CASE WHEN g.MarksObtained IS NULL THEN NULL WHEN g.MarksObtained/@maxMarks*100>=70 THEN 'Distinction'
    WHEN g.MarksObtained/@maxMarks*100>=60 THEN 'Merit'
    WHEN g.MarksObtained/@maxMarks*100>=50 THEN 'Pass' ELSE 'Fail' END AS GradeBand
    FROM dbo.Enrolments e JOIN dbo.Students s ON s.StudentID=e.StudentID
    LEFT JOIN dbo.Grades g ON g.EnrolmentID=e.EnrolmentID AND g.AssessmentID=@assessmentId
    WHERE e.CourseID=@courseId AND e.Status='Active' ORDER BY s.LastName,s.FirstName`,
    { courseId, assessmentId, maxMarks: assessment.MaxMarks });
  res.json({ ...assessment, students });
}));
api.post('/grades', asyncRoute(async (req, res) => {
  const marks = Number(req.body?.marksObtained);
  if (!Number.isFinite(marks) || marks < 0) throw bad('Enter a valid mark');
  const pool = await getPool();
  await request(pool, { EnrolmentID: whole(req.body.enrolmentId, 'enrolment'),
    AssessmentID: whole(req.body.assessmentId, 'assessment'), MarksObtained: marks })
    .execute('dbo.usp_RecordGrade');
  res.json({ saved: true });
}));

api.get('/attendance', asyncRoute(async (req, res) => {
  const courseId = whole(req.query.courseId, 'course');
  const sessionDate = date(req.query.date, 'session date');
  const pool = await getPool();
  const session = await one(pool, `SELECT TOP 1 t.TimetableID,c.CourseName
    FROM dbo.Timetable t JOIN dbo.Courses c ON c.CourseID=t.CourseID
    JOIN dbo.AcademicYears y ON y.AcademicYearID=t.AcademicYearID
    WHERE t.CourseID=@courseId AND @sessionDate BETWEEN y.StartDate AND y.EndDate
    AND t.DayOfWeek=((DATEDIFF(day,'19000101',@sessionDate)%7)+1)
    ORDER BY t.StartTime`, { courseId, sessionDate });
  if (!session) throw bad('No timetable session for this course and date', 404);
  const [students, existing] = await Promise.all([
    rows(pool, `SELECT s.StudentID,s.StudentNumber,s.FirstName,s.LastName FROM dbo.Enrolments e
      JOIN dbo.Students s ON s.StudentID=e.StudentID
      JOIN dbo.Timetable t ON t.CourseID=e.CourseID
      JOIN dbo.AcademicYears y ON y.AcademicYearID=t.AcademicYearID
      WHERE t.TimetableID=@timetableId AND e.AcademicYear=y.YearCode
      AND e.Status='Active' ORDER BY s.LastName,s.FirstName`, { timetableId: session.TimetableID }),
    rows(pool, `SELECT StudentID,Status,Notes FROM dbo.Attendance
      WHERE TimetableID=@timetableId AND SessionDate=@sessionDate`,
      { timetableId: session.TimetableID, sessionDate }),
  ]);
  res.json({ timetableId: session.TimetableID, courseName: session.CourseName, students, existing });
}));
api.post('/attendance/bulk', asyncRoute(async (req, res) => {
  const records = req.body?.records;
  if (!Array.isArray(records) || records.length === 0 || records.length > 300) throw bad('Choose 1 to 300 attendance records');
  const firstSession = whole(records[0].timetableId, 'session');
  const firstDate = date(records[0].sessionDate, 'session date');
  const ids = new Set();
  const clean = records.map(item => {
    const studentId = whole(item.studentId, 'student');
    const timetableId = whole(item.timetableId, 'session');
    const sessionDate = date(item.sessionDate, 'session date');
    const status = str(item.status, 'attendance status', 20);
    if (ids.has(studentId) || timetableId !== firstSession || sessionDate !== firstDate ||
        !['Present','Absent','Late','Excused'].includes(status)) throw bad('Invalid attendance sheet');
    ids.add(studentId);
    return { studentId, timetableId, sessionDate, status, notes: str(item.notes, 'notes', 300, false) || null };
  });
  const pool = await getPool();
  const session = await one(pool, `SELECT t.CourseID,y.YearCode FROM dbo.Timetable t
    JOIN dbo.AcademicYears y ON y.AcademicYearID=t.AcademicYearID
    WHERE t.TimetableID=@id AND @date BETWEEN y.StartDate AND y.EndDate
    AND t.DayOfWeek=((DATEDIFF(day,'19000101',@date)%7)+1)`, { id: firstSession, date: firstDate });
  if (!session) throw bad('No timetable session on this date');
  const eligible = await rows(pool, `SELECT StudentID FROM dbo.Enrolments WHERE CourseID=@course
    AND AcademicYear=@year AND Status='Active'`, { course: session.CourseID, year: session.YearCode });
  const allowed = new Set(eligible.map(row => row.StudentID));
  if (clean.some(row => !allowed.has(row.studentId))) throw bad('Attendance contains a student not enrolled in this course');
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    for (const row of clean) {
      const r = request(tx, row);
      await r.query(`UPDATE dbo.Attendance SET Status=@status,Notes=@notes,RecordedAt=sysdatetime()
        WHERE StudentID=@studentId AND TimetableID=@timetableId AND SessionDate=@sessionDate;
        IF @@ROWCOUNT=0 INSERT dbo.Attendance(StudentID,TimetableID,SessionDate,Status,Notes)
        VALUES(@studentId,@timetableId,@sessionDate,@status,@notes);`);
    }
    await tx.commit();
  } catch (error) { await tx.rollback(); throw error; }
  res.json({ saved: clean.length });
}));

api.get('/library/books', asyncRoute(async (req, res) => {
  const pool = await getPool();
  const search = `%${str(req.query.search, 'search', 100, false)}%`;
  const category = str(req.query.category, 'category', 80, false);
  res.json(await rows(pool, `SELECT BookID,ISBN,Title,Author,Publisher,PublishedYear,Category,
    TotalCopies,AvailableCopies,Location FROM dbo.LibraryBooks
    WHERE (Title LIKE @search OR Author LIKE @search OR ISBN LIKE @search)
    AND (@category='' OR Category=@category) ORDER BY Title`, { search, category }));
}));
api.post('/library/loans', asyncRoute(async (req, res) => {
  const bookId = whole(req.body?.bookId, 'book');
  const studentNumber = str(req.body?.studentNumber, 'student number', 12);
  const dueDate = date(req.body?.dueDate, 'due date');
  if (dueDate < new Date().toISOString().slice(0,10)) throw bad('Due date must be today or later');
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const student = await one(tx, `SELECT StudentID FROM dbo.Students
      WHERE StudentNumber=@studentNumber AND Status='Active'`, { studentNumber });
    if (!student) throw bad('Active student not found', 404);
    const updated = await request(tx, { bookId }).query(`UPDATE dbo.LibraryBooks
      SET AvailableCopies=AvailableCopies-1 WHERE BookID=@bookId AND AvailableCopies>0`);
    if (!updated.rowsAffected[0]) throw bad('Book is unavailable');
    const result = await request(tx, { bookId, studentId: student.StudentID, dueDate })
      .query(`INSERT dbo.LibraryLoans(BookID,StudentID,DueDate) OUTPUT INSERTED.LoanID
        VALUES(@bookId,@studentId,@dueDate)`);
    await tx.commit();
    res.status(201).json(result.recordset[0]);
  } catch (error) { await tx.rollback(); throw error; }
}));
api.get('/library/overdue', asyncRoute(async (req, res) => {
  const pool = await getPool();
  res.json(await rows(pool, `SELECT l.LoanID,s.StudentNumber,s.FirstName+' '+s.LastName AS StudentName,
    b.Title,l.DueDate,DATEDIFF(day,l.DueDate,CAST(sysdatetime() AS date)) AS DaysOverdue,
    CAST(DATEDIFF(day,l.DueDate,CAST(sysdatetime() AS date))*0.20 AS decimal(8,2)) AS FineSLE
    FROM dbo.LibraryLoans l JOIN dbo.Students s ON s.StudentID=l.StudentID
    JOIN dbo.LibraryBooks b ON b.BookID=l.BookID
    WHERE l.ReturnDate IS NULL AND l.DueDate<CAST(sysdatetime() AS date)
    ORDER BY l.DueDate`));
}));
api.patch('/library/loans/:id/return', asyncRoute(async (req, res) => {
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const result = await request(tx, { id: id(req) }).query(`UPDATE dbo.LibraryLoans
      SET ReturnDate=CAST(sysdatetime() AS date),Status='Returned'
      OUTPUT INSERTED.BookID WHERE LoanID=@id AND ReturnDate IS NULL`);
    const bookId = result.recordset[0]?.BookID;
    if (!bookId) throw bad('Active loan not found', 404);
    await request(tx, { bookId }).query('UPDATE dbo.LibraryBooks SET AvailableCopies=AvailableCopies+1 WHERE BookID=@bookId');
    await tx.commit();
    res.json({ returned: true });
  } catch (error) { await tx.rollback(); throw error; }
}));

api.get('/fees/student-balance', asyncRoute(async (req, res) => {
  const search = str(req.query.search, 'search', 100, false);
  if (search.length < 2) return res.json([]);
  const pool = await getPool();
  const data = await rows(pool, `SELECT s.StudentID,s.StudentNumber,
    s.FirstName+' '+s.LastName AS StudentName,s.ProgrammeLevel,
    f.FeeID,f.FeeType,f.Amount AS FeeDue,f.Currency,f.Description,
    COALESCE((SELECT SUM(p.AmountPaid) FROM dbo.FeePayments p
      WHERE p.StudentID=s.StudentID AND p.FeeID=f.FeeID),0) AS AmountPaid
    FROM dbo.Students s JOIN dbo.StudentFees f ON f.ProgrammeLevel=s.ProgrammeLevel
    JOIN dbo.AcademicYears y ON y.AcademicYearID=f.AcademicYearID AND y.IsCurrent=1
    WHERE s.StudentNumber LIKE @search OR s.FirstName LIKE @search OR s.LastName LIKE @search
    ORDER BY s.LastName,s.FirstName,f.FeeType`, { search: `%${search}%` });
  const map = new Map();
  for (const row of data) {
    if (!map.has(row.StudentID)) map.set(row.StudentID, {
      StudentID: row.StudentID, StudentNumber: row.StudentNumber, StudentName: row.StudentName,
      ProgrammeLevel: row.ProgrammeLevel, Currency: row.Currency, BalanceOwing: 0, fees: [] });
    const student = map.get(row.StudentID);
    if (student.Currency !== row.Currency) student.Currency = null;
    const fee = { FeeID: row.FeeID, FeeType: row.FeeType, Currency: row.Currency,
      Description: row.Description, FeeDue: Number(row.FeeDue),
      AmountPaid: Number(row.AmountPaid), Balance: Number(row.FeeDue) - Number(row.AmountPaid) };
    student.fees.push(fee);
    student.BalanceOwing += fee.Balance;
  }
  res.json([...map.values()]);
}));
api.post('/fees/payments', asyncRoute(async (req, res) => {
  const studentId = whole(req.body?.studentId, 'student');
  const feeId = whole(req.body?.feeId, 'fee');
  const amount = Number(req.body?.amountPaid);
  const method = str(req.body?.paymentMethod, 'payment method', 30);
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount * 100) ||
      !['BankTransfer','Card','Bursary','Scholarship','Waiver','Cash'].includes(method))
    throw bad('Enter a valid amount and payment method');
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const fee = await one(tx, `SELECT f.Amount,s.ProgrammeLevel,f.ProgrammeLevel AS FeeProgramme
      FROM dbo.StudentFees f WITH (UPDLOCK,HOLDLOCK)
      JOIN dbo.Students s ON s.StudentID=@studentId
      JOIN dbo.AcademicYears y ON y.AcademicYearID=f.AcademicYearID
      WHERE f.FeeID=@feeId AND y.IsCurrent=1`, { studentId, feeId });
    if (!fee || fee.ProgrammeLevel !== fee.FeeProgramme) throw bad('Fee does not apply to this student');
    const paid = await one(tx, `SELECT COALESCE(SUM(AmountPaid),0) AS TotalPaid
      FROM dbo.FeePayments WHERE StudentID=@studentId AND FeeID=@feeId`, { studentId, feeId });
    if (amount > Number(fee.Amount) - Number(paid.TotalPaid) + 0.001) throw bad('Payment exceeds the remaining balance');
    const result = await request(tx, { studentId, feeId, amount, method, recordedBy: req.user.username })
      .query(`INSERT dbo.FeePayments(StudentID,FeeID,AmountPaid,PaymentMethod,RecordedBy)
        OUTPUT INSERTED.PaymentID VALUES(@studentId,@feeId,@amount,@method,@recordedBy)`);
    await tx.commit();
    res.status(201).json(result.recordset[0]);
  } catch (error) { await tx.rollback(); throw error; }
}));

app.use('/api', api);
app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint not found' }));
app.get('/vendor/chart.js', (req, res) => res.sendFile(path.join(__dirname, '..', 'node_modules', 'chart.js', 'dist', 'chart.umd.js')));
app.use(express.static(path.join(__dirname, '..', 'frontend'), { extensions: ['html'] }));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html')));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (process.env.NODE_ENV !== 'test') console.error(error);
  const known = error.status || (error.number >= 50000 && error.number < 51000 ? 400 : null);
  const conflict = [2601, 2627].includes(error.number);
  res.status(known || (conflict ? 409 : 500)).json({
    error: known ? error.message : conflict ? 'This record already exists' : 'Server error',
  });
});

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  getPool().then(() => app.listen(port, () => console.log(`SMS running at http://localhost:${port}`)))
    .catch(error => { console.error('Database connection failed:', error); process.exitCode = 1; });
}
module.exports = app;
